-- Create table for multiple attachments in financial transactions
CREATE TABLE public.company_financial_transaction_attachments (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    transaction_id UUID NOT NULL REFERENCES public.company_financial_transactions(id) ON DELETE CASCADE,
    file_url TEXT NOT NULL,
    file_name TEXT,
    content_type TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.company_financial_transaction_attachments ENABLE ROW LEVEL SECURITY;

-- Create policies for access
-- Note: Assuming access is granted if the user has access to the parent transaction
-- Since we don't have a direct company_id here, we join with company_financial_transactions
CREATE POLICY "Users can view attachments of their company transactions" 
ON public.company_financial_transaction_attachments 
FOR SELECT 
USING (
    EXISTS (
        SELECT 1 FROM public.company_financial_transactions t
        WHERE t.id = transaction_id
    )
);

CREATE POLICY "Users can insert attachments to their company transactions" 
ON public.company_financial_transaction_attachments 
FOR INSERT 
WITH CHECK (
    EXISTS (
        SELECT 1 FROM public.company_financial_transactions t
        WHERE t.id = transaction_id
    )
);

CREATE POLICY "Users can delete attachments from their company transactions" 
ON public.company_financial_transaction_attachments 
FOR DELETE 
USING (
    EXISTS (
        SELECT 1 FROM public.company_financial_transactions t
        WHERE t.id = transaction_id
    )
);

-- Create trigger for updated_at
CREATE TRIGGER update_company_financial_transaction_attachments_updated_at
BEFORE UPDATE ON public.company_financial_transaction_attachments
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();