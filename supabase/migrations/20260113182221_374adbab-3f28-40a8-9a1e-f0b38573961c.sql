-- Add separate address columns to tomadores table
ALTER TABLE public.tomadores
ADD COLUMN IF NOT EXISTS endereco_rua TEXT,
ADD COLUMN IF NOT EXISTS endereco_numero TEXT,
ADD COLUMN IF NOT EXISTS endereco_bairro TEXT,
ADD COLUMN IF NOT EXISTS endereco_cidade TEXT,
ADD COLUMN IF NOT EXISTS endereco_uf VARCHAR(2),
ADD COLUMN IF NOT EXISTS endereco_cep VARCHAR(10);

-- Add comment for documentation
COMMENT ON COLUMN public.tomadores.endereco_rua IS 'Logradouro (rua, avenida, etc.)';
COMMENT ON COLUMN public.tomadores.endereco_numero IS 'Número do endereço';
COMMENT ON COLUMN public.tomadores.endereco_bairro IS 'Bairro';
COMMENT ON COLUMN public.tomadores.endereco_cidade IS 'Município/Cidade';
COMMENT ON COLUMN public.tomadores.endereco_uf IS 'UF (estado) - 2 caracteres';
COMMENT ON COLUMN public.tomadores.endereco_cep IS 'CEP - Código postal';