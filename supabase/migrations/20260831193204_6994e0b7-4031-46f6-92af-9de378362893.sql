-- =========================
-- 1) MODELOS DO ESCRITÓRIO
-- =========================
CREATE TABLE public.chart_account_templates (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  nome TEXT NOT NULL,
  descricao TEXT,
  is_default BOOLEAN NOT NULL DEFAULT false,
  ativo BOOLEAN NOT NULL DEFAULT true,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.chart_account_template_items (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  template_id UUID NOT NULL REFERENCES public.chart_account_templates(id) ON DELETE CASCADE,
  codigo TEXT NOT NULL,
  descricao TEXT NOT NULL,
  codigo_pai TEXT,
  nivel INTEGER NOT NULL DEFAULT 1,
  grupo TEXT NOT NULL,
  subgrupo TEXT,
  tipo TEXT NOT NULL DEFAULT 'sintetica',
  natureza TEXT NOT NULL DEFAULT 'devedora',
  aceita_imobilizado BOOLEAN NOT NULL DEFAULT false,
  ordem INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (template_id, codigo)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.chart_account_templates TO authenticated;
GRANT ALL ON public.chart_account_templates TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.chart_account_template_items TO authenticated;
GRANT ALL ON public.chart_account_template_items TO service_role;

ALTER TABLE public.chart_account_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chart_account_template_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Usuarios autenticados leem modelos"
  ON public.chart_account_templates FOR SELECT TO authenticated USING (true);
CREATE POLICY "Internos gerenciam modelos"
  ON public.chart_account_templates FOR ALL TO authenticated
  USING (public.is_internal_user()) WITH CHECK (public.is_internal_user());

CREATE POLICY "Usuarios autenticados leem itens de modelos"
  ON public.chart_account_template_items FOR SELECT TO authenticated USING (true);
CREATE POLICY "Internos gerenciam itens de modelos"
  ON public.chart_account_template_items FOR ALL TO authenticated
  USING (public.is_internal_user()) WITH CHECK (public.is_internal_user());

-- =========================
-- 2) PLANO DE CONTAS DA EMPRESA
-- =========================
CREATE TABLE public.chart_accounts (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  codigo TEXT NOT NULL,
  descricao TEXT NOT NULL,
  conta_pai_id UUID REFERENCES public.chart_accounts(id) ON DELETE SET NULL,
  nivel INTEGER NOT NULL DEFAULT 1,
  grupo TEXT NOT NULL,
  subgrupo TEXT,
  tipo TEXT NOT NULL DEFAULT 'analitica',
  natureza TEXT NOT NULL DEFAULT 'devedora',
  aceita_imobilizado BOOLEAN NOT NULL DEFAULT false,
  ativo BOOLEAN NOT NULL DEFAULT true,
  observacoes TEXT,
  created_by UUID,
  updated_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, codigo)
);

CREATE INDEX idx_chart_accounts_company ON public.chart_accounts(company_id);
CREATE INDEX idx_chart_accounts_pai ON public.chart_accounts(conta_pai_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.chart_accounts TO authenticated;
GRANT ALL ON public.chart_accounts TO service_role;
ALTER TABLE public.chart_accounts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Ver plano de contas da empresa"
  ON public.chart_accounts FOR SELECT TO authenticated
  USING (public.is_internal_user() OR public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Gerenciar plano de contas da empresa"
  ON public.chart_accounts FOR ALL TO authenticated
  USING (public.is_internal_user() OR public.is_client_admin_of_company(auth.uid(), company_id))
  WITH CHECK (public.is_internal_user() OR public.is_client_admin_of_company(auth.uid(), company_id));

-- =========================
-- 3) CONFIGURAÇÃO CONTÁBIL DA EMPRESA
-- =========================
CREATE TABLE public.company_chart_settings (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL UNIQUE REFERENCES public.companies(id) ON DELETE CASCADE,
  imobilizado_account_id UUID REFERENCES public.chart_accounts(id) ON DELETE SET NULL,
  depreciacao_account_id UUID REFERENCES public.chart_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.company_chart_settings TO authenticated;
GRANT ALL ON public.company_chart_settings TO service_role;
ALTER TABLE public.company_chart_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Ver config contabil da empresa"
  ON public.company_chart_settings FOR SELECT TO authenticated
  USING (public.is_internal_user() OR public.can_access_company(auth.uid(), company_id));
CREATE POLICY "Gerenciar config contabil da empresa"
  ON public.company_chart_settings FOR ALL TO authenticated
  USING (public.is_internal_user() OR public.is_client_admin_of_company(auth.uid(), company_id))
  WITH CHECK (public.is_internal_user() OR public.is_client_admin_of_company(auth.uid(), company_id));

-- =========================
-- 4) VÍNCULOS
-- =========================
ALTER TABLE public.financial_categories
  ADD COLUMN chart_account_id UUID REFERENCES public.chart_accounts(id) ON DELETE SET NULL;
ALTER TABLE public.company_bank_accounts
  ADD COLUMN chart_account_id UUID REFERENCES public.chart_accounts(id) ON DELETE SET NULL;
ALTER TABLE public.cost_centers
  ADD COLUMN chart_account_id UUID REFERENCES public.chart_accounts(id) ON DELETE SET NULL;
ALTER TABLE public.fixed_assets
  ADD COLUMN chart_account_id UUID REFERENCES public.chart_accounts(id) ON DELETE SET NULL,
  ADD COLUMN chart_account_depreciacao_id UUID REFERENCES public.chart_accounts(id) ON DELETE SET NULL;

-- =========================
-- 5) TRIGGERS updated_at
-- =========================
CREATE TRIGGER trg_chart_account_templates_updated
  BEFORE UPDATE ON public.chart_account_templates
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER trg_chart_account_template_items_updated
  BEFORE UPDATE ON public.chart_account_template_items
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER trg_chart_accounts_updated
  BEFORE UPDATE ON public.chart_accounts
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER trg_company_chart_settings_updated
  BEFORE UPDATE ON public.company_chart_settings
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- =========================
-- 6) SEED DO MODELO PADRÃO
-- =========================
INSERT INTO public.chart_account_templates (id, nome, descricao, is_default)
VALUES ('11111111-1111-4111-8111-111111111111', 'Plano de Contas Padrão (Brasil)',
        'Modelo padrão com Ativo, Passivo, Patrimônio Líquido, Receitas, Custos e Despesas.', true);

INSERT INTO public.chart_account_template_items
  (template_id, codigo, descricao, codigo_pai, nivel, grupo, subgrupo, tipo, natureza, aceita_imobilizado, ordem)
VALUES
 ('11111111-1111-4111-8111-111111111111','1','ATIVO',NULL,1,'ativo',NULL,'sintetica','devedora',false,1),
 ('11111111-1111-4111-8111-111111111111','1.1','ATIVO CIRCULANTE','1',2,'ativo','circulante','sintetica','devedora',false,2),
 ('11111111-1111-4111-8111-111111111111','1.1.01','Disponibilidades','1.1',3,'ativo','circulante','sintetica','devedora',false,3),
 ('11111111-1111-4111-8111-111111111111','1.1.01.001','Caixa','1.1.01',4,'ativo','circulante','analitica','devedora',false,4),
 ('11111111-1111-4111-8111-111111111111','1.1.01.002','Bancos Conta Movimento','1.1.01',4,'ativo','circulante','analitica','devedora',false,5),
 ('11111111-1111-4111-8111-111111111111','1.1.01.003','Aplicações Financeiras','1.1.01',4,'ativo','circulante','analitica','devedora',false,6),
 ('11111111-1111-4111-8111-111111111111','1.1.02','Créditos','1.1',3,'ativo','circulante','sintetica','devedora',false,7),
 ('11111111-1111-4111-8111-111111111111','1.1.02.001','Clientes','1.1.02',4,'ativo','circulante','analitica','devedora',false,8),
 ('11111111-1111-4111-8111-111111111111','1.1.02.002','Adiantamentos a Fornecedores','1.1.02',4,'ativo','circulante','analitica','devedora',false,9),
 ('11111111-1111-4111-8111-111111111111','1.1.02.003','Impostos a Recuperar','1.1.02',4,'ativo','circulante','analitica','devedora',false,10),
 ('11111111-1111-4111-8111-111111111111','1.1.03','Estoques','1.1',3,'ativo','circulante','sintetica','devedora',false,11),
 ('11111111-1111-4111-8111-111111111111','1.1.03.001','Mercadorias para Revenda','1.1.03',4,'ativo','circulante','analitica','devedora',false,12),
 ('11111111-1111-4111-8111-111111111111','1.2','ATIVO NÃO CIRCULANTE','1',2,'ativo','nao_circulante','sintetica','devedora',false,13),
 ('11111111-1111-4111-8111-111111111111','1.2.03','Imobilizado','1.2',3,'ativo','imobilizado','sintetica','devedora',false,14),
 ('11111111-1111-4111-8111-111111111111','1.2.03.001','Máquinas e Equipamentos','1.2.03',4,'ativo','imobilizado','analitica','devedora',true,15),
 ('11111111-1111-4111-8111-111111111111','1.2.03.002','Móveis e Utensílios','1.2.03',4,'ativo','imobilizado','analitica','devedora',true,16),
 ('11111111-1111-4111-8111-111111111111','1.2.03.003','Computadores e Periféricos','1.2.03',4,'ativo','imobilizado','analitica','devedora',true,17),
 ('11111111-1111-4111-8111-111111111111','1.2.03.004','Veículos','1.2.03',4,'ativo','imobilizado','analitica','devedora',true,18),
 ('11111111-1111-4111-8111-111111111111','1.2.03.005','Edificações','1.2.03',4,'ativo','imobilizado','analitica','devedora',true,19),
 ('11111111-1111-4111-8111-111111111111','1.2.03.006','Instalações','1.2.03',4,'ativo','imobilizado','analitica','devedora',true,20),
 ('11111111-1111-4111-8111-111111111111','1.2.03.900','(-) Depreciação Acumulada','1.2.03',4,'ativo','imobilizado','analitica','credora',false,21),
 ('11111111-1111-4111-8111-111111111111','1.2.04','Intangível','1.2',3,'ativo','intangivel','sintetica','devedora',false,22),
 ('11111111-1111-4111-8111-111111111111','1.2.04.001','Softwares e Licenças','1.2.04',4,'ativo','intangivel','analitica','devedora',true,23),
 ('11111111-1111-4111-8111-111111111111','2','PASSIVO',NULL,1,'passivo',NULL,'sintetica','credora',false,24),
 ('11111111-1111-4111-8111-111111111111','2.1','PASSIVO CIRCULANTE','2',2,'passivo','circulante','sintetica','credora',false,25),
 ('11111111-1111-4111-8111-111111111111','2.1.01','Fornecedores','2.1',3,'passivo','circulante','sintetica','credora',false,26),
 ('11111111-1111-4111-8111-111111111111','2.1.01.001','Fornecedores Nacionais','2.1.01',4,'passivo','circulante','analitica','credora',false,27),
 ('11111111-1111-4111-8111-111111111111','2.1.02','Obrigações Trabalhistas','2.1',3,'passivo','circulante','sintetica','credora',false,28),
 ('11111111-1111-4111-8111-111111111111','2.1.02.001','Salários a Pagar','2.1.02',4,'passivo','circulante','analitica','credora',false,29),
 ('11111111-1111-4111-8111-111111111111','2.1.02.002','FGTS a Recolher','2.1.02',4,'passivo','circulante','analitica','credora',false,30),
 ('11111111-1111-4111-8111-111111111111','2.1.02.003','INSS a Recolher','2.1.02',4,'passivo','circulante','analitica','credora',false,31),
 ('11111111-1111-4111-8111-111111111111','2.1.03','Obrigações Tributárias','2.1',3,'passivo','circulante','sintetica','credora',false,32),
 ('11111111-1111-4111-8111-111111111111','2.1.03.001','Simples Nacional a Recolher','2.1.03',4,'passivo','circulante','analitica','credora',false,33),
 ('11111111-1111-4111-8111-111111111111','2.1.03.002','ICMS a Recolher','2.1.03',4,'passivo','circulante','analitica','credora',false,34),
 ('11111111-1111-4111-8111-111111111111','2.1.03.003','PIS/COFINS a Recolher','2.1.03',4,'passivo','circulante','analitica','credora',false,35),
 ('11111111-1111-4111-8111-111111111111','2.1.04','Empréstimos e Financiamentos','2.1',3,'passivo','circulante','analitica','credora',false,36),
 ('11111111-1111-4111-8111-111111111111','2.2','PASSIVO NÃO CIRCULANTE','2',2,'passivo','nao_circulante','sintetica','credora',false,37),
 ('11111111-1111-4111-8111-111111111111','2.2.01','Empréstimos de Longo Prazo','2.2',3,'passivo','nao_circulante','analitica','credora',false,38),
 ('11111111-1111-4111-8111-111111111111','2.3','PATRIMÔNIO LÍQUIDO','2',2,'patrimonio_liquido',NULL,'sintetica','credora',false,39),
 ('11111111-1111-4111-8111-111111111111','2.3.01','Capital Social','2.3',3,'patrimonio_liquido',NULL,'analitica','credora',false,40),
 ('11111111-1111-4111-8111-111111111111','2.3.02','Lucros ou Prejuízos Acumulados','2.3',3,'patrimonio_liquido',NULL,'analitica','credora',false,41),
 ('11111111-1111-4111-8111-111111111111','3','RECEITAS',NULL,1,'receita',NULL,'sintetica','credora',false,42),
 ('11111111-1111-4111-8111-111111111111','3.1','Receita Operacional','3',2,'receita',NULL,'sintetica','credora',false,43),
 ('11111111-1111-4111-8111-111111111111','3.1.01','Receita de Vendas de Mercadorias','3.1',3,'receita',NULL,'analitica','credora',false,44),
 ('11111111-1111-4111-8111-111111111111','3.1.02','Receita de Prestação de Serviços','3.1',3,'receita',NULL,'analitica','credora',false,45),
 ('11111111-1111-4111-8111-111111111111','3.2','Deduções da Receita','3',2,'receita',NULL,'sintetica','devedora',false,46),
 ('11111111-1111-4111-8111-111111111111','3.2.01','(-) Impostos sobre Vendas','3.2',3,'receita',NULL,'analitica','devedora',false,47),
 ('11111111-1111-4111-8111-111111111111','3.2.02','(-) Devoluções e Descontos','3.2',3,'receita',NULL,'analitica','devedora',false,48),
 ('11111111-1111-4111-8111-111111111111','3.3','Outras Receitas','3',2,'receita',NULL,'sintetica','credora',false,49),
 ('11111111-1111-4111-8111-111111111111','3.3.01','Receitas Financeiras','3.3',3,'receita',NULL,'analitica','credora',false,50),
 ('11111111-1111-4111-8111-111111111111','4','CUSTOS',NULL,1,'custo',NULL,'sintetica','devedora',false,51),
 ('11111111-1111-4111-8111-111111111111','4.1','Custo das Mercadorias Vendidas','4',2,'custo',NULL,'analitica','devedora',false,52),
 ('11111111-1111-4111-8111-111111111111','4.2','Custo dos Serviços Prestados','4',2,'custo',NULL,'analitica','devedora',false,53),
 ('11111111-1111-4111-8111-111111111111','5','DESPESAS',NULL,1,'despesa',NULL,'sintetica','devedora',false,54),
 ('11111111-1111-4111-8111-111111111111','5.1','Despesas Administrativas','5',2,'despesa',NULL,'sintetica','devedora',false,55),
 ('11111111-1111-4111-8111-111111111111','5.1.01','Aluguéis e Condomínio','5.1',3,'despesa',NULL,'analitica','devedora',false,56),
 ('11111111-1111-4111-8111-111111111111','5.1.02','Energia, Água e Telefone','5.1',3,'despesa',NULL,'analitica','devedora',false,57),
 ('11111111-1111-4111-8111-111111111111','5.1.03','Materiais de Escritório','5.1',3,'despesa',NULL,'analitica','devedora',false,58),
 ('11111111-1111-4111-8111-111111111111','5.1.04','Serviços de Terceiros','5.1',3,'despesa',NULL,'analitica','devedora',false,59),
 ('11111111-1111-4111-8111-111111111111','5.1.05','Honorários Contábeis','5.1',3,'despesa',NULL,'analitica','devedora',false,60),
 ('11111111-1111-4111-8111-111111111111','5.1.06','Depreciação e Amortização','5.1',3,'despesa',NULL,'analitica','devedora',false,61),
 ('11111111-1111-4111-8111-111111111111','5.2','Despesas com Pessoal','5',2,'despesa',NULL,'sintetica','devedora',false,62),
 ('11111111-1111-4111-8111-111111111111','5.2.01','Salários e Ordenados','5.2',3,'despesa',NULL,'analitica','devedora',false,63),
 ('11111111-1111-4111-8111-111111111111','5.2.02','Encargos Sociais','5.2',3,'despesa',NULL,'analitica','devedora',false,64),
 ('11111111-1111-4111-8111-111111111111','5.2.03','Benefícios','5.2',3,'despesa',NULL,'analitica','devedora',false,65),
 ('11111111-1111-4111-8111-111111111111','5.3','Despesas Comerciais','5',2,'despesa',NULL,'sintetica','devedora',false,66),
 ('11111111-1111-4111-8111-111111111111','5.3.01','Comissões sobre Vendas','5.3',3,'despesa',NULL,'analitica','devedora',false,67),
 ('11111111-1111-4111-8111-111111111111','5.3.02','Marketing e Publicidade','5.3',3,'despesa',NULL,'analitica','devedora',false,68),
 ('11111111-1111-4111-8111-111111111111','5.3.03','Fretes e Entregas','5.3',3,'despesa',NULL,'analitica','devedora',false,69),
 ('11111111-1111-4111-8111-111111111111','5.4','Despesas Financeiras','5',2,'despesa',NULL,'sintetica','devedora',false,70),
 ('11111111-1111-4111-8111-111111111111','5.4.01','Juros e Multas','5.4',3,'despesa',NULL,'analitica','devedora',false,71),
 ('11111111-1111-4111-8111-111111111111','5.4.02','Tarifas Bancárias','5.4',3,'despesa',NULL,'analitica','devedora',false,72);