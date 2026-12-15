
ALTER TABLE public.company_store_config 
ADD COLUMN IF NOT EXISTS sobre_nos_equipe jsonb DEFAULT '[]'::jsonb,
ADD COLUMN IF NOT EXISTS sobre_nos_ceos jsonb DEFAULT '[]'::jsonb,
ADD COLUMN IF NOT EXISTS sobre_nos_localizacao jsonb DEFAULT '{}'::jsonb;

COMMENT ON COLUMN public.company_store_config.sobre_nos_equipe IS 'Array of team members: [{nome, cargo, foto_url}]';
COMMENT ON COLUMN public.company_store_config.sobre_nos_ceos IS 'Array of CEOs: [{nome, cargo, foto_url, descricao}]';
COMMENT ON COLUMN public.company_store_config.sobre_nos_localizacao IS 'Location info: {endereco, cidade, uf, cep, mapa_url, foto_url}';
