CREATE TABLE public.company_commercial_contract_customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id uuid NOT NULL REFERENCES public.company_commercial_contracts(id) ON DELETE CASCADE,
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES public.pdv_customers(id) ON DELETE CASCADE,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT company_commercial_contract_customers_unique UNIQUE (contract_id, customer_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.company_commercial_contract_customers TO authenticated;
GRANT ALL ON public.company_commercial_contract_customers TO service_role;
ALTER TABLE public.company_commercial_contract_customers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authorized users can view contract customers" ON public.company_commercial_contract_customers FOR SELECT TO authenticated USING (public.can_access_company(auth.uid(), company_id) OR public.is_internal_user(auth.uid()));
CREATE POLICY "Authorized users can create contract customers" ON public.company_commercial_contract_customers FOR INSERT TO authenticated WITH CHECK (public.can_access_company(auth.uid(), company_id) OR public.is_internal_user(auth.uid()));
CREATE POLICY "Authorized users can update contract customers" ON public.company_commercial_contract_customers FOR UPDATE TO authenticated USING (public.can_access_company(auth.uid(), company_id) OR public.is_internal_user(auth.uid())) WITH CHECK (public.can_access_company(auth.uid(), company_id) OR public.is_internal_user(auth.uid()));
CREATE POLICY "Authorized users can delete contract customers" ON public.company_commercial_contract_customers FOR DELETE TO authenticated USING (public.can_access_company(auth.uid(), company_id) OR public.is_internal_user(auth.uid()));
CREATE TRIGGER company_commercial_contract_customers_updated_at BEFORE UPDATE ON public.company_commercial_contract_customers FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE INDEX company_commercial_contract_customers_company_idx ON public.company_commercial_contract_customers(company_id, customer_id);
CREATE INDEX company_commercial_contract_customers_contract_idx ON public.company_commercial_contract_customers(contract_id);

INSERT INTO public.company_commercial_contract_customers(contract_id, company_id, customer_id, created_by)
SELECT id, company_id, customer_id, created_by
FROM public.company_commercial_contracts
WHERE customer_id IS NOT NULL
ON CONFLICT (contract_id, customer_id) DO NOTHING;

ALTER TABLE public.company_contract_executions ADD COLUMN IF NOT EXISTS customer_id uuid REFERENCES public.pdv_customers(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS company_contract_executions_customer_idx ON public.company_contract_executions(company_id, customer_id);
ALTER TABLE public.lavajato_orders ADD COLUMN IF NOT EXISTS contract_id uuid REFERENCES public.company_commercial_contracts(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS lavajato_orders_contract_idx ON public.lavajato_orders(company_id, contract_id);

CREATE OR REPLACE FUNCTION public.register_contract_execution(
  p_contract_id uuid,
  p_operation_key uuid,
  p_performed_at date,
  p_due_date date,
  p_description text,
  p_payment_method text,
  p_installments integer,
  p_items jsonb,
  p_customer_id uuid DEFAULT NULL
)
RETURNS TABLE(execution_id uuid, sale_id uuid, sale_number integer, total numeric)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_contract public.company_commercial_contracts%ROWTYPE;
  v_customer public.pdv_customers%ROWTYPE;
  v_customer_id uuid;
  v_execution_id uuid;
  v_sale_id uuid;
  v_sale_number integer;
  v_subtotal numeric(14,2) := 0;
  v_discount numeric(14,2) := 0;
  v_surcharge numeric(14,2) := 0;
  v_total numeric(14,2) := 0;
  v_item jsonb;
  v_contract_item public.company_commercial_contract_items%ROWTYPE;
  v_qty numeric(14,3);
  v_unit_price numeric(14,2);
  v_item_discount numeric(14,2);
  v_item_surcharge numeric(14,2);
  v_item_total numeric(14,2);
  v_has_service boolean := false;
  v_has_product boolean := false;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sessão inválida.'; END IF;
  IF p_operation_key IS NULL THEN RAISE EXCEPTION 'Identificador da operação obrigatório.'; END IF;
  IF p_performed_at IS NULL OR p_due_date IS NULL OR p_due_date < p_performed_at THEN RAISE EXCEPTION 'Datas da execução são inválidas.'; END IF;
  IF p_installments IS NULL OR p_installments < 1 OR p_installments > 120 THEN RAISE EXCEPTION 'Quantidade de parcelas inválida.'; END IF;
  IF p_payment_method NOT IN ('dinheiro','pix','cartao_debito','cartao_credito','boleto','financiamento','transferencia','cheque','fiado','crediario','voucher','carteira_digital','outros') THEN RAISE EXCEPTION 'Forma de pagamento inválida.'; END IF;
  IF jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN RAISE EXCEPTION 'Informe ao menos um item.'; END IF;

  SELECT * INTO v_contract FROM public.company_commercial_contracts WHERE id = p_contract_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Contrato não encontrado.'; END IF;
  IF NOT public.can_access_company(auth.uid(), v_contract.company_id) AND NOT public.is_internal_user(auth.uid()) THEN RAISE EXCEPTION 'Sem acesso a este contrato.'; END IF;
  IF v_contract.status <> 'ativo' THEN RAISE EXCEPTION 'Somente contratos ativos podem gerar cobrança.'; END IF;
  IF v_contract.contract_type = 'compra' THEN RAISE EXCEPTION 'Contratos de compra não geram contas a receber.'; END IF;
  IF v_contract.end_date IS NOT NULL AND v_contract.end_date < p_performed_at THEN RAISE EXCEPTION 'Este contrato está vencido.'; END IF;

  v_customer_id := COALESCE(p_customer_id, v_contract.customer_id);
  IF v_customer_id IS NULL THEN RAISE EXCEPTION 'Selecione o cliente deste atendimento.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.company_commercial_contract_customers cc WHERE cc.contract_id=p_contract_id AND cc.company_id=v_contract.company_id AND cc.customer_id=v_customer_id) THEN RAISE EXCEPTION 'O cliente não está relacionado a este contrato.'; END IF;
  SELECT * INTO v_customer FROM public.pdv_customers WHERE id=v_customer_id AND company_id=v_contract.company_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Cliente não encontrado nesta empresa.'; END IF;

  SELECT e.id, e.sale_id, s.sale_number, e.total INTO v_execution_id, v_sale_id, v_sale_number, v_total
  FROM public.company_contract_executions e LEFT JOIN public.sales s ON s.id=e.sale_id
  WHERE e.company_id=v_contract.company_id AND e.operation_key=p_operation_key;
  IF FOUND THEN RETURN QUERY SELECT v_execution_id, v_sale_id, v_sale_number, v_total; RETURN; END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    SELECT * INTO v_contract_item FROM public.company_commercial_contract_items WHERE id=(v_item->>'contract_item_id')::uuid AND contract_id=p_contract_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Item do contrato não encontrado.'; END IF;
    v_qty := COALESCE((v_item->>'quantity')::numeric,0);
    v_unit_price := COALESCE((v_item->>'unit_price')::numeric,v_contract_item.unit_price);
    v_item_discount := COALESCE((v_item->>'discount')::numeric,0);
    v_item_surcharge := COALESCE((v_item->>'surcharge')::numeric,0);
    IF v_qty <= 0 OR v_qty > (v_contract_item.quantity-v_contract_item.executed_quantity) THEN RAISE EXCEPTION 'Quantidade inválida ou acima do saldo para %.', v_contract_item.item_name; END IF;
    IF v_unit_price < 0 OR v_item_discount < 0 OR v_item_surcharge < 0 THEN RAISE EXCEPTION 'Valores inválidos para %.', v_contract_item.item_name; END IF;
    v_item_total := round((v_qty*v_unit_price)-v_item_discount+v_item_surcharge,2);
    IF v_item_total < 0 THEN RAISE EXCEPTION 'O desconto excede o valor do item %.', v_contract_item.item_name; END IF;
    v_subtotal := v_subtotal + round(v_qty*v_unit_price,2);
    v_discount := v_discount + v_item_discount;
    v_surcharge := v_surcharge + v_item_surcharge;
    IF v_contract_item.item_type='servico' THEN v_has_service := true; ELSE v_has_product := true; END IF;
  END LOOP;
  v_total := v_subtotal-v_discount+v_surcharge;
  IF v_total <= 0 THEN RAISE EXCEPTION 'O total da cobrança deve ser maior que zero.'; END IF;

  INSERT INTO public.company_contract_executions(contract_id,company_id,customer_id,operation_key,performed_at,due_date,description,subtotal,discount,surcharge,total,installments,created_by)
  VALUES(p_contract_id,v_contract.company_id,v_customer_id,p_operation_key,p_performed_at,p_due_date,NULLIF(trim(p_description),''),v_subtotal,v_discount,v_surcharge,v_total,p_installments,auth.uid()) RETURNING id INTO v_execution_id;

  INSERT INTO public.sales(company_id,customer_id,customer_name,customer_document,subtotal,discount,total,payment_method,status,notes,sold_by,parcelas,tipo_venda,is_service_sale,due_date,amount_paid,payment_status,contract_id,contract_execution_id)
  VALUES(v_contract.company_id,v_customer_id,v_customer.nome,v_customer.cpf_cnpj,v_subtotal,v_discount,v_total,p_payment_method,'concluida',concat('Contrato ',v_contract.contract_number,CASE WHEN nullif(trim(p_description),'') IS NOT NULL THEN ' — '||trim(p_description) ELSE '' END),auth.uid(),p_installments,CASE WHEN v_contract.contract_type='convenio' THEN 'convenio' ELSE 'contrato' END,v_has_service AND NOT v_has_product,p_due_date,0,'pendente',p_contract_id,v_execution_id)
  RETURNING id, sales.sale_number INTO v_sale_id,v_sale_number;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    SELECT * INTO v_contract_item FROM public.company_commercial_contract_items WHERE id=(v_item->>'contract_item_id')::uuid FOR UPDATE;
    v_qty := (v_item->>'quantity')::numeric;
    v_unit_price := COALESCE((v_item->>'unit_price')::numeric,v_contract_item.unit_price);
    v_item_discount := COALESCE((v_item->>'discount')::numeric,0);
    v_item_surcharge := COALESCE((v_item->>'surcharge')::numeric,0);
    v_item_total := round((v_qty*v_unit_price)-v_item_discount+v_item_surcharge,2);
    INSERT INTO public.company_contract_execution_items(execution_id,contract_item_id,company_id,quantity,unit_price,discount,surcharge,total)
    VALUES(v_execution_id,v_contract_item.id,v_contract.company_id,v_qty,v_unit_price,v_item_discount,v_item_surcharge,v_item_total);
    INSERT INTO public.sale_items(sale_id,product_id,service_catalog_id,product_name,quantity,unit_price,discount,total)
    VALUES(v_sale_id,v_contract_item.product_id,v_contract_item.service_catalog_id,v_contract_item.item_name,v_qty,v_unit_price,v_item_discount,v_item_total);
    UPDATE public.company_commercial_contract_items SET executed_quantity=executed_quantity+v_qty WHERE id=v_contract_item.id;
  END LOOP;

  UPDATE public.company_contract_executions SET sale_id=v_sale_id WHERE id=v_execution_id;
  INSERT INTO public.company_contract_history(contract_id,company_id,action,description,metadata,created_by)
  VALUES(p_contract_id,v_contract.company_id,'execucao_registrada',concat('Atendimento/venda registrado para ',v_customer.nome,'. Venda #',v_sale_number),jsonb_build_object('execution_id',v_execution_id,'sale_id',v_sale_id,'customer_id',v_customer_id,'customer_name',v_customer.nome,'total',v_total,'due_date',p_due_date),auth.uid());
  RETURN QUERY SELECT v_execution_id,v_sale_id,v_sale_number,v_total;
END;
$$;
REVOKE ALL ON FUNCTION public.register_contract_execution(uuid,uuid,date,date,text,text,integer,jsonb,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.register_contract_execution(uuid,uuid,date,date,text,text,integer,jsonb,uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.register_contract_execution(uuid,uuid,date,date,text,text,integer,jsonb,uuid) TO service_role;