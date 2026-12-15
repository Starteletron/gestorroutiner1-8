ALTER TABLE public.products 
ADD COLUMN IF NOT EXISTS protocolo_inicial TEXT,
ADD COLUMN IF NOT EXISTS protocolo_final TEXT;

COMMENT ON COLUMN public.products.protocolo_inicial IS 'Número do protocolo inicial para controle sequencial do produto';
COMMENT ON COLUMN public.products.protocolo_final IS 'Número do protocolo final para controle sequencial do produto';