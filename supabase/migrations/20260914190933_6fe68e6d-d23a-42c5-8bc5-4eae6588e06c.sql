ALTER TABLE public.company_members
  ADD COLUMN IF NOT EXISTS login_2fa_required boolean NOT NULL DEFAULT true;

COMMENT ON COLUMN public.company_members.login_2fa_required IS
  'Define se este acesso empresarial exige código de verificação após a senha.';