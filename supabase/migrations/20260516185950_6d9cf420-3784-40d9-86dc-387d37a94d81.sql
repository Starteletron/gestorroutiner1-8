-- Create waveerp_integrations table
CREATE TABLE IF NOT EXISTS public.waveerp_integrations (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    server_url TEXT NOT NULL,
    wave_username TEXT NOT NULL,
    wave_password TEXT NOT NULL,
    connection_status TEXT DEFAULT 'disconnected',
    last_connected_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    UNIQUE(company_id)
);

-- Enable RLS
ALTER TABLE public.waveerp_integrations ENABLE ROW LEVEL SECURITY;

-- Create policies
CREATE POLICY "Users can view their company's WaveERP integration"
ON public.waveerp_integrations
FOR SELECT
USING (company_id IN (SELECT id FROM public.companies));

CREATE POLICY "Users can insert their company's WaveERP integration"
ON public.waveerp_integrations
FOR INSERT
WITH CHECK (company_id IN (SELECT id FROM public.companies));

CREATE POLICY "Users can update their company's WaveERP integration"
ON public.waveerp_integrations
FOR UPDATE
USING (company_id IN (SELECT id FROM public.companies));

CREATE POLICY "Users can delete their company's WaveERP integration"
ON public.waveerp_integrations
FOR DELETE
USING (company_id IN (SELECT id FROM public.companies));

-- Add trigger for updated_at
CREATE OR REPLACE FUNCTION public.update_waveerp_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_waveerp_integrations_updated_at
BEFORE UPDATE ON public.waveerp_integrations
FOR EACH ROW
EXECUTE FUNCTION public.update_waveerp_updated_at_column();