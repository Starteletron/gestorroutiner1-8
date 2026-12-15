CREATE TABLE public.standalone_serials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  serial_number text NOT NULL,
  product_name text NOT NULL,
  warehouse_id uuid REFERENCES public.warehouses(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'disponivel',
  motivo text,
  observacoes text,
  anexos jsonb NOT NULL DEFAULT '[]'::jsonb,
  expedition_id uuid,
  product_id uuid,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX standalone_serials_company_sn_uidx ON public.standalone_serials (company_id, upper(serial_number));
CREATE INDEX standalone_serials_company_status_idx ON public.standalone_serials (company_id, status);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.standalone_serials TO authenticated;
GRANT ALL ON public.standalone_serials TO service_role;

ALTER TABLE public.standalone_serials ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Company members can read standalone serials" ON public.standalone_serials
FOR SELECT USING (is_company_member(auth.uid(), company_id));

CREATE POLICY "Company members can insert standalone serials" ON public.standalone_serials
FOR INSERT WITH CHECK (is_company_member(auth.uid(), company_id));

CREATE POLICY "Company members can update standalone serials" ON public.standalone_serials
FOR UPDATE USING (is_company_member(auth.uid(), company_id));

CREATE POLICY "Company members can delete standalone serials" ON public.standalone_serials
FOR DELETE USING (is_company_member(auth.uid(), company_id));

CREATE POLICY "Internal users can manage standalone serials" ON public.standalone_serials
FOR ALL USING (is_internal_user(auth.uid()) AND can_access_company(auth.uid(), company_id))
WITH CHECK (is_internal_user(auth.uid()) AND can_access_company(auth.uid(), company_id));

CREATE TRIGGER update_standalone_serials_updated_at
BEFORE UPDATE ON public.standalone_serials
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();