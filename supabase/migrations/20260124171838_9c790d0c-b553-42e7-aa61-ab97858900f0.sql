-- Criar tabela para logos de clientes parceiros (exibidas no site)
CREATE TABLE public.partner_logos (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  tenant_id UUID REFERENCES public.tenants(id),
  nome_empresa TEXT NOT NULL,
  logo_url TEXT NOT NULL,
  ordem INTEGER NOT NULL DEFAULT 0,
  ativo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  created_by UUID REFERENCES auth.users(id)
);

-- Habilitar RLS
ALTER TABLE public.partner_logos ENABLE ROW LEVEL SECURITY;

-- Política pública para leitura (site público precisa ver)
CREATE POLICY "Anyone can view active partner logos"
ON public.partner_logos FOR SELECT
USING (ativo = true);

-- Políticas para gerenciamento (apenas admins internos)
CREATE POLICY "Admins can insert partner logos"
ON public.partner_logos FOR INSERT
WITH CHECK (
  is_admin(auth.uid())
);

CREATE POLICY "Admins can update partner logos"
ON public.partner_logos FOR UPDATE
USING (is_admin(auth.uid()));

CREATE POLICY "Admins can delete partner logos"
ON public.partner_logos FOR DELETE
USING (is_admin(auth.uid()));

-- Trigger para updated_at
CREATE TRIGGER update_partner_logos_updated_at
BEFORE UPDATE ON public.partner_logos
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

-- Criar bucket para armazenar as logos (público para exibição no site)
INSERT INTO storage.buckets (id, name, public)
VALUES ('partner-logos', 'partner-logos', true)
ON CONFLICT (id) DO NOTHING;

-- Políticas de storage para o bucket
CREATE POLICY "Partner logos are publicly accessible"
ON storage.objects FOR SELECT
USING (bucket_id = 'partner-logos');

CREATE POLICY "Admins can upload partner logos"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'partner-logos'
  AND is_admin(auth.uid())
);

CREATE POLICY "Admins can update partner logos storage"
ON storage.objects FOR UPDATE
USING (bucket_id = 'partner-logos' AND is_admin(auth.uid()));

CREATE POLICY "Admins can delete partner logos storage"
ON storage.objects FOR DELETE
USING (bucket_id = 'partner-logos' AND is_admin(auth.uid()));