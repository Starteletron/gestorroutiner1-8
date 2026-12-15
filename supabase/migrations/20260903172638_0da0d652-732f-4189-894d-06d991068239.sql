ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS login_2fa_copy_admin boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS login_2fa_admin_email text;