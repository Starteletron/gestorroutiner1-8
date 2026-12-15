# Plan: Comprehensive Order Parametrization Tabs

Improve the order management interface by introducing a tabbed parametrization system in `OrderDetailView`. This will allow users to fill in all necessary fiscal and operational details required by Spedy, preventing rejections due to missing information.

## User Review Required

> [!IMPORTANT]
> The implementation will refactor the existing `OrderDetailView` in `src/pages/cliente/pdv/PDVPedidosSite.tsx` into a multi-tab interface. Are there any specific fiscal fields or validation rules from Bling that you want to prioritize?

## Proposed Changes

### 1. Refactor `OrderDetailView` into Tabs
- Modify `src/pages/cliente/pdv/PDVPedidosSite.tsx` to replace the scrollable layout with a `Tabs` component.
- **Geral:** Order basics (date, number, seller, status, priority).
- **Cliente:** Comprehensive customer data (including fiscal fields: Taxpayer Type, state registration, etc.).
- **Produtos:** Item list with fiscal mapping (NCM, CFOP, CEST, Origin) and SN linking.
- **Financeiro:** Detailed payment methods, installments, discounts, and boleto fees.
- **Logística:** Shipping method, carrier details, vehicle info (plate/RNTC), volumes, and weights.
- **Fiscal (Spedy):** Advanced emission settings (Operation Nature, Destination, Purpose, Presence Type).

### 2. Implementation of New Sub-components
- To keep the code manageable, I will extract logic into dedicated sub-components if needed, or structured well within the main file using helper functions.
- Add validation indicators to tab triggers (e.g., a red dot if a required fiscal field is missing).

### 3. Synchronization with Spedy Logic
- Ensure the `saveSNs` mutation (which converts site orders to sales/logistics) correctly maps these new fields to the `sales` and `pdv_deliveries` tables.

## Technical Details

- **File modified:** `src/pages/cliente/pdv/PDVPedidosSite.tsx`
- **UI Components:** `Tabs`, `TabsList`, `TabsTrigger`, `TabsContent` from shadcn.
- **State Management:** Local state within `OrderDetailView` to track pending edits before saving.
- **Database:** Uses existing `store_orders` and related tables; may require mapping to `nfe_details` JSON if the user wants to persist fiscal previews.
