-- 1) Atualizar ordem das etapas existentes para abrir espaço para "Obrigações"
UPDATE public.fiscal_workflow_stages SET ordem = 3 WHERE codigo = 'PARCELAMENTOS';
UPDATE public.fiscal_workflow_stages SET ordem = 4 WHERE codigo = 'CERTIDOES';
UPDATE public.fiscal_workflow_stages SET ordem = 5 WHERE codigo = 'ENVIO_CLIENTE';
UPDATE public.fiscal_workflow_stages SET ordem = 6 WHERE codigo = 'CONFIRMACAO_PAGAMENTO';

-- 2) Inserir nova etapa "Obrigações" na posição 2
INSERT INTO public.fiscal_workflow_stages (codigo, nome, descricao, ordem, icone, ativo)
VALUES ('OBRIGACOES', 'Obrigações', 'Obrigações fiscais conforme cadastro da empresa', 2, 'FileText', true);

-- 3) Criar tabela para configuração personalizada de etapas por empresa
CREATE TABLE public.company_workflow_config (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  stage_id UUID NOT NULL REFERENCES public.fiscal_workflow_stages(id) ON DELETE CASCADE,
  substage_id UUID REFERENCES public.fiscal_workflow_substages(id) ON DELETE CASCADE,
  habilitado BOOLEAN DEFAULT true,
  ordem_custom INTEGER,
  observacao TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(company_id, stage_id, substage_id)
);

-- 4) Enable RLS
ALTER TABLE public.company_workflow_config ENABLE ROW LEVEL SECURITY;

-- 5) RLS Policies
CREATE POLICY "Internal users can view company workflow config"
  ON public.company_workflow_config FOR SELECT
  USING (public.is_internal_user(auth.uid()));

CREATE POLICY "Internal users can manage company workflow config"
  ON public.company_workflow_config FOR ALL
  USING (public.is_internal_user(auth.uid()));

-- 6) Trigger for updated_at
CREATE TRIGGER update_company_workflow_config_updated_at
  BEFORE UPDATE ON public.company_workflow_config
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- 7) Adicionar subetapas dinâmicas para obrigações - elas serão geradas com base no company_obligations
-- Primeiro, inserir algumas subetapas padrão para a etapa de Obrigações
INSERT INTO public.fiscal_workflow_substages (stage_id, codigo, nome, descricao, ordem, ativo)
SELECT 
  (SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'OBRIGACOES'),
  'OBR_DINAMICA',
  'Obrigações Dinâmicas',
  'Subetapas geradas automaticamente conforme cadastro',
  1,
  true
WHERE EXISTS (SELECT 1 FROM public.fiscal_workflow_stages WHERE codigo = 'OBRIGACOES');