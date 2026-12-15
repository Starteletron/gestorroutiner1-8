CREATE OR REPLACE FUNCTION public.gen_launch_code(_company_id uuid)
RETURNS text
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  alphabet text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  code text;
  i int;
  guard int := 0;
BEGIN
  LOOP
    code := 'LC-';
    FOR i IN 1..8 LOOP
      code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    END LOOP;
    EXIT WHEN NOT EXISTS (
      SELECT 1 FROM public.company_financial_transactions
      WHERE company_id = _company_id AND codigo_extrato = code
    );
    guard := guard + 1;
    EXIT WHEN guard > 50;
  END LOOP;
  RETURN code;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_financial_transaction_defaults()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _slug text;
  _cat uuid;
BEGIN
  IF NEW.codigo_extrato IS NULL OR btrim(NEW.codigo_extrato) = '' THEN
    NEW.codigo_extrato := public.gen_launch_code(NEW.company_id);
  END IF;

  IF NEW.categoria_id IS NULL AND NEW.tipo = 'receita' THEN
    IF NEW.origem = 'venda_servico' THEN
      _slug := 'receita_servico';
    ELSIF NEW.origem IN ('venda', 'site', 'pdv') THEN
      _slug := 'receita_venda';
    END IF;

    IF _slug IS NOT NULL THEN
      SELECT id INTO _cat FROM public.financial_categories
      WHERE company_id = NEW.company_id AND slug = _slug LIMIT 1;
      IF _cat IS NULL THEN
        SELECT id INTO _cat FROM public.financial_categories
        WHERE company_id IS NULL AND slug = _slug LIMIT 1;
      END IF;
      NEW.categoria_id := _cat;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS set_financial_transaction_defaults ON public.company_financial_transactions;
CREATE TRIGGER set_financial_transaction_defaults
BEFORE INSERT OR UPDATE ON public.company_financial_transactions
FOR EACH ROW EXECUTE FUNCTION public.set_financial_transaction_defaults();

-- Backfill: código de lançamento
UPDATE public.company_financial_transactions t
SET codigo_extrato = public.gen_launch_code(t.company_id)
WHERE t.codigo_extrato IS NULL OR btrim(t.codigo_extrato) = '';

-- Backfill: categoria das receitas de venda
UPDATE public.company_financial_transactions t
SET categoria_id = COALESCE(
  (SELECT c.id FROM public.financial_categories c
    WHERE c.company_id = t.company_id
      AND c.slug = CASE WHEN t.origem = 'venda_servico' THEN 'receita_servico' ELSE 'receita_venda' END
    LIMIT 1),
  (SELECT c.id FROM public.financial_categories c
    WHERE c.company_id IS NULL
      AND c.slug = CASE WHEN t.origem = 'venda_servico' THEN 'receita_servico' ELSE 'receita_venda' END
    LIMIT 1)
)
WHERE t.categoria_id IS NULL
  AND t.tipo = 'receita'
  AND t.origem IN ('venda_servico', 'venda', 'site', 'pdv');