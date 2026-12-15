ALTER TABLE public.companies 
ADD COLUMN IF NOT EXISTS certificado_digital_valor NUMERIC(10, 2),
ADD COLUMN IF NOT EXISTS certificado_digital_ultima_verificacao TIMESTAMP WITH TIME ZONE;

ALTER TABLE public.company_members 
ADD COLUMN IF NOT EXISTS certificado_digital_valor NUMERIC(10, 2),
ADD COLUMN IF NOT EXISTS certificado_digital_ultima_verificacao TIMESTAMP WITH TIME ZONE;