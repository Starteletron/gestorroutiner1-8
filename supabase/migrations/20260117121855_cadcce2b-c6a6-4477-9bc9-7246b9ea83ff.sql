-- Add default directory settings to office_settings
INSERT INTO public.office_settings (key, value)
VALUES ('diretorio_raiz_padrao', 'G:\Meu Drive')
ON CONFLICT (key) DO NOTHING;