
-- Step 1: For SKU '1' duplicates, migrate sale_items and stock_movements from duplicate to the keeper
-- The keeper is the oldest product for SKU '1'
-- First find the keeper (oldest) for SKU '1'
DO $$
DECLARE
  v_company_id UUID := '0a55770f-856e-45ba-aa8f-2c861acf1c53';
  v_keeper_id UUID;
  v_duplicate_id UUID := 'c25814b3-074a-4ef4-bc49-a0be215b3d03';
BEGIN
  -- Get the keeper (oldest product with SKU '1' that is NOT the duplicate)
  SELECT id INTO v_keeper_id
  FROM products
  WHERE company_id = v_company_id AND sku = '1' AND id != v_duplicate_id
  ORDER BY created_at ASC
  LIMIT 1;

  -- Migrate sale_items
  UPDATE sale_items SET product_id = v_keeper_id WHERE product_id = v_duplicate_id;
  -- Migrate stock_movements
  UPDATE stock_movements SET product_id = v_keeper_id WHERE product_id = v_duplicate_id;
END $$;

-- Step 2: Delete all duplicate products (keep the oldest per SKU)
DELETE FROM products
WHERE id IN (
  SELECT id FROM (
    SELECT p.id,
      ROW_NUMBER() OVER (PARTITION BY p.sku ORDER BY p.created_at ASC) as rn
    FROM products p
    WHERE p.company_id = '0a55770f-856e-45ba-aa8f-2c861acf1c53'
    AND p.sku IS NOT NULL AND p.sku != ''
    AND p.sku IN (
      SELECT sku FROM products 
      WHERE company_id = '0a55770f-856e-45ba-aa8f-2c861acf1c53'
      AND sku IS NOT NULL AND sku != ''
      GROUP BY sku HAVING COUNT(*) > 1
    )
  ) sub WHERE rn > 1
);
