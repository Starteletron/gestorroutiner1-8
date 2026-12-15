-- Tabela para pendências do DP
CREATE TABLE public.dp_pendencies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL,
  competencia TEXT NOT NULL,
  descricao TEXT NOT NULL,
  valor NUMERIC NOT NULL DEFAULT 0,
  situacao TEXT NOT NULL DEFAULT 'em_aberto',
  data_vencimento DATE,
  pode_parcelar BOOLEAN DEFAULT true,
  link TEXT,
  observacao TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  created_by UUID REFERENCES auth.users(id)
);

-- Habilitar RLS
ALTER TABLE public.dp_pendencies ENABLE ROW LEVEL SECURITY;

-- Políticas RLS
CREATE POLICY "Admins podem gerenciar pendências DP"
ON public.dp_pendencies
FOR ALL
USING (public.is_admin(auth.uid()));

CREATE POLICY "Responsáveis DP podem ver pendências de suas empresas"
ON public.dp_pendencies
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.company_responsibles cr
    JOIN public.user_departments ud ON ud.user_id = cr.user_id
    WHERE cr.company_id = dp_pendencies.company_id
    AND cr.user_id = auth.uid()
    AND ud.departamento = 'dp'
  )
);

-- Índices
CREATE INDEX idx_dp_pendencies_company ON public.dp_pendencies(company_id);
CREATE INDEX idx_dp_pendencies_tipo ON public.dp_pendencies(tipo);
CREATE INDEX idx_dp_pendencies_situacao ON public.dp_pendencies(situacao);

-- Trigger para updated_at
CREATE TRIGGER update_dp_pendencies_updated_at
BEFORE UPDATE ON public.dp_pendencies
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();