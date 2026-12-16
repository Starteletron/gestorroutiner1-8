Keep the revenue classification for Lava-Jato payments on each sale and order, not only in mutable payment settings, so past reports remain stable when methods change.
Keep monthly opening bank balance and physical cash opening balance separate; only paid transactions explicitly marked as cash contribute to physical cash, so legacy entries without a payment method are not guessed.
Store references to private Supabase files as bucket-prefixed object paths and generate signed URLs only when viewing, so saved attachments do not expire.
The Lava-Jato client area owns its internal navigation shell; hide the generic Meu Site header and tabs there to avoid duplicated navigation.
Persist every split Lava-Jato payment as an immutable snapshot on its order and sale, and record each split separately in receivables and finance.
- WhatsApp: all provider-specific code lives only in supabase/functions/_shared/whatsapp/uazapi.provider.ts behind the WhatsAppProvider interface; the backend resolves the connection (TENANT/COMPANY) server-side and only Edge Functions (service role) write WhatsApp tables — so providers are swappable and the browser never sees tokens.

- Lava-Jato operations shared by the operator app and administrative queue live in LavaJatoOrderOperations and useLavaJatoOperations; use the existing scoped RPCs for starting washing/stages and changing services, so database validation and commission snapshots remain authoritative.
- Lava-Jato commission reports aggregate stored order/item amounts, not current employee rates; rate changes go through save_employee_commission_types because it enforces authorization and recalculates history.
- Lava-Jato inspection photos use the private lavajato-photos bucket with company-prefixed paths; persist bucket-prefixed references and sign only when displaying to keep attachments private and durable.
- Page through Lava-Jato order reads with stable ordering so the API row cap cannot silently truncate history and commission reports.
- Lava-Jato contract pricing and discount at order opening come from contractServicePrice/contractDiscount in src/lib/lavajato-rules.ts, mirroring change_lavajato_order_service, so the opening total and a later service change agree; contract orders are always opened as fiado because payment only keeps the contract link on fiado.
- Payroll math (total, KPI, Lava-Jato commission per employee, diária days) lives in src/lib/payroll-rules.ts and is fed by stored order/item commission amounts, so the Salários tab and the Lava-Jato commission report cannot diverge.
- Pages under /cliente are mounted twice by ClientLayout (desktop and mobile copies); build label/input ids with useId so a label never targets the hidden copy.

- Salary payment details live in PayrollPaymentSheet; register payments through record_payroll_payment with a retry-stable operation ID, and derive paid/balance from linked financial transactions to preserve existing payment history.
- PayrollEmployeeActivity shows completed wash details for the sheet's competence period; payroll-activity helpers identify actual employees and use stored commissions, so others' work is not attributed to the selected employee.
- Salary sheet daily filters apply to payment history and washing completion dates (Brasília, inclusive); payment balances always use all linked paid transactions, so filtering cannot reopen paid debt.
- Contas a Receber rules (overdue/partial status, filters, totals, receipt validation) live in src/lib/receivables.ts; the tab merges fiado sales, expedition notes and financial titles with reference_type conta_receber/assinatura_cliente, so contract titles are never hidden.
- A partial receipt of a financial title inserts a paid copy whose description ends with " (recebimento parcial)" and lowers the open title; reversals go through reverse_receivable_payment, which undoes exactly that shape.
- Contas a Receber lists one row per contract (by contract title) or per client without contract, keyed by receivableGroupKey; clicking opens ReceivableClientSheet (local open state, because /cliente pages mount twice) with that row's washes/titles for receipt.
- Missing receivable contract links are resolved for display by contractForServices using exact catalog IDs, all items and a unique same-company contract; preserve explicit sale/order/execution links and never infer from client/name/price, so avulsa washes remain separate. Open balances and receipts use the same rule without rewriting history.
- A service the owner confirms as belonging to a contract is added as a real contract item in the database, never hardcoded in the frontend, so receivables, pricing and the contract screen agree.

- ReceivableClientSheet renders open notes and receipts as tables with always-visible details, so users can compare washes without expanding records.
- Quote PDF item prices and totals come from the stored discounted line total; matrix/branch sections have scoped totals and never show a combined grand total when separated, with quote-level charges prorated by subtotal.

- ClientMobileOverview owns presentational month and financial cards; scope client mobile tokens to ClientLayout mobile and its bottom navigation to preserve desktop and internal screens.
- FinanceiroResumoEnxuto opts into client mobile presentation through mobileMode; keep its existing calculations and default internal presentation unchanged.
- Client mobile screens (Notas Fiscais, Impostos, Armazém) reuse ClientMobileHeader/Stat/Tile and the client-mobile-* tone classes; their grouping rules live in src/lib/client-mobile-rules.ts and each screen keeps its desktop markup behind lg, so the computer layout and existing actions stay untouched.
- Screens with their own mobile header are listed in ClientLayout's hidden-header condition; the bottom navigation's fourth slot is contextual (Despesas, Impostos, Armazém) and Notas Fiscais takes the centre slot, to avoid duplicated headers.

- Show the expected payment selector before service/addon selection in the operator app and first in the PDV opening card; focus it on missing-payment validation so required input is never hidden below other fields.
- The image that identifies a Lava-Jato wash comes from washKind in src/lib/lavajato-vehicle-types.ts, rendered by LavaJatoVehicleImage: an order with neither plate nor vehicle is a non-vehicle item (rug etc.), otherwise the registered vehicle type; no extra column is needed, so existing orders are identified too.
- The Lava-Jato operator app owns the document dark class while mounted (it re-applies it against ClientThemeProvider), so its own light/dark choice is not overridden by the client-area theme.

- Central SEFAZ (/app/central-sefaz) and Central de Mensagens (/app/mensagens) take labels, totals, filters and template variables from src/lib/central-rules.ts; SEFAZ competence is stored as MMAAAA, so convert the month filter with monthToCompetencia.
- The Edge Functions sefaz-central, fiscal-client-messages and honorarios-auto-billing run in the backend on a schedule but their source is not in this repo: never create or deploy functions with those names, and never call them with a guessed payload; the frontend only reads their tables and writes fiscal_client_messages rows.
- Default WhatsApp templates (is_default) are shared by every office: the UI never edits or deletes them, it duplicates them into a template owned by the office.
- The Fiscal company screen's invoice-movement notice counts notes through src/lib/fiscal-movement.ts (SEFAZ captures, received, issued and attached notes; same access key counted once; cancelled/rejected excluded), and its "Mensagens ao Cliente" tab reuses ClientNoticesTab with lockedCompany, so it never diverges from the Central de Mensagens.
- PDV customer search matches through src/lib/customer-search.ts (accent/case/space-insensitive, any word order, document and phone digits) with the customer id as the cmdk value and the search text in keywords; tomadores without a PDV record are listed too and become a pdv_customers row when picked, because sales.customer_id only references pdv_customers.
