DELETE FROM public.stock_movements 
WHERE notes LIKE '%Realizada manualmente na listagem%'
AND reference_id IN (
    SELECT id 
    FROM public.warehouse_expeditions 
    WHERE baixa_estoque = true
)
AND EXISTS (
    SELECT 1 
    FROM public.stock_movements sm2 
    WHERE sm2.reference_id = public.stock_movements.reference_id 
    AND sm2.product_id = public.stock_movements.product_id
    AND sm2.notes LIKE 'Saída automática - Expedição%'
);