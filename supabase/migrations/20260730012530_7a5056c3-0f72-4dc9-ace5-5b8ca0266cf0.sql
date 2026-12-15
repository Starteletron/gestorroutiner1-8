GRANT USAGE, SELECT ON SEQUENCE public.sales_sale_number_seq TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.store_order_number_seq TO authenticated, anon;
GRANT USAGE, SELECT ON SEQUENCE public.client_request_protocol_seq TO authenticated;
GRANT ALL ON SEQUENCE public.sales_sale_number_seq, public.store_order_number_seq, public.client_request_protocol_seq TO service_role;