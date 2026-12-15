
CREATE OR REPLACE FUNCTION public.update_product_stock()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.type IN ('entrada', 'compra', 'importacao', 'devolucao_emprestimo', 'ajuste') AND NEW.quantity > 0 THEN
      UPDATE public.products 
      SET stock_quantity = stock_quantity + ABS(NEW.quantity),
          updated_at = now()
      WHERE id = NEW.product_id;
    ELSIF NEW.type IN ('saida', 'venda', 'emprestimo') OR (NEW.type = 'ajuste' AND NEW.quantity < 0) THEN
      UPDATE public.products 
      SET stock_quantity = stock_quantity - ABS(NEW.quantity),
          updated_at = now()
      WHERE id = NEW.product_id;
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;
