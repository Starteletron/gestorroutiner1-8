ALTER TABLE public.company_tax_documents ADD COLUMN IF NOT EXISTS competencia_ref text;
ALTER TABLE public.installment_documents ADD COLUMN IF NOT EXISTS competencia_ref text;

UPDATE public.company_tax_documents d
SET competencia_ref = to_char((d.data_vencimento - interval '1 month'), 'YYYY-MM')
WHERE d.competencia_ref IS NULL AND d.data_vencimento IS NOT NULL;

UPDATE public.company_tax_documents d
SET competencia_ref = c.ano_mes
FROM public.competences c
WHERE d.competence_id = c.id AND d.competencia_ref IS NULL;

UPDATE public.installment_documents d
SET competencia_ref = to_char((d.data_vencimento - interval '1 month'), 'YYYY-MM')
WHERE d.competencia_ref IS NULL AND d.data_vencimento IS NOT NULL;

UPDATE public.installment_documents d
SET competencia_ref = c.ano_mes
FROM public.competences c
WHERE d.competence_id = c.id AND d.competencia_ref IS NULL;