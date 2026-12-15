-- Add language preference column to profiles
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS idioma TEXT NOT NULL DEFAULT 'pt';

-- Add comment for documentation
COMMENT ON COLUMN public.profiles.idioma IS 'User preferred language: pt, en, zh';