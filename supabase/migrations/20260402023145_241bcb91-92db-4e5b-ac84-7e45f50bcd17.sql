ALTER TABLE public.stock_movements DROP CONSTRAINT stock_movements_type_check;

ALTER TABLE public.stock_movements ADD CONSTRAINT stock_movements_type_check 
  CHECK (type = ANY (ARRAY[
    'entrada'::text, 
    'saida'::text, 
    'ajuste'::text, 
    'venda'::text, 
    'compra'::text,
    'edicao'::text,
    'criacao'::text,
    'exclusao'::text,
    'importacao'::text,
    'devolucao_emprestimo'::text,
    'emprestimo'::text
  ]));