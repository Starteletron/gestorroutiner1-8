import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  ArrowLeft,
  BarChart3,
  Calendar,
  Car,
  Check,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  Droplets,
  FileText,
  Layers,
  LayoutGrid,
  List,
  Package,
  Search,
  Store,
  User,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useBranchModules } from "@/hooks/useBranchModules";
import { useCompanyHasLavaJato } from "@/hooks/useLavaJatoPayroll";
import { useModuleWriteAccess } from "@/hooks/useModuleWriteAccess";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { cn } from "@/lib/utils";
import { withFiscalDefaults } from "@/lib/fiscal-defaults";
import { OrderDetailView } from "@/pages/cliente/pdv/PDVPedidosSite";
import EmitServiceInvoiceDialog, { type ServiceInvoicePrefill } from "@/components/fiscal/EmitServiceInvoiceDialog";
import BatchEmitInvoiceDialog from "@/components/app/financeiro/BatchEmitInvoiceDialog";
import BatchEmitServiceInvoiceDialog from "@/components/app/financeiro/BatchEmitServiceInvoiceDialog";
import PedidosKanbanBoard from "./PedidosKanbanBoard";
import LavaJatoContractBadge from "@/components/lavajato/LavaJatoContractBadge";
import PedidosReportDialog from "./PedidosReportDialog";
import KanbanInvoiceDialog, { extractInvoiceInfo, type EmittedInvoiceInfo } from "./KanbanInvoiceDialog";
import {
  buildCanceledInvoiceGroups,
  buildContractOptions,
  buildCustomerOptions,
  buildInvoiceOrder,
  buildLavajatoGroups,
  buildServiceInvoiceDescription,
  buildSaleGroups,
  deliveryLabel,
  formatBRL,
  getColumnConfig,
  groupContractFilterKey,
  groupCustomerFilterKey,
  groupItemCount,
  groupMatchesDateFilter,
  groupMatchesSearch,
  groupMonthKey,
  groupOrders,
  groupPrimaryProduct,
  groupTomador,
  groupTomadorCustomerId,
  groupsIssuerCompanyId,
  hasIssuedInvoice,
  isEligibleForBatch,
  isServiceGroup,
  mergeGroups,
  mergeItemsForUnified,
  monthRangeBounds,
  paymentLabel,
  recentMonthKeys,
  unifyBlockReason,
  type KanbanOrderGroup,
  type KanbanStatus,
} from "./pedidos-kanban-utils";

type ViewMode = "kanban" | "lista";

const LAVAJATO_ACTIVE_STATUSES = ["aguardando", "em_lavagem", "pausada", "aguardando_retirada"];

const LAVAJATO_STATUS_BY_KANBAN: Record<KanbanStatus, string> = {
  pendente: "aguardando",
  confirmado: "aguardando",
  nf_emitida: "aguardando",
  em_preparacao: "em_lavagem",
  enviado: "aguardando_retirada",
  entregue: "finalizada",
  cancelado: "cancelada",
};

const originMeta = (group: KanbanOrderGroup, hasLavajato = true) => {
  if (group.origem === "fiscal_invoice") {
    return { label: "Nota fiscal", icon: FileText, color: "#ef4444" };
  }
  if (hasLavajato && (group.origem === "lavajato" || group.tipo_venda === "lava-jato")) {
    return { label: "Lava-Jato", icon: Droplets, color: "#0ea5e9" };
  }
  if (group.origem === "sale") return { label: "PDV", icon: Store, color: "#8b5cf6" };
  return { label: "Site", icon: Package, color: "#10b981" };
};

/** Detalhe de uma nota fiscal cancelada sem pedido comercial vinculado. */
const CanceledInvoiceDetail = ({
  group,
  onBack,
  isDark,
  theme,
}: {
  group: KanbanOrderGroup;
  onBack: () => void;
  isDark: boolean;
  theme: any;
}) => (
  <div className="space-y-4">
    <div className="flex items-center gap-3">
      <Button type="button" size="sm" variant="outline" onClick={onBack} className="h-8 gap-1.5 text-xs">
        <ArrowLeft className="h-3.5 w-3.5" /> Voltar
      </Button>
      <span className={cn("font-mono text-sm font-semibold", theme.textPrimary)}>
        {group.order_number || "Nota fiscal"}
      </span>
      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-red-500/15 text-red-600">
        Cancelada
      </span>
    </div>

    <div
      className={cn(
        "rounded-xl border p-4 space-y-3",
        isDark ? "bg-white/[0.02] border-white/10" : "bg-white border-slate-200",
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className={cn("text-sm font-bold", theme.textPrimary)}>
          {group.customer?.nome || "Tomador não informado"}
        </span>
        {group.customer?.cpf_cnpj && (
          <span className={cn("text-xs", theme.textSecondary)}>{group.customer.cpf_cnpj}</span>
        )}
      </div>

      <div className={cn("rounded-lg border divide-y", isDark ? "border-white/10 divide-white/10" : "border-slate-200 divide-slate-200")}>
        {group.items.map((item: any) => (
          <div key={item.id} className="flex items-center justify-between gap-3 px-3 py-2 text-xs">
            <span className={theme.textPrimary}>{item.produto_nome || "Nota fiscal"}</span>
            <span className={cn("font-semibold", theme.textPrimary)}>{formatBRL(item.preco_total)}</span>
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between gap-3 flex-wrap">
        <span className={cn("text-xs", theme.textSecondary)}>
          Cancelada em {format(new Date(group.date), "dd/MM/yyyy HH:mm", { locale: ptBR })}
        </span>
        <span className={cn("text-base font-bold", theme.textPrimary)}>{formatBRL(group.totalPrice)}</span>
      </div>

      {group.nota_fiscal_url && (
        <a
          href={group.nota_fiscal_url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-red-600 hover:underline"
        >
          <FileText className="h-3.5 w-3.5" /> Abrir DANFE / nota
        </a>
      )}
    </div>
  </div>
);

const LavajatoOrderDetail = ({
  group,
  onBack,
  isDark,
  theme,
}: {
  group: KanbanOrderGroup;
  onBack: () => void;
  isDark: boolean;
  theme: any;
}) => {
  const cfg = getColumnConfig(group.status);
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Button type="button" size="sm" variant="outline" onClick={onBack} className="h-8 gap-1.5 text-xs">
          <ArrowLeft className="h-3.5 w-3.5" /> Voltar
        </Button>
        <span className={cn("font-mono text-sm font-semibold", theme.textPrimary)}>
          #{group.order_number || "—"}
        </span>
        <span
          className="text-[10px] font-semibold px-2 py-0.5 rounded-full"
          style={{ backgroundColor: `${cfg.color}22`, color: cfg.color }}
        >
          {cfg.label}
        </span>
      </div>

      <div
        className={cn(
          "rounded-xl border p-4 space-y-3",
          isDark ? "bg-white/[0.02] border-white/10" : "bg-white border-slate-200",
        )}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className={cn("text-sm font-bold", theme.textPrimary)}>
            {group.customer?.nome || "Cliente não informado"}
          </span>
          {group.customer?.telefone && (
            <span className={cn("text-xs", theme.textSecondary)}>{group.customer.telefone}</span>
          )}
          {group.placa && (
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[11px] font-bold tracking-wider",
                isDark ? "border-sky-400/30 bg-sky-400/10 text-sky-300" : "border-sky-300 bg-sky-50 text-sky-700",
              )}
            >
              <Car className="h-3 w-3" /> {group.placa}
            </span>
          )}
          {group.contract_id && (
            <LavaJatoContractBadge
              contractId={group.contract_id}
              contractName={[group.contract_number, group.contract_title].filter(Boolean).join(" · ") || null}
              showName={false}
            />
          )}
        </div>

        <div className={cn("rounded-lg border divide-y", isDark ? "border-white/10 divide-white/10" : "border-slate-200 divide-slate-200")}>
          {group.items.map((item: any) => (
            <div key={item.id} className="flex items-center justify-between gap-3 px-3 py-2 text-xs">
              <span className={theme.textPrimary}>
                {Number(item.quantidade || 1)}x {item.produto_nome || "Serviço"}
              </span>
              <span className={cn("font-semibold", theme.textPrimary)}>{formatBRL(item.preco_total)}</span>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between gap-3 flex-wrap">
          <span className={cn("text-xs", theme.textSecondary)}>
            {format(new Date(group.date), "dd/MM/yyyy HH:mm", { locale: ptBR })} ·{" "}
            {paymentLabel(group.forma_pagamento)}
          </span>
          <span className={cn("text-base font-bold", theme.textPrimary)}>{formatBRL(group.totalPrice)}</span>
        </div>

        {group.contract_id && (
          <div
            className={cn(
              "rounded-lg border px-3 py-2 text-xs flex flex-wrap items-center gap-2",
              isDark ? "border-violet-400/30 bg-violet-400/10 text-violet-200" : "border-violet-300 bg-violet-50 text-violet-700",
            )}
          >
            <FileText className="h-3.5 w-3.5 shrink-0" />
            <span className="font-semibold">
              Contrato {group.contract_number || ""}
              {group.contract_title ? ` · ${group.contract_title}` : ""}
            </span>
            {group.issuer_company_name && (
              <span className="opacity-90">— NF emitida por {group.issuer_company_name}</span>
            )}
            {group.contract_counterparty_name && (
              <span className="w-full opacity-90">
                Tomador da nota: {group.contract_counterparty_name}
                {group.contract_counterparty_document ? ` · ${group.contract_counterparty_document}` : ""}
              </span>
            )}
          </div>
        )}

        {group.observacao && (
          <p className={cn("text-xs", theme.textSecondary)}>Observações: {group.observacao}</p>
        )}
      </div>
    </div>
  );
};

const PedidosKanbanPage = () => {
  const { selectedCompany } = useClient();
  const { theme, isDark } = useClientThemeClasses();
  const { canWrite } = useModuleWriteAccess();
  const queryClient = useQueryClient();
  const companyId = selectedCompany?.id;

  const { branches } = useBranchModules(["pdv", "vendas"]);
  const { data: hasLavajato = false } = useCompanyHasLavaJato(companyId);
  const scopedCompanyIds = useMemo(() => {
    const ids = new Set<string>();
    if (companyId) ids.add(companyId);
    branches.forEach((b: any) => b?.branchId && ids.add(b.branchId));
    return Array.from(ids);
  }, [companyId, branches]);

  const [search, setSearch] = usePersistentFilter<string>("PDVPedidosSite:search", "");
  const [viewMode, setViewMode] = usePersistentFilter<ViewMode>("PDVPedidosSite:viewMode", "kanban");
  const [monthFilter, setMonthFilter] = usePersistentFilter<string>(
    "PDVPedidosSite:monthFilter:v2",
    groupMonthKey(new Date().toISOString()),
  );
  const [customerFilter, setCustomerFilter] = usePersistentFilter<string>("PDVPedidosSite:customerFilter", "todos");
  const [contractFilter, setContractFilter] = usePersistentFilter<string>("PDVPedidosSite:contractFilter", "todos");
  const [daysFilter, setDaysFilter] = usePersistentFilter<string>("PDVPedidosSite:daysFilter", "todos");
  const [customFrom, setCustomFrom] = usePersistentFilter<string>("PDVPedidosSite:daysFrom", "");
  const [customTo, setCustomTo] = usePersistentFilter<string>("PDVPedidosSite:daysTo", "");
  const [customerPickerOpen, setCustomerPickerOpen] = useState(false);
  const [contractPickerOpen, setContractPickerOpen] = useState(false);
  const [selectedGroup, setSelectedGroup] = useState<KanbanOrderGroup | null>(null);
  const [reportOpen, setReportOpen] = useState(false);

  // Emissão fiscal
  const [invoiceTargetGroups, setInvoiceTargetGroups] = useState<KanbanOrderGroup[] | null>(null);
  const [invoiceDialogOpen, setInvoiceDialogOpen] = useState(false);
  const [serviceInvoiceOpen, setServiceInvoiceOpen] = useState(false);
  const [servicePrefill, setServicePrefill] = useState<ServiceInvoicePrefill | undefined>(undefined);
  const [serviceTargetGroups, setServiceTargetGroups] = useState<KanbanOrderGroup[]>([]);
  /** Empresa emitente da NFS-e (empresa do contrato quando o serviço tem contrato). */
  const [serviceIssuerCompanyId, setServiceIssuerCompanyId] = useState<string | null>(null);
  const [batchProductOpen, setBatchProductOpen] = useState(false);
  const [batchServiceOpen, setBatchServiceOpen] = useState(false);
  const [pendingServiceBatch, setPendingServiceBatch] = useState(false);

  // Seleção em lote
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);

  const canEditOrders = canWrite("gestao_pedidos") || canWrite("financeiro") || canWrite("pdv");

  const { data: source = { storeOrders: [], sales: [], lavajatoActive: [], lavajatoBySaleId: {}, canceledInvoices: [] }, isLoading } = useQuery({
    queryKey: ["store-orders", scopedCompanyIds.join(","), monthFilter],
    queryFn: async () => {
      if (scopedCompanyIds.length === 0) {
        return { storeOrders: [], sales: [], lavajatoActive: [], lavajatoBySaleId: {}, canceledInvoices: [] };
      }

      // Intervalo do mês selecionado (fuso local) para filtrar direto no banco.
      const monthBounds = monthRangeBounds(monthFilter);
      const monthLimit = monthBounds ? 1000 : 500;

      const SALES_SELECT = `id, company_id, sale_number, customer_id, customer_name, customer_document,
             total, payment_method, parcelas, status, payment_status, pipeline_stage, notes, created_at, updated_at, quote_id,
             tipo_venda, is_service_sale, fiscal_scenario_id, contract_id,
             spedy_invoice_status, spedy_invoice_number, spedy_invoice_pdf_url,
             nota_fiscal_url, nota_fiscal_numero, nota_fiscal_chave,
             sale_items(id, product_id, service_catalog_id, product_name, quantity, unit_price, discount, total, source_company_id),
             company_salespeople(nome),
             pdv_customers:customer_id(nome, telefone, email, cpf_cnpj)`;

      const LAVAJATO_SELECT =
        "id, company_id, numero, status, total, placa, vehicle_id, cliente_nome, customer_id, forma_pagamento, forma_pagamento_prevista, pago, pagamento_status, observacoes, comprovante_url, entrada_at, created_at, updated_at, sale_id, contract_id, nota_fiscal_numero, nota_fiscal_url, nota_fiscal_chave, lavajato_order_items(id, tipo, nome, quantidade, preco_unitario, total)";

      // No mês selecionado as lavagens finalizadas também entram (são as que
      // geram faturamento pendente de nota); em "todos" ficam só as ativas.
      const lavajatoStatuses = monthBounds
        ? [...LAVAJATO_ACTIVE_STATUSES, "finalizada"]
        : LAVAJATO_ACTIVE_STATUSES;

      let storeOrdersQuery = supabase
        .from("store_orders")
        .select(
          "id, order_number, produto_nome, quantidade, preco_unitario, preco_total, product_id, created_at, updated_at, customer_id, forma_entrega, forma_pagamento, status, company_id, comprovante_url, nota_fiscal_url, nota_fiscal_numero, observacao, pdv_customers(nome, telefone, email, cpf_cnpj)",
        )
        .in("company_id", scopedCompanyIds);
      if (monthBounds) {
        storeOrdersQuery = storeOrdersQuery
          .gte("created_at", monthBounds.start)
          .lte("created_at", monthBounds.end);
      }
      storeOrdersQuery = storeOrdersQuery
        .order("created_at", { ascending: false })
        .limit(monthLimit);

      let salesQuery = supabase
        .from("sales")
        .select(SALES_SELECT)
        .in("company_id", scopedCompanyIds);
      if (monthBounds) {
        salesQuery = salesQuery.gte("created_at", monthBounds.start).lte("created_at", monthBounds.end);
      }
      salesQuery = salesQuery.order("created_at", { ascending: false }).limit(monthLimit);

      let lavajatoActiveQuery = supabase
        .from("lavajato_orders")
        .select(LAVAJATO_SELECT)
        .in("company_id", scopedCompanyIds)
        .in("status", lavajatoStatuses);
      if (monthBounds) {
        lavajatoActiveQuery = lavajatoActiveQuery
          .gte("created_at", monthBounds.start)
          .lte("created_at", monthBounds.end);
      }
      lavajatoActiveQuery = lavajatoActiveQuery.order("created_at", { ascending: false }).limit(monthLimit);

      // Vendas canceladas fora da janela das mais recentes: sem esta consulta o
      // cartão desaparecia de "NF Emitida" e não aparecia em "Cancelados".
      let canceledSalesQuery = supabase
        .from("sales")
        .select(SALES_SELECT)
        .in("company_id", scopedCompanyIds)
        .or(
          "status.in.(cancelada,cancelado),pipeline_stage.eq.cancelado,spedy_invoice_status.in.(canceled,cancelled,cancelada,cancelado)",
        );
      if (monthBounds) {
        // Cancelamento pode acontecer em outro mês: considera a data de atualização.
        canceledSalesQuery = canceledSalesQuery
          .gte("updated_at", monthBounds.start)
          .lte("updated_at", monthBounds.end);
      }
      canceledSalesQuery = canceledSalesQuery.order("updated_at", { ascending: false }).limit(monthLimit);

      // Ordens do Lava-Jato canceladas (a consulta principal só traz as ativas).
      let canceledLavajatoQuery = supabase
        .from("lavajato_orders")
        .select(LAVAJATO_SELECT)
        .in("company_id", scopedCompanyIds)
        .in("status", ["cancelada", "cancelado"]);
      if (monthBounds) {
        canceledLavajatoQuery = canceledLavajatoQuery
          .gte("updated_at", monthBounds.start)
          .lte("updated_at", monthBounds.end);
      }
      canceledLavajatoQuery = canceledLavajatoQuery.order("updated_at", { ascending: false }).limit(monthLimit);

      // Notas fiscais oficialmente canceladas (NF-e e NFS-e), inclusive avulsas.
      let canceledInvoicesQuery = supabase
        .from("fiscal_invoices")
        .select(
          "id, company_id, invoice_number, invoice_type, status, amount, description, receiver_name, receiver_document, customer_id, pdf_url, access_key, canceled_at, created_at, origin_id, origin_type",
        )
        .in("company_id", scopedCompanyIds)
        .in("status", ["canceled", "cancelled", "cancelada", "cancelado"]);
      if (monthBounds) {
        canceledInvoicesQuery = canceledInvoicesQuery
          .gte("canceled_at", monthBounds.start)
          .lte("canceled_at", monthBounds.end);
      }
      canceledInvoicesQuery = canceledInvoicesQuery.order("canceled_at", { ascending: false }).limit(monthLimit);

      const [storeOrdersRes, salesRes, lavajatoActiveRes, canceledSalesRes, canceledLavajatoRes, canceledInvoicesRes] =
        await Promise.all([
          storeOrdersQuery,
          salesQuery,
          lavajatoActiveQuery,
          canceledSalesQuery,
          canceledLavajatoQuery,
          canceledInvoicesQuery,
        ]);

      if (storeOrdersRes.error) throw storeOrdersRes.error;
      if (salesRes.error) throw salesRes.error;
      if (lavajatoActiveRes.error) throw lavajatoActiveRes.error;

      const salesById = new Map<string, any>();
      ((salesRes.data || []) as any[]).forEach((s) => salesById.set(s.id, s));
      ((canceledSalesRes.data || []) as any[]).forEach((s) => {
        if (!salesById.has(s.id)) salesById.set(s.id, s);
      });
      const sales = Array.from(salesById.values());

      const lavajatoById = new Map<string, any>();
      ((lavajatoActiveRes.data || []) as any[]).forEach((o) => lavajatoById.set(o.id, o));
      ((canceledLavajatoRes.data || []) as any[]).forEach((o) => {
        if (!lavajatoById.has(o.id)) lavajatoById.set(o.id, o);
      });
      const lavajatoActive = Array.from(lavajatoById.values());

      const saleIds = sales.map((s) => s.id).filter(Boolean);
      const storeOrders = (storeOrdersRes.data || []) as any[];

      let lavajatoBySaleId: Record<string, any> = {};
      if (saleIds.length > 0) {
        const { data: linked } = await supabase
          .from("lavajato_orders")
          .select("id, sale_id, numero, placa, vehicle_id, status, cliente_nome, forma_pagamento, pago, comprovante_url, entrada_at, created_at")
          .in("sale_id", saleIds);
        (linked || []).forEach((row: any) => {
          if (row.sale_id) lavajatoBySaleId[row.sale_id] = row;
        });
      }

      // Dados do veículo (marca, modelo, cor, ano) para a descrição da NFS-e.
      const vehicleIds = Array.from(
        new Set(
          [
            ...lavajatoActive.map((o: any) => o.vehicle_id),
            ...Object.values(lavajatoBySaleId).map((o: any) => o.vehicle_id),
          ].filter(Boolean) as string[],
        ),
      );
      const vehicleById: Record<string, any> = {};
      if (vehicleIds.length > 0) {
        const { data: vehicles } = await supabase
          .from("lavajato_vehicles")
          .select("id, marca, modelo, cor, ano, tipo")
          .in("id", vehicleIds);
        ((vehicles || []) as any[]).forEach((v) => {
          vehicleById[v.id] = v;
        });
      }
      lavajatoActive.forEach((o: any) => {
        if (o.vehicle_id && vehicleById[o.vehicle_id]) o.vehicle = vehicleById[o.vehicle_id];
      });
      Object.values(lavajatoBySaleId).forEach((o: any) => {
        if (o.vehicle_id && vehicleById[o.vehicle_id]) o.vehicle = vehicleById[o.vehicle_id];
      });

      // Notas fiscais canceladas: mesmo que a venda/pedido ainda esteja marcado
      // como emitido, o cartão precisa ir para a coluna "Cancelados".
      const canceledInvoices = (canceledInvoicesRes.data || []) as any[];
      const canceledInvoiceOrigins = new Set<string>();
      const canceledInvoiceNumbers = new Set<string>();
      canceledInvoices.forEach((row: any) => {
        if (row.origin_id) canceledInvoiceOrigins.add(String(row.origin_id));
        const num = String(row.invoice_number || "").trim();
        if (num) canceledInvoiceNumbers.add(num);
      });
      // Pedido vinculado a uma nota cancelada: pelo origin_id ou pelo número da
      // nota (emissão unificada — vários pedidos na mesma nota).
      const isCanceledInvoiceOrder = (row: any): boolean => {
        if (!row) return false;
        if (row.id && canceledInvoiceOrigins.has(String(row.id))) return true;
        const nums = [row.spedy_invoice_number, row.nota_fiscal_numero]
          .map((n: any) => String(n || "").trim())
          .filter(Boolean);
        return nums.some((n) => canceledInvoiceNumbers.has(n));
      };

      // Contratos comerciais vinculados: a nota fiscal do serviço é emitida
      // pela empresa do contrato (não necessariamente a empresa selecionada).
      const directContractIds = Array.from(
        new Set(
          [
            ...sales.map((s: any) => s.contract_id),
            ...lavajatoActive.map((o: any) => o.contract_id),
          ].filter(Boolean) as string[],
        ),
      );

      // Pedidos/lavagens sem contract_id direto: quando o cliente está vinculado
      // a um contrato comercial (tabela de clientes relacionados), o contrato é
      // herdado para que o cartão exiba o nome do contrato (ex.: PROJETA).
      const customerIdsWithoutContract = Array.from(
        new Set(
          [
            ...sales.filter((s: any) => !s.contract_id).map((s: any) => s.customer_id),
            ...lavajatoActive.filter((o: any) => !o.contract_id).map((o: any) => o.customer_id),
          ].filter(Boolean) as string[],
        ),
      );
      const contractIdsByCustomer: Record<string, string[]> = {};
      if (customerIdsWithoutContract.length > 0) {
        const { data: links } = await supabase
          .from("company_commercial_contract_customers")
          .select("contract_id, customer_id")
          .in("customer_id", customerIdsWithoutContract);
        ((links || []) as any[]).forEach((l) => {
          if (!l.contract_id || !l.customer_id) return;
          if (!contractIdsByCustomer[l.customer_id]) contractIdsByCustomer[l.customer_id] = [];
          if (!contractIdsByCustomer[l.customer_id].includes(l.contract_id)) {
            contractIdsByCustomer[l.customer_id].push(l.contract_id);
          }
        });
      }
      const linkedContractIds = Array.from(
        new Set(Object.values(contractIdsByCustomer).flat()),
      );
      const contractIds = Array.from(new Set([...directContractIds, ...linkedContractIds]));
      const contractInfoById: Record<string, {
        company_id: string | null;
        company_name: string | null;
        contract_number: string | null;
        title: string | null;
        counterparty_name: string | null;
        counterparty_document: string | null;
        customer_id: string | null;
        status: string | null;
        tomador: any;
      }> = {};
      if (contractIds.length > 0) {
        const { data: contracts } = await supabase
          .from("company_commercial_contracts")
          .select("id, company_id, contract_number, title, counterparty_name, counterparty_document, customer_id, status")
          .in("id", contractIds);
        const contractCompanyIds = Array.from(
          new Set(((contracts || []) as any[]).map((c) => c.company_id).filter(Boolean)),
        ) as string[];
        const companyNameById: Record<string, string> = {};
        if (contractCompanyIds.length > 0) {
          const { data: companies } = await supabase
            .from("companies")
            .select("id, nome_fantasia, razao_social")
            .in("id", contractCompanyIds);
          ((companies || []) as any[]).forEach((co) => {
            companyNameById[co.id] = co.nome_fantasia || co.razao_social || "";
          });
        }
        // Tomador do contrato: cadastro de tomadores da empresa emitente (dados
        // completos para a NFS-e) e, como reserva, o cadastro do cliente (pdv_customers).
        const contractCustomerIds = Array.from(
          new Set(((contracts || []) as any[]).map((c) => c.customer_id).filter(Boolean)),
        ) as string[];
        const contractDocs = Array.from(
          new Set(
            ((contracts || []) as any[])
              .map((c) => String(c.counterparty_document || "").replace(/\D/g, ""))
              .filter((d) => d.length === 11 || d.length === 14),
          ),
        ) as string[];
        const tomadorByDoc: Record<string, any> = {};
        const tomadorByCustomerId: Record<string, any> = {};
        if (contractDocs.length > 0 || contractCustomerIds.length > 0) {
          const { data: tomadoresRows } = await supabase
            .from("tomadores")
            .select("*")
            .in("company_id", contractCompanyIds.length > 0 ? contractCompanyIds : scopedCompanyIds)
            .eq("ativo", true);
          ((tomadoresRows || []) as any[]).forEach((t) => {
            const doc = String(t.cpf_cnpj || "").replace(/\D/g, "");
            if (doc && !tomadorByDoc[doc]) tomadorByDoc[doc] = t;
          });
        }
        if (contractCustomerIds.length > 0) {
          const { data: customersRows } = await supabase
            .from("pdv_customers")
            .select("id, nome, cpf_cnpj, email, telefone, endereco_rua, endereco_numero, endereco_bairro, endereco_cidade, endereco_uf, endereco_cep, inscricao_estadual, inscricao_municipal")
            .in("id", contractCustomerIds);
          ((customersRows || []) as any[]).forEach((c) => {
            tomadorByCustomerId[c.id] = c;
          });
        }
        ((contracts || []) as any[]).forEach((c) => {
          const doc = String(c.counterparty_document || "").replace(/\D/g, "");
          const fromTomadores = doc ? tomadorByDoc[doc] : null;
          const fromCustomer = c.customer_id ? tomadorByCustomerId[c.customer_id] : null;
          const tomador = fromTomadores
            ? { ...fromTomadores, _source: "tomador" }
            : fromCustomer
              ? { ...fromCustomer, _source: "customer" }
              : null;
          contractInfoById[c.id] = {
            company_id: c.company_id || null,
            company_name: companyNameById[c.company_id] || null,
            contract_number: c.contract_number || null,
            title: c.title || null,
            counterparty_name: c.counterparty_name || null,
            counterparty_document: c.counterparty_document || null,
            customer_id: c.customer_id || null,
            status: c.status || null,
            tomador,
          };
        });
      }
      const withContract = (row: any) => {
        let contractId: string | null = row?.contract_id || null;
        if (!contractId && row?.customer_id) {
          const linked = contractIdsByCustomer[row.customer_id];
          if (linked && linked.length > 0) {
            // Prefere um contrato ativo; senão usa o primeiro vinculado.
            contractId =
              linked.find((id) => contractInfoById[id] && (contractInfoById[id] as any).status === "ativo") ||
              linked.find((id) => contractInfoById[id]) ||
              null;
          }
        }
        const info = contractId ? contractInfoById[contractId] : null;
        if (!info) return row;
        return {
          ...row,
          contract_id: contractId,
          contract_number: info.contract_number,
          contract_title: info.title,
          contract_company_id: info.company_id,
          contract_company_name: info.company_name,
          contract_counterparty_name: info.counterparty_name,
          contract_counterparty_document: info.counterparty_document,
          contract_customer_id: info.customer_id,
          contract_tomador: info.tomador,
        };
      };

      // Nota cancelada devolve o pedido para "Pendentes" (pode ser faturado de novo).
      // A nota cancelada em si vira um cartão próprio na coluna "Cancelados".
      const salesWithCancel = sales.map((s: any) => {
        const isCanceledSale = ["cancelada", "cancelado", "canceled", "cancelled"].includes(
          String(s.status || "").toLowerCase(),
        );
        const base = isCanceledSale
          ? { ...s, created_at: s.updated_at || s.created_at, invoice_canceled: true, spedy_invoice_status: "canceled" }
          : isCanceledInvoiceOrder(s)
            ? { ...s, invoice_canceled: true, spedy_invoice_status: "canceled" }
            : s;
        return withContract(base);
      });
      const storeOrdersWithCancel = storeOrders.map((o: any) => {
        // Pedido cancelado continua em "Cancelados" (não volta para Pendentes).
        if (["cancelado", "cancelada", "canceled", "cancelled"].includes(String(o.status || "").toLowerCase())) {
          return {
            ...o,
            status: "cancelado",
            created_at: o.updated_at || o.created_at,
            invoice_canceled: true,
            spedy_invoice_status: "canceled",
          };
        }
        return isCanceledInvoiceOrder(o)
          ? { ...o, status: "pendente", invoice_canceled: true, spedy_invoice_status: "canceled" }
          : o;
      });
      const lavajatoWithCancel = lavajatoActive.map((o: any) => {
        if (["cancelada", "cancelado"].includes(String(o.status || "").toLowerCase())) {
          return withContract({
            ...o,
            status: "cancelada",
            created_at: o.updated_at || o.created_at,
            invoice_canceled: true,
            spedy_invoice_status: "canceled",
          });
        }
        return withContract(
          isCanceledInvoiceOrder(o)
            ? { ...o, status: "aguardando", invoice_canceled: true, spedy_invoice_status: "canceled" }
            : o,
        );
      });

      // Toda nota oficialmente cancelada aparece como cartão próprio em "Cancelados",
      // mesmo quando o pedido de origem voltou para "Pendentes".
      const standaloneCanceledInvoices = canceledInvoices;

      return {
        storeOrders: storeOrdersWithCancel,
        sales: salesWithCancel,
        lavajatoActive: lavajatoWithCancel,
        lavajatoBySaleId,
        canceledInvoices: standaloneCanceledInvoices,
      };
    },
    enabled: scopedCompanyIds.length > 0,
  });

  const { data: productsMap = {} } = useQuery({
    queryKey: ["store-orders-products", source.storeOrders.length, source.sales.length],
    queryFn: async () => {
      const productIds = Array.from(
        new Set([
          ...source.storeOrders.map((o: any) => o.product_id),
          ...source.sales.flatMap((s: any) => (s.sale_items || []).map((it: any) => it.product_id)),
        ].filter(Boolean)),
      ) as string[];
      if (productIds.length === 0) return {};
      const { data: products } = await supabase
        .from("products")
        .select("id, name, sku, image_url, price")
        .in("id", productIds);
      const { data: images } = await supabase
        .from("product_images")
        .select("product_id, image_url")
        .in("product_id", productIds);
      const map: Record<string, any> = {};
      (products || []).forEach((p: any) => {
        const productImages = (images || []).filter((i: any) => i.product_id === p.id);
        map[p.id] = {
          ...p,
          thumbnail: productImages[0]?.image_url || p.image_url || null,
          all_images: productImages.map((i: any) => i.image_url),
        };
      });
      return map;
    },
    enabled: source.storeOrders.length > 0 || source.sales.length > 0,
  });

  // Dados fiscais da empresa (cenário/ambiente)
  const { data: companyTaxInfo } = useQuery({
    queryKey: ["kanban-company-tax-info", companyId],
    queryFn: async () => {
      const { data } = await supabase
        .from("companies")
        .select("tenant_id, regime_tributario, endereco_uf")
        .eq("id", companyId)
        .maybeSingle();
      return data;
    },
    enabled: !!companyId,
  });
  const ufEmitente = String((companyTaxInfo as any)?.endereco_uf || "").toUpperCase() || null;

  const { data: fiscalDefaults } = useQuery({
    queryKey: ["kanban-fiscal-defaults", companyTaxInfo?.tenant_id, companyTaxInfo?.regime_tributario],
    queryFn: async () => {
      if (!companyTaxInfo) return withFiscalDefaults(null, null);
      if (!companyTaxInfo.tenant_id) return withFiscalDefaults(null, companyTaxInfo.regime_tributario);
      const { data } = await supabase
        .from("fiscal_settings")
        .select("default_cfop_interno, default_cfop_interestadual, default_icms_origin, default_icms_cst, default_icms_csosn, default_pis_cst, default_cofins_cst, environment")
        .eq("tenant_id", companyTaxInfo.tenant_id)
        .maybeSingle();
      return withFiscalDefaults(data, companyTaxInfo.regime_tributario);
    },
    enabled: !!companyTaxInfo,
  });
  const environment: "sandbox" | "production" =
    (fiscalDefaults as any)?.environment === "production" ? "production" : "sandbox";

  const groups = useMemo(() => {
    const storeGroups = groupOrders(source.storeOrders);
    const saleGroups = buildSaleGroups(source.sales, source.lavajatoBySaleId);
    const linkedSaleIds = new Set(source.sales.map((s: any) => s.id));
    const standaloneLavajato = source.lavajatoActive.filter(
      (o: any) => !o.sale_id || !linkedSaleIds.has(o.sale_id),
    );
    const lavajatoGroups = buildLavajatoGroups(standaloneLavajato);
    const canceledInvoiceGroups = buildCanceledInvoiceGroups(source.canceledInvoices || []);
    return mergeGroups(storeGroups, saleGroups, lavajatoGroups, canceledInvoiceGroups);
  }, [source]);

  /** Grupos filtrados pelo mês/competência (fuso local). */
  const monthGroups = useMemo(
    () =>
      monthFilter === "todos"
        ? groups
        : groups.filter((group) => groupMonthKey(group.date) === monthFilter),
    [groups, monthFilter],
  );

  /** Base dos filtros: quando há filtro por dias, considera todos os períodos carregados. */
  const baseGroups = useMemo(
    () => (daysFilter !== "todos" ? groups : monthGroups),
    [daysFilter, groups, monthGroups],
  );

  /** Clientes disponíveis no período selecionado, com contagem de pedidos. */
  const customerOptions = useMemo(() => buildCustomerOptions(baseGroups), [baseGroups]);

  /** Contratos comerciais disponíveis no período selecionado. */
  const contractOptions = useMemo(() => buildContractOptions(baseGroups), [baseGroups]);

  const filteredGroups = useMemo(
    () =>
      baseGroups.filter(
        (group) =>
          (customerFilter === "todos" ||
            !customerOptions.some((o) => o.key === customerFilter) ||
            groupCustomerFilterKey(group) === customerFilter) &&
          (contractFilter === "todos" ||
            !contractOptions.some((o) => o.key === contractFilter) ||
            groupContractFilterKey(group) === contractFilter) &&
          groupMatchesDateFilter(group, daysFilter, customFrom, customTo) &&
          groupMatchesSearch(group, search),
      ),
    [
      baseGroups,
      customerFilter,
      customerOptions,
      contractFilter,
      contractOptions,
      daysFilter,
      customFrom,
      customTo,
      search,
    ],
  );

  /** Mês de referência para os botões < e > (mês filtrado ou mês atual). */
  const currentMonthKey = useMemo(() => groupMonthKey(new Date().toISOString()), []);

  const referenceMonth = useMemo(() => {
    if (monthFilter !== "todos") return monthFilter;
    return groupMonthKey(new Date().toISOString());
  }, [monthFilter]);

  const shiftMonth = (delta: number) => {
    const [y, m] = referenceMonth.split("-").map((n) => Number(n));
    if (!y || !m) return;
    const d = new Date(y, m - 1 + delta, 1);
    setMonthFilter(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  };

  /**
   * Opções de mês: últimos 24 meses corridos (cada mês é consultado no banco
   * sob demanda) + meses com pedidos em memória + o mês filtrado atual.
   */
  const monthOptions = useMemo(() => {
    const keys = new Set<string>(recentMonthKeys(24));
    keys.add(currentMonthKey);
    groups.forEach((g) => {
      const mk = groupMonthKey(g.date);
      if (mk) keys.add(mk);
    });
    if (monthFilter !== "todos" && /^\d{4}-\d{2}$/.test(monthFilter)) keys.add(monthFilter);
    return Array.from(keys)
      .sort((a, b) => b.localeCompare(a))
      .map((mk) => {
        const [y, m] = mk.split("-").map((n) => Number(n));
        return {
          value: mk,
          label: format(new Date(y, m - 1, 1), "MMMM 'de' yyyy", { locale: ptBR }),
        };
      });
  }, [groups, monthFilter, currentMonthKey]);

  const monthLabel = useMemo(() => {
    if (monthFilter === "todos") return "Todos os períodos";
    const [y, m] = monthFilter.split("-").map((n) => Number(n));
    if (!y || !m) return monthFilter;
    return format(new Date(y, m - 1, 1), "MMMM 'de' yyyy", { locale: ptBR });
  }, [monthFilter]);

  const selectedGroups = useMemo(
    () => groups.filter((g) => selectedKeys.includes(g.key)),
    [groups, selectedKeys],
  );
  const selectedTotal = useMemo(
    () => selectedGroups.reduce((sum, g) => sum + g.totalPrice, 0),
    [selectedGroups],
  );
  const selectedServiceGroups = useMemo(() => selectedGroups.filter(isServiceGroup), [selectedGroups]);
  const selectedProductGroups = useMemo(() => selectedGroups.filter((g) => !isServiceGroup(g)), [selectedGroups]);
  const unifyReason = useMemo(() => unifyBlockReason(selectedGroups), [selectedGroups]);
  const canUnify = unifyReason === null;

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ["store-orders"] });
    void queryClient.invalidateQueries({ queryKey: ["store-orders-products"] });
    void queryClient.invalidateQueries({ queryKey: ["lavajato-orders"] });
    void queryClient.invalidateQueries({ queryKey: ["financeiro-pdv-sales"] });
    void queryClient.invalidateQueries({ queryKey: ["fiscal-invoices"] });
  };

  const statusMutation = useMutation({
    mutationFn: async ({ group, status }: { group: KanbanOrderGroup; status: KanbanStatus }) => {
      if (group.origem === "store_order") {
        const ids = group.items.map((item: any) => item.id).filter(Boolean);
        if (ids.length === 0) throw new Error("Pedido sem itens para atualizar.");
        const { error } = await supabase
          .from("store_orders")
          .update({ status, updated_at: new Date().toISOString() } as any)
          .in("id", ids);
        if (error) throw error;
        return status;
      }

      if (group.origem === "sale" && group.sale_id) {
        const patch: Record<string, any> = { pipeline_stage: status };
        if (status === "cancelado") patch.status = "cancelada";
        const { error } = await supabase.from("sales").update(patch as any).eq("id", group.sale_id);
        if (error) throw error;
        if (group.lavajato_order_id) {
          const { error: lavError } = await supabase
            .from("lavajato_orders")
            .update({ status: LAVAJATO_STATUS_BY_KANBAN[status], updated_at: new Date().toISOString() } as any)
            .eq("id", group.lavajato_order_id);
          if (lavError) throw lavError;
        }
        return status;
      }

      if (group.origem === "lavajato" && group.lavajato_order_id) {
        const { error } = await supabase
          .from("lavajato_orders")
          .update({ status: LAVAJATO_STATUS_BY_KANBAN[status], updated_at: new Date().toISOString() } as any)
          .eq("id", group.lavajato_order_id);
        if (error) throw error;
        return status;
      }

      throw new Error("Registro sem identificador para atualizar.");
    },
    onSuccess: (status) => {
      invalidateAll();
      const cfg = getColumnConfig(status, hasLavajato);
      toast.success(`Pedido movido para "${cfg.label}".`);
    },
    onError: (error: any) => {
      toast.error(error?.message || "Não foi possível atualizar o status do pedido.");
    },
  });

  /** Grava a nota emitida no registro de origem e move o pedido para "NF Emitida". */
  const persistEmittedInvoice = async (targets: KanbanOrderGroup[], info: EmittedInvoiceInfo) => {
    const numero = info.number ? String(info.number) : null;
    const chave = info.accessKey || null;
    const pdf = info.pdfUrl || null;
    const xml = info.xmlUrl || null;
    const now = new Date().toISOString();

    for (const group of targets) {
      if (group.origem === "store_order") {
        const ids = group.items.map((item: any) => item.id).filter(Boolean);
        if (ids.length === 0) continue;
        const { error } = await supabase
          .from("store_orders")
          .update({
            status: "nf_emitida",
            nota_fiscal_numero: numero,
            nota_fiscal_url: pdf,
            updated_at: now,
          } as any)
          .in("id", ids);
        if (error) throw error;
        continue;
      }

      if (group.origem === "sale" && group.sale_id) {
        const { error } = await supabase
          .from("sales")
          .update({
            pipeline_stage: "nf_emitida",
            nota_fiscal_numero: numero,
            nota_fiscal_url: pdf,
            nota_fiscal_chave: chave,
            nota_fiscal_xml_url: xml,
            spedy_invoice_number: numero,
            spedy_invoice_pdf_url: pdf,
            spedy_invoice_status: info.status || "autorizada",
          } as any)
          .eq("id", group.sale_id);
        if (error) throw error;
        continue;
      }

      if (group.origem === "lavajato" && group.lavajato_order_id) {
        const { error } = await supabase
          .from("lavajato_orders")
          .update({
            nota_fiscal_numero: numero,
            nota_fiscal_url: pdf,
            nota_fiscal_chave: chave,
            nota_fiscal_emitida_em: now,
            updated_at: now,
          } as any)
          .eq("id", group.lavajato_order_id);
        if (error) throw error;
      }
    }
  };

  /**
   * Nota rejeitada ou cancelada: devolve os pedidos para "Pendentes" para que
   * possam ser faturados de novo. Nada é apagado — a nota cancelada continua
   * aparecendo na coluna "Cancelados" (via fiscal_invoices).
   */
  const returnOrdersToPending = async (targets: KanbanOrderGroup[]) => {
    const now = new Date().toISOString();
    for (const group of targets) {
      if (group.origem === "store_order") {
        const ids = group.items.map((item: any) => item.id).filter(Boolean);
        if (ids.length === 0) continue;
        await supabase
          .from("store_orders")
          .update({ status: "pendente", nota_fiscal_numero: null, nota_fiscal_url: null, updated_at: now } as any)
          .in("id", ids);
        continue;
      }
      if (group.origem === "sale" && group.sale_id) {
        await supabase
          .from("sales")
          .update({ pipeline_stage: "pendente" } as any)
          .eq("id", group.sale_id);
        if (group.lavajato_order_id) {
          await supabase
            .from("lavajato_orders")
            .update({ status: "aguardando", updated_at: now } as any)
            .eq("id", group.lavajato_order_id);
        }
        continue;
      }
      if (group.origem === "lavajato" && group.lavajato_order_id) {
        await supabase
          .from("lavajato_orders")
          .update({ status: "aguardando", updated_at: now } as any)
          .eq("id", group.lavajato_order_id);
      }
    }
  };

  const handleInvoiceEmitted = async (info: EmittedInvoiceInfo) => {
    const targets = invoiceTargetGroups || [];
    if (targets.length === 0) return;
    const rejected = String(info.status || "").toLowerCase() === "rejected";
    if (rejected) {
      try {
        await returnOrdersToPending(targets);
      } catch {
        /* o pedido já permanece em Pendentes */
      }
      invalidateAll();
      setInvoiceTargetGroups(null);
      toast.warning(
        targets.length > 1
          ? `Nota fiscal rejeitada. Os ${targets.length} pedidos retornaram para Pendentes.`
          : "Nota fiscal rejeitada. O pedido retornou para Pendentes.",
        { duration: 10000 },
      );
      return;
    }
    try {
      await persistEmittedInvoice(targets, info);
    } catch (err: any) {
      toast.error(
        `Nota emitida, mas não foi possível atualizar o pedido: ${err?.message || "erro desconhecido"}`,
        { duration: 12000 },
      );
    }
    invalidateAll();
    setInvoiceTargetGroups(null);
    setSelectedKeys([]);
    setSelectionMode(false);
    toast.success(
      targets.length > 1
        ? `Nota ${info.number ? `nº ${info.number}` : ""} emitida e vinculada a ${targets.length} pedidos.`
        : `Pedido movido para "NF Emitida"${info.number ? ` · NF nº ${info.number}` : ""}.`,
    );
  };

  const buildServicePrefill = (targets: KanbanOrderGroup[]): ServiceInvoicePrefill => {
    const primary = targets.find((g) => g.customer && (g.customer.nome || g.customer.cpf_cnpj)) || targets[0];
    // Tomador: quando o serviço tem contrato, o tomador é a contraparte do contrato.
    const c: any = primary ? groupTomador(primary) : {};
    const items = targets.length > 1 ? mergeItemsForUnified(targets) : targets.flatMap((g) => g.items || []);
    const descricao = buildServiceInvoiceDescription(targets);
    const valor = targets.reduce((sum, g) => sum + g.totalPrice, 0);
    return {
      description: descricao || `Serviços — Pedido ${primary?.order_number || ""}`.trim(),
      amount: valor,
      origin_type: primary?.origem === "lavajato" ? "lavajato" : "venda",
      origin_id: primary?.sale_id || primary?.key,
      customer_id: primary ? groupTomadorCustomerId(primary) : null,
      additional_information:
        targets.length > 1
          ? `Pedidos ${targets.map((g) => `#${g.order_number || g.key}`).join(", ")}`
          : `Pedido ${primary?.order_number || primary?.key}`,
      service_catalog_id:
        items.find((it: any) => it.service_catalog_id)?.service_catalog_id || null,
      receiver: {
        name: c.nome || "",
        document: (c.cpf_cnpj || "").replace(/\D/g, ""),
        email: c.email || "",
        phone: c.telefone || "",
        state_tax_number: c.inscricao_estadual || "",
        address: {
          street: c.endereco_rua || "",
          number: c.endereco_numero || "",
          district: c.endereco_bairro || "",
          postal_code: (c.endereco_cep || "").replace(/\D/g, ""),
          city_name: c.endereco_cidade || "",
          state: c.endereco_uf || "",
        },
      },
    };
  };

  const openServiceEmission = (targets: KanbanOrderGroup[]) => {
    const issuerIds = Array.from(
      new Set(targets.map((g) => g.issuer_company_id).filter(Boolean) as string[]),
    );
    if (issuerIds.length > 1) {
      toast.error(
        "Os pedidos selecionados têm contratos de empresas diferentes — a nota precisa ser emitida por cada empresa do contrato.",
      );
      return;
    }
    setServiceTargetGroups(targets);
    setServiceIssuerCompanyId(groupsIssuerCompanyId(targets, companyId || null));
    setServicePrefill(buildServicePrefill(targets));
    setServiceInvoiceOpen(true);
  };

  const handleMove = (group: KanbanOrderGroup, status: KanbanStatus) => {
    if (!canEditOrders) {
      toast.error("Você não tem permissão para alterar pedidos.");
      return;
    }
    if (group.origem === "fiscal_invoice") {
      toast.info("Esta nota fiscal cancelada não possui pedido comercial vinculado para movimentar.");
      return;
    }
    // Etapas legadas (confirmado, em preparação, enviado, entregue) contam como "pendente".
    const currentStatus: KanbanStatus =
      group.status === "nf_emitida" || group.status === "cancelado" ? group.status : "pendente";
    if (status === currentStatus) return;

    // Pedido/nota cancelada não volta para o fluxo ativo.
    if (group.status === "cancelado") {
      toast.info("Pedidos e notas canceladas não podem ser reabertos pelo Kanban.");
      return;
    }

    // Fluxo fiscal: pedido com nota autorizada não volta para "Pendentes".
    if (status === "pendente" && hasIssuedInvoice(group)) {
      toast.info("Este pedido já possui nota fiscal autorizada. Para voltar a pendente, cancele a nota.");
      return;
    }

    // Cancelamento de pedido com nota autorizada deve passar pelo cancelamento fiscal.
    if (status === "cancelado" && hasIssuedInvoice(group)) {
      toast.info("Para cancelar, use o selo da nota fiscal no cartão e cancele a nota na SEFAZ.");
      return;
    }

    // Arrastar para "NF Emitida" sem nota autorizada → abre a emissão fiscal
    if (status === "nf_emitida" && !hasIssuedInvoice(group)) {
      if (isServiceGroup(group)) {
        openServiceEmission([group]);
      } else {
        setInvoiceTargetGroups([group]);
        setInvoiceDialogOpen(true);
      }
      return;
    }

    statusMutation.mutate({ group, status });
  };

  const handleOpen = (group: KanbanOrderGroup) => setSelectedGroup(group);

  const toggleSelect = (group: KanbanOrderGroup) => {
    if (!isEligibleForBatch(group)) {
      toast.info("Este pedido já possui nota fiscal ou não está em aberto.");
      return;
    }
    setSelectionMode(true);
    setSelectedKeys((prev) =>
      prev.includes(group.key) ? prev.filter((k) => k !== group.key) : [...prev, group.key],
    );
  };

  const eligibleFilteredGroups = useMemo(
    () => filteredGroups.filter(isEligibleForBatch),
    [filteredGroups],
  );

  const handleSelectAllEligible = () => {
    const keys = eligibleFilteredGroups.map((g) => g.key);
    if (keys.length === 0) {
      toast.info("Nenhum pedido pendente de nota fiscal no filtro atual.");
      return;
    }
    setSelectionMode(true);
    setSelectedKeys(keys);
  };

  const handleToggleSelectionMode = () => {
    setSelectionMode((prev) => {
      if (prev) {
        setSelectedKeys([]);
        return false;
      }
      setSelectedKeys([]);
      if (eligibleFilteredGroups.length === 0) {
        toast.info("Nenhum pedido pendente de nota fiscal no filtro atual.");
      }
      return true;
    });
  };

  const handleBatchIndividual = () => {
    if (selectedGroups.length === 0) return;
    const service = selectedServiceGroups;
    const product = selectedProductGroups;
    // Serviços com contratos de empresas diferentes: cada empresa emite a sua nota.
    const serviceIssuers = Array.from(
      new Set(service.map((g) => g.issuer_company_id).filter(Boolean) as string[]),
    );
    if (serviceIssuers.length > 1) {
      toast.error(
        "Os serviços selecionados têm contratos de empresas diferentes. Selecione apenas os pedidos de uma empresa do contrato por vez.",
      );
      return;
    }
    if (service.length > 0 && product.length > 0) {
      toast.info(
        `Serviço e mercadoria são emitidos separadamente: ${service.length} NFS-e e ${product.length} NF-e.`,
      );
    }
    if (product.length > 0) {
      setBatchProductOpen(true);
      if (service.length > 0) setPendingServiceBatch(true);
    } else if (service.length > 0) {
      setBatchServiceOpen(true);
    }
  };

  const handleUnify = () => {
    if (selectedGroups.length === 0) return;
    const reason = unifyBlockReason(selectedGroups);
    if (reason) {
      toast.error(reason);
      return;
    }
    if (selectedServiceGroups.length > 0) {
      openServiceEmission(selectedGroups);
    } else {
      setInvoiceTargetGroups(selectedGroups);
      setInvoiceDialogOpen(true);
    }
  };

  /** Após o lote de NFS-e, move para "NF Emitida" os pedidos que receberam número de nota. */
  const syncServiceBatchStatus = async () => {
    const saleIds = selectedServiceGroups.map((g) => g.sale_id).filter(Boolean) as string[];
    if (saleIds.length === 0) return;
    const { data } = await supabase
      .from("sales")
      .select("id, nota_fiscal_numero")
      .in("id", saleIds);
    const emitted = (data || []).filter((s: any) => s.nota_fiscal_numero).map((s: any) => s.id);
    if (emitted.length > 0) {
      await supabase.from("sales").update({ pipeline_stage: "nf_emitida" } as any).in("id", emitted);
    }
    invalidateAll();
    setSelectedKeys([]);
    setSelectionMode(false);
  };

  if (selectedGroup) {
    if (selectedGroup.origem === "fiscal_invoice") {
      return (
        <CanceledInvoiceDetail
          group={selectedGroup}
          onBack={() => setSelectedGroup(null)}
          isDark={isDark}
          theme={theme}
        />
      );
    }
    if (selectedGroup.origem === "lavajato") {
      return (
        <LavajatoOrderDetail
          group={selectedGroup}
          onBack={() => setSelectedGroup(null)}
          isDark={isDark}
          theme={theme}
        />
      );
    }
    return (
      <OrderDetailView
        group={selectedGroup as any}
        effectiveStatus={selectedGroup.status}
        onBack={() => setSelectedGroup(null)}
        productsMap={productsMap}
        company={selectedCompany}
      />
    );
  }

  return (
    <div className="space-y-4 pb-24">
      {/* Cabeçalho: busca + filtros + contadores + alternador de visão */}
      <div
        className={cn(
          "rounded-xl border p-3 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3",
          isDark ? "bg-white/[0.02] border-white/10" : "bg-white border-slate-200",
        )}
      >
        {/* Linha 1: busca (100% no mobile) */}
        <div className="relative w-full sm:flex-1 sm:min-w-[220px]">
          <Search className={cn("absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5", theme.textSecondary)} />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por cliente, contrato, empresa do contrato, CPF/CNPJ, telefone, placa, nº do pedido, OS, vendedor, produto..."
            className="pl-8 pr-8 h-10 sm:h-9 text-xs"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              className={cn(
                "absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-md",
                theme.textSecondary,
              )}
              title="Limpar busca"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Linha 2 (mobile): mês + cliente lado a lado */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:contents">
          {/* Filtro de mês/competência */}
          <div
            className={cn(
              "flex items-center justify-between gap-1 rounded-lg border p-0.5 sm:justify-start",
              isDark ? "border-white/10 bg-white/5" : "border-slate-200 bg-slate-50",
            )}
          >
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => shiftMonth(-1)}
              title="Mês anterior"
              className={cn("h-9 w-9 sm:h-8 sm:w-8 p-0 shrink-0", theme.textSecondary)}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <div className="relative flex items-center min-w-0 flex-1 sm:flex-none justify-center">
              <Calendar className={cn("absolute left-2 h-3.5 w-3.5 pointer-events-none", theme.textSecondary)} />
              <select
                value={monthFilter}
                onChange={(e) => setMonthFilter(e.target.value)}
                title={monthLabel}
                className={cn(
                  "h-9 sm:h-8 pl-7 pr-2 rounded-md text-xs font-medium bg-transparent outline-none cursor-pointer w-full sm:w-auto sm:max-w-[170px] truncate",
                  theme.textPrimary,
                )}
              >
                <option value="todos">Todos os períodos</option>
                {monthOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => shiftMonth(1)}
              title="Próximo mês"
              className={cn("h-9 w-9 sm:h-8 sm:w-8 p-0 shrink-0", theme.textSecondary)}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
            {monthFilter !== "todos" && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setMonthFilter("todos")}
                title="Ver todos os períodos"
                className={cn("h-9 sm:h-8 px-2 text-[11px] shrink-0", theme.textSecondary)}
              >
                Todos
              </Button>
            )}
          </div>

          {/* Filtro de cliente (combobox pesquisável) */}
          <Popover open={customerPickerOpen} onOpenChange={setCustomerPickerOpen}>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="outline"
                role="combobox"
                aria-expanded={customerPickerOpen}
                title="Filtrar por cliente"
                className={cn(
                  "h-10 sm:h-9 w-full sm:w-auto sm:min-w-[200px] sm:max-w-[260px] justify-between gap-2 px-2.5 text-xs font-medium",
                  isDark
                    ? "border-white/10 bg-white/5 text-white hover:bg-white/10 hover:text-white"
                    : "border-slate-200 bg-white text-slate-900 hover:bg-slate-50",
                )}
              >
                <span className="flex items-center gap-2 min-w-0 flex-1">
                  <User className={cn("h-3.5 w-3.5 shrink-0", theme.textSecondary)} />
                  <span className="truncate">
                    {customerFilter === "todos"
                      ? `Todos os clientes (${customerOptions.length})`
                      : (() => {
                          const opt = customerOptions.find((o) => o.key === customerFilter);
                          return opt ? `${opt.label} (${opt.count})` : "Todos os clientes";
                        })()}
                  </span>
                </span>
                <ChevronsUpDown className={cn("h-3.5 w-3.5 shrink-0 opacity-60", theme.textSecondary)} />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-[min(300px,calc(100vw-2rem))] p-0">
              <Command>
                <CommandInput placeholder="Pesquisar cliente..." className="h-9 text-xs" />
                <CommandList>
                  <CommandEmpty className="py-4 text-center text-xs text-muted-foreground">
                    Nenhum cliente encontrado.
                  </CommandEmpty>
                  <CommandGroup>
                    <CommandItem
                      value="todos os clientes"
                      onSelect={() => {
                        setCustomerFilter("todos");
                        setCustomerPickerOpen(false);
                      }}
                      className="text-xs"
                    >
                      <Check
                        className={cn(
                          "mr-2 h-3.5 w-3.5",
                          customerFilter === "todos" ? "opacity-100" : "opacity-0",
                        )}
                      />
                      Todos os clientes ({customerOptions.length})
                    </CommandItem>
                    {customerOptions.map((opt) => (
                      <CommandItem
                        key={opt.key}
                        value={`${opt.label} ${opt.key}`}
                        onSelect={() => {
                          setCustomerFilter(opt.key);
                          setCustomerPickerOpen(false);
                        }}
                        className="text-xs"
                      >
                        <Check
                          className={cn(
                            "mr-2 h-3.5 w-3.5",
                            customerFilter === opt.key ? "opacity-100" : "opacity-0",
                          )}
                        />
                        <span className="truncate">{opt.label}</span>
                        <span className="ml-auto pl-2 text-[10px] text-muted-foreground">({opt.count})</span>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </CommandList>
              </Command>
            </PopoverContent>
          </Popover>

          {/* Filtro de contrato comercial (combobox pesquisável) */}
          <Popover open={contractPickerOpen} onOpenChange={setContractPickerOpen}>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="outline"
                role="combobox"
                aria-expanded={contractPickerOpen}
                title="Filtrar por contrato"
                className={cn(
                  "h-10 sm:h-9 w-full sm:w-auto sm:min-w-[200px] sm:max-w-[260px] justify-between gap-2 px-2.5 text-xs font-medium",
                  isDark
                    ? "border-white/10 bg-white/5 text-white hover:bg-white/10 hover:text-white"
                    : "border-slate-200 bg-white text-slate-900 hover:bg-slate-50",
                )}
              >
                <span className="flex items-center gap-2 min-w-0 flex-1">
                  <FileText className={cn("h-3.5 w-3.5 shrink-0", theme.textSecondary)} />
                  <span className="truncate">
                    {contractFilter === "todos"
                      ? `Todos os contratos (${contractOptions.length})`
                      : (() => {
                          const opt = contractOptions.find((o) => o.key === contractFilter);
                          return opt ? `${opt.label} (${opt.count})` : "Todos os contratos";
                        })()}
                  </span>
                </span>
                <ChevronsUpDown className={cn("h-3.5 w-3.5 shrink-0 opacity-60", theme.textSecondary)} />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-[min(340px,calc(100vw-2rem))] p-0">
              <Command>
                <CommandInput placeholder="Pesquisar contrato ou empresa..." className="h-9 text-xs" />
                <CommandList>
                  <CommandEmpty className="py-4 text-center text-xs text-muted-foreground">
                    Nenhum contrato encontrado.
                  </CommandEmpty>
                  <CommandGroup>
                    <CommandItem
                      value="todos os contratos"
                      onSelect={() => {
                        setContractFilter("todos");
                        setContractPickerOpen(false);
                      }}
                      className="text-xs"
                    >
                      <Check
                        className={cn(
                          "mr-2 h-3.5 w-3.5",
                          contractFilter === "todos" ? "opacity-100" : "opacity-0",
                        )}
                      />
                      Todos os contratos ({contractOptions.length})
                    </CommandItem>
                    {contractOptions.map((opt) => (
                      <CommandItem
                        key={opt.key}
                        value={`${opt.label} ${opt.company || ""} ${opt.key}`}
                        onSelect={() => {
                          setContractFilter(opt.key);
                          setContractPickerOpen(false);
                        }}
                        className="text-xs"
                      >
                        <Check
                          className={cn(
                            "mr-2 h-3.5 w-3.5 shrink-0",
                            contractFilter === opt.key ? "opacity-100" : "opacity-0",
                          )}
                        />
                        <span className="flex flex-col min-w-0">
                          <span className="truncate">{opt.label}</span>
                          {opt.company && (
                            <span className="truncate text-[10px] text-muted-foreground">
                              NF por {opt.company}
                            </span>
                          )}
                        </span>
                        <span className="ml-auto pl-2 text-[10px] text-muted-foreground">({opt.count})</span>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </CommandList>
              </Command>
            </PopoverContent>
          </Popover>

          {/* Filtro por período em dias */}
          <div
            className={cn(
              "flex items-center gap-1 rounded-lg border p-0.5",
              isDark ? "border-white/10 bg-white/5" : "border-slate-200 bg-slate-50",
            )}
          >
            <Calendar className={cn("ml-1.5 h-3.5 w-3.5 shrink-0", theme.textSecondary)} />
            <select
              value={daysFilter}
              onChange={(e) => {
                const v = e.target.value;
                setDaysFilter(v);
                // Filtro por dias corridos olha todos os períodos carregados.
                if (v !== "todos") setMonthFilter("todos");
              }}
              title="Filtrar por período em dias"
              className={cn(
                "h-9 sm:h-8 px-1.5 rounded-md text-xs font-medium bg-transparent outline-none cursor-pointer",
                theme.textPrimary,
              )}
            >
              <option value="todos">Qualquer data</option>
              <option value="hoje">Hoje</option>
              <option value="7">Últimos 7 dias</option>
              <option value="30">Últimos 30 dias</option>
              <option value="90">Últimos 90 dias</option>
              <option value="custom">Personalizado</option>
            </select>
            {daysFilter === "custom" && (
              <div className="flex items-center gap-1 pr-1">
                <input
                  type="date"
                  value={customFrom}
                  onChange={(e) => setCustomFrom(e.target.value)}
                  title="Data inicial"
                  className={cn(
                    "h-9 sm:h-8 px-1.5 rounded-md text-[11px] bg-transparent border outline-none",
                    isDark ? "border-white/10 text-white" : "border-slate-200 text-slate-900",
                  )}
                />
                <span className={cn("text-[11px]", theme.textSecondary)}>até</span>
                <input
                  type="date"
                  value={customTo}
                  onChange={(e) => setCustomTo(e.target.value)}
                  title="Data final"
                  className={cn(
                    "h-9 sm:h-8 px-1.5 rounded-md text-[11px] bg-transparent border outline-none",
                    isDark ? "border-white/10 text-white" : "border-slate-200 text-slate-900",
                  )}
                />
              </div>
            )}
          </div>
        </div>

        {/* Linha 3 (mobile): resumo + lote + alternador de visão */}
        <div className="flex items-center gap-2 flex-wrap sm:contents">
          <div className="flex items-center gap-2 text-xs">
            <span className={cn("px-2 py-1 rounded-md border", isDark ? "border-white/10 bg-white/5" : "border-slate-200 bg-slate-50", theme.textSecondary)}>
              {filteredGroups.length} {filteredGroups.length === 1 ? "pedido" : "pedidos"}
            </span>
            <span className={cn("px-2 py-1 rounded-md border font-semibold", isDark ? "border-white/10 bg-white/5" : "border-slate-200 bg-slate-50", theme.textPrimary)}>
              {formatBRL(filteredGroups.reduce((sum, g) => sum + g.totalPrice, 0))}
            </span>
          </div>

          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setReportOpen(true)}
            title="Gerar relatório detalhado das movimentações (por contrato, mês, dia e forma de pagamento)"
            className="h-10 sm:h-8 text-xs gap-1.5 flex-1 sm:flex-none"
          >
            <BarChart3 className="h-3.5 w-3.5" />
            Relatórios
          </Button>

          <Button
            type="button"
            size="sm"
            variant={selectionMode ? "default" : "outline"}
            onClick={handleToggleSelectionMode}
            className={cn(
              "h-10 sm:h-8 text-xs gap-1.5 flex-1 sm:flex-none",
              selectionMode && "bg-emerald-600 hover:bg-emerald-700 text-white",
            )}
          >
            <CheckSquare className="h-3.5 w-3.5" />
            {selectionMode
              ? selectedGroups.length > 0
                ? `Sair da seleção (${selectedGroups.length})`
                : "Sair da seleção"
              : "Emitir NF em Lote"}
          </Button>

          {selectionMode && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleSelectAllEligible}
              disabled={eligibleFilteredGroups.length === 0}
              title="Marcar todos os pedidos sem nota fiscal do filtro atual"
              className="h-10 sm:h-8 text-xs gap-1.5 flex-1 sm:flex-none"
            >
              <CheckSquare className="h-3.5 w-3.5" />
              Selecionar todos ({eligibleFilteredGroups.length})
            </Button>
          )}

          <div
            className={cn(
              "flex items-center rounded-lg border p-0.5 shrink-0",
              isDark ? "border-white/10 bg-white/5" : "border-slate-200 bg-slate-100",
            )}
          >
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setViewMode("kanban")}
              className={cn(
                "h-9 sm:h-7 px-2.5 text-xs gap-1.5",
                viewMode === "kanban"
                  ? isDark
                    ? "bg-white/15 text-white"
                    : "bg-white text-slate-900 shadow-sm"
                  : theme.textSecondary,
              )}
            >
              <LayoutGrid className="h-3.5 w-3.5" /> Kanban
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setViewMode("lista")}
              className={cn(
                "h-9 sm:h-7 px-2.5 text-xs gap-1.5",
                viewMode === "lista"
                  ? isDark
                    ? "bg-white/15 text-white"
                    : "bg-white text-slate-900 shadow-sm"
                  : theme.textSecondary,
              )}
            >
              <List className="h-3.5 w-3.5" /> Lista
            </Button>
          </div>
        </div>
      </div>

      {isLoading ? (
        <p className={cn("text-sm py-6 text-center", theme.textSecondary)}>Carregando pedidos...</p>
      ) : viewMode === "kanban" ? (
        <PedidosKanbanBoard
          groups={filteredGroups}
          productsMap={productsMap}
          onOpen={handleOpen}
          onMove={handleMove}
          canWrite={canEditOrders}
          isDark={isDark}
          theme={theme}
          hasLavajato={hasLavajato}
          selectionMode={selectionMode}
          selectedKeys={selectedKeys}
          onToggleSelect={toggleSelect}
        />
      ) : (
        <div
          className={cn(
            "rounded-xl border divide-y",
            isDark ? "bg-white/[0.02] border-white/10 divide-white/10" : "bg-white border-slate-200 divide-slate-200",
          )}
        >
          {filteredGroups.length === 0 ? (
            <p className={cn("text-sm py-8 text-center", theme.textSecondary)}>Nenhum pedido encontrado.</p>
          ) : (
            filteredGroups.map((group) => {
              const cfg = getColumnConfig(group.status, hasLavajato);
              const meta = originMeta(group, hasLavajato);
              const MetaIcon = meta.icon;
              const firstItem = group.items[0];
              const product = firstItem?.product_id ? productsMap[firstItem.product_id] : null;
              const thumb = product?.image_url || product?.thumbnail || null;
              const isLavajatoGroup = group.origem === "lavajato" || group.tipo_venda === "lava-jato";
              const eligible = isEligibleForBatch(group);
              const isSelected = selectedKeys.includes(group.key);
              return (
                <div
                  key={group.key}
                  className={cn(
                    "w-full flex items-center gap-2 px-3 transition-colors",
                    isDark ? "hover:bg-white/5" : "hover:bg-slate-50",
                    isSelected && (isDark ? "bg-emerald-500/10" : "bg-emerald-50"),
                  )}
                >
                  {canEditOrders && eligible && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleSelect(group);
                      }}
                      title={isSelected ? "Desmarcar pedido" : "Selecionar pedido para emissão em lote"}
                      aria-pressed={isSelected}
                      className={cn(
                        "h-5 w-5 shrink-0 rounded-md border flex items-center justify-center transition-colors",
                        isSelected
                          ? "bg-emerald-600 border-emerald-600 text-white"
                          : isDark
                            ? "bg-slate-900 border-white/30 text-transparent hover:border-emerald-400"
                            : "bg-white border-slate-300 text-transparent hover:border-emerald-500",
                      )}
                    >
                      <Check className="h-3 w-3" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleOpen(group)}
                    className={cn(
                      "flex-1 min-w-0 text-left flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:gap-3 sm:py-2.5",
                    )}
                  >
                  {/* Linha superior no mobile: origem, nº, status e valor */}
                  <div className="flex items-center gap-2 w-full sm:contents">
                    <div
                      className={cn(
                        "h-9 w-9 shrink-0 rounded-md overflow-hidden flex items-center justify-center border",
                        isDark ? "bg-white/5 border-white/10" : "bg-slate-100 border-slate-200",
                      )}
                    >
                      {thumb ? (
                        <img src={thumb} alt={groupPrimaryProduct(group)} className="h-full w-full object-cover" />
                      ) : hasLavajato && isLavajatoGroup ? (
                        <Droplets className={cn("h-4 w-4", theme.textMuted)} />
                      ) : (
                        <Package className={cn("h-4 w-4", theme.textMuted)} />
                      )}
                    </div>
                    <div className="min-w-0 flex-1 sm:order-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className="inline-flex items-center gap-1 text-[9px] font-bold uppercase px-1.5 py-0.5 rounded"
                          style={{ backgroundColor: `${meta.color}22`, color: meta.color }}
                        >
                          <MetaIcon className="h-2.5 w-2.5" />
                          {meta.label}
                        </span>
                        <span className={cn("font-mono text-[11px] font-semibold", theme.textPrimary)}>
                          #{group.order_number || "—"}
                        </span>
                        {hasLavajato && isLavajatoGroup && group.placa && (
                          <span className={cn("font-mono text-[10px] font-bold", theme.textSecondary)}>
                            {group.placa}
                          </span>
                        )}
                        {hasLavajato && isLavajatoGroup && group.placa && group.contract_id && (
                          <LavaJatoContractBadge
                            contractId={group.contract_id}
                            contractName={
                              [group.contract_number, group.contract_title].filter(Boolean).join(" · ") || null
                            }
                            showName={false}
                          />
                        )}
                        <span
                          className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full"
                          style={{ backgroundColor: `${cfg.color}22`, color: cfg.color }}
                        >
                          {cfg.label}
                        </span>
                        <span className={cn("text-[10px] hidden sm:inline", theme.textSecondary)}>
                          {format(new Date(group.date), "dd/MM/yyyy HH:mm", { locale: ptBR })}
                        </span>
                      </div>
                      {group.contract_id && (
                        <span
                          className={cn(
                            "mt-1 inline-flex max-w-full items-start gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold leading-tight",
                            isDark
                              ? "border-violet-400/30 bg-violet-400/10 text-violet-200"
                              : "border-violet-300 bg-violet-50 text-violet-700",
                          )}
                          title={`Contrato ${group.contract_number || ""}${group.contract_title ? ` · ${group.contract_title}` : ""}`}
                        >
                          <FileText className="mt-0.5 h-2.5 w-2.5 shrink-0" />
                          <span className="break-words">
                            {group.contract_number ? `Contrato ${group.contract_number}` : "Contrato"}
                            {group.contract_title ? ` · ${group.contract_title}` : ""}
                          </span>
                        </span>
                      )}
                      <p className={cn("text-xs font-medium truncate mt-0.5", theme.textPrimary)}>
                        {group.contract_id
                          ? `Cliente: ${group.customer?.nome || "não informado"} · ${groupPrimaryProduct(group)}`
                          : `${group.customer?.nome || "Cliente não informado"} · ${groupPrimaryProduct(group)}`}
                      </p>
                      {hasLavajato && isLavajatoGroup && !group.placa && group.contract_id && (
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <LavaJatoContractBadge
                            contractId={group.contract_id}
                            contractName={
                              [group.contract_number, group.contract_title].filter(Boolean).join(" · ") || null
                            }
                            showName={false}
                          />
                        </div>
                      )}
                      <p className={cn("text-[10px]", theme.textSecondary)}>
                        {groupItemCount(group)} {groupItemCount(group) === 1 ? "item" : "itens"} · {paymentLabel(group.forma_pagamento)} · {deliveryLabel(group.forma_entrega)}
                        {group.contract_id && group.issuer_company_name
                          ? ` · NF por ${group.issuer_company_name}`
                          : ""}
                      </p>
                    </div>
                    <span className={cn("text-sm font-bold shrink-0 sm:order-3", theme.textPrimary)}>
                      {formatBRL(group.totalPrice)}
                    </span>
                  </div>
                  <span className={cn("text-[10px] sm:hidden", theme.textSecondary)}>
                    {format(new Date(group.date), "dd/MM/yyyy HH:mm", { locale: ptBR })}
                  </span>
                  </button>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Barra flutuante de emissão em lote */}
      {selectionMode && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[min(720px,calc(100vw-2rem))]">
          <div
            className={cn(
              "rounded-xl border shadow-xl px-4 py-3 flex flex-wrap items-center gap-3",
              isDark ? "bg-slate-900 border-white/15 text-white" : "bg-white border-slate-200 text-slate-900",
            )}
          >
            <div className="flex items-center gap-2 text-xs font-semibold">
              <Layers className="h-4 w-4 text-emerald-600" />
              {selectedGroups.length === 0
                ? "Selecione pedidos nos cartões para emitir em lote"
                : `${selectedGroups.length} ${selectedGroups.length === 1 ? "pedido selecionado" : "pedidos selecionados"} (${formatBRL(selectedTotal)})`}
            </div>
            <div className="flex-1" />
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={selectedGroups.length === 0}
              onClick={handleBatchIndividual}
              className="h-8 text-xs gap-1.5"
            >
              <FileText className="h-3.5 w-3.5" />
              Emitir NF individual para cada
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={selectedGroups.length === 0}
              onClick={handleUnify}
              title={
                canUnify
                  ? "Emitir uma única nota para todos os pedidos selecionados"
                  : unifyReason ||
                    "Disponível quando todos os pedidos selecionados são do mesmo cliente e do mesmo tipo (produto ou serviço)"
              }
              className={cn(
                "h-8 text-xs gap-1.5 text-white",
                canUnify
                  ? "bg-emerald-600 hover:bg-emerald-700"
                  : "bg-emerald-600/50 hover:bg-emerald-600/60",
              )}
            >
              <Layers className="h-3.5 w-3.5" />
              Unificar em 1 NF única
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setSelectedKeys([])}
              disabled={selectedGroups.length === 0}
              className="h-8 text-xs"
            >
              Limpar
            </Button>
          </div>
        </div>
      )}

      {/* Relatório detalhado de pedidos e movimentações */}
      <PedidosReportDialog
        open={reportOpen}
        onOpenChange={setReportOpen}
        companyIds={scopedCompanyIds}
        company={selectedCompany as any}
      />

      {/* Emissão individual / unificada de NF-e / NFC-e */}
      <KanbanInvoiceDialog
        open={invoiceDialogOpen}
        onOpenChange={(v) => {
          setInvoiceDialogOpen(v);
          if (!v) setInvoiceTargetGroups(null);
        }}
        groups={invoiceTargetGroups || []}
        companyId={companyId || ""}
        productsMap={productsMap}
        fiscalDefaults={fiscalDefaults || {}}
        ufEmitente={ufEmitente}
        environment={environment}
        onEmitted={handleInvoiceEmitted}
      />

      {/* Emissão de NFS-e (serviços / Lava-Jato) */}
      <EmitServiceInvoiceDialog
        companyId={serviceIssuerCompanyId || companyId || ""}
        open={serviceInvoiceOpen}
        onOpenChange={(v) => {
          setServiceInvoiceOpen(v);
          if (!v) {
            setServiceTargetGroups([]);
            setServiceIssuerCompanyId(null);
          }
        }}
        prefill={servicePrefill}
        onEmitted={async (result: any) => {
          const info = extractInvoiceInfo(result);
          const targets = serviceTargetGroups;
          const rejected = String(info.status || "").toLowerCase() === "rejected";
          if (rejected) {
            // Nota rejeitada: os pedidos continuam/voltam para "Pendentes".
            try {
              await returnOrdersToPending(targets);
            } catch {
              /* o pedido já permanece em Pendentes */
            }
            invalidateAll();
            toast.warning(
              targets.length > 1
                ? `NFS-e rejeitada. Os ${targets.length} pedidos retornaram para Pendentes.`
                : "NFS-e rejeitada. O pedido retornou para Pendentes.",
              { duration: 10000 },
            );
            return;
          }
          setServiceInvoiceOpen(false);
          if (targets.length === 0) return;
          try {
            await persistEmittedInvoice(targets, info);
            invalidateAll();
            setSelectedKeys([]);
            setSelectionMode(false);
            toast.success(
              targets.length > 1
                ? `NFS-e emitida e vinculada a ${targets.length} pedidos.`
                : `Pedido movido para "NF Emitida"${info.number ? ` · NFS-e nº ${info.number}` : ""}.`,
            );
          } catch (err: any) {
            toast.error(err?.message || "Nota emitida, mas não foi possível atualizar o pedido.");
          } finally {
            setServiceTargetGroups([]);
          }
        }}
      />

      {/* Lote de NF-e / NFC-e (mercadorias) */}
      <BatchEmitInvoiceDialog
        open={batchProductOpen}
        onOpenChange={(v) => {
          setBatchProductOpen(v);
          if (!v) {
            if (pendingServiceBatch) {
              setPendingServiceBatch(false);
              setBatchServiceOpen(true);
            } else {
              setSelectedKeys([]);
              setSelectionMode(false);
            }
          }
        }}
        orders={selectedProductGroups.map(buildInvoiceOrder)}
        companyId={companyId || ""}
        productsMap={productsMap}
        fiscalDefaults={fiscalDefaults || {}}
        ufEmitente={ufEmitente}
        environment={environment}
        onDone={() => {
          invalidateAll();
        }}
      />

      {/* Lote de NFS-e (serviços) */}
      <BatchEmitServiceInvoiceDialog
        open={batchServiceOpen}
        onOpenChange={(v) => {
          setBatchServiceOpen(v);
          if (!v) {
            void syncServiceBatchStatus();
          }
        }}
        orders={selectedServiceGroups.map(buildInvoiceOrder)}
        companyId={groupsIssuerCompanyId(selectedServiceGroups, companyId || null) || companyId || ""}
        environment={environment}
        onDone={() => {
          void syncServiceBatchStatus();
        }}
      />
    </div>
  );
};

export default PedidosKanbanPage;
