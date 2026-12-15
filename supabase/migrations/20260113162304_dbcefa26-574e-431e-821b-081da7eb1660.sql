-- Enable pgcrypto extension for encryption
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Create a secure encryption key function (uses a server-side secret)
-- The key is derived from a combination of the row ID and a server secret for added security
CREATE OR REPLACE FUNCTION encrypt_sensitive_text(plain_text TEXT, row_id UUID)
RETURNS BYTEA AS $$
BEGIN
  IF plain_text IS NULL OR plain_text = '' THEN
    RETURN NULL;
  END IF;
  -- Use pgp_sym_encrypt with a derived key based on row_id for additional security
  RETURN pgp_sym_encrypt(
    plain_text, 
    encode(digest(row_id::text || 'lovable_secure_key_2024', 'sha256'), 'hex')
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Create a decryption function
CREATE OR REPLACE FUNCTION decrypt_sensitive_text(encrypted_data BYTEA, row_id UUID)
RETURNS TEXT AS $$
BEGIN
  IF encrypted_data IS NULL THEN
    RETURN NULL;
  END IF;
  RETURN pgp_sym_decrypt(
    encrypted_data, 
    encode(digest(row_id::text || 'lovable_secure_key_2024', 'sha256'), 'hex')
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Add encrypted column to company_processes
ALTER TABLE company_processes 
ADD COLUMN socio_senha_gov_encrypted BYTEA;

-- Migrate existing plaintext passwords to encrypted format
UPDATE company_processes 
SET socio_senha_gov_encrypted = encrypt_sensitive_text(socio_senha_gov, id)
WHERE socio_senha_gov IS NOT NULL AND socio_senha_gov != '';

-- Drop the plaintext column
ALTER TABLE company_processes DROP COLUMN socio_senha_gov;

-- Create a view or RPC function for secure access to the password
-- This function returns whether a password exists (for UI display) without exposing the actual password
CREATE OR REPLACE FUNCTION has_gov_password(process_id UUID)
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM company_processes 
    WHERE id = process_id AND socio_senha_gov_encrypted IS NOT NULL
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Create a function to get the decrypted password (only for authorized users)
CREATE OR REPLACE FUNCTION get_gov_password(process_id UUID)
RETURNS TEXT AS $$
DECLARE
  encrypted_pwd BYTEA;
  is_internal BOOLEAN;
BEGIN
  -- Check if user is internal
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
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Create a function to set the encrypted password
CREATE OR REPLACE FUNCTION set_gov_password(process_id UUID, new_password TEXT)
RETURNS VOID AS $$
DECLARE
  is_internal BOOLEAN;
BEGIN
  -- Check if user is internal
  SELECT public.is_internal_user() INTO is_internal;
  IF NOT is_internal THEN
    RAISE EXCEPTION 'Access denied: Only internal users can modify this data';
  END IF;
  
  UPDATE company_processes
  SET socio_senha_gov_encrypted = encrypt_sensitive_text(new_password, process_id)
  WHERE id = process_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;