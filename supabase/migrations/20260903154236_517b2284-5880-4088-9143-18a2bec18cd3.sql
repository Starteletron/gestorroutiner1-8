
REVOKE EXECUTE ON FUNCTION public.link_inbound_invoice_to_purchase() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.link_purchase_to_inbound_invoices() FROM PUBLIC, anon, authenticated;
