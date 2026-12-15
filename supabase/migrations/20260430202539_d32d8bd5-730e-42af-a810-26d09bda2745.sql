ALTER TABLE public.pdv_deliveries ADD COLUMN IF NOT EXISTS retirada_recebedor_cpf TEXT;
ALTER TABLE public.pdv_deliveries ADD COLUMN IF NOT EXISTS retirada_recebedor_rg TEXT;
ALTER TABLE public.pdv_deliveries ADD COLUMN IF NOT EXISTS retirada_veiculo_placa TEXT;
ALTER TABLE public.pdv_deliveries ADD COLUMN IF NOT EXISTS retirada_veiculo_modelo TEXT;
ALTER TABLE public.pdv_deliveries ADD COLUMN IF NOT EXISTS retirada_veiculo_cor TEXT;