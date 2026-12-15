REVOKE ALL ON FUNCTION public.recalc_warehouse_order_fulfillment(uuid) FROM anon, authenticated;
REVOKE ALL ON FUNCTION public.tg_warehouse_fulfillment_items() FROM anon, authenticated;
REVOKE ALL ON FUNCTION public.tg_warehouse_expedition_invoice_changed() FROM anon, authenticated;