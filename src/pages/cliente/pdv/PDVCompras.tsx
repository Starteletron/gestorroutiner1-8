import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useModuleWriteAccess } from "@/hooks/useModuleWriteAccess";
import { useLanguage } from "@/contexts/LanguageContext";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Ship, ShoppingBag, AlertTriangle, Trash2, Pencil, ClipboardList, PackageCheck, Copy, Search, ChevronDown, ChevronRight, Package, DollarSign, TrendingUp, BarChart3, Calendar, FileText, CheckSquare, Square } from "lucide-react";
import NFeAnalyzerDialog from "@/components/cliente/NFeAnalyzerDialog";
import NotasRecebidasTab from "@/components/cliente/compras/NotasRecebidasTab";
import { useMediaViewer } from "@/components/ui/MediaViewer";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { format, isWithinInterval, startOfDay, endOfDay } from "date-fns";
import { ptBR } from "date-fns/locale";
import { cn } from "@/lib/utils";
import PurchaseOrderForm from "@/components/cliente/PurchaseOrderForm";
import PurchaseDetailView from "@/components/cliente/PurchaseDetailView";
import PurchaseReceivingDialog from "@/components/cliente/PurchaseReceivingDialog";
import PurchaseEditDialog from "@/components/cliente/PurchaseEditDialog";
import PurchaseReceivingTab from "@/components/cliente/PurchaseReceivingTab";
import PurchasePaymentDialog from "@/components/cliente/PurchasePaymentDialog";
import { DatePickerWithRange } from "@/components/ui/date-range-picker";
import { DateRange } from "react-day-picker";
import { ReorderableTabsList } from "@/components/ui/reorderable-tabs-list";

const PDVCompras = () => {
  const { selectedCompany } = useClient();
  const { user } = useAuth();
  const { toast } = useToast();
  const { isDark, theme } = useClientThemeClasses();
  const { openMedia } = useMediaViewer();
  const { t } = useLanguage();
  const { canWrite } = useModuleWriteAccess();
  const queryClient = useQueryClient();

  const STATUS_CONFIG: Record<string, { label: string; color: string }> = {
    pedido_feito: { label: t.orderPlaced, color: "bg-slate-500" },
    despachado: { label: t.dispatched, color: "bg-blue-500" },
    logistica_internacional: { label: t.internationalLogistics, color: "bg-indigo-500" },
    desembaraco_aduaneiro: { label: t.customsClearance, color: "bg-purple-500" },
    desembaracado: { label: t.cleared, color: "bg-amber-500" },
    logistica_domestica: { label: t.domesticLogistics, color: "bg-orange-500" },
    parcialmente_recebido: { label: "Parcial", color: "bg-cyan-500" },
    recebido: { label: t.received2, color: "bg-emerald-500" },
  };

  const canManagePurchases = canWrite("armazem_compras") || canWrite("pdv") || canWrite("gestao_armazem");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedPurchase, setSelectedPurchase] = useState<any>(null);
  const [mainTab, setMainTab] = useState("pedidos");
  const [filterTab, setFilterTab] = useState("todos");
  const [receivingDialogOpen, setReceivingDialogOpen] = useState(false);
  const [receivingPurchase, setReceivingPurchase] = useState<any>(null);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editingPurchase, setEditingPurchase] = useState<any>(null);
  const [searchTerm, setSearchTerm] = usePersistentFilter("PDVCompras:searchTerm", "");
  const [dateRange, setDateRange] = useState<DateRange | undefined>(undefined);
  const [expandedPurchaseIds, setExpandedPurchaseIds] = useState<Set<string>>(new Set());
  const [nfeAnalyzerOpen, setNfeAnalyzerOpen] = useState(false);
  const [originFilter, setOriginFilter] = usePersistentFilter<string>("PDVCompras:originFilter", "todas");
  const [selectedPurchaseIds, setSelectedPurchaseIds] = useState<Set<string>>(new Set());
  const [paymentPurchase, setPaymentPurchase] = useState<any>(null);
  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false);

  const isMatriz = !(selectedCompany as any)?.matriz_id;

  const { data: branches = [] } = useQuery({
    queryKey: ["company-branches-purchases", selectedCompany?.id, isMatriz],
    queryFn: async () => {
      if (!isMatriz || !selectedCompany?.id) return [];
      const { data, error } = await (supabase as any).rpc("get_company_branches", { p_company_id: selectedCompany.id });
      if (error) throw error;
      return data || [];
    },
    enabled: !!selectedCompany?.id && isMatriz,
  });

  const scopedCompanyIds = useMemo(() => {
    if (!selectedCompany?.id) return [];
    if (!isMatriz) return [selectedCompany.id];
    return [selectedCompany.id, ...branches.map((b: any) => b.id)];
  }, [selectedCompany?.id, isMatriz, branches]);

  const companyNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    if (selectedCompany) {
      map[selectedCompany.id] = selectedCompany.nome_fantasia || selectedCompany.razao_social || "Matriz";
    }
    branches.forEach((b: any) => {
      map[b.id] = b.nome_fantasia || b.razao_social || "Filial";
    });
    return map;
  }, [selectedCompany, branches]);

  const { data: purchases, isLoading } = useQuery({
    queryKey: ["purchases", scopedCompanyIds.join(",")],
    queryFn: async () => {
      if (scopedCompanyIds.length === 0) return [];
      const { data, error } = await supabase
        .from("purchases")
        .select("*, purchase_items(quantity, unit, product_id, product_name, unit_cost, received_quantity), purchase_receiving(serial_numbers)")
        .in("company_id", scopedCompanyIds)
        .order("data_pedido", { ascending: false, nullsFirst: false })
        .limit(200);
      if (error) throw error;
      return data;
    },
    enabled: scopedCompanyIds.length > 0,
  });

  // Lançamentos financeiros vinculados às compras (Contas a Pagar / pagamentos)
  const { data: purchaseTransactions = [] } = useQuery({
    queryKey: ["purchase-payments", scopedCompanyIds.join(",")],
    queryFn: async () => {
      if (scopedCompanyIds.length === 0) return [];
      const { data, error } = await supabase
        .from("company_financial_transactions")
        .select("id, reference_id, valor, status, company_id")
        .in("company_id", scopedCompanyIds)
        .eq("origem", "compra_nf")
        .eq("reference_type", "purchase");
      if (error) throw error;
      return data || [];
    },
    enabled: scopedCompanyIds.length > 0,
  });

  const paymentByPurchase = useMemo(() => {
    const map: Record<string, { paid: number; pending: number }> = {};
    (purchaseTransactions as any[]).forEach((t) => {
      const key = t.reference_id;
      if (!key) return;
      if (!map[key]) map[key] = { paid: 0, pending: 0 };
      if (t.status === "pago") map[key].paid += Number(t.valor || 0);
      else map[key].pending += Number(t.valor || 0);
    });
    return map;
  }, [purchaseTransactions]);

  // Garante que a compra em aberto apareça em Contas a Pagar
  const createPayableMutation = useMutation({
    mutationFn: async (purchase: any) => {
      const paid = paymentByPurchase[purchase.id]?.paid || 0;
      const saldo = Number(purchase.total || 0) - paid;
      if (saldo <= 0.009) throw new Error("Esta compra já está quitada");
      if ((paymentByPurchase[purchase.id]?.pending || 0) > 0) throw new Error("Já existe conta a pagar para esta compra");
      const venc = (purchase.data_pedido || purchase.created_at || new Date().toISOString()).slice(0, 10);
      const { error } = await supabase.from("company_financial_transactions").insert({
        company_id: purchase.company_id,
        tipo: "despesa",
        origem: "compra_nf",
        natureza_contabil: "operacional",
        descricao: `NF Compra ${purchase.invoice_number || "s/n"}${purchase.supplier_name ? ` — ${purchase.supplier_name}` : ""}`,
        valor: saldo,
        data_vencimento: venc,
        competencia: venc.slice(0, 7),
        status: "pendente",
        numero_nota: purchase.invoice_number || null,
        reference_id: purchase.id,
        reference_type: "purchase",
        created_by: user?.id || null,
      } as any);
      if (error) throw error;
    },
    onSuccess: () => {
      toast({ title: "Compra lançada em Contas a Pagar" });
      queryClient.invalidateQueries({ queryKey: ["purchase-payments"] });
      queryClient.invalidateQueries({ queryKey: ["all-transactions-cp"] });
      queryClient.invalidateQueries({ queryKey: ["financial-transactions"] });
    },
    onError: (error: any) => toast({ title: error.message, variant: "destructive" }),
  });



  const { data: lowStockProducts } = useQuery({
    queryKey: ["low-stock-products", selectedCompany?.id],
    queryFn: async () => {
      if (!selectedCompany?.id) return [];
      const { data, error } = await supabase
        .from("products")
        .select("id, name, stock_quantity, min_stock, unit")
        .eq("company_id", selectedCompany.id)
        .eq("is_service", false)
        .eq("active", true)
        .gt("min_stock", 0);
      if (error) throw error;
      return data?.filter(p => Number(p.stock_quantity) <= Number(p.min_stock)) || [];
    },
    enabled: !!selectedCompany?.id,
  });

  const savePurchaseMutation = useMutation({
    mutationFn: async (formData: any) => {
      if (!selectedCompany?.id || formData.items.length === 0) throw new Error("Adicione ao menos um item");
      const total = formData.items.reduce((sum: number, item: any) => sum + item.total, 0);
      const isImport = formData.tipo === "importacao";

      const { data: purchase, error: purchaseError } = await supabase.from("purchases").insert({
        company_id: formData.destinationCompanyId || selectedCompany.id,
        supplier_name: formData.supplierName || null,
        fornecedor_pais: formData.fornecedorPais || null,
        invoice_number: formData.invoiceNumber || null,
        total,
        notes: formData.notes || null,
        purchased_by: user?.id,
        informacoes_complementares: formData.informacoesComplementares || null,
        tipo: formData.tipo,
        status: isImport ? "pedido_feito" : "pedido_feito",
        data_pedido: formData.dataPedido || null,
        previsao_chegada: isImport ? (formData.previsaoChegada || null) : null,
        bl_number: isImport ? (formData.blNumber || null) : null,
        bl_date: isImport ? (formData.blDate || null) : null,
        packing_list_number: isImport ? (formData.packingListNumber || null) : null,
        packing_list_volumes: isImport ? (formData.packingListVolumes || null) : null,
        packing_list_peso_bruto: isImport ? (formData.packingListPesoBruto || null) : null,
        transportadora: (formData as any).transportadora || null,
        icms_valor: formData.icmsValor ? parseFloat(formData.icmsValor) : 0,
        icms_aliquota: formData.icmsAliquota ? parseFloat(formData.icmsAliquota) : 0,
        custo_real: formData.custoReal ? parseFloat(formData.custoReal) : null,
      } as any).select().single();
      if (purchaseError) throw purchaseError;

      // Upload nota fiscal file if provided
      if (formData.notaFile && purchase.id) {
        const fileExt = formData.notaFile.name.split(".").pop();
        const filePath = `${selectedCompany.id}/compras/${purchase.id}/nota.${fileExt}`;
        const { error: uploadError } = await supabase.storage
          .from("company-documents")
          .upload(filePath, formData.notaFile, { upsert: true });
        if (!uploadError) {
          const { data: signed } = await supabase.storage
            .from("company-documents")
            .createSignedUrl(filePath, 60 * 60 * 24 * 365);
          await supabase.from("purchases")
            .update({ nota_url: signed?.signedUrl ?? "" } as any)
            .eq("id", purchase.id);
        }
      }

      const purchaseItems = formData.items.map((item: any) => ({
        purchase_id: purchase.id,
        product_id: item.product_id || null,
        product_name: item.product_name,
        quantity: item.quantity,
        unit: item.unit || "un",
        unit_cost: item.unit_cost,
        total: item.total,
        icms_aliquota: item.icms_aliquota || 0,
        icms_valor: item.icms_valor || 0,
      }));
      const { error: itemsError } = await supabase.from("purchase_items").insert(purchaseItems);
      if (itemsError) throw itemsError;

      await supabase.from("purchase_status_history").insert({
        purchase_id: purchase.id,
        status: "pedido_feito",
        observacao: "Pedido criado",
        changed_by: user?.id,
      });

      return { purchase, isImport };
    },
    onSuccess: () => {
      toast({ title: t.purchaseRegistered });
      setDialogOpen(false);
      queryClient.invalidateQueries({ queryKey: ["purchases"] });
    },
    onError: (error) => { toast({ title: error.message, variant: "destructive" }); },
  });

  const deletePurchaseMutation = useMutation({
    mutationFn: async (purchaseId: string) => {
      const { error: recvErr } = await supabase.from("purchase_receiving").delete().eq("purchase_id", purchaseId);
      if (recvErr) throw recvErr;
      const { error: itemsErr } = await supabase.from("purchase_items").delete().eq("purchase_id", purchaseId);
      if (itemsErr) throw itemsErr;
      const { error: histErr } = await supabase.from("purchase_status_history").delete().eq("purchase_id", purchaseId);
      if (histErr) throw histErr;
      const { error } = await supabase.from("purchases").delete().eq("id", purchaseId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast({ title: t.purchaseDeleted });
      queryClient.invalidateQueries({ queryKey: ["purchases"] });
    },
    onError: (error) => { toast({ title: error.message, variant: "destructive" }); },
  });

  const bulkDeletePurchaseMutation = useMutation({
    mutationFn: async (purchaseIds: string[]) => {
      // 1. Delete associated data
      const { error: recvErr } = await supabase.from("purchase_receiving").delete().in("purchase_id", purchaseIds);
      if (recvErr) throw recvErr;
      const { error: itemsErr } = await supabase.from("purchase_items").delete().in("purchase_id", purchaseIds);
      if (itemsErr) throw itemsErr;
      const { error: histErr } = await supabase.from("purchase_status_history").delete().in("purchase_id", purchaseIds);
      if (histErr) throw histErr;
      
      // 2. Delete purchases
      const { error } = await supabase.from("purchases").delete().in("id", purchaseIds);
      if (error) throw error;
    },
    onSuccess: (_, variables) => {
      toast({ title: `${variables.length} compras excluídas com sucesso!` });
      setSelectedPurchaseIds(new Set());
      queryClient.invalidateQueries({ queryKey: ["purchases"] });
    },
    onError: (error) => {
      toast({ title: "Erro ao excluir compras", description: error.message, variant: "destructive" });
    },
  });

  const toggleSelectAll = () => {
    if (filteredPurchases && selectedPurchaseIds.size === filteredPurchases.length) {
      setSelectedPurchaseIds(new Set());
    } else {
      setSelectedPurchaseIds(new Set(filteredPurchases?.map(p => p.id) || []));
    }
  };

  const toggleSelectPurchase = (id: string, event?: React.MouseEvent) => {
    if (event) event.stopPropagation();
    setSelectedPurchaseIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const duplicatePurchaseMutation = useMutation({
    mutationFn: async (sourcePurchase: any) => {
      if (!selectedCompany?.id) throw new Error("Empresa não selecionada");
      const { data: sourceItems, error: itemsErr } = await supabase
        .from("purchase_items").select("*").eq("purchase_id", sourcePurchase.id);
      if (itemsErr) throw itemsErr;

      const { data: newPurchase, error: purchaseErr } = await supabase.from("purchases").insert({
        company_id: selectedCompany.id,
        supplier_name: sourcePurchase.supplier_name,
        fornecedor_pais: sourcePurchase.fornecedor_pais,
        invoice_number: null,
        total: sourcePurchase.total,
        notes: sourcePurchase.notes,
        purchased_by: user?.id,
        tipo: sourcePurchase.tipo,
        status: "pedido_feito",
        data_pedido: new Date().toISOString().slice(0, 10),
        previsao_chegada: null,
        bl_number: null,
        bl_date: null,
        packing_list_number: null,
        packing_list_volumes: sourcePurchase.packing_list_volumes,
        packing_list_peso_bruto: sourcePurchase.packing_list_peso_bruto,
        transportadora: sourcePurchase.transportadora,
      } as any).select().single();
      if (purchaseErr) throw purchaseErr;

      if (sourceItems && sourceItems.length > 0) {
        const newItems = sourceItems.map((item: any) => ({
          purchase_id: newPurchase.id,
          product_id: item.product_id,
          product_name: item.product_name,
          quantity: item.quantity,
          unit: item.unit || "un",
          unit_cost: item.unit_cost,
          total: item.total,
        }));
        const { error: insErr } = await supabase.from("purchase_items").insert(newItems);
        if (insErr) throw insErr;
      }

      await supabase.from("purchase_status_history").insert({
        purchase_id: newPurchase.id,
        status: "pedido_feito",
        observacao: "Pedido duplicado",
        changed_by: user?.id,
      });
      return newPurchase;
    },
    onSuccess: () => {
      toast({ title: "Compra duplicada com sucesso!" });
      queryClient.invalidateQueries({ queryKey: ["purchases"] });
    },
    onError: (error) => { toast({ title: error.message, variant: "destructive" }); },
  });

  const filteredPurchases = purchases?.filter(p => {
    if (filterTab === "nacional" && p.tipo !== "nacional") return false;
    if (filterTab === "importacao" && p.tipo !== "importacao") return false;
    if (filterTab === "em_andamento" && p.status === "recebido") return false;

    // Origin filter (matriz/filiais/specific company)
    if (originFilter === "matriz" && p.company_id !== selectedCompany?.id) return false;
    if (originFilter === "filiais" && p.company_id === selectedCompany?.id) return false;
    if (originFilter !== "todas" && originFilter !== "matriz" && originFilter !== "filiais" && p.company_id !== originFilter) return false;


    // Date range filter
    if (dateRange?.from) {
      const purchaseDate = p.data_pedido ? new Date(p.data_pedido + "T12:00:00") : new Date(p.created_at);
      const start = startOfDay(dateRange.from);
      const end = dateRange.to ? endOfDay(dateRange.to) : endOfDay(dateRange.from);
      if (!isWithinInterval(purchaseDate, { start, end })) {
        return false;
      }
    }

    if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase();
      const matchSupplier = (p.supplier_name || "").toLowerCase().includes(term);
      const matchInvoice = (p.invoice_number || "").toLowerCase().includes(term);
      const matchDate = p.data_pedido ? format(new Date(p.data_pedido + "T12:00:00"), "dd/MM/yyyy").includes(term) : false;
      const matchProduct = (p as any).purchase_items?.some((item: any) => (item.product_name || "").toLowerCase().includes(term));
      const matchSN = (p as any).purchase_receiving?.some((rec: any) =>
        (rec.serial_numbers || []).some((sn: string) => (sn || "").toLowerCase().includes(term))
      );
      const matchComplementar = ((p as any).informacoes_complementares || "").toLowerCase().includes(term);
      if (!matchSupplier && !matchInvoice && !matchDate && !matchProduct && !matchSN && !matchComplementar) return false;
    }
    return true;
  });

  const pendingCount = filteredPurchases?.filter(p => p.status !== "recebido" && p.status !== "parcialmente_recebido").length || 0;
  const partialCount = filteredPurchases?.filter(p => p.status === "parcialmente_recebido").length || 0;
  const importCount = filteredPurchases?.filter(p => p.tipo === "importacao").length || 0;

  // Dashboard KPIs
  const totalPurchaseValue = filteredPurchases?.reduce((sum, p) => sum + Number(p.total || 0), 0) || 0;
  const totalProductsBought = filteredPurchases?.reduce((sum, p) => {
    const items = (p as any).purchase_items || [];
    return sum + items.reduce((s: number, i: any) => s + Number(i.quantity || 0), 0);
  }, 0) || 0;
  const totalPurchasesCount = filteredPurchases?.length || 0;
  const avgPurchaseValue = totalPurchasesCount > 0 ? totalPurchaseValue / totalPurchasesCount : 0;
  const totalIcmsCredits = filteredPurchases?.reduce((sum, p) => sum + Number((p as any).icms_valor || 0), 0) || 0;

  // ── FULL PAGE DETAIL ──
  if (selectedPurchase) {
    return (
      <PurchaseDetailView
        purchase={selectedPurchase}
        onBack={() => setSelectedPurchase(null)}
        canWrite={canManagePurchases}
      />
    );
  }

  // ── LIST VIEW ──
  return (
    <div className="space-y-4">
      {/* Main tabs: Pedidos vs Receber Mercadoria */}
      <Tabs value={mainTab} onValueChange={setMainTab}>
        <ReorderableTabsList groupKey="PDVCompras" className={cn("bg-transparent h-auto p-0 gap-2 mb-4")}>
          <TabsTrigger
            value="pedidos"
            className={cn(
              "text-sm px-4 py-2 rounded-lg gap-2",
              isDark
                ? "data-[state=active]:bg-[#1e3a5f] data-[state=active]:text-white text-slate-400"
                : "data-[state=active]:bg-[#1e3a5f] data-[state=active]:text-white text-slate-600"
            )}
          >
            <ClipboardList className="h-4 w-4" /> Pedidos
          </TabsTrigger>
          <TabsTrigger
            value="receber"
            className={cn(
              "text-sm px-4 py-2 rounded-lg gap-2 relative",
              isDark
                ? "data-[state=active]:bg-emerald-600 data-[state=active]:text-white text-slate-400"
                : "data-[state=active]:bg-emerald-600 data-[state=active]:text-white text-slate-600"
            )}
          >
            <PackageCheck className="h-4 w-4" /> Receber Mercadoria
            {pendingCount > 0 && (
              <span className="absolute -top-1 -right-1 bg-amber-500 text-white text-[9px] rounded-full w-4 h-4 flex items-center justify-center font-bold">
                {pendingCount}
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger
            value="parcial"
            className={cn(
              "text-sm px-4 py-2 rounded-lg gap-2 relative",
              isDark
                ? "data-[state=active]:bg-cyan-600 data-[state=active]:text-white text-slate-400"
                : "data-[state=active]:bg-cyan-600 data-[state=active]:text-white text-slate-600"
            )}
          >
            <Package className="h-4 w-4" /> Recebimento Parcial
            {partialCount > 0 && (
              <span className="absolute -top-1 -right-1 bg-cyan-500 text-white text-[9px] rounded-full w-4 h-4 flex items-center justify-center font-bold">
                {partialCount}
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger
            value="recebidas"
            className={cn(
              "text-sm px-4 py-2 rounded-lg gap-2",
              isDark
                ? "data-[state=active]:bg-indigo-600 data-[state=active]:text-white text-slate-400"
                : "data-[state=active]:bg-indigo-600 data-[state=active]:text-white text-slate-600"
            )}
          >
            <FileText className="h-4 w-4" /> NF-e Recebidas
          </TabsTrigger>
        </ReorderableTabsList>

        <TabsContent value="recebidas" className="space-y-4 mt-0">
          <div className={cn(isDark && "dark text-foreground")}>
            <NotasRecebidasTab companyId={selectedCompany?.id} />
          </div>
        </TabsContent>

        <TabsContent value="pedidos" className="space-y-4 mt-0">
          {/* Dashboard KPIs */}
          <div className="grid gap-3 grid-cols-2 md:grid-cols-5">
            <Card className={theme.cardClass}>
              <CardContent className="p-3 flex items-center gap-3">
                <div className={cn("p-2 rounded-full", isDark ? "bg-blue-500/20 text-blue-400" : "bg-blue-100 text-blue-600")}>
                  <ShoppingBag className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className={cn("text-xl font-bold", theme.textPrimary)}>{totalPurchasesCount}</p>
                  <p className={cn("text-xs truncate", theme.textSecondary)}>Total Compras</p>
                </div>
              </CardContent>
            </Card>
            <Card className={theme.cardClass}>
              <CardContent className="p-3 flex items-center gap-3">
                <div className={cn("p-2 rounded-full", isDark ? "bg-green-500/20 text-green-400" : "bg-green-100 text-green-600")}>
                  <DollarSign className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className={cn("text-xl font-bold", theme.accent)}>
                    R$ {totalPurchaseValue.toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                  </p>
                  <p className={cn("text-xs truncate", theme.textSecondary)}>Valor Total</p>
                </div>
              </CardContent>
            </Card>
            <Card className={theme.cardClass}>
              <CardContent className="p-3 flex items-center gap-3">
                <div className={cn("p-2 rounded-full", isDark ? "bg-purple-500/20 text-purple-400" : "bg-purple-100 text-purple-600")}>
                  <Package className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className={cn("text-xl font-bold", theme.textPrimary)}>{totalProductsBought.toLocaleString("pt-BR")}</p>
                  <p className={cn("text-xs truncate", theme.textSecondary)}>Produtos Comprados</p>
                </div>
              </CardContent>
            </Card>
            <Card className={theme.cardClass}>
              <CardContent className="p-3 flex items-center gap-3">
                <div className={cn("p-2 rounded-full", isDark ? "bg-orange-500/20 text-orange-400" : "bg-orange-100 text-orange-600")}>
                  <TrendingUp className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className={cn("text-xl font-bold", theme.textPrimary)}>
                    R$ {avgPurchaseValue.toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                  </p>
                  <p className={cn("text-xs truncate", theme.textSecondary)}>Ticket Médio</p>
                </div>
              </CardContent>
            </Card>
            <Card className={theme.cardClass}>
              <CardContent className="p-3 flex items-center gap-3">
                <div className={cn("p-2 rounded-full", isDark ? "bg-indigo-500/20 text-indigo-400" : "bg-indigo-100 text-indigo-600")}>
                  <BarChart3 className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className={cn("text-xl font-bold", theme.textPrimary)}>
                    R$ {totalIcmsCredits.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </p>
                  <p className={cn("text-xs truncate", theme.textSecondary)}>Total ICMS</p>
                </div>
              </CardContent>
            </Card>
          </div>
          {lowStockProducts && lowStockProducts.length > 0 && (
            <div className={cn("p-3 rounded-lg border flex items-start gap-3", isDark ? "bg-amber-500/10 border-amber-500/30" : "bg-amber-50 border-amber-200")}>
              <AlertTriangle className={cn("h-5 w-5 shrink-0 mt-0.5", isDark ? "text-amber-400" : "text-amber-600")} />
              <div>
                <p className={cn("text-sm font-medium", isDark ? "text-amber-300" : "text-amber-800")}>
                  {lowStockProducts.length} produto{lowStockProducts.length > 1 ? "s" : ""} abaixo do estoque mínimo
                </p>
                <div className="flex flex-wrap gap-1 mt-1">
                  {lowStockProducts.slice(0, 5).map(p => (
                    <Badge key={p.id} variant="outline" className={cn("text-xs", isDark ? "border-amber-500/40 text-amber-300" : "border-amber-300 text-amber-700")}>
                      {p.name} ({Number(p.stock_quantity)}/{Number(p.min_stock)} {p.unit})
                    </Badge>
                  ))}
                  {lowStockProducts.length > 5 && (
                    <Badge variant="outline" className={cn("text-xs", isDark ? "border-amber-500/40 text-amber-300" : "border-amber-300 text-amber-700")}>
                      +{lowStockProducts.length - 5} {t.more}
                    </Badge>
                  )}
                </div>
              </div>
            </div>
          )}

          <div className="flex justify-between items-center">
            <div>
              <h2 className={cn("text-lg font-semibold", theme.textPrimary)}>{t.purchasesStockEntry}</h2>
              <div className="flex gap-3 mt-1">
                {pendingCount > 0 && (
                  <span className={cn("text-xs", isDark ? "text-amber-400" : "text-amber-600")}>
                    {pendingCount} {t.inProgressPurchases}
                  </span>
                )}
                {importCount > 0 && (
                  <span className={cn("text-xs", theme.textSecondary)}>
                    {importCount} {t.importationType}{importCount > 1 ? "" : ""}
                  </span>
                )}
              </div>
            </div>
            {canManagePurchases && (
              <div className="flex items-center gap-2">
                {selectedPurchaseIds.size > 0 && (
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button variant="destructive" size="sm" className="gap-2">
                        <Trash2 className="h-4 w-4" />
                        Excluir Selecionados ({selectedPurchaseIds.size})
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent className={cn(isDark && "bg-[#0d1b2a] border-white/15 text-white")}>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Excluir {selectedPurchaseIds.size} compras?</AlertDialogTitle>
                        <AlertDialogDescription className={cn(isDark && "text-slate-400")}>
                          Esta ação excluirá permanentemente as compras selecionadas e todo o seu histórico. Esta ação não pode ser desfeita.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel className={cn(isDark && "bg-transparent border-white/10 text-white")}>Cancelar</AlertDialogCancel>
                        <AlertDialogAction
                          onClick={() => bulkDeletePurchaseMutation.mutate(Array.from(selectedPurchaseIds))}
                          className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        >
                          Excluir Permanentemente
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                )}
              <Button
                variant="outline"
                onClick={() => setNfeAnalyzerOpen(true)}
                className={cn(isDark ? "border-white/20 bg-[#111111] text-white hover:bg-[#1e3a5f]" : "")}
              >
                <FileText className="h-4 w-4 mr-2" />Analisador de Nota Fiscal
              </Button>
              <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                <DialogTrigger asChild>
                  <Button className={cn(theme.accentBg, "text-white hover:opacity-90")}>
                    <Plus className="h-4 w-4 mr-2" />{t.newPurchase}
                  </Button>
                </DialogTrigger>
                <DialogContent className={cn("max-w-4xl w-[95vw] max-h-[90vh] overflow-y-auto", isDark && "bg-[#0d1b2a] border-white/15")}>
                  <DialogHeader>
                    <DialogTitle className={theme.textPrimary}>{t.registerPurchase}</DialogTitle>
                  </DialogHeader>
                  <PurchaseOrderForm
                    onSubmit={(data) => savePurchaseMutation.mutate(data)}
                    isPending={savePurchaseMutation.isPending}
                    companyId={selectedCompany?.id}
                  />
                </DialogContent>
              </Dialog>
              </div>
            )}
          </div>

          <div className="flex flex-col lg:flex-row gap-3 items-start lg:items-center justify-between">
            <Tabs value={filterTab} onValueChange={(val) => {
              setFilterTab(val);
              setSelectedPurchaseIds(new Set());
            }}>
              <ReorderableTabsList groupKey="PDVCompras_2" className={cn("bg-transparent h-auto p-0 gap-1")}>
              <TabsTrigger value="todos" className={cn("text-xs px-3 py-1.5 rounded-full", isDark ? "data-[state=active]:bg-[#1e3a5f] data-[state=active]:text-white text-slate-400" : "data-[state=active]:bg-[#1e3a5f] data-[state=active]:text-white text-slate-600")}>
                {t.all}
              </TabsTrigger>
              <TabsTrigger value="em_andamento" className={cn("text-xs px-3 py-1.5 rounded-full", isDark ? "data-[state=active]:bg-[#1e3a5f] data-[state=active]:text-white text-slate-400" : "data-[state=active]:bg-[#1e3a5f] data-[state=active]:text-white text-slate-600")}>
                {t.inProgress}
              </TabsTrigger>
              <TabsTrigger value="importacao" className={cn("text-xs px-3 py-1.5 rounded-full", isDark ? "data-[state=active]:bg-[#1e3a5f] data-[state=active]:text-white text-slate-400" : "data-[state=active]:bg-[#1e3a5f] data-[state=active]:text-white text-slate-600")}>
                <Ship className="h-3 w-3 mr-1" /> {t.importations}
              </TabsTrigger>
              <TabsTrigger value="nacional" className={cn("text-xs px-3 py-1.5 rounded-full", isDark ? "data-[state=active]:bg-[#1e3a5f] data-[state=active]:text-white text-slate-400" : "data-[state=active]:bg-[#1e3a5f] data-[state=active]:text-white text-slate-600")}>
                <ShoppingBag className="h-3 w-3 mr-1" /> {t.nationals}
              </TabsTrigger>
              </ReorderableTabsList>
            </Tabs>
            <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
              {isMatriz && branches.length > 0 && (
                <Select value={originFilter} onValueChange={setOriginFilter}>
                  <SelectTrigger className={cn("h-9 text-sm w-full sm:w-44", isDark && "bg-white/10 border-white/20 text-white")}>
                    <SelectValue placeholder="Origem" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todas">Todas (Matriz + Filiais)</SelectItem>
                    <SelectItem value="matriz">Apenas Matriz</SelectItem>
                    <SelectItem value="filiais">Apenas Filiais</SelectItem>
                    {branches.map((b: any) => (
                      <SelectItem key={b.id} value={b.id}>{b.nome_fantasia || b.razao_social}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              <DatePickerWithRange 
                date={dateRange} 
                setDate={setDateRange} 
                className={cn(isDark && "dark")}
              />
              <div className="relative w-full sm:w-64">
                <Search className={cn("absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4", theme.textSecondary)} />
                <Input
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Buscar fornecedor, NF, data, SN..."
                  className={cn("pl-9 h-9 text-sm", isDark && "bg-white/10 border-white/20 text-white placeholder:text-slate-400")}
                />
              </div>
            </div>
          </div>

          <div>
            {isLoading ? (
              <p className={cn("text-center py-8", theme.textSecondary)}>{t.loading}</p>
            ) : filteredPurchases && filteredPurchases.length > 0 ? (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className={cn(isDark && "border-white/10")}>
                      <TableHead className="w-10 px-2">
                        <Button
                          variant="ghost"
                          size="icon"
                          className={cn("h-7 w-7", isDark && "hover:bg-white/10")}
                          onClick={toggleSelectAll}
                        >
                          {filteredPurchases && selectedPurchaseIds.size === filteredPurchases.length && filteredPurchases.length > 0
                            ? <CheckSquare className="h-4 w-4 text-primary" />
                            : <Square className="h-4 w-4 text-muted-foreground" />
                          }
                        </Button>
                      </TableHead>
                      <TableHead className="w-8"></TableHead>
                      {isMatriz && <TableHead className={theme.textSecondary}>Origem</TableHead>}
                      <TableHead className={theme.textSecondary}>{t.date}</TableHead>
                      <TableHead className={theme.textSecondary}>{t.typeCol}</TableHead>
                      <TableHead className={theme.textSecondary}>Nº Nota</TableHead>
                      <TableHead className={theme.textSecondary}>{t.supplier}</TableHead>
                      <TableHead className={theme.textSecondary}>{t.status}</TableHead>
                      <TableHead className={cn("text-center", theme.textSecondary)}>Qtd / Und</TableHead>
                      <TableHead className={cn("text-right", theme.textSecondary)}>ICMS</TableHead>
                      <TableHead className={cn("text-right", theme.textSecondary)}>{t.total}</TableHead>
                      <TableHead className={cn("text-center", theme.textSecondary)}>Pagamento</TableHead>
                      {canManagePurchases && <TableHead className="w-12"></TableHead>}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredPurchases.map((purchase) => {
                      const statusConf = STATUS_CONFIG[purchase.status] || { label: purchase.status, color: "bg-slate-500" };
                      const isExpanded = expandedPurchaseIds.has(purchase.id);
                      const purchaseItems = (purchase as any).purchase_items || [];
                      return (
                        <>
                          <TableRow
                            key={purchase.id}
                            className={cn(
                              "cursor-pointer transition-colors",
                              selectedPurchaseIds.has(purchase.id) && (isDark ? "bg-white/5" : "bg-primary/5"),
                              isDark && "border-white/10",
                              theme.tableRowHover
                            )}
                            onClick={() => setSelectedPurchase(purchase)}
                          >
                            <TableCell onClick={(e) => toggleSelectPurchase(purchase.id, e)} className="w-10 px-2">
                              <Button
                                variant="ghost"
                                size="icon"
                                className={cn("h-7 w-7", isDark && "hover:bg-white/10")}
                              >
                                {selectedPurchaseIds.has(purchase.id)
                                  ? <CheckSquare className="h-4 w-4 text-primary" />
                                  : <Square className="h-4 w-4 text-muted-foreground" />
                                }
                              </Button>
                            </TableCell>
                            <TableCell onClick={(e) => {
                              e.stopPropagation();
                              setExpandedPurchaseIds(prev => {
                                const next = new Set(prev);
                                if (next.has(purchase.id)) next.delete(purchase.id);
                                else next.add(purchase.id);
                                return next;
                              });
                            }} className="w-8 px-2">
                              <Button
                                variant="ghost"
                                size="icon"
                                className={cn("h-6 w-6", isDark && "hover:bg-white/10")}
                              >
                                {isExpanded
                                  ? <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                                  : <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />}
                              </Button>
                            </TableCell>
                            {isMatriz && (
                              <TableCell>
                                {purchase.company_id === selectedCompany?.id ? (
                                  <Badge className="bg-blue-500/20 text-blue-400 text-[10px]">Matriz</Badge>
                                ) : (
                                  <Badge className="bg-purple-500/20 text-purple-400 text-[10px]" title={companyNameMap[purchase.company_id] || ""}>
                                    {companyNameMap[purchase.company_id] || "Filial"}
                                  </Badge>
                                )}
                              </TableCell>
                            )}
                            <TableCell className={theme.textPrimary}>
                              {(() => {
                                const raw = purchase.data_pedido || purchase.created_at;
                                const d = raw.length === 10 ? new Date(raw + "T12:00:00") : new Date(raw);
                                return format(d, "dd/MM/yy", { locale: ptBR });
                              })()}
                            </TableCell>
                            <TableCell>
                              <Badge variant="outline" className={cn("text-xs", isDark ? "border-white/20 text-slate-300" : "")}>
                                {purchase.tipo === "importacao" ? (
                                  <><Ship className="h-3 w-3 mr-1" /> {t.importationType}</>
                                ) : t.national}
                              </Badge>
                            </TableCell>
                            <TableCell className={cn("text-xs", theme.textSecondary)}>
                              {purchase.invoice_number ? (
                                (purchase as any).nota_url ? (
                                  <button
                                    type="button"
                                    onClick={(e) => { e.stopPropagation(); openMedia((purchase as any).nota_url); }}
                                    className="text-primary hover:underline font-medium"
                                  >
                                    {purchase.invoice_number}
                                  </button>
                                ) : purchase.invoice_number
                              ) : "-"}
                            </TableCell>
                            <TableCell className={theme.textPrimary}>{purchase.supplier_name || "-"}</TableCell>
                            <TableCell>
                              <Badge className={cn(statusConf.color, "text-white text-xs")}>{statusConf.label}</Badge>
                            </TableCell>
                            <TableCell className={cn("text-center text-xs", theme.textPrimary)}>
                              {(() => {
                                const totalQty = purchaseItems.reduce((s: number, i: any) => s + Number(i.quantity || 0), 0);
                                const units = Array.from(new Set(purchaseItems.map((i: any) => i.unit).filter(Boolean)));
                                if (totalQty <= 0) return "-";
                                return units.length > 0 ? `${totalQty} ${units.join(", ")}` : `${totalQty}`;
                              })()}
                            </TableCell>
                            <TableCell className={cn("text-right text-xs", theme.textSecondary)}>
                              {Number((purchase as any).icms_valor || 0) > 0
                                ? `R$ ${Number((purchase as any).icms_valor).toFixed(2)}`
                                : "-"}
                            </TableCell>
                            <TableCell className={cn("text-right font-medium", theme.accent)}>
                              R$ {Number(purchase.total).toFixed(2)}
                            </TableCell>
                            <TableCell className="text-center" onClick={(e) => e.stopPropagation()}>
                              {(() => {
                                const pay = paymentByPurchase[purchase.id] || { paid: 0, pending: 0 };
                                const totalCompra = Number(purchase.total || 0);
                                const saldo = Math.max(0, totalCompra - pay.paid);
                                const quitada = totalCompra > 0 && saldo <= 0.009;
                                return (
                                  <div className="flex items-center justify-center gap-1">
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className={cn("h-7 w-7", isDark && "hover:bg-white/10")}
                                      title={
                                        quitada
                                          ? "Compra paga"
                                          : `Registrar pagamento • em aberto R$ ${saldo.toFixed(2)}`
                                      }
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setPaymentPurchase(purchase);
                                        setPaymentDialogOpen(true);
                                      }}
                                      disabled={!canManagePurchases}
                                    >
                                      <DollarSign className={cn("h-4 w-4", quitada ? "text-emerald-500" : "text-red-500")} />
                                    </Button>
                                    {!quitada && pay.pending <= 0 && canManagePurchases && (
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        className={cn("h-7 w-7", isDark && "hover:bg-white/10")}
                                        title="Lançar em Contas a Pagar"
                                        disabled={createPayableMutation.isPending}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          createPayableMutation.mutate(purchase);
                                        }}
                                      >
                                        <FileText className="h-3.5 w-3.5 text-amber-500" />
                                      </Button>
                                    )}
                                    {!quitada && pay.pending > 0 && (
                                      <Badge className="bg-amber-500/20 text-amber-500 text-[10px]">A pagar</Badge>
                                    )}
                                    {!quitada && pay.paid > 0 && (
                                      <Badge className="bg-cyan-500/20 text-cyan-500 text-[10px]">Parcial</Badge>
                                    )}
                                  </div>
                                );
                              })()}
                            </TableCell>
                            {canManagePurchases && (
                              <TableCell onClick={(e) => e.stopPropagation()}>
                                <div className="flex items-center gap-1">
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className={cn("h-7 w-7", isDark && "hover:bg-white/10")}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setEditingPurchase(purchase);
                                      setEditDialogOpen(true);
                                    }}
                                    title="Editar compra"
                                  >
                                    <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className={cn("h-7 w-7", isDark && "hover:bg-white/10")}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      duplicatePurchaseMutation.mutate(purchase);
                                    }}
                                    title="Duplicar compra"
                                    disabled={duplicatePurchaseMutation.isPending}
                                  >
                                    <Copy className="h-3.5 w-3.5 text-muted-foreground" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className={cn("h-7 w-7", isDark && "hover:bg-white/10")}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      if (confirm(t.deletePurchaseConfirm)) {
                                        deletePurchaseMutation.mutate(purchase.id);
                                      }
                                    }}
                                  >
                                    <Trash2 className="h-3.5 w-3.5 text-destructive" />
                                  </Button>
                                </div>
                              </TableCell>
                            )}
                          </TableRow>
                          {isExpanded && purchaseItems.length > 0 && (
                            <TableRow key={`${purchase.id}-items`} className={cn(isDark ? "border-white/5" : "border-slate-100")}>
                              <TableCell colSpan={(canManagePurchases ? 11 : 10) + (isMatriz ? 1 : 0)} className="p-0">
                                <div className={cn("px-6 py-3", isDark ? "bg-white/[0.02]" : "bg-slate-50/80")}>
                                  <div className="flex items-center gap-1.5 mb-2">
                                    <Package className={cn("h-3.5 w-3.5", theme.textSecondary)} />
                                    <span className={cn("text-xs font-semibold", theme.textSecondary)}>
                                      Produtos ({purchaseItems.length})
                                    </span>
                                  </div>
                                  <div className="space-y-1">
                                    {purchaseItems.map((item: any, idx: number) => (
                                      <div
                                        key={idx}
                                        className={cn(
                                          "flex items-center justify-between text-xs py-1.5 px-3 rounded",
                                          isDark ? "bg-white/[0.03]" : "bg-white"
                                        )}
                                      >
                                        <span className={cn("font-medium", theme.textPrimary)}>
                                          {item.product_name || "Produto sem nome"}
                                        </span>
                                        <div className="flex items-center gap-4">
                                          <span className={theme.textSecondary}>
                                            {Number(item.quantity)} {item.unit || "un"}
                                          </span>
                                          {item.unit_cost != null && (
                                            <span className={theme.textSecondary}>
                                              R$ {Number(item.unit_cost).toFixed(2)}/un
                                            </span>
                                          )}
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              </TableCell>
                            </TableRow>
                          )}
                        </>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <p className={cn("text-center py-8", theme.textSecondary)}>{t.noPurchases}</p>
            )}
          </div>
        </TabsContent>

        <TabsContent value="receber" className="mt-0">
          <PurchaseReceivingTab mode="pending" />
        </TabsContent>

        <TabsContent value="parcial" className="mt-0 space-y-4">
          <PurchaseReceivingTab mode="partial" />
        </TabsContent>
      </Tabs>

      <NFeAnalyzerDialog open={nfeAnalyzerOpen} onOpenChange={setNfeAnalyzerOpen} companyId={selectedCompany?.id} />

      {/* Receiving Dialog for national purchases */}
      {receivingPurchase && (
        <PurchaseReceivingDialog
          open={receivingDialogOpen}
          onOpenChange={(open) => {
            setReceivingDialogOpen(open);
            if (!open) setReceivingPurchase(null);
          }}
          purchase={receivingPurchase}
          onComplete={async () => {
            try {
              await supabase.from("purchases").update({ status: "recebido" }).eq("id", receivingPurchase.id);
              await supabase.from("purchase_status_history").insert({
                purchase_id: receivingPurchase.id,
                status: "recebido",
                observacao: "Recebimento registrado",
                changed_by: user?.id,
              });
              queryClient.invalidateQueries({ queryKey: ["purchases"] });
              queryClient.invalidateQueries({ queryKey: ["stock-movements"] });
              queryClient.invalidateQueries({ queryKey: ["pdv-products"] });
              queryClient.invalidateQueries({ queryKey: ["pdv-products-stock"] });
            } catch (err) {
              console.error(err);
            }
            setReceivingPurchase(null);
          }}
        />
      )}

      {/* Edit Dialog */}
      <PurchaseEditDialog
        open={editDialogOpen}
        onOpenChange={(open) => {
          setEditDialogOpen(open);
          if (!open) setEditingPurchase(null);
        }}
        purchase={editingPurchase}
      />

      {/* Payment Dialog */}
      <PurchasePaymentDialog
        open={paymentDialogOpen}
        onOpenChange={(open) => {
          setPaymentDialogOpen(open);
          if (!open) setPaymentPurchase(null);
        }}
        purchase={paymentPurchase}
        alreadyPaid={paymentPurchase ? (paymentByPurchase[paymentPurchase.id]?.paid || 0) : 0}
      />
    </div>
  );
};

export default PDVCompras;
