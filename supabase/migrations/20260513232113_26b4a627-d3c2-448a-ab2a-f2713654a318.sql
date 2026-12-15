-- Função para processar movimentação de estoque na expedição
CREATE OR REPLACE FUNCTION public.warehouse_expedition_stock_movement()
RETURNS TRIGGER AS $$
BEGIN
  -- Sempre que uma expedição for concluída (ou inserida como concluída)
  IF NEW.status = 'concluido' THEN
    INSERT INTO public.stock_movements (company_id, product_id, type, quantity, reference_id, created_by, notes)
    SELECT 
      NEW.company_id, 
      i.product_id, 
      'saida', 
      i.quantity, 
      NEW.id, 
      NEW.created_by,
      'Saída automática - Expedição NF ' || COALESCE(NEW.numero_nota, NEW.id::text)
    FROM public.warehouse_expedition_items i
    WHERE i.expedition_id = NEW.id AND i.product_id IS NOT NULL;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger para execuções após inserção (para novas expedições)
CREATE TRIGGER trg_warehouse_expedition_stock_insert
AFTER INSERT ON public.warehouse_expeditions
FOR EACH ROW
EXECUTE FUNCTION public.warehouse_expedition_stock_movement();

-- Trigger para execuções após atualização (caso o status mude para concluído depois)
CREATE TRIGGER trg_warehouse_expedition_stock_update
AFTER UPDATE OF status ON public.warehouse_expeditions
FOR EACH ROW
WHEN (NEW.status = 'concluido' AND (OLD.status IS NULL OR OLD.status <> 'concluido'))
EXECUTE FUNCTION public.warehouse_expedition_stock_movement();