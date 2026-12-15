-- Tabela de solicitações do cliente
CREATE TABLE public.client_requests (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL,
  user_id UUID NOT NULL,
  protocol TEXT NOT NULL,
  subject TEXT NOT NULL,
  category TEXT NOT NULL,
  message TEXT NOT NULL,
  attachment_url TEXT,
  status TEXT NOT NULL DEFAULT 'aberta',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Tabela de respostas às solicitações
CREATE TABLE public.client_request_messages (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  request_id UUID NOT NULL REFERENCES public.client_requests(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  message TEXT NOT NULL,
  is_internal BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Índice para ordenação e busca
CREATE INDEX idx_client_requests_company ON public.client_requests(company_id);
CREATE INDEX idx_client_requests_status ON public.client_requests(status);
CREATE INDEX idx_client_request_messages_request ON public.client_request_messages(request_id);

-- Sequence para protocolo único
CREATE SEQUENCE client_request_protocol_seq;

-- Function para gerar protocolo
CREATE OR REPLACE FUNCTION generate_request_protocol()
RETURNS TRIGGER AS $$
BEGIN
  NEW.protocol := 'SOL-' || TO_CHAR(NOW(), 'YYYYMMDD') || '-' || LPAD(nextval('client_request_protocol_seq')::text, 5, '0');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

-- Trigger para gerar protocolo automaticamente
CREATE TRIGGER set_request_protocol
BEFORE INSERT ON public.client_requests
FOR EACH ROW
EXECUTE FUNCTION generate_request_protocol();

-- Trigger para atualizar updated_at
CREATE TRIGGER update_client_requests_updated_at
BEFORE UPDATE ON public.client_requests
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Enable RLS
ALTER TABLE public.client_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_request_messages ENABLE ROW LEVEL SECURITY;

-- RLS Policies para client_requests
CREATE POLICY "Admins can manage all client_requests"
ON public.client_requests FOR ALL
USING (is_admin(auth.uid()));

CREATE POLICY "Internal users can view client_requests"
ON public.client_requests FOR SELECT
USING (is_internal_user(auth.uid()));

CREATE POLICY "Internal users can update client_requests"
ON public.client_requests FOR UPDATE
USING (is_internal_user(auth.uid()));

CREATE POLICY "Client users can view own company requests"
ON public.client_requests FOR SELECT
USING (
  company_id IN (
    SELECT profiles.company_id FROM profiles WHERE profiles.id = auth.uid()
  )
);

CREATE POLICY "Client users can create requests for own company"
ON public.client_requests FOR INSERT
WITH CHECK (
  company_id IN (
    SELECT profiles.company_id FROM profiles WHERE profiles.id = auth.uid()
  ) AND user_id = auth.uid()
);

-- RLS Policies para client_request_messages
CREATE POLICY "Admins can manage all request messages"
ON public.client_request_messages FOR ALL
USING (is_admin(auth.uid()));

CREATE POLICY "Internal users can manage request messages"
ON public.client_request_messages FOR ALL
USING (is_internal_user(auth.uid()));

CREATE POLICY "Client users can view non-internal messages of own requests"
ON public.client_request_messages FOR SELECT
USING (
  is_internal = false AND
  request_id IN (
    SELECT id FROM public.client_requests
    WHERE company_id IN (
      SELECT profiles.company_id FROM profiles WHERE profiles.id = auth.uid()
    )
  )
);

CREATE POLICY "Client users can insert messages on own requests"
ON public.client_request_messages FOR INSERT
WITH CHECK (
  is_internal = false AND
  user_id = auth.uid() AND
  request_id IN (
    SELECT id FROM public.client_requests
    WHERE company_id IN (
      SELECT profiles.company_id FROM profiles WHERE profiles.id = auth.uid()
    )
  )
);