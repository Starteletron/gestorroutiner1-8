-- Create client notifications table
CREATE TABLE public.client_notifications (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL, -- 'guia_imposto', 'financeiro', 'documento', 'obrigacao', 'declaracao', 'geral'
  titulo TEXT NOT NULL,
  mensagem TEXT NOT NULL,
  link_destino TEXT, -- '/cliente/impostos', '/cliente/financeiro', etc.
  lida BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  created_by UUID REFERENCES auth.users(id)
);

-- Create index for faster queries
CREATE INDEX idx_client_notifications_company ON public.client_notifications(company_id);
CREATE INDEX idx_client_notifications_lida ON public.client_notifications(company_id, lida) WHERE NOT lida;

-- Enable RLS
ALTER TABLE public.client_notifications ENABLE ROW LEVEL SECURITY;

-- Policy: Clients can only view notifications for their own company
CREATE POLICY "Clients can view their company notifications"
  ON public.client_notifications
  FOR SELECT
  USING (
    public.is_company_member(auth.uid(), company_id)
  );

-- Policy: Clients can mark notifications as read
CREATE POLICY "Clients can update their notifications"
  ON public.client_notifications
  FOR UPDATE
  USING (
    public.is_company_member(auth.uid(), company_id)
  )
  WITH CHECK (
    public.is_company_member(auth.uid(), company_id)
  );

-- Policy: Internal users can create notifications
CREATE POLICY "Internal users can create notifications"
  ON public.client_notifications
  FOR INSERT
  WITH CHECK (
    public.is_internal_user(auth.uid())
  );

-- Policy: Internal users can view all notifications
CREATE POLICY "Internal users can view all notifications"
  ON public.client_notifications
  FOR SELECT
  USING (
    public.is_internal_user(auth.uid())
  );

-- Create function to automatically notify clients when tax guide is added
CREATE OR REPLACE FUNCTION public.notify_client_on_tax_guide()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  tax_name TEXT;
  competence_text TEXT;
BEGIN
  -- Only trigger on INSERT or when guia_url is updated from null to a value
  IF TG_OP = 'INSERT' AND NEW.guia_url IS NOT NULL THEN
    -- Get tax name
    SELECT nome INTO tax_name FROM tax_catalog WHERE id = NEW.tax_id;
    
    -- Get competence
    SELECT ano_mes INTO competence_text FROM competences WHERE id = NEW.competence_id;
    
    INSERT INTO client_notifications (company_id, tipo, titulo, mensagem, link_destino, created_by)
    VALUES (
      NEW.company_id,
      'guia_imposto',
      'Nova guia de imposto disponível',
      'A guia do imposto ' || COALESCE(tax_name, 'N/A') || ' referente a ' || COALESCE(competence_text, 'N/A') || ' está disponível para pagamento.',
      '/cliente/impostos',
      auth.uid()
    );
  ELSIF TG_OP = 'UPDATE' AND OLD.guia_url IS NULL AND NEW.guia_url IS NOT NULL THEN
    -- Get tax name
    SELECT nome INTO tax_name FROM tax_catalog WHERE id = NEW.tax_id;
    
    -- Get competence
    SELECT ano_mes INTO competence_text FROM competences WHERE id = NEW.competence_id;
    
    INSERT INTO client_notifications (company_id, tipo, titulo, mensagem, link_destino, created_by)
    VALUES (
      NEW.company_id,
      'guia_imposto',
      'Nova guia de imposto disponível',
      'A guia do imposto ' || COALESCE(tax_name, 'N/A') || ' referente a ' || COALESCE(competence_text, 'N/A') || ' está disponível para pagamento.',
      '/cliente/impostos',
      auth.uid()
    );
  END IF;
  
  RETURN NEW;
END;
$$;

-- Create trigger for tax guide notifications
CREATE TRIGGER trigger_notify_client_on_tax_guide
AFTER INSERT OR UPDATE OF guia_url ON public.company_tax_documents
FOR EACH ROW
EXECUTE FUNCTION public.notify_client_on_tax_guide();

-- Create function to notify clients when obligation file is attached
CREATE OR REPLACE FUNCTION public.notify_client_on_obligation_file()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  obligation_name TEXT;
  competence_text TEXT;
  v_company_id UUID;
BEGIN
  -- Only trigger when arquivo_url is set (INSERT with file or UPDATE adding file)
  IF NEW.arquivo_url IS NOT NULL AND (TG_OP = 'INSERT' OR (TG_OP = 'UPDATE' AND OLD.arquivo_url IS NULL)) THEN
    -- Get company_id
    v_company_id := NEW.company_id;
    
    -- Get obligation name if obligation_id exists
    IF NEW.obligation_id IS NOT NULL THEN
      SELECT nome INTO obligation_name FROM obligation_catalog WHERE id = NEW.obligation_id;
    END IF;
    
    -- Get competence
    SELECT ano_mes INTO competence_text FROM competences WHERE id = NEW.competence_id;
    
    -- Only create notification if we have an obligation (skip for substages)
    IF obligation_name IS NOT NULL THEN
      INSERT INTO client_notifications (company_id, tipo, titulo, mensagem, link_destino, created_by)
      VALUES (
        v_company_id,
        'obrigacao',
        'Obrigação fiscal enviada',
        'A obrigação ' || obligation_name || ' referente a ' || COALESCE(competence_text, 'N/A') || ' foi enviada.',
        '/cliente/declaracoes',
        auth.uid()
      );
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$;

-- Create trigger for obligation file notifications
CREATE TRIGGER trigger_notify_client_on_obligation_file
AFTER INSERT OR UPDATE OF arquivo_url ON public.fiscal_workflow_executions
FOR EACH ROW
EXECUTE FUNCTION public.notify_client_on_obligation_file();