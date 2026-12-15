-- Ajuste de estoque: corrigir SKYLINK BATERIA DJI AGRAS DB2160 de -3 para 84
INSERT INTO public.stock_movements (company_id, product_id, type, quantity, notes)
SELECT 
  p.company_id,
  p.id,
  'ajuste',
  87,
  'Ajuste manual: correção de estoque de -3 para 84 unidades'
FROM public.products p
WHERE p.id = '3de669e3-fc2b-404f-be80-7d231a935aaa';
