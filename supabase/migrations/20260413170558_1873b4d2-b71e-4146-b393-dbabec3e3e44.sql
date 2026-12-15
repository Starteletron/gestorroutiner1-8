
-- Fix admin user: set user_type to internal
UPDATE public.profiles 
SET user_type = 'internal' 
WHERE id = '1d5a0530-e2f3-4b69-a568-c7fa3dd217c5' AND email = 'admin@admin.com';

-- Remove incorrect cliente_admin role
DELETE FROM public.user_roles 
WHERE user_id = '1d5a0530-e2f3-4b69-a568-c7fa3dd217c5' AND role = 'cliente_admin';

-- Add correct socio_admin role
INSERT INTO public.user_roles (user_id, role)
VALUES ('1d5a0530-e2f3-4b69-a568-c7fa3dd217c5', 'socio_admin')
ON CONFLICT (user_id, role) DO NOTHING;
