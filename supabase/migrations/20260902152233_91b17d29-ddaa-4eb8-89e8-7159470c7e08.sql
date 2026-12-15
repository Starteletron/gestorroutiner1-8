CREATE TABLE public.receiving_label_templates (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  tipo TEXT NOT NULL DEFAULT 'mercadoria',
  is_default BOOLEAN NOT NULL DEFAULT false,
  config JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by UUID,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX idx_receiving_label_templates_company ON public.receiving_label_templates(company_id, tipo);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.receiving_label_templates TO authenticated;
GRANT ALL ON public.receiving_label_templates TO service_role;

ALTER TABLE public.receiving_label_templates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Company members can view label templates"
ON public.receiving_label_templates FOR SELECT TO authenticated
USING (public.can_access_company(auth.uid(), company_id));

CREATE POLICY "Company members can manage label templates"
ON public.receiving_label_templates FOR ALL TO authenticated
USING (public.can_access_company(auth.uid(), company_id))
WITH CHECK (public.can_access_company(auth.uid(), company_id));

CREATE TRIGGER update_receiving_label_templates_updated_at
BEFORE UPDATE ON public.receiving_label_templates
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();