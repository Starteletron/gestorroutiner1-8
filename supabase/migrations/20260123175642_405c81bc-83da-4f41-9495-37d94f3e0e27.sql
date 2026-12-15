-- Add modulos_habilitados column to profiles for user-level module access
ALTER TABLE profiles 
ADD COLUMN IF NOT EXISTS modulos_habilitados TEXT[] DEFAULT ARRAY['gestao_financeira', 'certificados', 'agenda']::TEXT[];