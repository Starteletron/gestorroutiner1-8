ALTER TABLE public.companies ADD COLUMN IF NOT EXISTS cliente_desde DATE;
ALTER TABLE public.companies ADD COLUMN IF NOT EXISTS whatsapp_cobranca_template TEXT;

-- Update RLS or permissions if necessary (usually not for simple columns)
GRANT SELECT, UPDATE ON public.companies TO authenticated;
