
CREATE OR REPLACE FUNCTION public.encrypt_sensitive_text(plain_text text, row_id uuid)
 RETURNS bytea
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  encryption_key TEXT;
BEGIN
  IF plain_text IS NULL OR plain_text = '' THEN RETURN NULL; END IF;
  SELECT key_value INTO encryption_key FROM public.encryption_keys WHERE key_name = 'master_encryption_key';
  RETURN extensions.pgp_sym_encrypt(
    plain_text,
    encode(extensions.digest(row_id::text || encryption_key, 'sha256'), 'hex')
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.decrypt_sensitive_text(encrypted_data bytea, row_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  encryption_key TEXT;
BEGIN
  IF encrypted_data IS NULL THEN RETURN NULL; END IF;
  SELECT key_value INTO encryption_key FROM public.encryption_keys WHERE key_name = 'master_encryption_key';
  IF encryption_key IS NOT NULL THEN
    BEGIN
      RETURN extensions.pgp_sym_decrypt(
        encrypted_data,
        encode(extensions.digest(row_id::text || encryption_key, 'sha256'), 'hex')
      );
    EXCEPTION WHEN OTHERS THEN NULL;
    END;
  END IF;
  BEGIN
    RETURN extensions.pgp_sym_decrypt(
      encrypted_data,
      encode(extensions.digest(row_id::text || 'lovable_secure_key_2024', 'sha256'), 'hex')
    );
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'Decryption failed: unable to decrypt with available keys';
  END;
END;
$function$;
