
-- Script para criar as tabelas e permissões da Análise de Viabilidade

-- Remover se existirem (para re-execução limpa)
DROP TABLE IF EXISTS public.viability_taxes CASCADE;
DROP TABLE IF EXISTS public.viability_tax_regimes CASCADE;
DROP TABLE IF EXISTS public.viability_analyses CASCADE;

-- Enums
DO $$ BEGIN
    CREATE TYPE public.analysis_status AS ENUM (
        'rascunho',
        'aguardando_cliente',
        'em_preenchimento',
        'em_analise',
        'em_revisao',
        'concluida',
        'apresentada',
        'arquivada'
    );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
    CREATE TYPE public.viability_classification AS ENUM (
        'viavel',
        'viavel_atencao',
        'requer_ajustes',
        'inviavel',
        'dados_insuficientes'
    );
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- Tabelas
CREATE TABLE public.viability_tax_regimes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    description TEXT,
    internal_code TEXT UNIQUE,
    is_active BOOLEAN DEFAULT true,
    applicable_commerce BOOLEAN DEFAULT true,
    applicable_industry BOOLEAN DEFAULT true,
    applicable_services BOOLEAN DEFAULT true,
    applicable_mixed BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public.viability_taxes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    regime_id UUID REFERENCES public.viability_tax_regimes(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    acronym TEXT NOT NULL,
    sphere TEXT CHECK (sphere IN ('federal', 'estadual', 'municipal')),
    incidence_type TEXT,
    base_calculation_formula TEXT,
    main_rate NUMERIC DEFAULT 0,
    additional_rate NUMERIC DEFAULT 0,
    additional_limit NUMERIC DEFAULT 0,
    presumption_rate NUMERIC DEFAULT 0,
    periodicity TEXT,
    allows_credit BOOLEAN DEFAULT false,
    credit_rate NUMERIC DEFAULT 0,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public.viability_analyses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE,
    company_id UUID REFERENCES public.companies(id) ON DELETE SET NULL,
    project_name TEXT NOT NULL,
    business_name TEXT,
    activity_type TEXT,
    segment TEXT,
    description TEXT,
    city TEXT,
    state TEXT,
    estimated_start_date DATE,
    responsible_id UUID REFERENCES public.employees(id),
    status public.analysis_status DEFAULT 'rascunho',
    classification public.viability_classification DEFAULT 'dados_insuficientes',
    available_capital NUMERIC DEFAULT 0,
    resource_origin TEXT,
    needs_financing BOOLEAN DEFAULT false,
    financing_amount NUMERIC DEFAULT 0,
    investments JSONB DEFAULT '[]'::jsonb,
    fixed_costs JSONB DEFAULT '[]'::jsonb,
    products_services JSONB DEFAULT '[]'::jsonb,
    receipt_forms JSONB DEFAULT '[]'::jsonb,
    tax_simulations JSONB DEFAULT '[]'::jsonb,
    scenarios JSONB DEFAULT '{}'::jsonb,
    results_summary JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now(),
    created_by UUID REFERENCES auth.users(id)
);

-- Permissões (GRANTS)
GRANT SELECT, INSERT, UPDATE, DELETE ON public.viability_tax_regimes TO authenticated;
GRANT ALL ON public.viability_tax_regimes TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.viability_taxes TO authenticated;
GRANT ALL ON public.viability_taxes TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.viability_analyses TO authenticated;
GRANT ALL ON public.viability_analyses TO service_role;

-- RLS
ALTER TABLE public.viability_tax_regimes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.viability_taxes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.viability_analyses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Manage regimes" ON public.viability_tax_regimes FOR ALL TO authenticated USING (true);
CREATE POLICY "Manage taxes" ON public.viability_taxes FOR ALL TO authenticated USING (true);
CREATE POLICY "Manage analyses" ON public.viability_analyses FOR ALL TO authenticated USING (true);

-- Dados iniciais
INSERT INTO public.viability_tax_regimes (name, description, internal_code)
VALUES 
('Simples Nacional', 'Regime simplificado para ME e EPP', 'simples_nacional'),
('Lucro Presumido', 'Regime baseado na presunção do lucro', 'lucro_presumido'),
('Lucro Real', 'Regime baseado no lucro líquido contábil', 'lucro_real'),
('MEI', 'Microempreendedor Individual', 'mei')
ON CONFLICT (internal_code) DO NOTHING;
