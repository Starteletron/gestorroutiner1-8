-- Simulador de Impostos (GestorRoutine): parâmetros tributários, histórico de apurações e
-- cálculo da apuração no backend. Preserva as tabelas existentes (fiscal_simples_periods,
-- fiscal_simples_monthly_revenues, company_tax_rates) e apenas acrescenta estruturas novas.

-- 1) Parâmetros tributários por ano-calendário (Simples Nacional, Fator R e Reforma Tributária)
CREATE TABLE IF NOT EXISTS public.tax_simulator_params (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ano integer NOT NULL,
  anexo text NOT NULL,
  faixa integer NOT NULL,
  rbt12_min numeric NOT NULL DEFAULT 0,
  rbt12_max numeric,
  aliquota_nominal numeric NOT NULL,
  parcela_deduzir numeric NOT NULL DEFAULT 0,
  reparticao jsonb NOT NULL DEFAULT '{}'::jsonb,
  fonte text NOT NULL DEFAULT '',
  vigencia_inicio date NOT NULL,
  vigencia_fim date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (ano, anexo, faixa)
);

-- 2) Parâmetros da Reforma Tributária (CBS/IBS/IS) por ano-calendário
CREATE TABLE IF NOT EXISTS public.tax_reform_params (
  ano integer PRIMARY KEY,
  cbs numeric NOT NULL DEFAULT 0,
  ibs numeric NOT NULL DEFAULT 0,
  is_estimado numeric NOT NULL DEFAULT 0,
  fase text NOT NULL DEFAULT '',
  observacao text NOT NULL DEFAULT '',
  fonte text NOT NULL DEFAULT '',
  vigencia_inicio date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3) Histórico de apurações do simulador (memória de cálculo e alterações manuais)
CREATE TABLE IF NOT EXISTS public.tax_simulator_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  competencia text NOT NULL,
  regime text NOT NULL DEFAULT 'simples',
  rbt12 numeric NOT NULL DEFAULT 0,
  receita_mes numeric NOT NULL DEFAULT 0,
  imposto_estimado numeric NOT NULL DEFAULT 0,
  aliquota_efetiva numeric NOT NULL DEFAULT 0,
  resultado jsonb NOT NULL DEFAULT '{}'::jsonb,
  origem text NOT NULL DEFAULT 'calculado',
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tax_simulator_runs_company ON public.tax_simulator_runs(company_id, competencia);

-- 4) RLS: parâmetros são leitura para usuários autenticados; histórico isolado por empresa
ALTER TABLE public.tax_simulator_params ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tax_reform_params ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tax_simulator_runs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tax_simulator_params_select" ON public.tax_simulator_params;
CREATE POLICY "tax_simulator_params_select" ON public.tax_simulator_params
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "tax_reform_params_select" ON public.tax_reform_params;
CREATE POLICY "tax_reform_params_select" ON public.tax_reform_params
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "tax_simulator_runs_select" ON public.tax_simulator_runs;
CREATE POLICY "tax_simulator_runs_select" ON public.tax_simulator_runs
  FOR SELECT TO authenticated USING (public.can_access_company(auth.uid(), company_id));

DROP POLICY IF EXISTS "tax_simulator_runs_insert" ON public.tax_simulator_runs;
CREATE POLICY "tax_simulator_runs_insert" ON public.tax_simulator_runs
  FOR INSERT TO authenticated WITH CHECK (public.is_internal_user(auth.uid()) AND public.can_access_company(auth.uid(), company_id));

-- 5) Parâmetros oficiais do Simples Nacional (LC 123/2006, Anexos I a V, vigentes desde 2018)
INSERT INTO public.tax_simulator_params (ano, anexo, faixa, rbt12_min, rbt12_max, aliquota_nominal, parcela_deduzir, reparticao, fonte, vigencia_inicio)
VALUES
  (2026,'I',1,0,180000,4.00,0, '{"IRPJ":5.50,"CSLL":3.50,"COFINS":12.74,"PIS":2.76,"CPP":41.50,"ICMS":34.00}','LC 123/2006, Anexo I (redação LC 155/2016)','2018-01-01'),
  (2026,'I',2,180000.01,360000,7.30,5940, '{"IRPJ":5.50,"CSLL":3.50,"COFINS":12.74,"PIS":2.76,"CPP":41.50,"ICMS":34.00}','LC 123/2006, Anexo I','2018-01-01'),
  (2026,'I',3,360000.01,720000,9.50,13860, '{"IRPJ":5.50,"CSLL":3.50,"COFINS":12.74,"PIS":2.76,"CPP":41.50,"ICMS":34.00}','LC 123/2006, Anexo I','2018-01-01'),
  (2026,'I',4,720000.01,1800000,10.70,22500, '{"IRPJ":5.50,"CSLL":3.50,"COFINS":12.74,"PIS":2.76,"CPP":41.50,"ICMS":34.00}','LC 123/2006, Anexo I','2018-01-01'),
  (2026,'I',5,1800000.01,3600000,14.30,87300, '{"IRPJ":5.50,"CSLL":3.50,"COFINS":12.74,"PIS":2.76,"CPP":41.50,"ICMS":34.00}','LC 123/2006, Anexo I','2018-01-01'),
  (2026,'I',6,3600000.01,4800000,19.00,378000, '{"IRPJ":13.50,"CSLL":10.00,"COFINS":28.27,"PIS":6.13,"CPP":42.10,"ICMS":0.00}','LC 123/2006, Anexo I','2018-01-01'),
  (2026,'II',1,0,180000,4.50,0, '{"IRPJ":5.50,"CSLL":3.50,"COFINS":11.51,"PIS":2.49,"CPP":37.50,"IPI":7.50,"ICMS":32.00}','LC 123/2006, Anexo II','2018-01-01'),
  (2026,'II',2,180000.01,360000,7.80,5940, '{"IRPJ":5.50,"CSLL":3.50,"COFINS":11.51,"PIS":2.49,"CPP":37.50,"IPI":7.50,"ICMS":32.00}','LC 123/2006, Anexo II','2018-01-01'),
  (2026,'II',3,360000.01,720000,10.00,13860, '{"IRPJ":5.50,"CSLL":3.50,"COFINS":11.51,"PIS":2.49,"CPP":37.50,"IPI":7.50,"ICMS":32.00}','LC 123/2006, Anexo II','2018-01-01'),
  (2026,'II',4,720000.01,1800000,11.20,22500, '{"IRPJ":5.50,"CSLL":3.50,"COFINS":11.51,"PIS":2.49,"CPP":37.50,"IPI":7.50,"ICMS":32.00}','LC 123/2006, Anexo II','2018-01-01'),
  (2026,'II',5,1800000.01,3600000,14.70,85500, '{"IRPJ":5.50,"CSLL":3.50,"COFINS":11.51,"PIS":2.49,"CPP":37.50,"IPI":7.50,"ICMS":32.00}','LC 123/2006, Anexo II','2018-01-01'),
  (2026,'II',6,3600000.01,4800000,30.00,720000, '{"IRPJ":13.50,"CSLL":10.00,"COFINS":20.93,"PIS":4.54,"CPP":30.50,"IPI":0.00,"ICMS":20.53}','LC 123/2006, Anexo II','2018-01-01'),
  (2026,'III',1,0,180000,6.00,0, '{"IRPJ":4.00,"CSLL":3.50,"COFINS":12.82,"PIS":2.78,"CPP":43.40,"ISS":33.50}','LC 123/2006, Anexo III','2018-01-01'),
  (2026,'III',2,180000.01,360000,11.20,9360, '{"IRPJ":4.00,"CSLL":3.50,"COFINS":12.82,"PIS":2.78,"CPP":43.40,"ISS":33.50}','LC 123/2006, Anexo III','2018-01-01'),
  (2026,'III',3,360000.01,720000,13.50,17640, '{"IRPJ":4.00,"CSLL":3.50,"COFINS":12.82,"PIS":2.78,"CPP":43.40,"ISS":33.50}','LC 123/2006, Anexo III','2018-01-01'),
  (2026,'III',4,720000.01,1800000,16.00,35640, '{"IRPJ":4.00,"CSLL":3.50,"COFINS":12.82,"PIS":2.78,"CPP":43.40,"ISS":33.50}','LC 123/2006, Anexo III','2018-01-01'),
  (2026,'III',5,1800000.01,3600000,21.00,125640, '{"IRPJ":4.00,"CSLL":3.50,"COFINS":12.82,"PIS":2.78,"CPP":43.40,"ISS":33.50}','LC 123/2006, Anexo III','2018-01-01'),
  (2026,'III',6,3600000.01,4800000,33.00,648000, '{"IRPJ":35.00,"CSLL":15.00,"COFINS":16.03,"PIS":3.47,"CPP":30.50,"ISS":0.00}','LC 123/2006, Anexo III','2018-01-01'),
  (2026,'IV',1,0,180000,4.50,0, '{"IRPJ":18.80,"CSLL":15.20,"COFINS":17.67,"PIS":3.83,"ISS":44.50}','LC 123/2006, Anexo IV','2018-01-01'),
  (2026,'IV',2,180000.01,360000,9.00,8100, '{"IRPJ":18.80,"CSLL":15.20,"COFINS":17.67,"PIS":3.83,"ISS":44.50}','LC 123/2006, Anexo IV','2018-01-01'),
  (2026,'IV',3,360000.01,720000,10.20,12420, '{"IRPJ":18.80,"CSLL":15.20,"COFINS":17.67,"PIS":3.83,"ISS":44.50}','LC 123/2006, Anexo IV','2018-01-01'),
  (2026,'IV',4,720000.01,1800000,14.00,39780, '{"IRPJ":18.80,"CSLL":15.20,"COFINS":17.67,"PIS":3.83,"ISS":44.50}','LC 123/2006, Anexo IV','2018-01-01'),
  (2026,'IV',5,1800000.01,3600000,22.00,183780, '{"IRPJ":18.80,"CSLL":15.20,"COFINS":17.67,"PIS":3.83,"ISS":44.50}','LC 123/2006, Anexo IV','2018-01-01'),
  (2026,'IV',6,3600000.01,4800000,33.00,828000, '{"IRPJ":18.80,"CSLL":15.20,"COFINS":17.67,"PIS":3.83,"ISS":44.50}','LC 123/2006, Anexo IV','2018-01-01'),
  (2026,'V',1,0,180000,15.50,0, '{"IRPJ":25.00,"CSLL":15.00,"COFINS":14.10,"PIS":3.05,"CPP":28.85,"ISS":14.00}','LC 123/2006, Anexo V','2018-01-01'),
  (2026,'V',2,180000.01,360000,18.00,4500, '{"IRPJ":25.00,"CSLL":15.00,"COFINS":14.10,"PIS":3.05,"CPP":28.85,"ISS":14.00}','LC 123/2006, Anexo V','2018-01-01'),
  (2026,'V',3,360000.01,720000,19.50,9900, '{"IRPJ":25.00,"CSLL":15.00,"COFINS":14.10,"PIS":3.05,"CPP":28.85,"ISS":14.00}','LC 123/2006, Anexo V','2018-01-01'),
  (2026,'V',4,720000.01,1800000,20.50,17100, '{"IRPJ":25.00,"CSLL":15.00,"COFINS":14.10,"PIS":3.05,"CPP":28.85,"ISS":14.00}','LC 123/2006, Anexo V','2018-01-01'),
  (2026,'V',5,1800000.01,3600000,23.00,62100, '{"IRPJ":25.00,"CSLL":15.00,"COFINS":14.10,"PIS":3.05,"CPP":28.85,"ISS":14.00}','LC 123/2006, Anexo V','2018-01-01'),
  (2026,'V',6,3600000.01,4800000,30.50,540000, '{"IRPJ":25.00,"CSLL":15.00,"COFINS":14.10,"PIS":3.05,"CPP":28.85,"ISS":14.00}','LC 123/2006, Anexo V','2018-01-01')
ON CONFLICT (ano, anexo, faixa) DO NOTHING;

-- 6) Cronograma da Reforma Tributária do Consumo (EC 132/2023 e LC 214/2025)
INSERT INTO public.tax_reform_params (ano, cbs, ibs, is_estimado, fase, observacao, fonte, vigencia_inicio)
VALUES
  (2026,0.9,0.1,0,'Teste','Ano de teste: CBS 0,9% e IBS 0,1% compensáveis com PIS/COFINS e ICMS/ISS.','EC 132/2023; LC 214/2025','2026-01-01'),
  (2027,8.7,0.1,0,'Transição','CBS cheia (8,7%) com redução de PIS/COFINS; IBS 0,1%.','LC 214/2025','2027-01-01'),
  (2028,8.7,0.1,0,'Transição','CBS 8,7%; IBS 0,1%.','LC 214/2025','2028-01-01'),
  (2029,8.7,0.1,0,'Transição','CBS 8,7%; IBS 0,1%.','LC 214/2025','2029-01-01'),
  (2030,8.7,0.1,0,'Transição','CBS 8,7%; IBS 0,1%.','LC 214/2025','2030-01-01'),
  (2031,8.7,0.1,0,'Transição','CBS 8,7%; IBS 0,1%.','LC 214/2025','2031-01-01'),
  (2032,8.7,0.1,0,'Transição','CBS 8,7%; IBS 0,1%.','LC 214/2025','2032-01-01'),
  (2033,8.7,16.3,0,'Transição','IBS 16,3% (alíquota de referência estimada).','LC 214/2025','2033-01-01')
ON CONFLICT (ano) DO NOTHING;

-- 7) Função de cálculo da apuração do Simples Nacional no backend
CREATE OR REPLACE FUNCTION public.calcular_simples_nacional(
  _company_id uuid,
  _competencia text,
  _receita_comercio numeric DEFAULT 0,
  _receita_servicos numeric DEFAULT 0,
  _anexo_servicos text DEFAULT 'III',
  _rbt12 numeric DEFAULT NULL,
  _folha12 numeric DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_ano integer;
  v_rbt12 numeric;
  v_folha numeric;
  v_fator_r numeric;
  v_anexo_serv text;
  v_anexo_com text := 'I';
  v_faixa record;
  v_aliq_ef numeric;
  v_imposto numeric;
  v_receita_total numeric;
  v_reparticao jsonb;
  v_tributos jsonb := '{}'::jsonb;
  v_k text;
  v_v numeric;
  v_result jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT public.can_access_company(auth.uid(), _company_id) THEN
    RAISE EXCEPTION 'Acesso negado' USING ERRCODE = '42501';
  END IF;
  IF _competencia !~ '^20[0-9]{2}-(0[1-9]|1[0-2])$' THEN
    RAISE EXCEPTION 'Competência inválida';
  END IF;
  v_ano := substring(_competencia from 1 for 4)::integer;
  v_receita_total := coalesce(_receita_comercio,0) + coalesce(_receita_servicos,0);

  -- RBT12: usa o informado ou soma as receitas mensais dos 12 meses anteriores
  IF _rbt12 IS NOT NULL THEN
    v_rbt12 := _rbt12;
  ELSE
    SELECT coalesce(sum(coalesce(domestic,0) + coalesce(foreign_revenue,0)),0) INTO v_rbt12
    FROM public.fiscal_simples_monthly_revenues
    WHERE company_id = _company_id
      AND month >= to_char((to_date(_competencia || '-01','YYYY-MM-DD') - interval '12 months'),'YYYY-MM')
      AND month < _competencia;
  END IF;

  -- Fator R
  v_folha := coalesce(_folha12, 0);
  v_fator_r := CASE WHEN v_rbt12 > 0 THEN round((v_folha / v_rbt12) * 100, 2) ELSE 0 END;
  v_anexo_serv := upper(coalesce(_anexo_servicos,'III'));
  IF v_anexo_serv IN ('III','V') THEN
    v_anexo_serv := CASE WHEN v_fator_r >= 28 THEN 'III' ELSE 'V' END;
  END IF;

  -- Comércio (Anexo I)
  IF coalesce(_receita_comercio,0) > 0 THEN
    SELECT * INTO v_faixa FROM public.tax_simulator_params
      WHERE ano = v_ano AND anexo = v_anexo_com
        AND v_rbt12 >= rbt12_min AND (rbt12_max IS NULL OR v_rbt12 <= rbt12_max)
      ORDER BY faixa LIMIT 1;
    IF v_faixa IS NULL THEN
      SELECT * INTO v_faixa FROM public.tax_simulator_params WHERE ano = v_ano AND anexo = v_anexo_com ORDER BY faixa DESC LIMIT 1;
    END IF;
    v_aliq_ef := CASE WHEN v_rbt12 > 0 THEN ((v_rbt12 * v_faixa.aliquota_nominal) - v_faixa.parcela_deduzir) / v_rbt12 ELSE v_faixa.aliquota_nominal END;
    v_imposto := round(_receita_comercio * v_aliq_ef / 100, 2);
    v_reparticao := v_faixa.reparticao;
    FOR v_k, v_v IN SELECT key, value::numeric FROM jsonb_each_text(v_reparticao) LOOP
      v_tributos := jsonb_set(v_tributos, ARRAY[v_k], to_jsonb(coalesce((v_tributos->>v_k)::numeric,0) + round(v_imposto * v_v / 100, 2)));
    END LOOP;
  END IF;

  -- Serviços (Anexo III/V/IV)
  IF coalesce(_receita_servicos,0) > 0 THEN
    SELECT * INTO v_faixa FROM public.tax_simulator_params
      WHERE ano = v_ano AND anexo = v_anexo_serv
        AND v_rbt12 >= rbt12_min AND (rbt12_max IS NULL OR v_rbt12 <= rbt12_max)
      ORDER BY faixa LIMIT 1;
    IF v_faixa IS NULL THEN
      SELECT * INTO v_faixa FROM public.tax_simulator_params WHERE ano = v_ano AND anexo = v_anexo_serv ORDER BY faixa DESC LIMIT 1;
    END IF;
    v_aliq_ef := CASE WHEN v_rbt12 > 0 THEN ((v_rbt12 * v_faixa.aliquota_nominal) - v_faixa.parcela_deduzir) / v_rbt12 ELSE v_faixa.aliquota_nominal END;
    v_imposto := round(_receita_servicos * v_aliq_ef / 100, 2);
    v_reparticao := v_faixa.reparticao;
    FOR v_k, v_v IN SELECT key, value::numeric FROM jsonb_each_text(v_reparticao) LOOP
      v_tributos := jsonb_set(v_tributos, ARRAY[v_k], to_jsonb(coalesce((v_tributos->>v_k)::numeric,0) + round(v_imposto * v_v / 100, 2)));
    END LOOP;
  END IF;

  v_result := jsonb_build_object(
    'competencia', _competencia,
    'rbt12', v_rbt12,
    'fator_r', v_fator_r,
    'anexo_servicos', v_anexo_serv,
    'receita_total', v_receita_total,
    'tributos', v_tributos
  );
  RETURN v_result;
END;
$$;
