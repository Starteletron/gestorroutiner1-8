
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS modalidade_bc_icms integer DEFAULT 3,
  ADD COLUMN IF NOT EXISTS reducao_bc_icms numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cst_icms_st text,
  ADD COLUMN IF NOT EXISTS modalidade_bc_icms_st integer DEFAULT 4,
  ADD COLUMN IF NOT EXISTS mva_icms_st numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS reducao_bc_icms_st numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS aliquota_icms_st numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS percentual_fcp numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS percentual_fcp_st numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS pis_bc_modalidade integer DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cofins_bc_modalidade integer DEFAULT 0;
