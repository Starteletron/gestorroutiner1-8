import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState, useMemo, useEffect } from "react";
import { WAREHOUSE_EXPEDITION_EVENT, consumeExpeditionRequest, type WarehouseExpeditionRequest } from "@/lib/warehouse-flow";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useAuth } from "@/contexts/AuthContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useModuleWriteAccess } from "@/hooks/useModuleWriteAccess";
import { useMediaViewer } from "@/components/ui/MediaViewer";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  Plus, Search, PackageOpen, FileText, FileCode2, Pencil, Trash2,
  FileDown, Eye, CheckCircle, Clock, Truck, PackageCheck, ListChecks, Warehouse, ChevronDown, ChevronRight, Image, XCircle, Ban, Link2, DollarSign, TrendingUp, X, Download, FileArchive, RotateCcw, RefreshCw
} from "lucide-react";
import ExpeditionFormDialog from "./ExpeditionFormDialog";
import ExpeditionPaymentDialog from "./ExpeditionPaymentDialog";
import ExpeditionReportDialog from "./ExpeditionReportDialog";
import BulkAutoLinkDialog from "./BulkAutoLinkDialog";
import ReturnMerchandiseDialog from "./ReturnMerchandiseDialog";


import JSZip from "jszip";

import ExpeditionSnConfirmDialog, { SnConfirmItem } from "./ExpeditionSnConfirmDialog";
import { SalesInvoiceAnalyzer } from "./SalesInvoiceAnalyzer";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";

const formatPrice = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const extractClient = (exp: any): string => {
  if (exp.cliente_nome?.trim()) return exp.cliente_nome.trim();
  if (exp.destinatario?.nome) return exp.destinatario.nome;
  if (exp.nfe_details?.destinatario?.nome) return exp.nfe_details.destinatario.nome;
  const obs = exp.observacao;
  if (!obs) return "—";
  const match = obs.match(/Ref:\s*Separação\s+(.+)/i);
  return match ? match[1].trim() : obs;
};

const STATUS_MAP: Record<string, { label: string; color: string; icon: any; order: number }> = {
  pendente: { label: "Pendente", color: "bg-slate-500/10 text-slate-400 border-white/10", icon: Clock, order: 0 },
  separando: { label: "Separando", color: "bg-orange-500/20 text-orange-400 border-orange-500/30", icon: ListChecks, order: 1 },
  separado: { label: "Separado", color: "bg-indigo-500/20 text-indigo-400 border-indigo-500/30", icon: PackageCheck, order: 2 },
  expedido: { label: "Expedido", color: "bg-blue-500/20 text-blue-400 border-blue-500/30", icon: Truck, order: 3 },
  concluido: { label: "Concluído", color: "bg-emerald-500/20 text-emerald-400 border-emerald-500/30", icon: CheckCircle, order: 4 },
  cancelado: { label: "Cancelado", color: "bg-red-500/20 text-red-400 border-red-500/30", icon: Ban, order: 5 },
};


const WarehouseExpeditionTab = () => {
  const { selectedCompany } = useClient();
  const { user } = useAuth();
  const { isDark, theme } = useClientThemeClasses();
  const { canWrite } = useModuleWriteAccess();
  const { openMedia } = useMediaViewer();
  const queryClient = useQueryClient();
  const companyId = selectedCompany?.id;

  const [dialogOpen, setDialogOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [editExpedition, setEditExpedition] = useState<any>(null);
  const [orderPrefill, setOrderPrefill] = useState<WarehouseExpeditionRequest | null>(null);

  // Expedição solicitada a partir de um pedido do armazém
  useEffect(() => {
    const handler = () => {
      const req = consumeExpeditionRequest();
      if (!req) return;
      setEditExpedition(null);
      setOrderPrefill(req);
      setDialogOpen(true);
    };
    window.addEventListener(WAREHOUSE_EXPEDITION_EVENT, handler);
    return () => window.removeEventListener(WAREHOUSE_EXPEDITION_EVENT, handler);
  }, []);
  const [analyzerOpen, setAnalyzerOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<any>(null);
  const [cancelTarget, setCancelTarget] = useState<any>(null);
  const [selectedExpeditions, setSelectedExpeditions] = useState<Set<string>>(new Set());
  const [bulkDeleteTarget, setBulkDeleteTarget] = useState<boolean>(false);
  const [bulkLinkOpen, setBulkLinkOpen] = useState(false);
  const [returnTarget, setReturnTarget] = useState<any>(null);

  const [search, setSearch] = usePersistentFilter("WarehouseExpeditionTab:search", "");

  const [originFilter, setOriginFilter] = useState<string>("todas"); // todas | matriz | filiais | <companyId>
  const [categoryFilter, setCategoryFilter] = usePersistentFilter<string>("WarehouseExpeditionTab:category", "todas");
  const [statusFilter, setStatusFilter] = usePersistentFilter<string>("WarehouseExpeditionTab:status", "todos");
  const [paymentFilter, setPaymentFilter] = usePersistentFilter<string>("WarehouseExpeditionTab:payment", "todos"); // todos | pago | parcial | aberto
  const [linkFilter, setLinkFilter] = usePersistentFilter<string>("WarehouseExpeditionTab:link", "todos"); // todos | pendentes | vinculadas
  const [stockFilter, setStockFilter] = usePersistentFilter<string>("WarehouseExpeditionTab:stock", "todos"); // todos | baixado | sem_baixa
  const [dateFrom, setDateFrom] = usePersistentFilter<string>("WarehouseExpeditionTab:dateFrom", "");
  const [dateTo, setDateTo] = usePersistentFilter<string>("WarehouseExpeditionTab:dateTo", "");

  const [expandedSeparation, setExpandedSeparation] = useState<string | null>(null);
  const [paymentTarget, setPaymentTarget] = useState<any>(null);
  const [snBaixaTarget, setSnBaixaTarget] = useState<any>(null);
  const [snBaixaItems, setSnBaixaItems] = useState<SnConfirmItem[]>([]);



  const isMatriz = !(selectedCompany as any)?.matriz_id;

  const { data: branches = [] } = useQuery({
    queryKey: ["company-branches-expedition", companyId, isMatriz],
    queryFn: async () => {
      if (!isMatriz || !companyId) return [];
      const { data, error } = await (supabase as any).rpc("get_company_branches", { p_company_id: companyId });
      if (error) throw error;
      return data || [];
    },
    enabled: !!companyId && isMatriz,
  });

  const scopedCompanyIds = useMemo(() => {
    if (!companyId) return [];
    if (!isMatriz) return [companyId];
    return [companyId, ...branches.map((b: any) => b.id)];
  }, [companyId, isMatriz, branches]);

  const canManage =
    canWrite("armazem_expedicao") ||
    canWrite("pdv_entregas") ||
    canWrite("logistica") ||
    canWrite("pdv") ||
    canWrite("gestao_armazem");

  const { data: expeditions = [], isLoading, isFetching } = useQuery({
    queryKey: ["warehouse-expeditions", scopedCompanyIds.join(","), dateFrom, dateTo],
    queryFn: async () => {
      if (scopedCompanyIds.length === 0) return [];
      let query = supabase
        .from("warehouse_expeditions")
        .select("*, warehouses(nome)")
        .in("company_id", scopedCompanyIds);

      if (dateFrom) {
        query = query.gte("acao_em", `${dateFrom}T00:00:00`);
      }
      if (dateTo) {
        query = query.lte("acao_em", `${dateTo}T23:59:59`);
      }

      const { data, error } = await query.order("acao_em", { ascending: false, nullsFirst: false });
      if (error) throw error;
      return data;
    },
    enabled: scopedCompanyIds.length > 0,
  });

  // Pedidos de armazém vinculados às expedições (para exibir a cotação de origem)
  const linkedOrderIds = useMemo(
    () => Array.from(new Set(((expeditions as any[]) || []).map((e: any) => e.warehouse_order_id).filter(Boolean))) as string[],
    [expeditions],
  );
  const { data: linkedOrders = [] } = useQuery({
    queryKey: ["warehouse-expedition-orders", linkedOrderIds.join(",")],
    queryFn: async () => {
      if (linkedOrderIds.length === 0) return [];
      const { data, error } = await (supabase as any)
        .from("warehouse_orders")
        .select("id, order_number, quote_id, quote_number")
        .in("id", linkedOrderIds);
      if (error) throw error;
      return data || [];
    },
    enabled: linkedOrderIds.length > 0,
  });
  const orderByExpedition = useMemo(() => {
    const byId: Record<string, any> = {};
    (linkedOrders as any[]).forEach((o: any) => { byId[o.id] = o; });
    const map: Record<string, any> = {};
    ((expeditions as any[]) || []).forEach((e: any) => {
      if (e.warehouse_order_id && byId[e.warehouse_order_id]) map[e.id] = byId[e.warehouse_order_id];
    });
    return map;
  }, [expeditions, linkedOrders]);

  const { data: products = [] } = useQuery({
    queryKey: ["warehouse-products-for-linking", companyId],
    queryFn: async () => {
      if (!companyId) return [];
      const { data, error } = await supabase
        .from("products")
        .select("id, name, sku, barcode")
        .eq("company_id", companyId)
        .eq("active", true)
        .order("name");
      if (error) throw error;
      return data || [];
    },
    enabled: !!companyId,
  });

  // Categorias das empresas em escopo (matriz + filiais)
  const { data: categories = [] } = useQuery({
    queryKey: ["expedition-categories", scopedCompanyIds.join(",")],
    queryFn: async () => {
      if (scopedCompanyIds.length === 0) return [];
      const { data, error } = await supabase
        .from("product_categories")
        .select("id, name, company_id")
        .in("company_id", scopedCompanyIds)
        .order("name");
      if (error) throw error;
      return data || [];
    },
    enabled: scopedCompanyIds.length > 0,
  });

  // Mapa produto -> categoria (todas as empresas em escopo)
  const { data: productCategoryRows = [] } = useQuery({
    queryKey: ["expedition-product-categories", scopedCompanyIds.join(",")],
    queryFn: async () => {
      if (scopedCompanyIds.length === 0) return [];
      const { data, error } = await supabase
        .from("products")
        .select("id, category_id")
        .in("company_id", scopedCompanyIds);
      if (error) throw error;
      return data || [];
    },
    enabled: scopedCompanyIds.length > 0,
  });

  const productCategoryMap = useMemo(() => {
    const map: Record<string, string | null> = {};
    (productCategoryRows as any[]).forEach((p) => {
      map[p.id] = p.category_id ?? null;
    });
    return map;
  }, [productCategoryRows]);

  const expeditionIds = expeditions.map((e: any) => e.id);
  const { data: allItems = [] } = useQuery({
    queryKey: ["warehouse-expedition-items", expeditionIds],
    queryFn: async () => {
      if (expeditionIds.length === 0) return [];
      const { data, error } = await supabase
        .from("warehouse_expedition_items")
        .select("*")
        .in("expedition_id", expeditionIds);
      if (error) throw error;
      return data;
    },
    enabled: expeditionIds.length > 0,
  });

  const { data: allUnlinkedItems = [] } = useQuery({
    queryKey: ["warehouse-expedition-unlinked-items", expeditionIds],
    queryFn: async () => {
      if (expeditionIds.length === 0) return [];
      const { data, error } = await supabase
        .from("warehouse_expedition_unlinked_items")
        .select("*")
        .in("expedition_id", expeditionIds);
      if (error) throw error;
      return data;
    },
    enabled: expeditionIds.length > 0,
  });

  const { data: allPayments = [] } = useQuery({
    queryKey: ["warehouse-expedition-payments", expeditionIds],
    queryFn: async () => {
      if (expeditionIds.length === 0) return [];
      const { data, error } = await supabase
        .from("warehouse_expedition_payments")
        .select("expedition_id, valor")
        .in("expedition_id", expeditionIds);
      if (error) throw error;
      return data || [];
    },
    enabled: expeditionIds.length > 0,
  });

  const { data: allReturns = [] } = useQuery({
    queryKey: ["warehouse-expeditions-returns", expeditionIds],
    queryFn: async () => {
      if (expeditionIds.length === 0) return [];
      const { data, error } = await supabase
        .from("warehouse_return_items")
        .select("quantity, warehouse_returns!inner(expedition_id)")
        .in("warehouse_returns.expedition_id", expeditionIds);
      if (error) throw error;
      return data || [];
    },
    enabled: expeditionIds.length > 0,
  });

  const returnedTotalMap = useMemo(() => {
    const map: Record<string, number> = {};
    (allReturns as any[]).forEach((r) => {
      const expId = r.warehouse_returns?.expedition_id;
      if (expId) {
        map[expId] = (map[expId] || 0) + Number(r.quantity || 0);
      }
    });
    return map;
  }, [allReturns]);

  const paidTotalMap = useMemo(() => {
    const map: Record<string, number> = {};
    (allPayments as any[]).forEach((p) => {
      map[p.expedition_id] = (map[p.expedition_id] || 0) + Number(p.valor || 0);
    });
    return map;
  }, [allPayments]);

  const itemsMap = useMemo(() => {
    const map: Record<string, any[]> = {};
    allItems.forEach((item: any) => {
      if (!map[item.expedition_id]) map[item.expedition_id] = [];
      map[item.expedition_id].push({ 
        ...item, 
        isLinked: true 
      });
    });
    allUnlinkedItems.forEach((item: any) => {
      if (!map[item.expedition_id]) map[item.expedition_id] = [];
      map[item.expedition_id].push({ 
        ...item, 
        isLinked: false, 
        product_name: item.product_description,
        product_id: item.id // Ensure we have a unique ID for rendering and linking
      });
    });
    return map;
  }, [allItems, allUnlinkedItems]);

  const categoryNameById = useMemo(() => {
    const map: Record<string, string> = {};
    (categories as any[]).forEach((c) => { map[c.id] = c.name; });
    return map;
  }, [categories]);

  const categoryOptions = useMemo(() => {
    const names = new Set<string>();
    (categories as any[]).forEach((c) => { if (c.name) names.add(c.name); });
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [categories]);

  const filteredExpeditions = useMemo(() => {
    let list = expeditions as any[];
    if (originFilter === "matriz") {
      list = list.filter((e: any) => e.company_id === companyId);
    } else if (originFilter === "filiais") {
      list = list.filter((e: any) => e.company_id !== companyId);
    } else if (originFilter !== "todas") {
      list = list.filter((e: any) => e.company_id === originFilter);
    }
    if (categoryFilter !== "todas") {
      list = list.filter((e: any) => {
        const items = itemsMap[e.id] || [];
        return items.some((i: any) => {
          if (!i.isLinked || !i.product_id) return false;
          const catId = productCategoryMap[i.product_id];
          if (categoryFilter === "sem_categoria") return !catId;
          return !!catId && categoryNameById[catId] === categoryFilter;
        });
      });
    }
    if (statusFilter !== "todos") {
      list = list.filter((e: any) => (e.status || "pendente") === statusFilter);
    }
    if (paymentFilter !== "todos") {
      list = list.filter((e: any) => {
        const total = Number(e.valor_venda ?? e.valor_nota ?? 0);
        const paid = paidTotalMap[e.id] || 0;
        if (paymentFilter === "pago") return total > 0 && paid >= total - 0.01;
        if (paymentFilter === "parcial") return paid > 0 && paid < total - 0.01;
        return paid <= 0; // aberto
      });
    }
    if (linkFilter !== "todos") {
      list = list.filter((e: any) => {
        const items = itemsMap[e.id] || [];
        const hasPending = items.some((i: any) => !i.isLinked);
        return linkFilter === "pendentes" ? hasPending : !hasPending;
      });
    }
    if (stockFilter !== "todos") {
      list = list.filter((e: any) =>
        stockFilter === "baixado" ? e.baixa_estoque === true : e.baixa_estoque !== true
      );
    }
    // Date filtering is now handled server-side in the useQuery above for performance and consistency

    if (!search.trim()) return list;
    const q = search.toLowerCase();
    return list.filter((e: any) => {
      const items = itemsMap[e.id] || [];
      return (
        (e.numero_nota || "").toLowerCase().includes(q) ||
        (Array.isArray(e.notas_fiscais) && e.notas_fiscais.some((n: any) => (n?.numero || "").toLowerCase().includes(q))) ||
        (e.observacao || "").toLowerCase().includes(q) ||
        (e.cliente_nome || "").toLowerCase().includes(q) ||
        (orderByExpedition[e.id]?.quote_number || "").toLowerCase().includes(q) ||
        (orderByExpedition[e.id]?.order_number || "").toLowerCase().includes(q) ||
        items.some((i: any) => (i.product_name || "").toLowerCase().includes(q))
      );
    });
  }, [expeditions, search, originFilter, companyId, categoryFilter, itemsMap, productCategoryMap, categoryNameById, statusFilter, paymentFilter, linkFilter, stockFilter, dateFrom, dateTo, paidTotalMap, orderByExpedition]);


  const displayExpeditions = useMemo(() => {
    return filteredExpeditions.filter((exp: any) => {
      const isSiteOrder = exp.observacao?.toLowerCase().includes("site") || (exp.numero_nota && exp.numero_nota.length > 10);
      return !isSiteOrder;
    });
  }, [filteredExpeditions]);

  const companyNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    if (selectedCompany) {
      map[selectedCompany.id] = selectedCompany.nome_fantasia || selectedCompany.razao_social || "Empresa";
    }
    branches.forEach((b: any) => {
      map[b.id] = b.nome_fantasia || b.razao_social || "Filial";
    });
    return map;
  }, [selectedCompany, branches]);

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("warehouse_expeditions").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Expedição excluída");
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ["warehouse-expeditions"] });
    },
    onError: (err: any) => toast.error(err.message),
  });

  const bulkDeleteMutation = useMutation({
    mutationFn: async (ids: string[]) => {
      const { error } = await supabase.from("warehouse_expeditions").delete().in("id", ids);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(`${selectedExpeditions.size} expedições excluídas`);
      setSelectedExpeditions(new Set());
      setBulkDeleteTarget(false);
      queryClient.invalidateQueries({ queryKey: ["warehouse-expeditions"] });
    },
    onError: (err: any) => toast.error(err.message),
  });

  const updateStatusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const updateData: any = { status };
      
      // A baixa só é realizada se o status for concluído
      if (status === "concluido") {
        updateData.baixa_estoque = true;

        // 1) Buscar itens vinculados para baixar SNs do controle
        const { data: items } = await supabase
          .from("warehouse_expedition_items")
          .select("serial_number_ids, product_id, quantity, source_company_id")
          .eq("expedition_id", id);

        const allSnIds = items?.flatMap(i => i.serial_number_ids || []) || [];
        
        if (allSnIds.length > 0) {
          // Marcar SNs do controle como expedidos
          // O trigger sincroniza o status no banco, mas mantemos o update aqui 
          // para garantir que o expedition_id esteja vinculado corretamente
          await supabase
            .from("standalone_serials")
            .update({ status: "expedido", expedition_id: id } as any)
            .in("id", allSnIds);

        }
      }
      
      const { error } = await supabase.from("warehouse_expeditions").update(updateData).eq("id", id);
      if (error) throw error;
    },
    onSuccess: (_data, vars) => {
      toast.success(vars.status === "expedido" || vars.status === "concluido" ? "Venda finalizada • estoque baixado" : "Status atualizado");
      queryClient.invalidateQueries({ queryKey: ["warehouse-expeditions"] });
      queryClient.invalidateQueries({ queryKey: ["warehouse-expedition-items"] });
      queryClient.invalidateQueries({ queryKey: ["products"] });
      queryClient.invalidateQueries({ queryKey: ["warehouse-products-stats"] });
      // Invalidate PDV stock/SN screens so sold SNs disappear immediately
      queryClient.invalidateQueries({ queryKey: ["all-product-serials"] });
      queryClient.invalidateQueries({ queryKey: ["product-serials-edit"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-products"] });
      queryClient.invalidateQueries({ queryKey: ["product-serial-counts"] });
    },
    onError: (err: any) => toast.error(err.message),
  });

  const downloadAllDocuments = async (exp: any) => {
    const documents: { url: string; name: string }[] = [];
    
    if (exp.nota_fiscal_url) documents.push({ url: exp.nota_fiscal_url, name: "nota_fiscal" });
    if (exp.nota_fiscal_xml_url) documents.push({ url: exp.nota_fiscal_xml_url, name: "nota_fiscal_xml" });
    const authorizationTerms = exp.termos_autorizacao_urls?.length
      ? exp.termos_autorizacao_urls
      : exp.termo_autorizacao_url
        ? [exp.termo_autorizacao_url]
        : [];
    authorizationTerms.forEach((url: string, index: number) => {
      documents.push({ url, name: `termo_autorizacao_${index + 1}` });
    });
    if (exp.termo_gerado_url) documents.push({ url: exp.termo_gerado_url, name: "termo_gerado" });
    if (exp.fotos && exp.fotos.length > 0) {
      exp.fotos.forEach((foto: string, index: number) => {
        documents.push({ url: foto, name: `foto_${index + 1}` });
      });
    }

    if (documents.length === 0) {
      toast.error("Nenhum documento encontrado para esta expedição");
      return;
    }

    const toastId = toast.loading(`Preparando download de ${documents.length} arquivos...`);

    try {
      const zip = new JSZip();
      
      const downloadPromises = documents.map(async (doc) => {
        try {
          const response = await fetch(doc.url);
          if (!response.ok) throw new Error(`Falha ao baixar ${doc.url}`);
          const blob = await response.blob();
          
          // Tentar obter a extensão correta do content-type ou da URL
          let ext = "";
          const contentType = response.headers.get("content-type");
          if (contentType) {
            if (contentType.includes("pdf")) ext = ".pdf";
            else if (contentType.includes("image/jpeg")) ext = ".jpg";
            else if (contentType.includes("image/png")) ext = ".png";
            else if (contentType.includes("image/webp")) ext = ".webp";
          }
          
          if (!ext) {
            const urlExt = doc.url.split("?")[0].split(".").pop();
            if (urlExt && urlExt.length <= 4) ext = `.${urlExt}`;
          }

          zip.file(`${doc.name}${ext}`, blob);
        } catch (err) {
          console.error(`Erro ao baixar arquivo ${doc.name}:`, err);
        }
      });

      await Promise.all(downloadPromises);

      const content = await zip.generateAsync({ type: "blob" });
      const fileName = `documentos_expedicao_${exp.numero_nota || exp.id.slice(0, 8)}.zip`;
      
      const link = document.createElement("a");
      link.href = URL.createObjectURL(content);
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      
      toast.success("Download concluído", { id: toastId });
    } catch (err: any) {
      console.error("Erro ao gerar ZIP:", err);
      toast.error("Falha ao gerar arquivo compactado", { id: toastId });
    }
  };

  // Antes de dar baixa: pergunta os SNs dos itens que ainda não têm SN informado
  const handleBaixaEstoque = async (exp: any) => {
    const items = (itemsMap[exp.id] || []).filter((i: any) => i.isLinked);
    const kitItems = items.filter((i: any) => Array.isArray(i.kit_components_snapshot) && i.kit_components_snapshot.length > 0);
    if (kitItems.length > 0) {
      toast.info("A baixa movimentará somente as unidades dos kits. Os componentes são apenas informativos.", { duration: 6000 });
    }
    const missing = items
      .filter((i: any) => !(i.serial_number_ids || []).length)
      .map((i: any) => ({
        key: i.id,
        product_id: i.product_id,
        product_name: i.product_name,
        quantity: Number(i.quantity) || 1,
        serial_number_ids: [],
      })) as SnConfirmItem[];

    if (missing.length === 0) {
      updateStatusMutation.mutate({ id: exp.id, status: "concluido" });
      return;
    }
    setSnBaixaItems(missing);
    setSnBaixaTarget(exp);
  };


  const confirmSnBaixa = async (selections: Record<string, string[]>) => {
    const exp = snBaixaTarget;
    if (!exp) return;
    try {
      const entries = Object.entries(selections).filter(([, ids]) => ids.length > 0);
      for (const [itemId, ids] of entries) {
        const { error } = await supabase
          .from("warehouse_expedition_items")
          .update({ serial_number_ids: ids })
          .eq("id", itemId);
        if (error) throw error;
      }
      const allIds = entries.flatMap(([, ids]) => ids);
      if (allIds.length > 0) {
        await supabase
          .from("standalone_serials")
          .update({ status: "expedido", expedition_id: exp.id })
          .in("id", allIds);
      }
      setSnBaixaTarget(null);
      setSnBaixaItems([]);
      updateStatusMutation.mutate({ id: exp.id, status: "concluido" });
    } catch (e: any) {
      toast.error(`Erro ao registrar SNs: ${e.message}`);
    }
  };

  const cancelMutation = useMutation({
    mutationFn: async (id: string) => {
      // Trigger handles stock reversal and SN restore when status -> 'cancelado'
      const { error } = await supabase.from("warehouse_expeditions").update({ status: "cancelado" }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Venda cancelada • estoque, SNs e pagamentos revertidos");
      setCancelTarget(null);
      queryClient.invalidateQueries({ queryKey: ["warehouse-expeditions"] });
      queryClient.invalidateQueries({ queryKey: ["warehouse-expedition-items"] });
      queryClient.invalidateQueries({ queryKey: ["products"] });
      queryClient.invalidateQueries({ queryKey: ["warehouse-products-stats"] });
      queryClient.invalidateQueries({ queryKey: ["all-product-serials"] });
      queryClient.invalidateQueries({ queryKey: ["product-serials-edit"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-products"] });
      queryClient.invalidateQueries({ queryKey: ["product-serial-counts"] });
      queryClient.invalidateQueries({ queryKey: ["exp-sales-dash"] });
      queryClient.invalidateQueries({ queryKey: ["warehouse-expedition-payments"] });
      queryClient.invalidateQueries({ queryKey: ["financial-transactions"] });
      queryClient.invalidateQueries({ queryKey: ["client-financial-transactions"] });
      queryClient.invalidateQueries({ queryKey: ["standalone-serials", companyId] });
      queryClient.invalidateQueries({ queryKey: ["stock-movements", companyId] });
    },
    onError: (err: any) => toast.error(err.message),
  });

  const markPaidMutation = useMutation({
    mutationFn: async (exp: any) => {
      const alreadyPaid = Number(paidTotalMap[exp.id] || 0);
      const total = Number(exp.valor_nota || exp.valor_venda || 0);
      const restante = Math.max(0, total - alreadyPaid);
      if (restante <= 0) throw new Error("Nota já quitada");

      const dataRef = exp.data_venda ? new Date(exp.data_venda) : new Date();
      const isoDate = dataRef.toISOString();
      const dateOnly = isoDate.slice(0, 10);
      const competencia = isoDate.slice(0, 7);

      // 1) Registra recebimento único na área de recebimentos da expedição
      const { error: pErr } = await supabase.from("warehouse_expedition_payments").insert({
        expedition_id: exp.id,
        company_id: exp.company_id,
        valor: restante,
        data_pagamento: isoDate,
        forma_pagamento: "unico",
        descricao: "Pago (marcado na listagem de expedições)",
        created_by: user?.id || null,
      });
      if (pErr) throw pErr;

      // 2) Lança faturamento no financeiro
      const descricao = `Faturamento venda NF ${exp.numero_nota || "s/n"}${exp.cliente_nome ? ` — ${exp.cliente_nome}` : ""}`;
      const { error: fErr } = await supabase.from("company_financial_transactions").insert({
        company_id: exp.company_id,
        tipo: "receita",
        origem: "expedicao_venda",
        natureza_contabil: "operacional",
        descricao,
        valor: restante,
        data_vencimento: dateOnly,
        data_pagamento: dateOnly,
        competencia,
        status: "pago",
        numero_nota: exp.numero_nota || null,
        reference_id: exp.id,
        reference_type: "warehouse_expedition_payment",
        created_by: user?.id || null,
      });
      if (fErr) throw fErr;
    },
    onSuccess: () => {
      toast.success("Nota marcada como paga • faturamento lançado no financeiro");
      queryClient.invalidateQueries({ queryKey: ["warehouse-expedition-payments"] });
      queryClient.invalidateQueries({ queryKey: ["warehouse-expeditions"] });
      queryClient.invalidateQueries({ queryKey: ["financial-transactions"] });
      queryClient.invalidateQueries({ queryKey: ["client-financial-transactions"] });
    },
    onError: (err: any) => toast.error(err.message),
  });



  const toggleSeparationMutation = useMutation({
    mutationFn: async ({ itemId, separado }: { itemId: string; separado: boolean }) => {
      const updatePayload: Record<string, any> = {
        separado,
        separado_por: separado ? user?.id : null,
        separado_em: separado ? new Date().toISOString() : null,
      };
      const { error } = await (supabase.from("warehouse_expedition_items" as any)
        .update(updatePayload)
        .eq("id", itemId) as any);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["warehouse-expedition-items"] });
    },
    onError: (err: any) => toast.error(err.message),
  });

  // Start separation process (set status to separando)
  const startSeparation = (expeditionId: string) => {
    updateStatusMutation.mutate({ id: expeditionId, status: "separando" });
    setExpandedSeparation(expeditionId);
  };

  // Mark all items as separated and update status
  const markAllSeparated = async (expeditionId: string) => {
    const items = itemsMap[expeditionId] || [];
    const unseparated = items.filter((i: any) => !i.separado);
    for (const item of unseparated) {
      await (supabase.from("warehouse_expedition_items" as any)
        .update({ separado: true, separado_por: user?.id, separado_em: new Date().toISOString() })
        .eq("id", item.id) as any);
    }
    await supabase.from("warehouse_expeditions").update({ status: "separado" }).eq("id", expeditionId);
    toast.success("Todos os produtos separados!");
    queryClient.invalidateQueries({ queryKey: ["warehouse-expedition-items"] });
    queryClient.invalidateQueries({ queryKey: ["warehouse-expeditions"] });
  };

  // Check if all items in expedition are separated -> auto update status
  const checkAutoComplete = async (expeditionId: string) => {
    // refetch items to get latest state
    const { data: latestItems } = await (supabase.from("warehouse_expedition_items" as any)
      .select("separado")
      .eq("expedition_id", expeditionId) as any);
    if (latestItems && latestItems.length > 0 && latestItems.every((i: any) => i.separado)) {
      await supabase.from("warehouse_expeditions").update({ status: "separado" }).eq("id", expeditionId);
      toast.success("Separação concluída!");
      queryClient.invalidateQueries({ queryKey: ["warehouse-expeditions"] });
    }
  };

  // Removed manual generateTermo function as per request

  const handleLinkProduct = async (unlinkedItemId: string, productId: string, productName: string) => {
    try {
      const item = allUnlinkedItems.find(i => i.id === unlinkedItemId);
      if (!item) return;

      // 1. Create linked item
      const { error: insErr } = await supabase
        .from("warehouse_expedition_items")
        .insert({
          expedition_id: item.expedition_id,
          product_id: productId,
          product_name: productName,
          quantity: item.quantity,
          valor_unitario: item.unit_price,
          sku: item.product_code,
          ncm: item.ncm,
          cfop: item.cfop
        } as any);
      
      if (insErr) throw insErr;

      // 2. Delete unlinked item
      const { error: delErr } = await supabase
        .from("warehouse_expedition_unlinked_items")
        .delete()
        .eq("id", unlinkedItemId);
      
      if (delErr) throw delErr;

      toast.success("Produto vinculado com sucesso");
      queryClient.invalidateQueries({ queryKey: ["warehouse-expedition-items"] });
      queryClient.invalidateQueries({ queryKey: ["warehouse-expedition-unlinked-items"] });
    } catch (e: any) {
      toast.error(`Erro ao vincular: ${e.message}`);
    }
  };

  const getSeparationProgress = (expeditionId: string) => {
    const items = itemsMap[expeditionId] || [];
    if (items.length === 0) return { total: 0, done: 0, percent: 0 };
    const done = items.filter((i: any) => i.separado).length;
    return { total: items.length, done, percent: Math.round((done / items.length) * 100) };
  };

  const handleToggleSelectAllExpeditions = () => {
    if (selectedExpeditions.size === displayExpeditions.length) {
      setSelectedExpeditions(new Set());
    } else {
      setSelectedExpeditions(new Set(displayExpeditions.map((e: any) => e.id)));
    }
  };

  const selectedCancelledIds = displayExpeditions
    .filter((e: any) => selectedExpeditions.has(e.id) && e.status === "cancelado")
    .map((e: any) => e.id);

  const selectedIdsList = displayExpeditions
    .filter((e: any) => selectedExpeditions.has(e.id))
    .map((e: any) => e.id);

  const selectedUnlinkedCount = (allUnlinkedItems as any[]).filter((i: any) =>
    selectedExpeditions.has(i.expedition_id),
  ).length;

  const expeditionNumberMap = useMemo(() => {
    const map: Record<string, string> = {};
    (expeditions as any[]).forEach((e: any) => {
      map[e.id] = e.numero_nota || "s/n";
    });
    return map;
  }, [expeditions]);


  const handleToggleSelectExpedition = (id: string) => {

    const next = new Set(selectedExpeditions);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    setSelectedExpeditions(next);
  };

  const handleRefresh = async () => {
    try {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["company-branches-expedition"] }),
        queryClient.invalidateQueries({ queryKey: ["warehouse-expeditions"] }),
        queryClient.invalidateQueries({ queryKey: ["warehouse-expedition-orders"] }),
        queryClient.invalidateQueries({ queryKey: ["warehouse-products-for-linking"] }),
        queryClient.invalidateQueries({ queryKey: ["expedition-categories"] }),
        queryClient.invalidateQueries({ queryKey: ["expedition-product-categories"] }),
        queryClient.invalidateQueries({ queryKey: ["warehouse-expedition-items"] }),
        queryClient.invalidateQueries({ queryKey: ["warehouse-expedition-unlinked-items"] }),
        queryClient.invalidateQueries({ queryKey: ["warehouse-expedition-payments"] }),
        queryClient.invalidateQueries({ queryKey: ["warehouse-expeditions-returns"] }),
      ]);
      toast.success("Expedição atualizada");
    } catch {
      toast.error("Não foi possível atualizar a expedição");
    }
  };

  return (
    <div className="space-y-4">
      <div id="ts-visual-edit-probe-6e4780bd18944342" className="hidden">
        Plano para corrigir a baixa automática indevida

        Diagnóstico confirmado

        O frontend do importador já envia baixa_estoque: false ao lançar a nota fiscal.

        O formulário de expedição também já salva com baixa_estoque: false.

        O problema está no banco: o trigger ativo chama a função handle_warehouse_stock_movement_v3(), que ainda ignora baixa_estoque e faz baixa quando a expedição está com status concluido ou quando itens vinculados são inseridos.

        Correção proposta

        Atualizar a função public.handle_warehouse_stock_movement_v3() no Supabase para respeitar warehouse_expeditions.baixa_estoque.

        Para warehouse_expeditions:

        Só criar movimentação de saída quando baixa_estoque = true.

        Se a nota for importada com baixa_estoque = false, não baixar estoque mesmo que o status seja concluido.

        Para warehouse_expedition_items:

        Consultar também a coluna baixa_estoque da expedição mãe.

        Não gerar saída automática quando a expedição estiver com baixa_estoque = false.

        Manter o comportamento de separações (warehouse_separations) como está, sem afetar outros fluxos.

        Manter a baixa manual pelo botão de estoque na listagem de expedições: ao clicar nele, o sistema marca baixa_estoque = true e aí sim o trigger processa a saída.

        Ajustar o frontend para que o botão de baixa manual acione explicitamente a transição segura, sem depender de importação ou salvamento automático.

        Resultado esperado

        Importar NF de venda ou lançar venda não reduz estoque automaticamente.

        Produtos vinculados continuam aparecendo na nota para conferência e levantamento de dados.

        A saída do estoque só acontece depois, manualmente, pelo botão de baixa na listagem da expedição.
      </div>
      <div className="flex flex-col sm:flex-row sm:flex-wrap justify-between items-start sm:items-center gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-sm">
          <Search className={cn("absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4", theme.textSecondary)} />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nº nota, cliente, produto..."
            className={cn("pl-9", theme.inputBg, theme.border, theme.textPrimary)}
          />
        </div>

        {isMatriz && (
          <Select value={originFilter} onValueChange={setOriginFilter}>
            <SelectTrigger className={cn("w-[200px]", theme.inputBg, theme.border, theme.textPrimary)}>
              <SelectValue placeholder="Origem" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todas">Todas as vendas</SelectItem>
              <SelectItem value="matriz">Apenas Matriz</SelectItem>
              {branches.length > 0 && (
                <SelectItem value="filiais">Apenas Filiais</SelectItem>
              )}
              {branches.map((b: any) => (
                <SelectItem key={b.id} value={b.id}>
                  {b.nome_fantasia || b.razao_social}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <Select value={categoryFilter} onValueChange={setCategoryFilter}>
          <SelectTrigger className={cn("w-[220px]", theme.inputBg, theme.border, theme.textPrimary)}>
            <SelectValue placeholder="Categoria do produto" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todas">Todas as categorias</SelectItem>
            <SelectItem value="sem_categoria">Sem categoria</SelectItem>
            {categoryOptions.map((name) => (
              <SelectItem key={name} value={name}>{name}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className={cn("w-[160px]", theme.inputBg, theme.border, theme.textPrimary)}>
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos os status</SelectItem>
            {Object.entries(STATUS_MAP).map(([value, cfg]) => (
              <SelectItem key={value} value={value}>{cfg.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={paymentFilter} onValueChange={setPaymentFilter}>
          <SelectTrigger className={cn("w-[170px]", theme.inputBg, theme.border, theme.textPrimary)}>
            <SelectValue placeholder="Pagamento" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos os pagamentos</SelectItem>
            <SelectItem value="pago">Pagas</SelectItem>
            <SelectItem value="parcial">Parcialmente pagas</SelectItem>
            <SelectItem value="aberto">Em aberto</SelectItem>
          </SelectContent>
        </Select>

        <Select value={linkFilter} onValueChange={setLinkFilter}>
          <SelectTrigger className={cn("w-[190px]", theme.inputBg, theme.border, theme.textPrimary)}>
            <SelectValue placeholder="Vínculo de produtos" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Vínculo: todos</SelectItem>
            <SelectItem value="pendentes">Com itens não vinculados</SelectItem>
            <SelectItem value="vinculadas">Totalmente vinculadas</SelectItem>
          </SelectContent>
        </Select>

        <Select value={stockFilter} onValueChange={setStockFilter}>
          <SelectTrigger className={cn("w-[170px]", theme.inputBg, theme.border, theme.textPrimary)}>
            <SelectValue placeholder="Baixa de estoque" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Estoque: todos</SelectItem>
            <SelectItem value="baixado">Estoque baixado</SelectItem>
            <SelectItem value="sem_baixa">Sem baixa de estoque</SelectItem>
          </SelectContent>
        </Select>

        <div className="flex items-center gap-2">
          <Input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className={cn("w-[150px]", theme.inputBg, theme.border, theme.textPrimary)}
          />
          <span className={cn("text-xs", theme.textSecondary)}>até</span>
          <Input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className={cn("w-[150px]", theme.inputBg, theme.border, theme.textPrimary)}
          />
        </div>

        {(search || categoryFilter !== "todas" || statusFilter !== "todos" || paymentFilter !== "todos" ||
          linkFilter !== "todos" || stockFilter !== "todos" || dateFrom || dateTo || originFilter !== "todas") && (
          <Button
            variant="ghost"
            className={cn("gap-1.5", theme.textSecondary)}
            onClick={() => {
              setSearch("");
              setCategoryFilter("todas");
              setStatusFilter("todos");
              setPaymentFilter("todos");
              setLinkFilter("todos");
              setStockFilter("todos");
              setDateFrom("");
              setDateTo("");
              setOriginFilter("todas");
            }}
          >
            <X className="h-4 w-4" /> Limpar filtros
          </Button>
        )}

        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={handleRefresh}
            disabled={isFetching}
            className={cn("gap-2", theme.inputBg, theme.border, theme.textPrimary)}
          >
            <RefreshCw className={cn("h-4 w-4", isFetching && "animate-spin")} />
            Atualizar
          </Button>
          {canManage && selectedIdsList.length > 0 && (
            <Button
              onClick={() => setBulkLinkOpen(true)}
              variant="outline"
              className="gap-2 border-sky-500/50 text-sky-600 hover:bg-sky-500/10 dark:text-sky-400"
            >
              <Link2 className="h-4 w-4" /> Vincular produtos em massa
              {selectedUnlinkedCount > 0 && ` (${selectedUnlinkedCount})`}
            </Button>
          )}
          {selectedCancelledIds.length > 0 && (
            <Button
              onClick={() => setBulkDeleteTarget(true)}
              variant="outline"
              className="gap-2 border-red-500/50 text-red-500 hover:bg-red-500/10"
            >
              <Trash2 className="h-4 w-4" /> Excluir canceladas ({selectedCancelledIds.length})
            </Button>
          )}



          <Button
            onClick={() => setReportOpen(true)}
            className="gap-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white border-0 shadow-md shadow-emerald-900/30"
          >
            <FileDown className="h-4 w-4" /> Relatório
          </Button>
        </div>
        {canManage && (
          <div className="flex gap-2">
            <Button 
              onClick={() => setAnalyzerOpen(true)} 
              variant="outline" 
              className={cn("bg-emerald-500/10 border-emerald-500/50 text-emerald-600 hover:bg-emerald-500/20 hover:text-emerald-700 dark:text-emerald-400 dark:hover:text-emerald-300 dark:border-emerald-500/30 transition-all shadow-sm")}
            >
              <FileText className="h-4 w-4 mr-2" /> Analisador de NF de Venda
            </Button>
            <Button onClick={() => { setEditExpedition(null); setDialogOpen(true); }} className={cn(theme.accentBg, "text-white hover:opacity-90")}>
              <Plus className="h-4 w-4 mr-2" /> Nova Expedição
            </Button>
          </div>
        )}
      </div>

      <ExpeditionReportDialog
        open={reportOpen}
        onOpenChange={setReportOpen}
        scopedCompanyIds={scopedCompanyIds}
        companyNameMap={companyNameMap}
        initialDateFrom={dateFrom}
        initialDateTo={dateTo}
      />

      <BulkAutoLinkDialog
        open={bulkLinkOpen}
        onOpenChange={setBulkLinkOpen}
        companyId={companyId}
        expeditionIds={selectedIdsList}
        expeditionNumberMap={expeditionNumberMap}
      />





      <ExpeditionFormDialog
        open={dialogOpen}
        onOpenChange={(v) => { setDialogOpen(v); if (!v) setOrderPrefill(null); }}
        expedition={editExpedition}
        orderPrefill={orderPrefill}
      />

      <ExpeditionPaymentDialog
        open={!!paymentTarget}
        onOpenChange={(v) => !v && setPaymentTarget(null)}
        expedition={paymentTarget}
        alreadyPaid={paymentTarget ? Number(paidTotalMap[paymentTarget.id] || 0) : 0}
        clientName={paymentTarget ? extractClient(paymentTarget) : ""}
      />



      <SalesInvoiceAnalyzer
        open={analyzerOpen}
        onOpenChange={setAnalyzerOpen}
        companyId={companyId}
        onLaunchSuccess={async (data) => {
          setAnalyzerOpen(false);

          const fallback = {
            id: data.expeditionId,
            numero_nota: data.numeroNota,
            valor_nota: data.valorNota,
            observacao: data.observacao,
            data_venda: data.dataEmissao,
            cliente_nome: data.destinatario?.nome,
            nota_fiscal_url: data.notaFiscalUrl,
            nfe_details: { destinatario: data.destinatario, totais: data.totais, emitente: data.emitente, transporte: data.transporte, naturezaOperacao: data.naturezaOperacao, serie: data.serie, infoAdicional: data.infoAdicional, chave: data.chave, protocolo: data.protocolo },
            destinatario: data.destinatario,
            emitente: data.emitente,
            totais: data.totais,
            chave: data.chave,
          };

          try {
            const { data: full, error } = await supabase
              .from("warehouse_expeditions")
              .select("*")
              .eq("id", data.expeditionId)
              .maybeSingle();
            if (error) throw error;
            setEditExpedition(full ? { ...fallback, ...full } : fallback);
          } catch (e) {
            console.error("[expedition] falha ao carregar nota completa", e);
            setEditExpedition(fallback);
          }

          queryClient.invalidateQueries({ queryKey: ["warehouse-expeditions"] });
          setDialogOpen(true);
        }}


      />

      <AlertDialog open={!!deleteTarget} onOpenChange={() => setDeleteTarget(null)}>
        <AlertDialogContent className={cn(isDark && "bg-[#161b22] border-white/10")}>
          <AlertDialogHeader>
            <AlertDialogTitle className={theme.textPrimary}>Excluir expedição</AlertDialogTitle>
            <AlertDialogDescription className={theme.textSecondary}>
              Tem certeza que deseja excluir esta expedição? Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className={cn(isDark && "border-white/20 text-white hover:bg-white/10")}>Cancelar</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground" onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}>
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!cancelTarget} onOpenChange={() => setCancelTarget(null)}>
        <AlertDialogContent className={cn(isDark && "bg-[#161b22] border-white/10")}>
          <AlertDialogHeader>
            <AlertDialogTitle className={theme.textPrimary}>Cancelar venda da expedição</AlertDialogTitle>
            <AlertDialogDescription className={theme.textSecondary}>
              {cancelTarget?.baixa_estoque
                ? 'Tudo será revertido: os produtos voltam ao estoque, os números de série (do produto e do Controle de SN) retornam para "disponível", os pagamentos registrados e os lançamentos de faturamento no financeiro serão apagados. As movimentações de estorno ficam registradas no estoque.'
                : 'Esta venda não teve baixa de estoque, então nenhum produto será devolvido ao estoque. Os números de série vinculados voltam para "disponível" e os pagamentos e lançamentos de faturamento no financeiro serão apagados.'}
            </AlertDialogDescription>

          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className={cn(isDark && "border-white/20 text-white hover:bg-white/10")}>Voltar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700 text-white"
              onClick={() => cancelTarget && cancelMutation.mutate(cancelTarget.id)}
              disabled={cancelMutation.isPending}
            >
              Cancelar venda
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={bulkDeleteTarget} onOpenChange={() => setBulkDeleteTarget(false)}>
        <AlertDialogContent className={cn(isDark && "bg-[#161b22] border-white/10")}>
          <AlertDialogHeader>
            <AlertDialogTitle className={theme.textPrimary}>Excluir selecionados</AlertDialogTitle>
            <AlertDialogDescription className={theme.textSecondary}>
              Serão excluídas {selectedCancelledIds.length} expedições canceladas. Expedições não canceladas selecionadas não serão excluídas. Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className={cn(isDark && "border-white/20 text-white hover:bg-white/10")}>Cancelar</AlertDialogCancel>
            <AlertDialogAction 
              className="bg-destructive text-destructive-foreground" 
              onClick={() => bulkDeleteMutation.mutate(selectedCancelledIds)}

              disabled={bulkDeleteMutation.isPending}
            >
              Excluir selecionados
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <ReturnMerchandiseDialog
        open={!!returnTarget}
        onOpenChange={(v) => !v && setReturnTarget(null)}
        expedition={returnTarget}
        items={returnTarget ? (itemsMap[returnTarget.id] || []) : []}
      />


      {isLoading ? (
        <p className={theme.textSecondary}>Carregando...</p>
      ) : displayExpeditions.length === 0 ? (
        <Card className={theme.cardClass}>
          <CardContent className={cn("p-8 text-center", theme.textSecondary)}>
            <PackageOpen className="h-10 w-10 mx-auto mb-2 opacity-40" />
            <p>Nenhuma expedição encontrada</p>
          </CardContent>
        </Card>
      ) : (
        <div className="rounded-lg overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow className={isDark ? "hover:bg-transparent border-white/10" : ""}>
                <TableHead className="w-[40px]">
                  <Checkbox 
                    checked={selectedExpeditions.size === displayExpeditions.length && displayExpeditions.length > 0}
                    onCheckedChange={handleToggleSelectAllExpeditions}
                  />
                </TableHead>
                <TableHead className={cn("w-[90px]", theme.textSecondary)}>Nota</TableHead>
                <TableHead className={cn("w-[130px]", theme.textSecondary)}>Cotação</TableHead>
                <TableHead className={theme.textSecondary}>Status</TableHead>
                <TableHead className={theme.textSecondary}>Unidade</TableHead>
                <TableHead className={theme.textSecondary}>Cliente</TableHead>
                <TableHead className={theme.textSecondary}>Data da Expedição</TableHead>
                <TableHead className={theme.textSecondary}>Valor</TableHead>
                <TableHead className={theme.textSecondary}>Itens</TableHead>
                <TableHead className={theme.textSecondary}>Docs</TableHead>
                <TableHead className={cn("w-[110px]", theme.textSecondary)}>Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {displayExpeditions.map((exp: any) => {
                const items = itemsMap[exp.id] || [];
                const statusCfg = STATUS_MAP[exp.status] || STATUS_MAP.pendente;
                const isExpanded = expandedSeparation === exp.id;
                const totalQty = items.reduce((s: number, it: any) => s + (Number(it.quantity) || 0), 0);
                const returnedQty = returnedTotalMap[exp.id] || 0;
                const isPartialReturn = returnedQty > 0 && returnedQty < totalQty;
                const clientName = extractClient(exp);
                const unitName = exp.source_branch_id ? companyNameMap[exp.source_branch_id] : (companyNameMap[exp.company_id] || "—");

                const statusClass =
                  exp.status === "concluido" ? theme.successText :
                  exp.status === "expedido" ? "text-blue-400" :
                  exp.status === "separado" ? "text-indigo-400" :
                  exp.status === "separando" ? "text-orange-400" :
                  exp.status === "cancelado" ? "text-red-400 line-through" :
                  theme.textSecondary;

                return (
                  <>
                    <TableRow
                      key={exp.id}

                      onClick={() => setExpandedSeparation(isExpanded ? null : exp.id)}
                      className="cursor-pointer"
                    >
                      <TableCell onClick={(e) => { e.stopPropagation(); handleToggleSelectExpedition(exp.id); }}>
                        <Checkbox 
                          checked={selectedExpeditions.has(exp.id)}
                          onCheckedChange={() => handleToggleSelectExpedition(exp.id)}
                        />
                      </TableCell>
                      <TableCell className={cn("font-mono text-xs", theme.textPrimary)}>
                        {(() => {
                          const notas: any[] = Array.isArray(exp.notas_fiscais) ? exp.notas_fiscais : [];
                          if (notas.length > 1) {
                            return (
                              <div className="flex flex-col gap-0.5">
                                <span className="font-semibold">{notas.map((n: any) => n.numero).filter(Boolean).join(" / ")}</span>
                                <Badge variant="outline" className="text-[9px] w-fit h-4 px-1 border-none bg-indigo-500/15 text-indigo-500">
                                  {notas.length} notas
                                </Badge>
                              </div>
                            );
                          }
                          return exp.numero_nota || "—";
                        })()}
                      </TableCell>
                      <TableCell className="text-xs">
                        {(() => {
                          const ord = orderByExpedition[exp.id];
                          if (!ord?.quote_number && !ord?.order_number) {
                            return <span className={theme.textSecondary}>—</span>;
                          }
                          return (
                            <div className="flex flex-col gap-0.5">
                              {ord.quote_number && (
                                <Badge variant="outline" className="text-[10px] w-fit bg-blue-500/15 text-blue-600 dark:text-blue-300 border-blue-500/30">
                                  {ord.quote_number}
                                </Badge>
                              )}
                              {ord.order_number && (
                                <span className={cn("text-[10px]", theme.textSecondary)}>Pedido {ord.order_number}</span>
                              )}
                            </div>
                          );
                        })()}
                      </TableCell>
                      <TableCell>
                        <span className={cn("text-xs font-medium", statusClass)}>
                          {statusCfg.label}
                        </span>
                      </TableCell>
                      <TableCell className={cn("text-xs", theme.textSecondary)}>
                        {unitName}
                      </TableCell>
                      <TableCell className={cn("text-xs font-medium max-w-[140px] truncate", theme.textPrimary)} title={clientName}>
                        {clientName}
                      </TableCell>
                      <TableCell className={cn("text-xs whitespace-nowrap", theme.textSecondary)}>
                        {format(new Date(exp.acao_em || exp.created_at), "dd/MM/yyyy HH:mm", { locale: ptBR })}
                      </TableCell>
                      <TableCell className={cn("text-xs font-mono whitespace-nowrap", theme.textPrimary)}>
                        {exp.valor_nota > 0 ? formatPrice(exp.valor_nota) : "—"}
                      </TableCell>
                      <TableCell className={cn("text-xs", theme.textSecondary)}>
                        {items.length} {items.length === 1 ? "item" : "itens"}
                        {totalQty > 0 && ` (${totalQty} un.)`}
                        {exp.expedicao_parcial && (
                          <div className="text-[10px] text-amber-500 font-semibold mt-0.5">
                            Expedição parcial
                          </div>
                        )}
                        {isPartialReturn && (
                          <div className="text-[10px] text-emerald-500 font-semibold mt-0.5">
                            Retorno parcial ({returnedQty} un.)
                          </div>
                        )}
                        {!isPartialReturn && returnedQty > 0 && returnedQty >= totalQty && (
                          <div className="text-[10px] text-emerald-500 font-semibold mt-0.5">
                            Retorno total ({returnedQty} un.)
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1">
                          {exp.nota_fiscal_url && (
                            <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={(e) => { e.stopPropagation(); openMedia(exp.nota_fiscal_url, "Nota Fiscal"); }} title="Nota Fiscal">
                              <FileText className="h-4 w-4 text-sky-400" />
                            </Button>
                          )}
                          {exp.nota_fiscal_xml_url && (
                            <Button asChild size="sm" variant="ghost" className="h-7 w-7 p-0" title="XML da Nota Fiscal">
                              <a href={exp.nota_fiscal_xml_url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
                                <FileCode2 className="h-4 w-4 text-emerald-400" />
                              </a>
                            </Button>
                          )}
                          {(exp.termos_autorizacao_urls?.length > 0 || exp.termo_autorizacao_url || exp.termo_gerado_url) && (
                            <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={(e) => {
                              e.stopPropagation();
                              const terms = exp.termos_autorizacao_urls?.length
                                ? exp.termos_autorizacao_urls
                                : [exp.termo_autorizacao_url || exp.termo_gerado_url].filter(Boolean);
                              openMedia(terms[0], terms.length > 1 ? `${terms.length} Termos de Autorização` : "Termo de Autorização", terms);
                            }} title={`${exp.termos_autorizacao_urls?.length || 1} termo(s)`}>
                              <PackageCheck className="h-4 w-4 text-purple-400" />
                            </Button>
                          )}
                          {exp.fotos?.length > 0 && (
                            <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={(e) => { e.stopPropagation(); openMedia(exp.fotos[0], `${exp.fotos.length} fotos da Expedição`, exp.fotos); }} title={`${exp.fotos.length} foto(s)`}>
                              <Image className="h-4 w-4 text-emerald-400" />
                            </Button>
                          )}
                          {(exp.nota_fiscal_url || exp.termos_autorizacao_urls?.length > 0 || exp.termo_autorizacao_url || exp.termo_gerado_url || exp.fotos?.length > 0) && (
                            <Button 
                              size="sm" 
                              variant="ghost" 
                              className="h-7 w-7 p-0 hover:bg-sky-500/10" 
                              onClick={(e) => { e.stopPropagation(); downloadAllDocuments(exp); }} 
                              title="Baixar todos os documentos (ZIP)"
                            >
                              <FileArchive className="h-4 w-4 text-sky-500" />
                            </Button>
                          )}

                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                          {canManage && !exp.baixa_estoque && exp.status !== "cancelado" && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => handleBaixaEstoque(exp)}
                              className="h-7 w-7 p-0"
                              title="Realizar baixa no estoque"
                            >
                              <Warehouse className="h-4 w-4 text-emerald-400" />
                            </Button>
                          )}
                          {canManage && exp.status !== "cancelado" && Number(exp.valor_nota || exp.valor_venda || 0) > 0 && (() => {
                            const total = Number(exp.valor_nota || exp.valor_venda || 0);
                            const pago = Number(paidTotalMap[exp.id] || 0);
                            const quitado = pago >= total - 0.001;
                            return (
                              <Button
                                size="sm"
                                variant="ghost"
                                disabled={quitado}
                                onClick={() => setPaymentTarget(exp)}
                                className="h-7 w-7 p-0"
                                title={quitado ? "Nota já quitada" : "Registrar pagamento (informa dados e lança no financeiro)"}
                              >
                                <DollarSign className={cn("h-4 w-4", quitado ? "text-muted-foreground" : "text-green-500")} />
                              </Button>
                            );
                          })()}
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => { setEditExpedition(exp); setDialogOpen(true); }}
                            className="h-7 w-7 p-0"
                            title="Editar"
                          >
                            <Pencil className="h-4 w-4 text-blue-400" />
                          </Button>
                          {canManage && exp.status !== "cancelado" && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setCancelTarget(exp)}
                              className="h-7 w-7 p-0"
                              title="Cancelar venda (devolve estoque/SNs e apaga pagamentos)"
                            >
                              <XCircle className="h-4 w-4 text-orange-400" />
                            </Button>
                          )}
                          {canManage && exp.baixa_estoque && exp.status !== "cancelado" && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setReturnTarget(exp)}
                              className="h-7 w-7 p-0"
                              title="Retornar Mercadoria ao Estoque"
                            >
                              <RotateCcw className="h-4 w-4 text-emerald-500" />
                            </Button>
                          )}
                          {canManage && exp.status === "cancelado" && (

                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setDeleteTarget(exp)}
                              className="h-7 w-7 p-0"
                              title="Excluir (somente após cancelar)"
                            >
                              <Trash2 className="h-4 w-4 text-red-400" />
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setExpandedSeparation(isExpanded ? null : exp.id)}
                            className="h-7 w-7 p-0"
                            title={isExpanded ? "Recolher" : "Ver itens"}
                          >
                            {isExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                    {isExpanded && (
                      <TableRow className="hover:bg-transparent">
                        <TableCell colSpan={10} className="py-0">
                          <div className="px-3 pb-3 pt-1">
                            {items.length > 0 ? (
                              <div className="space-y-0.5 text-xs">
                                {items.map((item: any) => (
                                  <div key={item.id} className="flex items-start justify-between gap-3 py-1 border-b border-white/5 last:border-0">
                                    <div className="min-w-0 flex-1">
                                      <div className="flex items-center gap-2">
                                        <span className={cn("font-medium", theme.textPrimary)}>{item.product_name}</span>
                                        {!item.isLinked && (
                                          <Badge variant="outline" className="text-[10px] h-4 px-1 text-amber-500 border-amber-500/50">Não Vinculado</Badge>
                                        )}
                                        {item.nota_numero && (
                                          <Badge variant="outline" className="text-[10px] h-4 px-1 font-mono text-indigo-500 border-indigo-500/40">
                                            NF {item.nota_numero}
                                          </Badge>
                                        )}
                                        {item.nota_qty_original && Number(item.quantity) < Number(item.nota_qty_original) && (
                                          <Badge variant="outline" className="text-[10px] h-4 px-1 text-amber-500 border-amber-500/40">
                                            Parcial {item.quantity}/{item.nota_qty_original}
                                          </Badge>
                                        )}
                                      </div>
                                      {!item.isLinked && canManage && (
                                        <div className="mt-1 flex items-center gap-2">
                                          <Popover>
                                            <PopoverTrigger asChild>
                                              <Button size="sm" variant="outline" className="h-6 text-[10px] gap-1 px-2">
                                                <Link2 className="h-3 w-3" /> Vincular agora
                                              </Button>
                                            </PopoverTrigger>
                                            <PopoverContent className="w-64 p-0" align="start">
                                              <Command>
                                                <CommandInput placeholder="Buscar produto..." className="h-8" />
                                                <CommandList>
                                                  <CommandEmpty>Nenhum produto encontrado.</CommandEmpty>
                                                  <CommandGroup>
                                                    {products.slice(0, 100).map((p: any) => (
                                                      <CommandItem
                                                        key={p.id}
                                                        onSelect={() => handleLinkProduct(item.id, p.id, p.name)}
                                                        className="text-xs"
                                                      >
                                                        {p.name}
                                                      </CommandItem>
                                                    ))}
                                                  </CommandGroup>
                                                </CommandList>
                                              </Command>
                                            </PopoverContent>
                                          </Popover>
                                        </div>
                                      )}
                                      {item.serial_number_ids?.length > 0 && (
                                        <div className={cn("font-mono text-[11px] mt-0.5", theme.textSecondary)}>
                                          {item.serial_number_ids.length} SN
                                        </div>
                                      )}
                                    </div>
                                    <span className={cn("font-mono shrink-0", theme.textSecondary)}>Qtd: {item.quantity}</span>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <p className={cn("text-xs italic", theme.textSecondary)}>Sem produtos vinculados</p>
                            )}

                            {exp.fotos?.length > 0 && (
                              <div className="flex -space-x-2 mt-3">
                                {exp.fotos.slice(0, 6).map((url: string, i: number) => (
                                  <div key={i} className="w-8 h-8 rounded-lg border-2 border-[#161b22] overflow-hidden cursor-pointer" onClick={() => openMedia(url, "Foto da Expedição")}>
                                    <img src={url} className="w-full h-full object-cover" />
                                  </div>
                                ))}
                                {exp.fotos.length > 6 && (
                                  <div className="w-8 h-8 rounded-lg border-2 border-[#161b22] bg-white/5 flex items-center justify-center text-[10px] text-white font-bold">
                                    +{exp.fotos.length - 6}
                                  </div>
                                )}
                              </div>
                            )}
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
      )}
      

    <ExpeditionSnConfirmDialog
        open={!!snBaixaTarget}
        onOpenChange={(o) => { if (!o) { setSnBaixaTarget(null); setSnBaixaItems([]); } }}
        companyIds={scopedCompanyIds}
        items={snBaixaItems}
        title="Informar SNs antes da baixa"
        description="Antes de baixar o estoque, confirme se há Números de Série saindo com cada produto. Os SNs listados vêm do próprio produto ou da base de Controle de SN."
        confirmLabel="Confirmar e dar baixa"
        onConfirm={confirmSnBaixa}
      />
    </div>
  );
};

export default WarehouseExpeditionTab;
