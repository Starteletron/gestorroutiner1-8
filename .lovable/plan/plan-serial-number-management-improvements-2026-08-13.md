# Plan - Serial Number Management Improvements

Implement product model linking for standalone serial numbers and add bulk deletion functionality to the Serial Number control.

## User Review Required

> [!IMPORTANT]
> - I will be adding a "Modelo" (Model) field to the Serial Number form. This links the SN to a predefined equipment model (from `product_models`).
> - A bulk selection column will be added to the list, allowing you to delete multiple SNs at once.
> - The import process will also be updated to support the equipment model field.

## Proposed Changes

### Database & Types
- Ensure `standalone_serials` has `product_id` and `product_name`.
- Create a `ModelSelector` component for equipment models.

### Frontend Improvements
- **Serial Number List (`StandaloneSerialsTab.tsx`):**
    - Add a checkbox column for multi-selection.
    - Add a "Excluir Selecionados" button that appears when rows are selected.
    - Update the table to show the linked model name.
- **Serial Number Form:**
    - Replace/Augment the "Nome do Produto" text field with the new `ModelSelector`.
    - Handle saving the `product_id` (model ID) to the database.
- **Import Dialog (`StandaloneSerialsImportDialog.tsx`):**
    - Add a new column "modelo" to the Excel template and parsing logic.
    - Resolve model names to IDs during import.

## Technical Details
- Use `@tanstack/react-query` mutations for bulk deletion.
- Use `supabase.rpc` or a looped delete for bulk removal if no dedicated RPC exists.
- Implement the `ModelSelector` using `shadcn/ui` `Command` and `Popover` components for a searchable dropdown.
- Update `StandaloneSerialsTab` state to track `selectedIds`.
