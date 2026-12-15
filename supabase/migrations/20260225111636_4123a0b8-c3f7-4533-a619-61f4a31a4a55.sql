
CREATE TABLE public.access_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tipo text NOT NULL CHECK (tipo IN ('externo', 'interno', 'escritorio')),
  status text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'aprovado', 'rejeitado')),
  
  -- User info
  nome text NOT NULL,
  email text NOT NULL,
  telefone text,
  cpf text,
  
  -- Company lookup (for externo/interno)
  cnpj_cpf_busca text,
  company_id uuid REFERENCES public.companies(id),
  tenant_id uuid REFERENCES public.tenants(id),
  
  -- Role/position info
  cargo text,
  
  -- For tipo='escritorio' (new tenant)
  escritorio_nome text,
  escritorio_cnpj text,
  
  -- Admin notes
  motivo_rejeicao text,
  aprovado_por uuid,
  
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.access_requests ENABLE ROW LEVEL SECURITY;

-- Anyone can insert (public form)
CREATE POLICY "Anyone can create access requests"
ON public.access_requests FOR INSERT
TO anon, authenticated
WITH CHECK (true);

-- Only internal users / admins can view requests
CREATE POLICY "Internal users can view access requests"
ON public.access_requests FOR SELECT
TO authenticated
USING (
  public.is_internal_user(auth.uid()) OR public.is_admin(auth.uid())
);

-- Only admins can update (approve/reject)
CREATE POLICY "Admins can update access requests"
ON public.access_requests FOR UPDATE
TO authenticated
USING (public.is_admin(auth.uid()))
WITH CHECK (public.is_admin(auth.uid()));

-- Trigger for updated_at
CREATE TRIGGER update_access_requests_updated_at
  BEFORE UPDATE ON public.access_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();
