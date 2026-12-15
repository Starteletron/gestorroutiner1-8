-- Criar tabela de templates de processos
CREATE TABLE IF NOT EXISTS public.process_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT,
  process_type TEXT NOT NULL, -- abertura, alteracao, legalizacao, baixa
  subtype TEXT, -- Ex: mei_para_me, mei_para_epp
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Criar tabela de etapas do template
CREATE TABLE IF NOT EXISTS public.process_template_steps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id UUID REFERENCES public.process_templates(id) ON DELETE CASCADE NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  order_index INTEGER NOT NULL DEFAULT 0,
  requires_document BOOLEAN DEFAULT false,
  document_type TEXT,
  requires_access_save BOOLEAN DEFAULT false,
  access_type TEXT,
  estimated_days INTEGER DEFAULT 1,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Criar tabela de documentos obrigatórios por template
CREATE TABLE IF NOT EXISTS public.process_template_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id UUID REFERENCES public.process_templates(id) ON DELETE CASCADE NOT NULL,
  document_name TEXT NOT NULL,
  description TEXT,
  is_mandatory BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Criar tabela para salvar acessos do processo (login/senha de órgãos)
CREATE TABLE IF NOT EXISTS public.process_accesses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  process_id UUID REFERENCES public.company_processes(id) ON DELETE CASCADE NOT NULL,
  access_type TEXT NOT NULL,
  login TEXT,
  password TEXT,
  portal_url TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Adicionar campos ao process_steps existente
ALTER TABLE public.process_steps ADD COLUMN IF NOT EXISTS template_step_id UUID REFERENCES public.process_template_steps(id);
ALTER TABLE public.process_steps ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'pendente';

-- Adicionar campo de template ao processo
ALTER TABLE public.company_processes ADD COLUMN IF NOT EXISTS template_id UUID REFERENCES public.process_templates(id);
ALTER TABLE public.company_processes ADD COLUMN IF NOT EXISTS subtype TEXT;

-- Enable RLS
ALTER TABLE public.process_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.process_template_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.process_template_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.process_accesses ENABLE ROW LEVEL SECURITY;

-- Drop policies if exist then create
DROP POLICY IF EXISTS "Templates are viewable by authenticated users" ON public.process_templates;
DROP POLICY IF EXISTS "Templates are editable by admins" ON public.process_templates;
DROP POLICY IF EXISTS "Template steps are viewable by authenticated users" ON public.process_template_steps;
DROP POLICY IF EXISTS "Template steps are editable by admins" ON public.process_template_steps;
DROP POLICY IF EXISTS "Template documents are viewable by authenticated users" ON public.process_template_documents;
DROP POLICY IF EXISTS "Template documents are editable by admins" ON public.process_template_documents;
DROP POLICY IF EXISTS "Process accesses are viewable by internal users" ON public.process_accesses;
DROP POLICY IF EXISTS "Process accesses are manageable by internal users" ON public.process_accesses;

-- Policies para templates
CREATE POLICY "Templates are viewable by authenticated users"
ON public.process_templates FOR SELECT TO authenticated USING (true);

CREATE POLICY "Templates are editable by admins"
ON public.process_templates FOR ALL TO authenticated
USING (public.is_admin(auth.uid()))
WITH CHECK (public.is_admin(auth.uid()));

-- Policies para template steps
CREATE POLICY "Template steps are viewable by authenticated users"
ON public.process_template_steps FOR SELECT TO authenticated USING (true);

CREATE POLICY "Template steps are editable by admins"
ON public.process_template_steps FOR ALL TO authenticated
USING (public.is_admin(auth.uid()))
WITH CHECK (public.is_admin(auth.uid()));

-- Policies para template documents
CREATE POLICY "Template documents are viewable by authenticated users"
ON public.process_template_documents FOR SELECT TO authenticated USING (true);

CREATE POLICY "Template documents are editable by admins"
ON public.process_template_documents FOR ALL TO authenticated
USING (public.is_admin(auth.uid()))
WITH CHECK (public.is_admin(auth.uid()));

-- Policies para process accesses
CREATE POLICY "Process accesses are viewable by internal users"
ON public.process_accesses FOR SELECT TO authenticated
USING (public.is_internal_user(auth.uid()));

CREATE POLICY "Process accesses are manageable by internal users"
ON public.process_accesses FOR ALL TO authenticated
USING (public.is_internal_user(auth.uid()))
WITH CHECK (public.is_internal_user(auth.uid()));

-- Triggers para updated_at
DROP TRIGGER IF EXISTS update_process_templates_updated_at ON public.process_templates;
DROP TRIGGER IF EXISTS update_process_accesses_updated_at ON public.process_accesses;

CREATE TRIGGER update_process_templates_updated_at
  BEFORE UPDATE ON public.process_templates
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_process_accesses_updated_at
  BEFORE UPDATE ON public.process_accesses
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();