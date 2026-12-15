# Plan - Fix Stock Return Foreign Key Error

The user is experiencing a foreign key violation (`warehouse_stock_movements_company_id_fkey`) when returning merchandise. This suggests that the `company_id` being passed to `warehouse_stock_movements` is either null, invalid, or doesn't match a record in the `companies` table.

## Technical Details

- **Problem:** The RPC `process_merchandise_return` fetches `company_id` from `warehouse_expeditions`. If the expedition record has an invalid or mismatched `company_id`, the subsequent insert into `warehouse_stock_movements` fails.
- **Root Cause Analysis:** 
    - The expedition might have a `company_id` that is not a primary key in `companies` (e.g., it might be referencing a branch ID that isn't in the `companies` table if the schema distinguishes them, though usually they are all in `companies`).
    - The frontend `ReturnMerchandiseDialog.tsx` passes `expedition.company_id` to `warehouse_returns`.
- **Proposed Fix:**
    - Update the RPC `process_merchandise_return` to be more robust. It should ensure that the `company_id` used for stock movements is valid.
    - If `warehouse_expeditions.company_id` is problematic, we will ensure it's correctly mapped or fallback to a valid one if possible, but the primary fix is to ensure data integrity during the return process.
    - We will also verify `ReturnMerchandiseDialog.tsx` to ensure it passes the correct data.

## Proposed Changes

### Database (PostgreSQL)

- Update `public.process_merchandise_return` to:
    1. Validate `v_company_id` before use.
    2. Ensure `created_by` is correctly handled (it already uses `p_user_id` or `auth.uid()`).
    3. Add better error handling or logging if the `company_id` is missing.

### Frontend

- **src/components/cliente/armazem/ReturnMerchandiseDialog.tsx**:
    - Add a check to ensure `expedition.company_id` is present before proceeding.
    - Ensure the UI reflects the correct state.

### Verification Plan

- Check the `companies` table to see if `dc241f0c-956f-440f-b7c1-dc82baf4c000` (from my previous query) exists.
- If the error persists, I will check the RLS policies on `warehouse_stock_movements`.
