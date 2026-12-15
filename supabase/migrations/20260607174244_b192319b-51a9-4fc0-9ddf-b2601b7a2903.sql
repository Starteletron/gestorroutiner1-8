CREATE TABLE IF NOT EXISTS public.demand_reads (
  user_id uuid NOT NULL,
  demand_id uuid NOT NULL REFERENCES public.company_demands(id) ON DELETE CASCADE,
  last_read_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, demand_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.demand_reads TO authenticated;
GRANT ALL ON public.demand_reads TO service_role;

ALTER TABLE public.demand_reads ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage their own demand reads" ON public.demand_reads;
CREATE POLICY "Users manage their own demand reads" ON public.demand_reads
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE INDEX IF NOT EXISTS idx_demand_reads_user ON public.demand_reads(user_id);

-- Enable realtime (idempotent)
DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.demand_comments;
  EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.company_demands;
  EXCEPTION WHEN duplicate_object THEN NULL; END;
END $$;

ALTER TABLE public.demand_comments REPLICA IDENTITY FULL;
ALTER TABLE public.company_demands REPLICA IDENTITY FULL;