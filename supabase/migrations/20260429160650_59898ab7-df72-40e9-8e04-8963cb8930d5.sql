-- Adiciona coluna para rastrear números de série na separação
ALTER TABLE public.warehouse_separation_items 
ADD COLUMN IF NOT EXISTS serial_number_ids UUID[] DEFAULT NULL;

-- Comentário para documentação
COMMENT ON COLUMN public.warehouse_separation_items.serial_number_ids IS 'Lista de IDs dos números de série (product_serial_numbers) vinculados a este item de separação';
