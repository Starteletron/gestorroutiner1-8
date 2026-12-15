
-- Add FGTS column to payroll_items
ALTER TABLE public.payroll_items ADD COLUMN IF NOT EXISTS fgts numeric DEFAULT 0;

-- Add INSS patronal column (employer portion)
ALTER TABLE public.payroll_items ADD COLUMN IF NOT EXISTS inss_patronal numeric DEFAULT 0;
