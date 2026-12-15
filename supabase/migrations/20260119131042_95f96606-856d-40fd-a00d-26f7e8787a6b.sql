-- Add new document fields for process attachments
ALTER TABLE public.company_processes 
ADD COLUMN IF NOT EXISTS mapa_url TEXT,
ADD COLUMN IF NOT EXISTS dbe_url TEXT,
ADD COLUMN IF NOT EXISTS protocolo_viabilidade TEXT,
ADD COLUMN IF NOT EXISTS protocolo_dbe TEXT,
ADD COLUMN IF NOT EXISTS numero_nire TEXT,
ADD COLUMN IF NOT EXISTS anexos JSONB DEFAULT '[]'::jsonb;

-- Add comments to document the columns
COMMENT ON COLUMN public.company_processes.mapa_url IS 'URL do MAP (Memorial de Alteração de Pessoas)';
COMMENT ON COLUMN public.company_processes.dbe_url IS 'URL do DBE (Documento Básico de Entrada)';
COMMENT ON COLUMN public.company_processes.protocolo_viabilidade IS 'Número do protocolo de viabilidade';
COMMENT ON COLUMN public.company_processes.protocolo_dbe IS 'Número do protocolo DBE';
COMMENT ON COLUMN public.company_processes.numero_nire IS 'Número NIRE da Junta Comercial';
COMMENT ON COLUMN public.company_processes.anexos IS 'Array de anexos adicionais com nome e URL';