-- Add payment tracking columns to installment_documents
ALTER TABLE public.installment_documents 
ADD COLUMN IF NOT EXISTS pago BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS data_pagamento DATE,
ADD COLUMN IF NOT EXISTS comprovante_url TEXT;