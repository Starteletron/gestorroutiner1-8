CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_type public.user_type;
  v_tenant_id uuid;
BEGIN
  v_user_type := COALESCE((NEW.raw_user_meta_data ->> 'user_type')::public.user_type, 'external');

  BEGIN
    v_tenant_id := NULLIF(NEW.raw_user_meta_data ->> 'tenant_id', '')::uuid;
  EXCEPTION WHEN others THEN
    v_tenant_id := NULL;
  END;

  IF v_tenant_id IS NULL AND v_user_type = 'internal' THEN
    SELECT t.id INTO v_tenant_id
    FROM public.tenants t
    ORDER BY t.created_at
    LIMIT 1;
  END IF;

  INSERT INTO public.profiles (id, email, full_name, user_type, tenant_id)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', NEW.email),
    v_user_type,
    v_tenant_id
  );
  RETURN NEW;
END;
$$;