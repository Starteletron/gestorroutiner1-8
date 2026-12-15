-- Create settings table for accounting firm
CREATE TABLE public.office_settings (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  value TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.office_settings ENABLE ROW LEVEL SECURITY;

-- Only admins can manage settings
CREATE POLICY "Admins can manage office settings"
  ON public.office_settings
  FOR ALL
  USING (public.is_admin(auth.uid()));

-- Internal users can view settings
CREATE POLICY "Internal users can view office settings"
  ON public.office_settings
  FOR SELECT
  USING (public.is_internal_user(auth.uid()));

-- Create trigger for updated_at
CREATE TRIGGER update_office_settings_updated_at
  BEFORE UPDATE ON public.office_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Insert default settings
INSERT INTO public.office_settings (key, value) VALUES
  ('office_name', 'Aliar Contabilidade'),
  ('office_cnpj', null),
  ('office_logo_url', null),
  ('contact_email', 'aliarcontabilidad3@gmail.com'),
  ('contact_whatsapp', '+55 98 8505-3347'),
  ('contact_instagram', '@aliarcontabilidade_');

-- Create bucket for office assets (logos, etc)
INSERT INTO storage.buckets (id, name, public) VALUES ('office-assets', 'office-assets', true);

-- Storage policies for office assets
CREATE POLICY "Anyone can view office assets"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'office-assets');

CREATE POLICY "Admins can upload office assets"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'office-assets' AND public.is_admin(auth.uid()));

CREATE POLICY "Admins can update office assets"
  ON storage.objects FOR UPDATE
  USING (bucket_id = 'office-assets' AND public.is_admin(auth.uid()));

CREATE POLICY "Admins can delete office assets"
  ON storage.objects FOR DELETE
  USING (bucket_id = 'office-assets' AND public.is_admin(auth.uid()));