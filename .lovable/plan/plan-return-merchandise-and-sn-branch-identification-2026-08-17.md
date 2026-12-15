# Plan - Return Merchandise and SN Branch Identification

This plan addresses three main requests:
1. Adding a "Return Merchandise" (Retorno de Mercadorias) feature in the expedition tab, separate from "Cancel Sale".
2. Adding the ability to identify if a Serial Number (SN) belongs to the Matrix or a Branch in the SN control.
3. Investigating and fixing the blockage that prevents fiscal emission when stock hasn't been manually depleted yet.

## User Review Required

> [!IMPORTANT]
> The error message "não é possível fazer a expedição da nota fiscal antes de fazer o estoque" seems to come from the Spedy API or a dynamic validation. We will adjust the workflow to ensure the system doesn't block emission while waiting for manual stock movement.

## Proposed Changes

### Database
- Add `source_branch_id` column to `standalone_serials` table.
- Create `warehouse_returns` table to track returned merchandise (linked to expeditions).
- Ensure RLS policies and grants are correctly set for these new structures.

### SN Control (Frontend)
#### `StandaloneSerialsTab.tsx`
- Add a "Unidade" (Unit) selector in the SN creation/edit form.
- Show the unit name in the SN listing.
- Add filtering by unit.

#### `StandaloneSerialsImportDialog.tsx`
- Add "unidade" column to the import template and processing logic.
- Support mapping "Matriz" and branch names to `source_branch_id`.

### Warehouse Expedition (Frontend)
#### `WarehouseExpeditionTab.tsx`
- Add a new "Retornar Mercadoria" button in the list.
- Create a `ReturnMerchandiseDialog` to handle returning specific items back to stock without canceling the entire sale.
- Implement logic to revert stock levels and mark items as returned.

### Fiscal Emission Flow
#### `SolicitacoesNfeTab.tsx` & `ExpeditionFormDialog.tsx`
- Ensure that the emission request to Spedy doesn't fail if `baixa_estoque` is false.
- If the error persists, we will implement a "Pre-move" flag or adjust how Spedy receives the stock information to avoid the 400/401 errors.

## Technical Details
- **Tables**: `public.standalone_serials`, `public.warehouse_returns`, `public.warehouse_return_items`.
- **New Column**: `standalone_serials.source_branch_id`.
- **Logic**: The return feature will allow partial returns and will update `stock_quantity` in `products` (via trigger or direct update).
