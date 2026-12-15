-- Create catalog for document types
CREATE TABLE public.document_type_catalog (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  codigo VARCHAR(50) NOT NULL UNIQUE,
  nome VARCHAR(255) NOT NULL,
  orgao VARCHAR(50) NOT NULL CHECK (orgao IN ('federal', 'estadual', 'municipal', 'outro')),
  periodicidade VARCHAR(50) NOT NULL DEFAULT 'eventual' CHECK (periodicidade IN ('mensal', 'trimestral', 'anual', 'eventual')),
  descricao TEXT,
  validade_meses INTEGER,
  departamento VARCHAR(50) NOT NULL DEFAULT 'geral',
  ativo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create catalog for installment types (parcelamento types)
CREATE TABLE public.installment_type_catalog (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  codigo VARCHAR(50) NOT NULL UNIQUE,
  nome VARCHAR(255) NOT NULL,
  orgao VARCHAR(50) NOT NULL CHECK (orgao IN ('federal', 'estadual', 'municipal')),
  tipo_debito VARCHAR(100) NOT NULL,
  descricao TEXT,
  ativo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.document_type_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.installment_type_catalog ENABLE ROW LEVEL SECURITY;

-- RLS policies for document_type_catalog
CREATE POLICY "Internal users can view document types"
ON public.document_type_catalog FOR SELECT
USING (public.is_internal_user(auth.uid()));

CREATE POLICY "Admins can manage document types"
ON public.document_type_catalog FOR ALL
USING (public.is_admin(auth.uid()));

-- RLS policies for installment_type_catalog
CREATE POLICY "Internal users can view installment types"
ON public.installment_type_catalog FOR SELECT
USING (public.is_internal_user(auth.uid()));

CREATE POLICY "Admins can manage installment types"
ON public.installment_type_catalog FOR ALL
USING (public.is_admin(auth.uid()));

-- Add triggers for updated_at
CREATE TRIGGER update_document_type_catalog_updated_at
BEFORE UPDATE ON public.document_type_catalog
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_installment_type_catalog_updated_at
BEFORE UPDATE ON public.installment_type_catalog
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Create indexes
CREATE INDEX idx_document_type_catalog_ativo ON public.document_type_catalog(ativo);
CREATE INDEX idx_document_type_catalog_orgao ON public.document_type_catalog(orgao);
CREATE INDEX idx_installment_type_catalog_ativo ON public.installment_type_catalog(ativo);
CREATE INDEX idx_installment_type_catalog_orgao ON public.installment_type_catalog(orgao);

-- Insert default document types
INSERT INTO public.document_type_catalog (codigo, nome, orgao, periodicidade, departamento, validade_meses) VALUES
('CNPJ_CARD', 'Cartão CNPJ', 'federal', 'eventual', 'geral', NULL),
('CONTRATO_SOCIAL', 'Contrato Social', 'federal', 'eventual', 'geral', NULL),
('CND_FEDERAL', 'CND Federal', 'federal', 'mensal', 'fiscal', 6),
('CND_ESTADUAL', 'CND Estadual', 'estadual', 'mensal', 'fiscal', 6),
('CND_MUNICIPAL', 'CND Municipal', 'municipal', 'mensal', 'fiscal', 6),
('ALVARA', 'Alvará de Funcionamento', 'municipal', 'anual', 'geral', 12),
('LICENCA_AMBIENTAL', 'Licença Ambiental', 'estadual', 'anual', 'geral', 12),
('CERT_REGULARIDADE_FGTS', 'Certidão de Regularidade FGTS', 'federal', 'mensal', 'dp', 1),
('PROCURACAO', 'Procuração', 'federal', 'eventual', 'geral', NULL);

-- Insert default installment types
INSERT INTO public.installment_type_catalog (codigo, nome, orgao, tipo_debito) VALUES
('PGFN_PREV', 'PGFN - Débitos Previdenciários', 'federal', 'previdenciario'),
('PGFN_SIMPLES', 'PGFN - Débitos do Simples Nacional', 'federal', 'simples_nacional'),
('PGFN_OUTROS', 'PGFN - Outros Débitos', 'federal', 'outros'),
('SEFAZ_AI', 'SEFAZ - Auto de Infração', 'estadual', 'auto_infracao'),
('SEFAZ_TVI', 'SEFAZ - TVI', 'estadual', 'tvi'),
('SEFAZ_MULTAS', 'SEFAZ - Multas', 'estadual', 'multas'),
('MUNICIPAL_IPTU', 'Municipal - IPTU', 'municipal', 'iptu'),
('MUNICIPAL_ISS', 'Municipal - ISS', 'municipal', 'iss'),
('MUNICIPAL_TAXAS', 'Municipal - Taxas', 'municipal', 'taxas');