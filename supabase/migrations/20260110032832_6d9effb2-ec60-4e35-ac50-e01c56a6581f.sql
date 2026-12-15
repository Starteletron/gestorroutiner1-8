-- Create enum for process types
CREATE TYPE public.process_type AS ENUM (
  'abertura',
  'alteracao',
  'legalizacao',
  'baixa'
);

-- Create enum for process status
CREATE TYPE public.process_status AS ENUM (
  'novo',
  'em_andamento',
  'aguardando_cliente',
  'aguardando_orgao',
  'concluido',
  'cancelado'
);

-- Create processes table
CREATE TABLE public.company_processes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  tipo process_type NOT NULL,
  titulo TEXT NOT NULL,
  descricao TEXT,
  status process_status NOT NULL DEFAULT 'novo',
  prioridade TEXT DEFAULT 'media',
  responsavel_id UUID,
  data_inicio DATE DEFAULT CURRENT_DATE,
  data_previsao DATE,
  data_conclusao DATE,
  etapa_atual TEXT,
  observacoes TEXT,
  created_by UUID,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create process steps/checklist table
CREATE TABLE public.process_steps (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  process_id UUID NOT NULL REFERENCES public.company_processes(id) ON DELETE CASCADE,
  titulo TEXT NOT NULL,
  descricao TEXT,
  ordem INTEGER NOT NULL DEFAULT 0,
  concluido BOOLEAN DEFAULT false,
  concluido_em TIMESTAMP WITH TIME ZONE,
  concluido_por UUID,
  prazo DATE,
  observacao TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create process documents checklist (links documents to processes)
CREATE TABLE public.process_documents (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  process_id UUID NOT NULL REFERENCES public.company_processes(id) ON DELETE CASCADE,
  document_id UUID REFERENCES public.company_documents(id) ON DELETE SET NULL,
  nome TEXT NOT NULL,
  obrigatorio BOOLEAN DEFAULT true,
  status TEXT DEFAULT 'pendente',
  observacao TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create process history/timeline
CREATE TABLE public.process_history (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  process_id UUID NOT NULL REFERENCES public.company_processes(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL,
  descricao TEXT NOT NULL,
  created_by UUID,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.company_processes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.process_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.process_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.process_history ENABLE ROW LEVEL SECURITY;

-- RLS Policies for company_processes
CREATE POLICY "Admins can manage company_processes"
ON public.company_processes FOR ALL
USING (public.is_admin(auth.uid()));

CREATE POLICY "Internal users can view company_processes"
ON public.company_processes FOR SELECT
USING (public.is_internal_user(auth.uid()));

CREATE POLICY "Users with processual department can manage company_processes"
ON public.company_processes FOR ALL
USING (
  public.is_internal_user(auth.uid()) AND 
  public.user_has_department(auth.uid(), 'processual')
);

-- RLS Policies for process_steps
CREATE POLICY "Admins can manage process_steps"
ON public.process_steps FOR ALL
USING (public.is_admin(auth.uid()));

CREATE POLICY "Internal users can view process_steps"
ON public.process_steps FOR SELECT
USING (public.is_internal_user(auth.uid()));

CREATE POLICY "Users with processual department can manage process_steps"
ON public.process_steps FOR ALL
USING (
  public.is_internal_user(auth.uid()) AND 
  public.user_has_department(auth.uid(), 'processual')
);

-- RLS Policies for process_documents
CREATE POLICY "Admins can manage process_documents"
ON public.process_documents FOR ALL
USING (public.is_admin(auth.uid()));

CREATE POLICY "Internal users can view process_documents"
ON public.process_documents FOR SELECT
USING (public.is_internal_user(auth.uid()));

CREATE POLICY "Users with processual department can manage process_documents"
ON public.process_documents FOR ALL
USING (
  public.is_internal_user(auth.uid()) AND 
  public.user_has_department(auth.uid(), 'processual')
);

-- RLS Policies for process_history
CREATE POLICY "Admins can manage process_history"
ON public.process_history FOR ALL
USING (public.is_admin(auth.uid()));

CREATE POLICY "Internal users can view process_history"
ON public.process_history FOR SELECT
USING (public.is_internal_user(auth.uid()));

CREATE POLICY "Users with processual department can insert process_history"
ON public.process_history FOR INSERT
WITH CHECK (
  public.is_internal_user(auth.uid()) AND 
  public.user_has_department(auth.uid(), 'processual')
);

-- Trigger for updated_at
CREATE TRIGGER update_company_processes_updated_at
BEFORE UPDATE ON public.company_processes
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_process_steps_updated_at
BEFORE UPDATE ON public.process_steps
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();