DROP INDEX IF EXISTS public.standalone_serials_company_sn_uidx;
CREATE UNIQUE INDEX standalone_serials_company_sn_uidx ON public.standalone_serials (company_id, serial_number);