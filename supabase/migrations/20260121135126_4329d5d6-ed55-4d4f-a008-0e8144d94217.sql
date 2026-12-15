-- Add tipo_pendencia column to fiscal_pendencies table
-- Values: 'fiscal' (default) or 'financeira'
ALTER TABLE public.fiscal_pendencies 
ADD COLUMN IF NOT EXISTS tipo_pendencia TEXT NOT NULL DEFAULT 'fiscal' 
CHECK (tipo_pendencia IN ('fiscal', 'financeira'));

-- Add index for filtering by type
CREATE INDEX IF NOT EXISTS idx_fiscal_pendencies_tipo ON public.fiscal_pendencies(tipo_pendencia);

-- Comment
COMMENT ON COLUMN public.fiscal_pendencies.tipo_pendencia IS 'Tipo da pendência: fiscal (tributos) ou financeira (cartão, parcelas, etc.)';