-- Add certificate file support to company members
ALTER TABLE public.company_members 
ADD COLUMN IF NOT EXISTS certificado_digital_arquivo_path TEXT,
ADD COLUMN IF NOT EXISTS certificado_digital_link_externo TEXT,
ADD COLUMN IF NOT EXISTS certificado_digital_tipo_anexo TEXT DEFAULT 'link';
