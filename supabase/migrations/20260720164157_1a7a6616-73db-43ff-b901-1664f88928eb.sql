
DO $$ 
BEGIN 
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='company_unsolicited_invoices' AND column_name='tipo_fiscal') THEN
    ALTER TABLE public.company_unsolicited_invoices ADD COLUMN tipo_fiscal text CHECK (tipo_fiscal IN ('servico', 'comercio'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='company_unsolicited_invoices' AND column_name='tipo_operacao') THEN
    ALTER TABLE public.company_unsolicited_invoices ADD COLUMN tipo_operacao text CHECK (tipo_operacao IN ('entrada', 'saida'));
  END IF;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.company_unsolicited_invoices TO authenticated;
GRANT ALL ON public.company_unsolicited_invoices TO service_role;
