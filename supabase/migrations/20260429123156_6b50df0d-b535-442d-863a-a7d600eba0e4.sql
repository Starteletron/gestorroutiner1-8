ALTER TABLE public.pdv_customers ADD COLUMN IF NOT EXISTS estoques_visiveis TEXT[] DEFAULT '{}';
ALTER TABLE public.pdv_customers ADD COLUMN IF NOT EXISTS unidades_visiveis TEXT[] DEFAULT '{}';

ALTER TABLE public.company_members ADD COLUMN IF NOT EXISTS estoques_visiveis TEXT[] DEFAULT '{}';
ALTER TABLE public.company_members ADD COLUMN IF NOT EXISTS unidades_visiveis TEXT[] DEFAULT '{}';