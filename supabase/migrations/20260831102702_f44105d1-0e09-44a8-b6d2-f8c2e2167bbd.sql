CREATE TABLE public.login_verification_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  code_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT ALL ON public.login_verification_codes TO service_role;

ALTER TABLE public.login_verification_codes ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_login_verification_codes_email_created
  ON public.login_verification_codes (email, created_at DESC);