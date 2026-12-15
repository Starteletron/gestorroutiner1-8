-- Create table for individual installment payments (parcelas)
CREATE TABLE public.installment_payments (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  installment_id UUID NOT NULL REFERENCES public.company_installments(id) ON DELETE CASCADE,
  numero_parcela INTEGER NOT NULL,
  valor NUMERIC(12,2) NOT NULL,
  data_vencimento DATE NOT NULL,
  data_pagamento DATE,
  status VARCHAR(20) NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'paga', 'vencida')),
  comprovante_url TEXT,
  pago_por UUID REFERENCES public.profiles(id),
  pago_em TIMESTAMP WITH TIME ZONE,
  observacao TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create table for installment documents (guias e relatórios)
CREATE TABLE public.installment_documents (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  installment_id UUID NOT NULL REFERENCES public.company_installments(id) ON DELETE CASCADE,
  payment_id UUID REFERENCES public.installment_payments(id) ON DELETE SET NULL,
  competence_id UUID REFERENCES public.competences(id),
  tipo VARCHAR(50) NOT NULL CHECK (tipo IN ('relatorio', 'guia', 'comprovante', 'outro')),
  nome VARCHAR(255) NOT NULL,
  arquivo_url TEXT NOT NULL,
  visibilidade VARCHAR(20) NOT NULL DEFAULT 'interno' CHECK (visibilidade IN ('interno', 'cliente', 'ambos')),
  enviado_cliente BOOLEAN DEFAULT FALSE,
  enviado_cliente_em TIMESTAMP WITH TIME ZONE,
  enviado_cliente_por UUID REFERENCES public.profiles(id),
  created_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.installment_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.installment_documents ENABLE ROW LEVEL SECURITY;

-- RLS policies for installment_payments
CREATE POLICY "Internal users can view all installment payments"
ON public.installment_payments FOR SELECT
USING (public.is_internal_user(auth.uid()));

CREATE POLICY "Internal users can insert installment payments"
ON public.installment_payments FOR INSERT
WITH CHECK (public.is_internal_user(auth.uid()));

CREATE POLICY "Internal users can update installment payments"
ON public.installment_payments FOR UPDATE
USING (public.is_internal_user(auth.uid()));

CREATE POLICY "Internal users can delete installment payments"
ON public.installment_payments FOR DELETE
USING (public.is_internal_user(auth.uid()));

-- RLS policies for installment_documents
CREATE POLICY "Internal users can view all installment documents"
ON public.installment_documents FOR SELECT
USING (public.is_internal_user(auth.uid()));

CREATE POLICY "Internal users can insert installment documents"
ON public.installment_documents FOR INSERT
WITH CHECK (public.is_internal_user(auth.uid()));

CREATE POLICY "Internal users can update installment documents"
ON public.installment_documents FOR UPDATE
USING (public.is_internal_user(auth.uid()));

CREATE POLICY "Internal users can delete installment documents"
ON public.installment_documents FOR DELETE
USING (public.is_internal_user(auth.uid()));

-- Client users can view documents marked for them
CREATE POLICY "Client users can view their installment documents"
ON public.installment_documents FOR SELECT
USING (
  visibilidade IN ('cliente', 'ambos') AND
  EXISTS (
    SELECT 1 FROM public.company_installments ci
    JOIN public.company_members cm ON cm.company_id = ci.company_id
    WHERE ci.id = installment_documents.installment_id
    AND cm.user_id = auth.uid()
  )
);

-- Create indexes
CREATE INDEX idx_installment_payments_installment_id ON public.installment_payments(installment_id);
CREATE INDEX idx_installment_payments_status ON public.installment_payments(status);
CREATE INDEX idx_installment_documents_installment_id ON public.installment_documents(installment_id);
CREATE INDEX idx_installment_documents_payment_id ON public.installment_documents(payment_id);

-- Create trigger for updated_at
CREATE TRIGGER update_installment_payments_updated_at
BEFORE UPDATE ON public.installment_payments
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_installment_documents_updated_at
BEFORE UPDATE ON public.installment_documents
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Create storage bucket for installment files
INSERT INTO storage.buckets (id, name, public) VALUES ('installment-files', 'installment-files', false);

-- Storage policies for installment-files bucket
CREATE POLICY "Internal users can upload installment files"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'installment-files' AND public.is_internal_user(auth.uid()));

CREATE POLICY "Internal users can view all installment files"
ON storage.objects FOR SELECT
USING (bucket_id = 'installment-files' AND public.is_internal_user(auth.uid()));

CREATE POLICY "Internal users can update installment files"
ON storage.objects FOR UPDATE
USING (bucket_id = 'installment-files' AND public.is_internal_user(auth.uid()));

CREATE POLICY "Internal users can delete installment files"
ON storage.objects FOR DELETE
USING (bucket_id = 'installment-files' AND public.is_internal_user(auth.uid()));