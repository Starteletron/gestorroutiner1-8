ALTER TABLE public.company_tax_documents ADD COLUMN IF NOT EXISTS data_vencimento date;
ALTER TABLE public.installment_documents ADD COLUMN IF NOT EXISTS data_vencimento date;
ALTER TABLE public.installment_documents ADD COLUMN IF NOT EXISTS valor numeric;

UPDATE public.company_tax_documents d
SET data_vencimento = make_date(
      split_part(c.ano_mes, '-', 1)::int,
      split_part(c.ano_mes, '-', 2)::int,
      LEAST(COALESCE((
        SELECT COALESCE(ct.vencimento_especifico, oc.vencimento_padrao)
        FROM public.company_taxes ct
        LEFT JOIN public.obligation_catalog oc ON oc.id = ct.tax_id
        WHERE ct.id = d.tax_id
      ), 20), 28)
    )
FROM public.competences c
WHERE d.competence_id = c.id
  AND d.data_vencimento IS NULL
  AND c.ano_mes ~ '^\d{4}-\d{2}$';