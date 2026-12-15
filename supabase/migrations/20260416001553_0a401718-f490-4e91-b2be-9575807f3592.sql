
-- Add separation tracking columns to expedition items
ALTER TABLE public.warehouse_expedition_items
  ADD COLUMN IF NOT EXISTS separado BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS separado_por UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS separado_em TIMESTAMPTZ;

-- Update the check constraint on warehouse_expeditions.status to include new statuses
-- First drop existing constraint if any
DO $$
BEGIN
  ALTER TABLE public.warehouse_expeditions DROP CONSTRAINT IF EXISTS warehouse_expeditions_status_check;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

ALTER TABLE public.warehouse_expeditions
  ADD CONSTRAINT warehouse_expeditions_status_check
  CHECK (status IN ('pendente', 'separando', 'separado', 'expedido', 'concluido'));
