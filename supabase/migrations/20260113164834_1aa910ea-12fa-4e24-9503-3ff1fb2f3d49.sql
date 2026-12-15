-- Fix 1: Create a parameterless is_internal_user function that uses auth.uid() internally
-- This is a convenience function that avoids the caller needing to pass the parameter

CREATE OR REPLACE FUNCTION public.is_internal_user()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND user_type = 'internal'
  )
$$;

-- Fix 2: Update get_gov_password to use the parameterless version
CREATE OR REPLACE FUNCTION public.get_gov_password(process_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  encrypted_pwd BYTEA;
  is_internal BOOLEAN;
BEGIN
  -- Check if user is internal using the parameterless function
  SELECT public.is_internal_user() INTO is_internal;
  IF NOT is_internal THEN
    RAISE EXCEPTION 'Access denied: Only internal users can access this data';
  END IF;
  
  SELECT socio_senha_gov_encrypted INTO encrypted_pwd
  FROM company_processes
  WHERE id = process_id;
  
  IF encrypted_pwd IS NULL THEN
    RETURN NULL;
  END IF;
  
  RETURN decrypt_sensitive_text(encrypted_pwd, process_id);
END;
$$;

-- Fix 3: Update set_gov_password to use the parameterless version
CREATE OR REPLACE FUNCTION public.set_gov_password(process_id uuid, new_password text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  is_internal BOOLEAN;
BEGIN
  -- Check if user is internal using the parameterless function
  SELECT public.is_internal_user() INTO is_internal;
  IF NOT is_internal THEN
    RAISE EXCEPTION 'Access denied: Only internal users can modify this data';
  END IF;
  
  UPDATE company_processes
  SET socio_senha_gov_encrypted = encrypt_sensitive_text(new_password, process_id)
  WHERE id = process_id;
END;
$$;

-- Fix 4: Create a secrets table to store encryption keys securely
-- This avoids hardcoded keys and allows key rotation
CREATE TABLE IF NOT EXISTS public.encryption_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key_name TEXT UNIQUE NOT NULL,
  key_value TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  rotated_at TIMESTAMPTZ
);

-- Enable RLS - only service role can access this table
ALTER TABLE public.encryption_keys ENABLE ROW LEVEL SECURITY;

-- No policies = no access via API, only via SECURITY DEFINER functions
-- This is intentional - keys should never be accessible from client

-- Insert the encryption key (generate a random one)
INSERT INTO public.encryption_keys (key_name, key_value)
VALUES ('master_encryption_key', encode(gen_random_bytes(32), 'hex'))
ON CONFLICT (key_name) DO NOTHING;

-- Fix 5: Update encrypt_sensitive_text to use the secure key table
CREATE OR REPLACE FUNCTION public.encrypt_sensitive_text(plain_text text, row_id uuid)
RETURNS bytea
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  encryption_key TEXT;
BEGIN
  IF plain_text IS NULL OR plain_text = '' THEN
    RETURN NULL;
  END IF;
  
  -- Get the encryption key from secure table
  SELECT key_value INTO encryption_key
  FROM public.encryption_keys
  WHERE key_name = 'master_encryption_key';
  
  -- Use pgp_sym_encrypt with the key combined with row_id for additional security
  RETURN pgp_sym_encrypt(
    plain_text, 
    encode(digest(row_id::text || encryption_key, 'sha256'), 'hex')
  );
END;
$$;

-- Fix 6: Update decrypt_sensitive_text to use the secure key table with backwards compatibility
CREATE OR REPLACE FUNCTION public.decrypt_sensitive_text(encrypted_data bytea, row_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  encryption_key TEXT;
  decrypted_value TEXT;
BEGIN
  IF encrypted_data IS NULL THEN
    RETURN NULL;
  END IF;
  
  -- Get the encryption key from secure table
  SELECT key_value INTO encryption_key
  FROM public.encryption_keys
  WHERE key_name = 'master_encryption_key';
  
  -- Try decrypting with new key first
  IF encryption_key IS NOT NULL THEN
    BEGIN
      RETURN pgp_sym_decrypt(
        encrypted_data, 
        encode(digest(row_id::text || encryption_key, 'sha256'), 'hex')
      );
    EXCEPTION WHEN OTHERS THEN
      -- Fall through to try legacy key
      NULL;
    END;
  END IF;
  
  -- Fallback: try with legacy hardcoded key for backwards compatibility
  BEGIN
    RETURN pgp_sym_decrypt(
      encrypted_data, 
      encode(digest(row_id::text || 'lovable_secure_key_2024', 'sha256'), 'hex')
    );
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'Decryption failed: unable to decrypt with available keys';
  END;
END;
$$;

-- Fix 7: Re-encrypt existing data with the new secure key
DO $$
DECLARE
  rec RECORD;
  decrypted_value TEXT;
  new_encryption_key TEXT;
BEGIN
  -- Get the new encryption key
  SELECT key_value INTO new_encryption_key
  FROM public.encryption_keys
  WHERE key_name = 'master_encryption_key';
  
  IF new_encryption_key IS NOT NULL THEN
    -- Re-encrypt all existing passwords
    FOR rec IN 
      SELECT id, socio_senha_gov_encrypted 
      FROM company_processes 
      WHERE socio_senha_gov_encrypted IS NOT NULL
    LOOP
      BEGIN
        -- Decrypt with old key
        decrypted_value := pgp_sym_decrypt(
          rec.socio_senha_gov_encrypted, 
          encode(digest(rec.id::text || 'lovable_secure_key_2024', 'sha256'), 'hex')
        );
        
        -- Re-encrypt with new key
        UPDATE company_processes 
        SET socio_senha_gov_encrypted = pgp_sym_encrypt(
          decrypted_value, 
          encode(digest(rec.id::text || new_encryption_key, 'sha256'), 'hex')
        )
        WHERE id = rec.id;
      EXCEPTION WHEN OTHERS THEN
        -- Skip records that fail (may already be encrypted with new key or corrupted)
        NULL;
      END;
    END LOOP;
  END IF;
END;
$$;