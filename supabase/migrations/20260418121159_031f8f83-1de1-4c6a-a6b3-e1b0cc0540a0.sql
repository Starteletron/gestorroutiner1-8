INSERT INTO public.user_roles (user_id, role) VALUES
  ('1d5a0530-e2f3-4b69-a568-c7fa3dd217c5', 'socio_admin'),
  ('1d5a0530-e2f3-4b69-a568-c7fa3dd217c5', 'super_admin')
ON CONFLICT (user_id, role) DO NOTHING;