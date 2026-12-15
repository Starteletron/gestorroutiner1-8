-- Tabela de tomadores (clientes recorrentes para NFS-e)
CREATE TABLE public.tomadores (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  nome VARCHAR(255) NOT NULL,
  cpf_cnpj VARCHAR(20) NOT NULL,
  endereco TEXT,
  email VARCHAR(255),
  telefone VARCHAR(20),
  descricao_servico_padrao TEXT,
  valor_servico_padrao DECIMAL(15,2),
  observacoes TEXT,
  ativo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Índices
CREATE INDEX idx_tomadores_company_id ON public.tomadores(company_id);
CREATE INDEX idx_tomadores_cpf_cnpj ON public.tomadores(cpf_cnpj);

-- Enable RLS
ALTER TABLE public.tomadores ENABLE ROW LEVEL SECURITY;

-- Políticas RLS para usuários internos (contabilidade)
CREATE POLICY "Internos podem ver todos os tomadores" 
ON public.tomadores 
FOR SELECT 
USING (public.is_internal_user(auth.uid()));

CREATE POLICY "Internos podem inserir tomadores" 
ON public.tomadores 
FOR INSERT 
WITH CHECK (public.is_internal_user(auth.uid()));

CREATE POLICY "Internos podem atualizar tomadores" 
ON public.tomadores 
FOR UPDATE 
USING (public.is_internal_user(auth.uid()));

CREATE POLICY "Internos podem deletar tomadores" 
ON public.tomadores 
FOR DELETE 
USING (public.is_internal_user(auth.uid()));

-- Políticas RLS para clientes (externos)
CREATE POLICY "Clientes podem ver tomadores da sua empresa" 
ON public.tomadores 
FOR SELECT 
USING (
  EXISTS (
    SELECT 1 FROM public.company_members cm
    WHERE cm.company_id = tomadores.company_id
      AND cm.user_id = auth.uid()
      AND cm.status = 'ativo'
  )
);

CREATE POLICY "Clientes podem inserir tomadores na sua empresa" 
ON public.tomadores 
FOR INSERT 
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.company_members cm
    WHERE cm.company_id = tomadores.company_id
      AND cm.user_id = auth.uid()
      AND cm.status = 'ativo'
  )
);

CREATE POLICY "Clientes podem atualizar tomadores da sua empresa" 
ON public.tomadores 
FOR UPDATE 
USING (
  EXISTS (
    SELECT 1 FROM public.company_members cm
    WHERE cm.company_id = tomadores.company_id
      AND cm.user_id = auth.uid()
      AND cm.status = 'ativo'
  )
);

CREATE POLICY "Clientes podem deletar tomadores da sua empresa" 
ON public.tomadores 
FOR DELETE 
USING (
  EXISTS (
    SELECT 1 FROM public.company_members cm
    WHERE cm.company_id = tomadores.company_id
      AND cm.user_id = auth.uid()
      AND cm.status = 'ativo'
  )
);

-- Trigger para updated_at
CREATE TRIGGER update_tomadores_updated_at
BEFORE UPDATE ON public.tomadores
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();