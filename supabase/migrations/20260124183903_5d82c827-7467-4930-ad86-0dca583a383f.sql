-- Create table for tracking user access logs
CREATE TABLE public.user_access_logs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  email TEXT,
  user_name TEXT,
  company_id UUID REFERENCES public.companies(id) ON DELETE SET NULL,
  company_name TEXT,
  ip_address TEXT,
  user_agent TEXT,
  accessed_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create index for faster queries
CREATE INDEX idx_user_access_logs_user_id ON public.user_access_logs(user_id);
CREATE INDEX idx_user_access_logs_company_id ON public.user_access_logs(company_id);
CREATE INDEX idx_user_access_logs_accessed_at ON public.user_access_logs(accessed_at DESC);

-- Enable RLS
ALTER TABLE public.user_access_logs ENABLE ROW LEVEL SECURITY;

-- Policy for internal users to view all logs
CREATE POLICY "Internal users can view all access logs"
ON public.user_access_logs
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND user_type = 'internal'
  )
);

-- Policy for inserting logs (any authenticated user can insert their own log)
CREATE POLICY "Users can insert their own access log"
ON public.user_access_logs
FOR INSERT
WITH CHECK (auth.uid() = user_id);