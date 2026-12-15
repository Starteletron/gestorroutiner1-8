-- Refine viability_analyses table
ALTER TABLE public.viability_analyses 
ADD COLUMN IF NOT EXISTS current_step INTEGER DEFAULT 1,
ADD COLUMN IF NOT EXISTS progress NUMERIC DEFAULT 0,
ADD COLUMN IF NOT EXISTS client_name TEXT,
ADD COLUMN IF NOT EXISTS client_document TEXT,
ADD COLUMN IF NOT EXISTS last_modified_by UUID REFERENCES auth.users(id),
ADD COLUMN IF NOT EXISTS parecer_automatico JSONB DEFAULT '{}'::jsonb,
ADD COLUMN IF NOT EXISTS parecer_manual TEXT,
ADD COLUMN IF NOT EXISTS classification_manual BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS classification_justification TEXT,
ADD COLUMN IF NOT EXISTS presentation_mode_active BOOLEAN DEFAULT false;

-- Add history table for viability
CREATE TABLE IF NOT EXISTS public.viability_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    analysis_id UUID REFERENCES public.viability_analyses(id) ON DELETE CASCADE,
    user_id UUID REFERENCES auth.users(id),
    action TEXT NOT NULL,
    details JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ DEFAULT now()
);

DO $$ BEGIN
    ALTER TABLE public.viability_history ENABLE ROW LEVEL SECURITY;
EXCEPTION WHEN OTHERS THEN NULL; END $$;

GRANT SELECT, INSERT ON public.viability_history TO authenticated;
GRANT ALL ON public.viability_history TO service_role;

DO $$ BEGIN
    CREATE POLICY "Users can see history of their tenant's analyses" ON public.viability_history FOR SELECT TO authenticated
    USING (analysis_id IN (SELECT id FROM public.viability_analyses));
EXCEPTION WHEN OTHERS THEN NULL; END $$;

-- Add trigger for updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ language 'plpgsql';

DO $$ BEGIN
    CREATE TRIGGER update_viability_analyses_updated_at
    BEFORE UPDATE ON public.viability_analyses
    FOR EACH ROW
    EXECUTE PROCEDURE update_updated_at_column();
EXCEPTION WHEN OTHERS THEN NULL; END $$;
