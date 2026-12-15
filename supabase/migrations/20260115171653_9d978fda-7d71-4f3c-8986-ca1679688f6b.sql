-- Adicionar campo para marcar se o imposto foi pago
ALTER TABLE public.company_tax_documents 
ADD COLUMN pago BOOLEAN DEFAULT false,
ADD COLUMN data_pagamento DATE,
ADD COLUMN comprovante_url TEXT;