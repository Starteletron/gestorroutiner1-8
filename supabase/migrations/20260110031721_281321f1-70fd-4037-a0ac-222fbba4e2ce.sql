-- Add certificate fields to company_members table (for sócios/partners)
ALTER TABLE public.company_members 
ADD COLUMN IF NOT EXISTS certificado_digital_tipo text,
ADD COLUMN IF NOT EXISTS certificado_digital_vencimento date;