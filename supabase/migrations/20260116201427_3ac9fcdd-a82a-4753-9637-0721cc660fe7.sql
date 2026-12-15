-- Fix: Restrict process_accesses to only 'processual' department users and admins
-- This addresses the privilege escalation vulnerability where all internal users could access portal credentials

-- Step 1: Create a helper function to check if user can access process credentials
CREATE OR REPLACE FUNCTION public.can_access_process_credentials(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT 
    public.is_admin(_user_id) 
    OR (
      public.is_internal_user(_user_id) 
      AND public.user_has_department(_user_id, 'processual'::department_type)
    )
$$;

-- Step 2: Drop the existing overly permissive RLS policy
DROP POLICY IF EXISTS "Process accesses are manageable by internal users" ON public.process_accesses;

-- Step 3: Create new restricted RLS policy for SELECT
CREATE POLICY "Process accesses viewable by processual dept and admins"
ON public.process_accesses
FOR SELECT
TO authenticated
USING (public.can_access_process_credentials(auth.uid()));

-- Step 4: Create new restricted RLS policy for INSERT
CREATE POLICY "Process accesses insertable by processual dept and admins"
ON public.process_accesses
FOR INSERT
TO authenticated
WITH CHECK (public.can_access_process_credentials(auth.uid()));

-- Step 5: Create new restricted RLS policy for UPDATE
CREATE POLICY "Process accesses updatable by processual dept and admins"
ON public.process_accesses
FOR UPDATE
TO authenticated
USING (public.can_access_process_credentials(auth.uid()))
WITH CHECK (public.can_access_process_credentials(auth.uid()));

-- Step 6: Create new restricted RLS policy for DELETE
CREATE POLICY "Process accesses deletable by processual dept and admins"
ON public.process_accesses
FOR DELETE
TO authenticated
USING (public.can_access_process_credentials(auth.uid()));

-- Step 7: Update get_process_access_credentials function to check department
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
BEGIN
  -- Check if user is admin OR internal user with processual department
  IF NOT public.can_access_process_credentials(auth.uid()) THEN
    RAISE EXCEPTION 'Access denied: Only processual department users and admins can access this data';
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

-- Step 8: Update set_process_access_credentials function to check department
CREATE OR REPLACE FUNCTION public.set_process_access_credentials(access_id uuid, new_login text, new_password text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Check if user is admin OR internal user with processual department
  IF NOT public.can_access_process_credentials(auth.uid()) THEN
    RAISE EXCEPTION 'Access denied: Only processual department users and admins can modify this data';
  END IF;
  
  UPDATE process_accesses
  SET 
    login_encrypted = CASE WHEN new_login IS NOT NULL AND new_login != '' THEN encrypt_sensitive_text(new_login, access_id) ELSE NULL END,
    password_encrypted = CASE WHEN new_password IS NOT NULL AND new_password != '' THEN encrypt_sensitive_text(new_password, access_id) ELSE NULL END
  WHERE id = access_id;
END;
$$;

-- Step 9: Update insert_process_access function to check department
CREATE OR REPLACE FUNCTION public.insert_process_access(p_process_id uuid, p_access_type text, p_login text DEFAULT NULL::text, p_password text DEFAULT NULL::text, p_portal_url text DEFAULT NULL::text, p_notes text DEFAULT NULL::text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  new_id UUID;
BEGIN
  -- Check if user is admin OR internal user with processual department
  IF NOT public.can_access_process_credentials(auth.uid()) THEN
    RAISE EXCEPTION 'Access denied: Only processual department users and admins can create process accesses';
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