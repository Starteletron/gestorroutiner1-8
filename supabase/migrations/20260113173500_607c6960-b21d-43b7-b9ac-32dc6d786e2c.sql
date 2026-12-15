-- Fix: Encrypt credentials in process_accesses table
-- This migration converts plaintext login/password columns to encrypted storage

-- Step 1: Add encrypted columns
ALTER TABLE public.process_accesses 
ADD COLUMN IF NOT EXISTS login_encrypted BYTEA,
ADD COLUMN IF NOT EXISTS password_encrypted BYTEA;

-- Step 2: Create secure getter function for process access credentials
CREATE OR REPLACE FUNCTION public.get_process_access_credentials(access_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  encrypted_login BYTEA;
  encrypted_password BYTEA;
  result JSONB;
  is_internal BOOLEAN;
BEGIN
  -- Check if user is internal using the parameterless function
  SELECT public.is_internal_user() INTO is_internal;
  IF NOT is_internal THEN
    RAISE EXCEPTION 'Access denied: Only internal users can access this data';
  END IF;
  
  SELECT login_encrypted, password_encrypted INTO encrypted_login, encrypted_password
  FROM process_accesses
  WHERE id = access_id;
  
  result := jsonb_build_object(
    'login', CASE WHEN encrypted_login IS NOT NULL THEN decrypt_sensitive_text(encrypted_login, access_id) ELSE NULL END,
    'password', CASE WHEN encrypted_password IS NOT NULL THEN decrypt_sensitive_text(encrypted_password, access_id) ELSE NULL END
  );
  
  RETURN result;
END;
$$;

-- Step 3: Create secure setter function for process access credentials
CREATE OR REPLACE FUNCTION public.set_process_access_credentials(access_id uuid, new_login text, new_password text)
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
  
  UPDATE process_accesses
  SET 
    login_encrypted = CASE WHEN new_login IS NOT NULL AND new_login != '' THEN encrypt_sensitive_text(new_login, access_id) ELSE NULL END,
    password_encrypted = CASE WHEN new_password IS NOT NULL AND new_password != '' THEN encrypt_sensitive_text(new_password, access_id) ELSE NULL END
  WHERE id = access_id;
END;
$$;

-- Step 4: Create insert helper function for process accesses with encryption
CREATE OR REPLACE FUNCTION public.insert_process_access(
  p_process_id uuid,
  p_access_type text,
  p_login text DEFAULT NULL,
  p_password text DEFAULT NULL,
  p_portal_url text DEFAULT NULL,
  p_notes text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  is_internal BOOLEAN;
  new_id UUID;
BEGIN
  -- Check if user is internal
  SELECT public.is_internal_user() INTO is_internal;
  IF NOT is_internal THEN
    RAISE EXCEPTION 'Access denied: Only internal users can create process accesses';
  END IF;
  
  -- Generate new ID
  new_id := gen_random_uuid();
  
  -- Insert with encrypted credentials
  INSERT INTO process_accesses (
    id,
    process_id,
    access_type,
    portal_url,
    notes,
    login_encrypted,
    password_encrypted
  ) VALUES (
    new_id,
    p_process_id,
    p_access_type,
    p_portal_url,
    p_notes,
    CASE WHEN p_login IS NOT NULL AND p_login != '' THEN encrypt_sensitive_text(p_login, new_id) ELSE NULL END,
    CASE WHEN p_password IS NOT NULL AND p_password != '' THEN encrypt_sensitive_text(p_password, new_id) ELSE NULL END
  );
  
  RETURN new_id;
END;
$$;

-- Step 5: Migrate existing plaintext data to encrypted format
DO $$
DECLARE
  rec RECORD;
BEGIN
  -- Encrypt any existing plaintext credentials
  FOR rec IN SELECT id, login, password FROM process_accesses WHERE login IS NOT NULL OR password IS NOT NULL
  LOOP
    UPDATE process_accesses
    SET 
      login_encrypted = CASE WHEN rec.login IS NOT NULL THEN encrypt_sensitive_text(rec.login, rec.id) ELSE NULL END,
      password_encrypted = CASE WHEN rec.password IS NOT NULL THEN encrypt_sensitive_text(rec.password, rec.id) ELSE NULL END
    WHERE id = rec.id;
  END LOOP;
END $$;

-- Step 6: Drop the plaintext columns (they're now encrypted)
ALTER TABLE public.process_accesses DROP COLUMN IF EXISTS login;
ALTER TABLE public.process_accesses DROP COLUMN IF EXISTS password;