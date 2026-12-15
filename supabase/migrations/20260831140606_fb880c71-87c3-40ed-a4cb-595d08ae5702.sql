-- NF 121 pertence ao pedido V014 (venda #24 / COT-2026-000045)
UPDATE public.warehouse_expeditions
SET warehouse_order_id = 'c8594c4b-63e3-43a8-bdd3-47a2667a78a7'
WHERE id = 'c16586ce-ce64-46fd-82b1-4d06e46628d0';

-- NF 120 pertence ao pedido V012 (venda #25 / COT-2026-000042)
UPDATE public.warehouse_expeditions
SET warehouse_order_id = 'b376b30b-519f-402a-8972-a1055ccd7bc6'
WHERE id = 'c27834de-6e6a-4731-942a-71a4cded15bd';

-- V014 já foi expedido
UPDATE public.warehouse_orders
SET status = 'entregue',
    delivered_at = COALESCE(delivered_at, now()),
    updated_at = now()
WHERE id = 'c8594c4b-63e3-43a8-bdd3-47a2667a78a7';