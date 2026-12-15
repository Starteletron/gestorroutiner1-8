-- Criar tabela de etapas principais do fluxo fiscal
CREATE TABLE public.fiscal_workflow_stages (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  codigo TEXT NOT NULL UNIQUE,
  nome TEXT NOT NULL,
  descricao TEXT,
  ordem INTEGER NOT NULL,
  icone TEXT,
  ativo BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Criar tabela de subetapas do fluxo fiscal
CREATE TABLE public.fiscal_workflow_substages (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  stage_id UUID NOT NULL REFERENCES public.fiscal_workflow_stages(id) ON DELETE CASCADE,
  codigo TEXT NOT NULL,
  nome TEXT NOT NULL,
  descricao TEXT,
  ordem INTEGER NOT NULL,
  ativo BOOLEAN DEFAULT true,
  -- Condições para exibição baseada no cadastro da empresa
  requer_inscricao_estadual BOOLEAN DEFAULT false,
  requer_inscricao_municipal BOOLEAN DEFAULT false,
  requer_parcelamento_ativo BOOLEAN DEFAULT false,
  tipo_atividade_requerido TEXT[], -- ['comercio', 'servico', 'mista']
  regime_tributario_requerido TEXT[], -- ['simples', 'presumido', 'real']
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(stage_id, codigo)
);

-- Criar tabela de execuções das subetapas
CREATE TABLE public.fiscal_workflow_executions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  competence_id UUID NOT NULL REFERENCES public.competences(id) ON DELETE CASCADE,
  substage_id UUID NOT NULL REFERENCES public.fiscal_workflow_substages(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pendente',
  concluido_em TIMESTAMP WITH TIME ZONE,
  concluido_por UUID REFERENCES public.profiles(id),
  observacao TEXT,
  arquivo_url TEXT,
  arquivo_nome TEXT,
  responsavel_id UUID REFERENCES public.profiles(id),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(company_id, competence_id, substage_id)
);

-- Adicionar campo para indicar se empresa possui parcelamentos ativos
ALTER TABLE public.companies ADD COLUMN IF NOT EXISTS possui_parcelamento_ativo BOOLEAN DEFAULT false;

-- Habilitar RLS
ALTER TABLE public.fiscal_workflow_stages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fiscal_workflow_substages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fiscal_workflow_executions ENABLE ROW LEVEL SECURITY;

-- Policies para fiscal_workflow_stages (leitura para usuários internos)
CREATE POLICY "Stages visíveis para usuários internos"
ON public.fiscal_workflow_stages FOR SELECT
USING (public.is_internal_user(auth.uid()));

CREATE POLICY "Admins podem gerenciar stages"
ON public.fiscal_workflow_stages FOR ALL
USING (public.is_admin(auth.uid()));

-- Policies para fiscal_workflow_substages
CREATE POLICY "Substages visíveis para usuários internos"
ON public.fiscal_workflow_substages FOR SELECT
USING (public.is_internal_user(auth.uid()));

CREATE POLICY "Admins podem gerenciar substages"
ON public.fiscal_workflow_substages FOR ALL
USING (public.is_admin(auth.uid()));

-- Policies para fiscal_workflow_executions
CREATE POLICY "Execuções visíveis para usuários internos"
ON public.fiscal_workflow_executions FOR SELECT
USING (public.is_internal_user(auth.uid()));

CREATE POLICY "Usuários internos podem gerenciar execuções"
ON public.fiscal_workflow_executions FOR ALL
USING (public.is_internal_user(auth.uid()));

-- Triggers para updated_at
CREATE TRIGGER update_fiscal_workflow_stages_updated_at
  BEFORE UPDATE ON public.fiscal_workflow_stages
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_fiscal_workflow_substages_updated_at
  BEFORE UPDATE ON public.fiscal_workflow_substages
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_fiscal_workflow_executions_updated_at
  BEFORE UPDATE ON public.fiscal_workflow_executions
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Inserir as etapas principais
INSERT INTO public.fiscal_workflow_stages (codigo, nome, descricao, ordem, icone) VALUES
('APURACAO', 'Apuração', 'Coleta de documentos e apuração fiscal', 1, 'Calculator'),
('PARCELAMENTOS', 'Parcelamentos', 'Gestão de parcelamentos ativos', 2, 'CreditCard'),
('CERTIDOES', 'Certidões', 'Emissão e controle de certidões', 3, 'FileCheck'),
('ENVIO_CLIENTE', 'Envio ao Cliente', 'Envio de documentos fiscais ao cliente', 4, 'Send'),
('CONFIRMACAO_PAGAMENTO', 'Confirmação de Pagamento', 'Confirmação de pagamento e fechamento', 5, 'CheckCircle');

-- Inserir subetapas da APURAÇÃO
INSERT INTO public.fiscal_workflow_substages (stage_id, codigo, nome, descricao, ordem, tipo_atividade_requerido, regime_tributario_requerido, requer_inscricao_estadual, requer_inscricao_municipal) VALUES
-- Cobrança de Extrato
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'APURACAO'), 'COBRAR_EXTRATO', 'Solicitar extrato bancário', 'Solicitar extrato bancário do mês ao cliente', 1, NULL, NULL, false, false),
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'APURACAO'), 'SALVAR_EXTRATO', 'Salvar extrato na pasta', 'Salvar o extrato na pasta da competência', 2, NULL, NULL, false, false),
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'APURACAO'), 'CONFERIR_EXTRATO', 'Conferir extrato', 'Conferir se o extrato recebido corresponde ao mês correto', 3, NULL, NULL, false, false),
-- Movimentação
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'APURACAO'), 'VERIFICAR_NFE', 'Verificar NF-e emitida', 'Verificar se existe NF-e emitida', 4, ARRAY['comercio', 'mista'], NULL, true, false),
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'APURACAO'), 'VERIFICAR_COMPRAS_ESTADO', 'Verificar compras dentro do estado', 'Verificar se houve compra dentro do estado', 5, ARRAY['comercio', 'mista'], NULL, true, false),
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'APURACAO'), 'VERIFICAR_NFCE', 'Verificar NFC-e', 'Verificar se existe NFC-e', 6, ARRAY['comercio', 'mista'], NULL, true, false),
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'APURACAO'), 'SALVAR_RELATORIO_COMPRAS', 'Salvar relatório de compras', 'Salvar relatório de compras do estado', 7, ARRAY['comercio', 'mista'], NULL, true, false),
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'APURACAO'), 'VERIFICAR_NFSE', 'Verificar NFS-e', 'Verificar se existe NFS-e', 8, ARRAY['servico', 'mista'], NULL, false, true),
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'APURACAO'), 'GERAR_RELATORIO_SERVICOS', 'Gerar relatório de serviços', 'Gerar relatório de serviços prestados na prefeitura', 9, ARRAY['servico', 'mista'], NULL, false, true),
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'APURACAO'), 'SOLICITAR_RELATORIO_VENDAS', 'Solicitar relatório de vendas', 'Solicitar relatório de vendas ao cliente', 10, ARRAY['comercio', 'mista'], NULL, false, false),
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'APURACAO'), 'SALVAR_ARQUIVOS_COMPETENCIA', 'Salvar arquivos na pasta', 'Salvar todos os arquivos na pasta da competência', 11, NULL, NULL, false, false),
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'APURACAO'), 'INFORMAR_OBRIGATORIEDADE_NOTA', 'Informar obrigatoriedade de NF', 'Informar ao cliente que a emissão de nota é obrigatória', 12, NULL, NULL, false, false),
-- Apuração Simples Nacional
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'APURACAO'), 'SEPARAR_RECEITAS', 'Separar receitas', 'Separar receitas de serviço e comércio', 13, NULL, ARRAY['simples'], false, false),
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'APURACAO'), 'GERAR_PGDAS', 'Gerar Declaração PGDAS-D', 'Gerar Declaração PGDAS-D', 14, NULL, ARRAY['simples'], false, false),
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'APURACAO'), 'GERAR_GUIA_DAS', 'Gerar guia DAS', 'Gerar guia DAS', 15, NULL, ARRAY['simples'], false, false),
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'APURACAO'), 'SALVAR_DAS_DRIVE', 'Salvar declaração e guia no Drive', 'Salvar declaração e guia no Drive', 16, NULL, ARRAY['simples'], false, false),
-- Obrigações Estaduais
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'APURACAO'), 'ENVIAR_OBRIGACAO_ESTADUAL', 'Enviar DIEF/EFD/GIA', 'Enviar DIEF / EFD / GIA conforme o estado', 17, NULL, NULL, true, false),
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'APURACAO'), 'SALVAR_RECIBO_ENVIO', 'Salvar recibo de envio', 'Salvar recibo de envio', 18, NULL, NULL, true, false),
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'APURACAO'), 'SALVAR_RECIBO_PROCESSAMENTO', 'Salvar recibo de processamento', 'Salvar recibo de processamento', 19, NULL, NULL, true, false);

-- Inserir subetapas de PARCELAMENTOS
INSERT INTO public.fiscal_workflow_substages (stage_id, codigo, nome, descricao, ordem, requer_parcelamento_ativo) VALUES
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'PARCELAMENTOS'), 'LISTAR_PARCELAMENTOS', 'Listar parcelamentos ativos', 'Listar parcelamentos ativos cadastrados', 1, true),
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'PARCELAMENTOS'), 'VERIFICAR_VENCIMENTOS', 'Exibir vencimentos', 'Exibir vencimentos dos parcelamentos', 2, true),
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'PARCELAMENTOS'), 'ANEXAR_COMPROVANTES_PARC', 'Anexar comprovantes', 'Anexar comprovantes de pagamento', 3, true),
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'PARCELAMENTOS'), 'ALERTAR_VENCIMENTOS', 'Alertar vencimentos próximos', 'Alertar vencimentos próximos', 4, true);

-- Inserir subetapas de CERTIDÕES
INSERT INTO public.fiscal_workflow_substages (stage_id, codigo, nome, descricao, ordem, requer_inscricao_estadual, requer_inscricao_municipal) VALUES
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'CERTIDOES'), 'EMITIR_CND_FEDERAL', 'Emitir CND Federal', 'Emitir CND Federal', 1, false, false),
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'CERTIDOES'), 'EMITIR_CND_ESTADUAL', 'Emitir CND Estadual', 'Emitir CND Estadual', 2, true, false),
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'CERTIDOES'), 'EMITIR_CND_MUNICIPAL', 'Emitir CND Municipal', 'Emitir CND Municipal', 3, false, true),
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'CERTIDOES'), 'SALVAR_CERTIDOES_DRIVE', 'Salvar certidões no Drive', 'Salvar certidões no Drive', 4, false, false);

-- Inserir subetapas de ENVIO AO CLIENTE
INSERT INTO public.fiscal_workflow_substages (stage_id, codigo, nome, descricao, ordem, regime_tributario_requerido) VALUES
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'ENVIO_CLIENTE'), 'ANEXAR_PGDAS', 'Anexar declaração PGDAS-D', 'Anexar declaração PGDAS-D', 1, ARRAY['simples']),
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'ENVIO_CLIENTE'), 'ANEXAR_GUIA_DAS', 'Anexar guia DAS', 'Anexar guia DAS', 2, ARRAY['simples']);

INSERT INTO public.fiscal_workflow_substages (stage_id, codigo, nome, descricao, ordem) VALUES
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'ENVIO_CLIENTE'), 'ANEXAR_RELATORIOS', 'Anexar relatórios fiscais', 'Anexar relatórios fiscais', 3),
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'ENVIO_CLIENTE'), 'ENVIAR_EMAIL_CLIENTE', 'Enviar por e-mail ao cliente', 'Enviar por e-mail ao cliente', 4),
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'ENVIO_CLIENTE'), 'REGISTRAR_DATA_ENVIO', 'Registrar data de envio', 'Registrar data de envio', 5);

-- Inserir subetapas de CONFIRMAÇÃO DE PAGAMENTO
INSERT INTO public.fiscal_workflow_substages (stage_id, codigo, nome, descricao, ordem) VALUES
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'CONFIRMACAO_PAGAMENTO'), 'SOLICITAR_COMPROVANTE', 'Solicitar comprovante de pagamento', 'Solicitar comprovante de pagamento', 1),
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'CONFIRMACAO_PAGAMENTO'), 'SALVAR_COMPROVANTE_DRIVE', 'Salvar comprovante no Drive', 'Salvar comprovante no Drive', 2),
((SELECT id FROM public.fiscal_workflow_stages WHERE codigo = 'CONFIRMACAO_PAGAMENTO'), 'MARCAR_COMPETENCIA_CONCLUIDA', 'Marcar competência como Concluída', 'Marcar competência como Concluída', 3);