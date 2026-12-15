# Plan: Fix Merchandise Return Stock Movement Error

The `process_merchandise_return` function is failing because it tries to use the `company_id` from the expedition, which might be invalid or linked to the customer rather than the stock-owning entity, causing a foreign key violation in `warehouse_stock_movements`. We will update the logic to prioritize the `company_id` and `warehouse_id` from the original stock movement associated with the expedition item.

## User Review Required
> [!IMPORTANT]
> This change modifies the core stock return logic. It will now strictly follow the path of the original outgoing stock movement to ensure the return lands in the correct warehouse under the correct company.

## Technical Details

### 1. Database Function Update (`process_merchandise_return`)
Modify the PostgreSQL function to:
- For each item being returned, find the original 'saida' movement in `warehouse_stock_movements` linked to that `expedition_item_id`.
- Extract `company_id` and `warehouse_id` from that specific movement.
- Use these values for the new 'retorno' movement.
- Add validation to ensure the return quantity doesn't exceed the originally expedted quantity minus previous returns.
- Add logging (RAISE NOTICE) for debugging during the process.

### 2. Frontend Validation (`ReturnMerchandiseDialog.tsx`)
- Enhance the `handleReturn` logic to include better error handling and logging.
- Ensure the payload sent to the RPC is complete.

### 3. Verification Plan
- Attempt a merchandise return for an expedition.
- Verify that a new 'retorno' movement is created in `warehouse_stock_movements`.
- Verify that the `company_id` and `warehouse_id` match the original 'saida' movement.
- Verify stock levels are correctly restored in the `products` table.
