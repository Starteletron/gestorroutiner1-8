import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import React, { useState, useEffect, useMemo, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { uniqueChannelTopic } from "@/lib/realtime-channel";
import { useClient } from "@/contexts/ClientContext";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useLanguage } from "@/contexts/LanguageContext";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  PackageCheck, Package, ChevronRight, ChevronDown, ScanLine, Plus, Trash2, Check, ArrowLeft, Loader2, Upload, Download, Search, Link2, Link2Off, Pencil,
} from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { cn } from "@/lib/utils";
import { useMediaViewer } from "@/components/ui/MediaViewer";
import * as XLSX from "xlsx";
import { useReceivingTask } from "@/hooks/useReceivingTask";
import { summarizePurchaseReceiving } from "@/lib/purchase-receiving-status";

interface ReceivingItem {
  id: string;
  product_id: string | null;
  product_name: string;
  stock_name?: string | null;
  quantity: number;
  already_received: number;
  remaining: number;
  unit: string;
  unit_cost: number;
  total: number;
  receivedQty: number;
  serialNumbers: string[];
  alreadyReceivedSerialNumbers: string[];
  checked: boolean;
  product_sku: string;
  nf_sku: string;
  ncm: string;
  cfop: string;
  cest: string;
  trackBySN: boolean;
}

interface PurchaseReceivingTabProps {
  mode?: "pending" | "partial";
}

const PurchaseReceivingTab = ({ mode = "pending" }: PurchaseReceivingTabProps) => {
  const { selectedCompany } = useClient();
  const { user } = useAuth();
  const { toast } = useToast();
  const { isDark, theme } = useClientThemeClasses();
  const { t } = useLanguage();
  const { openMedia } = useMediaViewer();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importingItemId, setImportingItemId] = useState<string | null>(null);
  const { isProcessing, progress, setProcessing, setProgress, setTaskDetails, setStatus } = useReceivingTask();


  const [selectedPurchaseId, setSelectedPurchaseId] = useState<string | null>(null);
  const [batchSelectedIds, setBatchSelectedIds] = useState<string[]>([]);
  const [batchConfirmOpen, setBatchConfirmOpen] = useState(false);
  const [revertPurchaseId, setRevertPurchaseId] = useState<string | null>(null);
  const [receivingItems, setReceivingItems] = useState<ReceivingItem[]>([]);
  const [receivingProgress, setReceivingProgress] = useState(0);
  const [expandedItem, setExpandedItem] = useState<string | null>(null);
  const [expandedPurchaseId, setExpandedPurchaseId] = useState<string | null>(null);
  const [snInput, setSnInput] = useState("");
  const [searchTerm, setSearchTerm] = usePersistentFilter("PurchaseReceivingTab:searchTerm", "");
  const [itemSearchTerm, setItemSearchTerm] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [purchasesPage, setPurchasesPage] = useState(1);
  const ITEMS_PER_PAGE = 10;
  const PURCHASES_PER_PAGE = 10;
  const [expandedListItemId, setExpandedListItemId] = useState<string | null>(null);
  const [listItemsPageByPurchase, setListItemsPageByPurchase] = useState<Record<string, number>>({});
  const LIST_ITEMS_PER_PAGE = 25;
  const [originFilter, setOriginFilter] = usePersistentFilter<string>("PurchaseReceivingTab:originFilter", "todas");
  const [linkingItemId, setLinkingItemId] = useState<string | null>(null);
  const [selectedLinkProductId, setSelectedLinkProductId] = useState<string>("");
  const [productLinkSearch, setProductLinkSearch] = usePersistentFilter<string>("PurchaseReceivingTab:productLinkSearch", "");

  const companyId = selectedCompany?.id;
  const isMatriz = !(selectedCompany as any)?.matriz_id;

  const { data: branches = [] } = useQuery({
    queryKey: ["company-branches-receiving", companyId, isMatriz],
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

  // Fetch receiving history for expanded purchase in list view
  const { data: listReceivingHistory = [] } = useQuery({
    queryKey: ["list-receiving-history", expandedPurchaseId],
    queryFn: async () => {
      if (!expandedPurchaseId) return [];
      const { data, error } = await supabase
        .from("purchase_receiving")
        .select("id, purchase_item_id, quantidade_recebida, serial_numbers, data_recebimento")
        .eq("purchase_id", expandedPurchaseId)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data || [];
    },
    enabled: !!expandedPurchaseId && !selectedPurchaseId,
  });

  const listSNsByItem = useMemo(() => {
    const map: Record<string, string[]> = {};
    listReceivingHistory.forEach((record: any) => {
      if (!record.purchase_item_id) return;
      const serials = Array.isArray(record.serial_numbers)
        ? record.serial_numbers.filter((s: unknown) => typeof s === "string" && (s as string).trim())
        : [];
      map[record.purchase_item_id] = [...(map[record.purchase_item_id] || []), ...serials];
    });
    return map;
  }, [listReceivingHistory]);

  const isPartialMode = mode === "partial";

  const { data: pendingPurchases = [], isLoading, refetch } = useQuery({
    queryKey: ["purchases-receiving", mode, scopedCompanyIds.join(",")],
    queryFn: async () => {
      if (scopedCompanyIds.length === 0) return [];
      let query = supabase
        .from("purchases")
        .select(`
          *,
          purchase_items!inner(
            id, product_id, product_name, quantity, unit, unit_cost, total, 
            received_quantity, sku, ncm, cfop, cest, icms_aliquota, icms_valor
          )
        `)
        .in("company_id", scopedCompanyIds)
        .order("created_at", { ascending: false });

      const { data, error } = await query;
      if (error) throw error;

      // A listagem é decidida pelos ITENS reais (quantity x received_quantity), não pelo
      // status gravado em purchases.status — que pode estar defasado.
      const seenIds = new Set<string>();
      const unique = (data || []).filter((p: any) => {
        if (seenIds.has(p.id)) return false;
        seenIds.add(p.id);
        return true;
      });

      return unique.filter((p: any) => {
        const summary = summarizePurchaseReceiving(p.purchase_items, p.status);
        if (!summary.hasPending) return false; // nada pendente => não aparece em nenhuma aba
        const statusIndicatesPartial =
          p.status === "parcialmente_recebido" || p.status === "recebido";
        if (isPartialMode) {
          // Recebimentos Parciais: tem saldo pendente E já houve algum recebimento
          // (ou o status gravado indica parcial/recebido). Inclui notas cujo status ficou defasado.
          return summary.receivedQty > 0 || statusIndicatesPartial;
        }
        // Receber Mercadoria: ainda sem nenhum recebimento registrado.
        return summary.receivedQty === 0 && !statusIndicatesPartial;
      });
    },
    enabled: scopedCompanyIds.length > 0,
  });

  // Divergência: compras marcadas como "parcialmente_recebido" mas sem saldo pendente.
  // Apenas para aviso visual — não altera status nem gera movimentação.
  const { data: divergentPartialPurchases = [] } = useQuery({
    queryKey: ["purchases-receiving-divergent", scopedCompanyIds.join(",")],
    queryFn: async () => {
      if (scopedCompanyIds.length === 0) return [];
      const { data, error } = await supabase
        .from("purchases")
        .select(`id, supplier_name, invoice_number, status, purchase_items(id, quantity, received_quantity)`)
        .in("company_id", scopedCompanyIds)
        .eq("status", "parcialmente_recebido");
      if (error) throw error;
      return (data || []).filter((p: any) => {
        const s = summarizePurchaseReceiving(p.purchase_items, p.status);
        return s.statusDivergence;
      });
    },
    enabled: isPartialMode && scopedCompanyIds.length > 0,
  });

  // Listen for real-time changes to the purchases table to keep the receiving list updated
  useEffect(() => {
    if (!companyId) return;

    const channel = supabase
      .channel(uniqueChannelTopic("purchases-receiving-changes"))
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "purchases",
        },
        () => {
          refetch();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [companyId, refetch]);

  // Fetch items for selected purchase
  const { data: purchaseItemsData } = useQuery({
    queryKey: ["purchase-items-receiving", selectedPurchaseId],
    queryFn: async () => {
      if (!selectedPurchaseId) return [];
      const { data, error } = await supabase
        .from("purchase_items")
        .select("*")
        .eq("purchase_id", selectedPurchaseId);
      if (error) throw error;
      return data || [];
    },
    enabled: !!selectedPurchaseId,
  });

  const { data: purchaseReceivingHistoryData } = useQuery({
    queryKey: ["purchase-receiving-history", selectedPurchaseId],
    queryFn: async () => {
      if (!selectedPurchaseId) return [];
      const { data, error } = await supabase
        .from("purchase_receiving")
        .select("id, purchase_item_id, quantidade_recebida, serial_numbers, data_recebimento")
        .eq("purchase_id", selectedPurchaseId)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data || [];
    },
    enabled: !!selectedPurchaseId,
  });

  const purchaseItems = useMemo(() => purchaseItemsData ?? [], [purchaseItemsData]);
  const purchaseReceivingHistory = useMemo(
    () => purchaseReceivingHistoryData ?? [],
    [purchaseReceivingHistoryData]
  );

  const linkedProductIds = useMemo(
    () => Array.from(new Set(purchaseItems.map((i: any) => i.product_id).filter(Boolean))) as string[],
    [purchaseItems]
  );

  const { data: linkedProductsData } = useQuery({
    queryKey: ["receiving-linked-products", selectedPurchaseId, linkedProductIds.join(",")],
    queryFn: async () => {
      if (linkedProductIds.length === 0) return [];
      const { data, error } = await supabase
        .from("products")
        .select("id, name")
        .in("id", linkedProductIds);
      if (error) throw error;
      return data || [];
    },
    enabled: !!selectedPurchaseId && linkedProductIds.length > 0,
  });

  const linkedProductNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    (linkedProductsData || []).forEach((p: any) => { map[p.id] = p.name; });
    return map;
  }, [linkedProductsData]);

  // Products of the purchase's company for link/unlink UI
  const currentPurchase = pendingPurchases.find((p: any) => p.id === selectedPurchaseId);
  const linkTargetCompanyId = (currentPurchase as any)?.company_id || companyId;

  const { data: linkableProducts = [] } = useQuery({
    queryKey: ["receiving-linkable-products", linkTargetCompanyId],
    queryFn: async () => {
      if (!linkTargetCompanyId) return [];
      const { data, error } = await supabase
        .from("products")
        .select("id, name, sku, barcode, stock_quantity")
        .eq("company_id", linkTargetCompanyId)
        .eq("is_service", false)
        .eq("active", true)
        .order("name");
      if (error) throw error;
      return data || [];
    },
    enabled: !!selectedPurchaseId && !!linkTargetCompanyId,
  });

  const filteredLinkableProducts = useMemo(() => {
    const q = productLinkSearch.trim().toLowerCase();
    const base = linkableProducts as any[];
    if (!q) return base.slice(0, 50);
    return base.filter((p: any) =>
      (p.name || "").toLowerCase().includes(q) ||
      (p.sku || "").toLowerCase().includes(q) ||
      (p.barcode || "").toLowerCase().includes(q)
    ).slice(0, 50);
  }, [linkableProducts, productLinkSearch]);

  const startLinking = (itemId: string, currentProductId?: string | null) => {
    setLinkingItemId(itemId);
    setSelectedLinkProductId(currentProductId || "");
    setProductLinkSearch("");
  };

  const cancelLinking = () => {
    setLinkingItemId(null);
    setSelectedLinkProductId("");
    setProductLinkSearch("");
  };

  const linkProductMutation = useMutation({
    mutationFn: async ({ itemId, productId }: { itemId: string; productId: string }) => {
      const product = (linkableProducts as any[]).find((p: any) => p.id === productId);
      const { error } = await supabase
        .from("purchase_items")
        .update({ product_id: productId, product_name: product?.name || undefined })
        .eq("id", itemId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast({ title: "Produto vinculado ao estoque!" });
      cancelLinking();
      queryClient.invalidateQueries({ queryKey: ["purchase-items-receiving", selectedPurchaseId] });
      queryClient.invalidateQueries({ queryKey: ["receiving-linked-products"] });
    },
    onError: (err: any) => toast({ title: err.message, variant: "destructive" }),
  });

  const unlinkProductMutation = useMutation({
    mutationFn: async (itemId: string) => {
      const { error } = await supabase
        .from("purchase_items")
        .update({ product_id: null })
        .eq("id", itemId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast({ title: "Vínculo removido" });
      queryClient.invalidateQueries({ queryKey: ["purchase-items-receiving", selectedPurchaseId] });
    },
    onError: (err: any) => toast({ title: err.message, variant: "destructive" }),
  });


  const initReceivingItems = (items: any[], receivingHistory: any[]) => {
    const serialsByItem = receivingHistory.reduce((acc, record: any) => {
      if (!record.purchase_item_id) return acc;
      const serials = Array.isArray(record.serial_numbers)
        ? record.serial_numbers.filter((serial: unknown) => typeof serial === "string" && serial.trim())
        : [];
      acc[record.purchase_item_id] = [...(acc[record.purchase_item_id] || []), ...serials];
      return acc;
    }, {} as Record<string, string[]>);

    setReceivingItems((prev) => {
      // Preserva apenas a seleção manual já feita pelo usuário (ex.: quando os dados
      // da nota são recarregados). Itens novos SEMPRE começam desmarcados.
      const prevById = new Map<string, ReceivingItem>(prev.map((p) => [p.id, p] as const));

      return items.map((item) => {
        const alreadyReceived = Number(item.received_quantity || 0);
        const quantity = Number(item.quantity) || 0;
        const remaining = Math.max(0, quantity - alreadyReceived);
        const isAlreadyFullyReceived = alreadyReceived >= quantity;
        const canSelect = remaining > 0 && !isAlreadyFullyReceived;
        const prevItem = prevById.get(item.id);

        return {
          id: item.id,
          product_id: item.product_id,
          product_name: item.product_name,
          stock_name: item.product_id ? (linkedProductNameMap[item.product_id] || null) : null,
          quantity: item.quantity,
          already_received: alreadyReceived,
          remaining,
          unit: item.unit || "un",
          unit_cost: item.unit_cost,
          total: item.total,
          receivedQty: prevItem
            ? Math.max(0, Math.min(Number(prevItem.receivedQty || 0), remaining))
            : remaining,
          serialNumbers: prevItem?.serialNumbers ?? [],
          alreadyReceivedSerialNumbers: serialsByItem[item.id] || [],
          // Nunca selecionar automaticamente: o usuário escolhe item por item.
          checked: canSelect ? prevItem?.checked === true : false,
          product_sku: "",
          nf_sku: item.sku || "",
          ncm: item.ncm || "",
          cfop: item.cfop || "",
          cest: item.cest || "",
          trackBySN: true,
        };
      });
    });

  };

  const handleSelectPurchase = (purchaseId: string) => {
    // Ao abrir uma nota, a seleção anterior é descartada: nenhum item começa marcado.
    setReceivingItems([]);
    setSelectedPurchaseId(purchaseId);
    setExpandedItem(null);
    setSnInput("");
  };

  // Initialize receiving items when purchase items load
  useEffect(() => {
    if (!selectedPurchaseId) {
      setReceivingItems([]);
      return;
    }

    initReceivingItems(purchaseItems, purchaseReceivingHistory);
  }, [selectedPurchaseId, purchaseItems, purchaseReceivingHistory, linkedProductNameMap]);

  // Ao alternar entre Recebimento Total e Recebimento Parcial (troca de aba/modo),
  // nenhum item é selecionado automaticamente: a seleção manual é descartada.
  useEffect(() => {
    setReceivingItems((prev) =>
      prev.some((it) => it.checked) ? prev.map((it) => ({ ...it, checked: false })) : prev
    );
  }, [mode]);

  // Fetch existing fiscal info from already-linked products to pre-fill blanks
  const productIdsForFiscal = useMemo(
    () => receivingItems.map((i) => i.product_id).filter(Boolean) as string[],
    [receivingItems]
  );
  const { data: productsFiscalData } = useQuery({
    queryKey: ["receiving-products-fiscal", productIdsForFiscal.join(",")],
    queryFn: async () => {
      if (productIdsForFiscal.length === 0) return [];
      const { data, error } = await supabase
        .from("products")
        .select("id, sku, codigo_fiscal, ncm, cfop, cest")
        .in("id", productIdsForFiscal);
      if (error) throw error;
      return data || [];
    },
    enabled: productIdsForFiscal.length > 0,
  });

  useEffect(() => {
    if (!productsFiscalData || productsFiscalData.length === 0) return;
    setReceivingItems((prev) => {
      let changed = false;
      const next = prev.map((it) => {
        if (!it.product_id) return it;
        const p = productsFiscalData.find((x: any) => x.id === it.product_id);
        if (!p) return it;
        const merged = {
          ...it,
          product_sku: it.product_sku || p.sku || "",
          ncm: it.ncm || p.ncm || "",
          cfop: it.cfop || p.cfop || "",
          cest: it.cest || p.cest || "",
        };
        if (
          merged.product_sku !== it.product_sku ||
          merged.ncm !== it.ncm ||
          merged.cfop !== it.cfop ||
          merged.cest !== it.cest
        ) {
          changed = true;
        }
        return merged;
      });
      return changed ? next : prev;
    });
  }, [productsFiscalData]);

  const updateItemField = (itemId: string, field: "product_sku" | "ncm" | "cfop" | "cest" | "receivedQty", value: string | number) => {
    setReceivingItems((prev) =>
      prev.map((item) => (item.id === itemId ? { ...item, [field]: value } : item))
    );
  };

  const toggleTrackBySN = (itemId: string) => {
    setReceivingItems((prev) =>
      prev.map((item) => (item.id === itemId ? { ...item, trackBySN: !item.trackBySN } : item))
    );
  };

  const toggleItemChecked = (itemId: string) => {
    setReceivingItems((prev) =>
      prev.map((item) => {
        if (item.id !== itemId) return item;
        // Itens já totalmente recebidos (sem saldo pendente) não podem ser selecionados.
        if (item.remaining <= 0) return { ...item, checked: false };
        return { ...item, checked: !item.checked };
      })
    );
  };

  const addSerialNumber = (itemId: string) => {
    const sn = snInput.trim();
    if (!sn) return;
    setReceivingItems((prev) =>
      prev.map((item) => {
        if (item.id !== itemId) return item;
        if (item.serialNumbers.includes(sn)) {
          toast({ title: "SN já adicionado", variant: "destructive" });
          return item;
        }
        return { ...item, serialNumbers: [...item.serialNumbers, sn] };
      })
    );
    setSnInput("");
  };

  const removeSerialNumber = (itemId: string, sn: string) => {
    setReceivingItems((prev) =>
      prev.map((item) =>
        item.id === itemId
          ? { ...item, serialNumbers: item.serialNumbers.filter((s) => s !== sn) }
          : item
      )
    );
  };

  const handleImportSNs = (itemId: string, file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const wb = XLSX.read(data, { type: "array" });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const rows: any[][] = XLSX.utils.sheet_to_json(ws, { header: 1 });
        const headerTerms = ["sn", "serial", "numero", "número", "serie", "série", "numero_serie"];
        const serials = rows
          .map((row) => String(row[0] || "").trim())
          .filter((val) => val && !headerTerms.includes(val.toLowerCase()));

        if (serials.length === 0) {
          toast({ title: "Nenhum SN encontrado na planilha", variant: "destructive" });
          return;
        }

        setReceivingItems((prev) =>
          prev.map((item) => {
            if (item.id !== itemId) return item;
            const existing = new Set(item.serialNumbers);
            const newSNs = serials.filter((sn) => !existing.has(sn));
            const duplicates = serials.length - newSNs.length;
            if (duplicates > 0) {
              toast({ title: `${duplicates} SN(s) duplicado(s) ignorado(s)` });
            }
            return { ...item, serialNumbers: [...item.serialNumbers, ...newSNs] };
          })
        );
        toast({ title: `${serials.length} SN(s) importado(s) com sucesso!` });
      } catch {
        toast({ title: "Erro ao ler planilha", variant: "destructive" });
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleDownloadSNTemplate = () => {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([
      ["numero_serie"],
      ["SN-EXEMPLO-001"],
      ["SN-EXEMPLO-002"],
    ]);
    ws["!cols"] = [{ wch: 25 }];
    XLSX.utils.book_append_sheet(wb, ws, "SNs");
    XLSX.writeFile(wb, "modelo_numeros_serie.xlsx");
  };

  const getReceivedCount = (item: Pick<ReceivingItem, "serialNumbers" | "remaining" | "receivedQty" | "trackBySN">) => {
    const remaining = Math.max(0, Number(item.remaining || 0));
    if (remaining <= 0) return 0;
    if (item.trackBySN) {
      const snCount = item.serialNumbers.length;
      // Nunca permite receber mais do que o saldo pendente do item.
      return Math.min(snCount > 0 ? snCount : remaining, remaining);
    }
    const qty = Number(item.receivedQty || 0);
    return Math.max(0, Math.min(qty, remaining));
  };

  const confirmReceivingMutation = useMutation({
    mutationFn: async () => {
      if (!selectedPurchaseId || !companyId) throw new Error("Dados inválidos");

      // Warm-up to establish connection
      await supabase.from("purchases").select("id").eq("id", selectedPurchaseId).single();


      const checkedItems = receivingItems.filter(i => i.checked && i.remaining > 0);
      if (checkedItems.length === 0) throw new Error("Selecione ao menos um item");

      const purchase = pendingPurchases.find(p => p.id === selectedPurchaseId);
      // Stock goes to the company that actually made the purchase (matriz or filial)
      const targetCompanyId = (purchase as any)?.company_id || companyId;

      // Determine if this confirmation will leave the purchase only partially received.
      // In that case we defer stock movement + SN persistence until the user explicitly
      // clicks "Receber no Estoque" from the partial-receiving list.
      // Itens já totalmente recebidos não contam como pendência: o recebimento é
      // considerado total quando todos os itens com saldo pendente foram selecionados
      // e recebidos por inteiro.
      const pendingItems = receivingItems.filter(i => i.remaining > 0);
      let willBePartial = checkedItems.length < pendingItems.length;
      if (!willBePartial) {
        willBePartial = checkedItems.some((it) => getReceivedCount(it) < it.remaining);
      }
      const deferStockEntry = willBePartial;


      // 1. For checked items, process receiving
      let itemsProcessed = 0;
      const totalToProcess = checkedItems.length;

      setProcessing(true);
      setTaskDetails(selectedPurchaseId, purchase?.supplier_name || "Compra");
      setStatus("Processando itens...");


      for (const item of checkedItems) {
        // Break for a micro-second to let the event loop breath if the list is huge
        if (itemsProcessed > 0 && itemsProcessed % 5 === 0) {
          await new Promise(resolve => setTimeout(resolve, 0));
        }

        let productId = item.product_id;

        const actualReceived = getReceivedCount(item);
        // Nunca processa item sem saldo pendente (evita movimentação duplicada).
        if (actualReceived <= 0 || item.remaining <= 0) {
          itemsProcessed++;
          const pSkip = Math.round((itemsProcessed / totalToProcess) * 100);
          setReceivingProgress(pSkip);
          setProgress(pSkip);
          continue;
        }

        if (!productId) {
          const { data: newProduct, error: createErr } = await supabase
            .from("products")
            .insert({
              company_id: targetCompanyId,
              name: item.product_name,
              unit: item.unit || "un",
              cost: item.unit_cost,
              price: 0,
              stock_quantity: 0,
              sku: item.product_sku || item.nf_sku || null,
              codigo_fiscal: item.nf_sku || null,
              ncm: item.ncm || null,
              cfop: item.cfop || null,
              cest: item.cest || null,
            } as any)
            .select("id")
            .single();
          
          if (createErr) {
            console.error("Error creating product:", createErr);
            throw createErr;
          }
          productId = newProduct.id;

          const { error: linkError } = await supabase
            .from("purchase_items")
            .update({ product_id: productId })
            .eq("id", item.id);
          if (linkError) {
            throw new Error(`Erro ao vincular o item ${item.product_name} ao estoque: ${linkError.message}`);
          }
        } else {
          // Update product fiscal fields only when they are currently empty.
          // Product SKU always prevails: only fill it when the product has none.
          const existing = (productsFiscalData || []).find((p: any) => p.id === productId);
          const patch: Record<string, string> = {};
          if (item.product_sku && !(existing?.sku)) patch.sku = item.product_sku;
          if (item.nf_sku && !(existing?.codigo_fiscal)) patch.codigo_fiscal = item.nf_sku;
          if (item.ncm && !(existing?.ncm)) patch.ncm = item.ncm;
          if (item.cfop && !(existing?.cfop)) patch.cfop = item.cfop;
          if (item.cest && !(existing?.cest)) patch.cest = item.cest;
          if (Object.keys(patch).length > 0) {
            await supabase.from("products").update(patch as any).eq("id", productId);
          }
        }

        // Persist fiscal fields on the purchase item (keep original NF code)
        await supabase
          .from("purchase_items")
          .update({
            sku: item.nf_sku || null,
            ncm: item.ncm || null,
            cfop: item.cfop || null,
            cest: item.cest || null,
          } as any)
          .eq("id", item.id);

        // Insert serial numbers only if this product is tracked by SN AND stock is being confirmed now
        if (productId && item.trackBySN && item.serialNumbers.length > 0 && !deferStockEntry) {
          const serialInserts = item.serialNumbers.map((sn) => ({
            product_id: productId!,
            company_id: targetCompanyId,
            serial_number: sn,
            status: "disponivel" as const,
          }));
          const { error: snError } = await supabase
            .from("product_serial_numbers")
            .insert(serialInserts);
          if (snError) throw snError;
        }

        // Create stock movement + receiving record for received quantity
        if (productId && actualReceived > 0) {
          // Stock movement is created only when NOT deferring (full receipt).
          if (!deferStockEntry) {
            const { error: stockMovementError } = await supabase.from("stock_movements").insert({
              company_id: targetCompanyId,
              product_id: productId,
              type: purchase?.tipo === "importacao" ? "importacao" : "compra",
              quantity: actualReceived,
              unit_cost: item.unit_cost,
              reference_id: selectedPurchaseId,
              created_by: user?.id,
              notes: `Recebimento - ${actualReceived} un de ${item.product_name}`,
            } as any);
            if (stockMovementError) {
              throw new Error(`Erro ao lançar estoque de ${item.product_name}: ${stockMovementError.message}`);
            }
          }

          // Always record the receiving row (marks estoque_confirmado accordingly)
          const { error: receivingError } = await supabase
            .from("purchase_receiving")
            .insert({
              purchase_id: selectedPurchaseId,
              purchase_item_id: item.id,
              product_id: productId,
              company_id: targetCompanyId,
              quantidade_recebida: actualReceived,
              fornecedor: purchase?.supplier_name || null,
              transportadora: (purchase as any)?.transportadora || null,
              condicao: "sem_avaria",
              data_recebimento: new Date().toISOString(),
              recebido_por: user?.id,
              serial_numbers: item.trackBySN ? item.serialNumbers : [],
              estoque_confirmado: !deferStockEntry,
              data_confirmacao_estoque: deferStockEntry ? null : new Date().toISOString(),
            } as any);
          if (receivingError) {
            console.error("purchase_receiving insert error:", receivingError, {
              purchase_id: selectedPurchaseId,
              purchase_item_id: item.id,
              product_id: productId,
              company_id: targetCompanyId,
              deferStockEntry,
            });
            throw new Error(`Erro ao registrar o recebimento de ${item.product_name}: ${receivingError?.message || "sem detalhes"}`);
          }
        }


        // Update received_quantity on purchase_item
        const newReceivedQty = item.already_received + actualReceived;
        const { error: itemUpdateErr } = await supabase
          .from("purchase_items")
          .update({ received_quantity: newReceivedQty })
          .eq("id", item.id);
        if (itemUpdateErr) throw new Error(`Erro ao atualizar item ${item.product_name}: ${itemUpdateErr.message}`);
        
        itemsProcessed++;
        const p = Math.round((itemsProcessed / totalToProcess) * 100);
        setReceivingProgress(p);
        setProgress(p);
      }


      // 2. Check if ALL items of this purchase are now fully received
      const { data: allItems } = await supabase
        .from("purchase_items")
        .select("id, quantity, received_quantity")
        .eq("purchase_id", selectedPurchaseId);

      // Recalculate: for checked items use updated values, for unchecked use DB values
      let allFullyReceived = true;
      for (const dbItem of (allItems || [])) {
        const checkedItem = checkedItems.find(ci => ci.id === (dbItem as any).id);
        const actualReceived = checkedItem 
          ? checkedItem.already_received + getReceivedCount(checkedItem)
          : Number((dbItem as any).received_quantity || 0);
        if (actualReceived < Number(dbItem.quantity)) {
          allFullyReceived = false;
          break;
        }
      }

      // Calculate if it's partial based on current session data too as a safety check
      const itemsAlreadyCompleteCount = receivingItems.filter(i => i.already_received >= i.quantity).length;
      const itemsCompletingNowCount = checkedItems.filter(i => (i.already_received + getReceivedCount(i)) >= i.quantity).length;
      const isActuallyCompleteNow = (itemsAlreadyCompleteCount + itemsCompletingNowCount) >= receivingItems.length;
      const newStatus = (allFullyReceived || isActuallyCompleteNow) ? "recebido" : "parcialmente_recebido";

      // 3. Update purchase status
      const { error: updateError } = await supabase
        .from("purchases")
        .update({ status: newStatus })
        .eq("id", selectedPurchaseId);
      if (updateError) throw new Error(updateError.message || "Compra não foi atualizada");

      // 4. Add status history
      const totalSNsRegistered = checkedItems.reduce((s, i) => s + i.serialNumbers.length, 0);
      const newProducts = checkedItems.filter(i => !i.product_id).length;
      await supabase.from("purchase_status_history").insert({
        purchase_id: selectedPurchaseId,
        status: newStatus,
        observacao: newStatus === "parcialmente_recebido"
          ? `Recebimento parcial: ${checkedItems.length} item(ns) com ${totalSNsRegistered} SN(s)${newProducts > 0 ? ` e ${newProducts} produto(s) cadastrado(s)` : ""}`
          : `Recebimento completo com ${totalSNsRegistered} SN(s) registrado(s)${newProducts > 0 ? ` e ${newProducts} produto(s) cadastrado(s) automaticamente` : ""}`,
        changed_by: user?.id,
      });
    },
    onSuccess: () => {
      toast({ title: "Recebimento confirmado com sucesso!" });
      setSelectedPurchaseId(null);
      setReceivingProgress(0);
      setReceivingItems([]);
      setProcessing(false);
      setProgress(0);
      setTaskDetails(null, null);
      setStatus(null);

      queryClient.invalidateQueries({ queryKey: ["purchases"] });
      queryClient.invalidateQueries({ queryKey: ["purchases", companyId] });
      queryClient.invalidateQueries({ queryKey: ["purchases-receiving"] });
      queryClient.invalidateQueries({ queryKey: ["stock-movements"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-products"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-products-stock"] });
      queryClient.invalidateQueries({ queryKey: ["create-purchase-serials"] });
      queryClient.invalidateQueries({ queryKey: ["purchase-items-receiving", selectedPurchaseId] });
      queryClient.invalidateQueries({ queryKey: ["purchase-receiving-history", selectedPurchaseId] });
    },
    onError: (error: any) => {
      toast({ title: "Erro ao confirmar recebimento", description: error.message, variant: "destructive" });
      setReceivingProgress(0);
      setProcessing(false);
      setProgress(0);
      setStatus(null);
    },

  });

  // Move pending receiving records into stock (only used in the "partial" tab)
  const finalizeToStockMutation = useMutation({
    mutationFn: async (purchaseId: string) => {
      const purchase = pendingPurchases.find((p) => p.id === purchaseId);
      const targetCompanyId = (purchase as any)?.company_id || companyId;

      // 1) Fetch ALL pending receipts for this purchase (explicit SELECT — do not rely on UPDATE returning)
      const { data: pending, error: pendingErr } = await (supabase as any)
        .from("purchase_receiving")
        .select("id, purchase_item_id, product_id, quantidade_recebida, serial_numbers")
        .eq("purchase_id", purchaseId)
        .eq("estoque_confirmado", false);
      if (pendingErr) throw pendingErr;
      if (!pending || pending.length === 0) {
        throw new Error("Não há recebimentos pendentes para lançar no estoque.");
      }

      // 2) Process every pending record — do NOT abort on the first one
      const processedIds: string[] = [];
      const errors: string[] = [];

      for (const rec of pending) {
        try {
          if (!rec.product_id || !rec.quantidade_recebida) {
            // Nothing to move to stock, but still mark as confirmed so it doesn't linger
            processedIds.push(rec.id);
            continue;
          }

          // Persist SNs captured on the receiving record
          const sns: string[] = Array.isArray(rec.serial_numbers)
            ? rec.serial_numbers.filter((s: any) => typeof s === "string" && s.trim())
            : [];
          if (sns.length > 0) {
            const inserts = sns.map((sn: string) => ({
              product_id: rec.product_id!,
              company_id: targetCompanyId,
              serial_number: sn,
              status: "disponivel" as const,
            }));
            const { error: snErr } = await supabase.from("product_serial_numbers").insert(inserts);
            // Duplicate SNs shouldn't halt the whole batch
            if (snErr && !/duplicate|unique/i.test(snErr.message || "")) throw snErr;
          }

          // Register stock movement
          const { error: smErr } = await supabase.from("stock_movements").insert({
            company_id: targetCompanyId,
            product_id: rec.product_id,
            type: purchase?.tipo === "importacao" ? "importacao" : "compra",
            quantity: rec.quantidade_recebida,
            reference_id: purchaseId,
            created_by: user?.id,
            notes: `Entrada em estoque a partir de recebimento parcial`,
          } as any);
          if (smErr) throw smErr;

          processedIds.push(rec.id);
        } catch (e: any) {
          errors.push(`Recebimento ${rec.id?.slice(0, 8)}: ${e?.message || "erro"}`);
        }
      }

      // 3) Mark all successfully processed receiving rows as confirmed
      if (processedIds.length > 0) {
        const { error: updErr } = await (supabase as any)
          .from("purchase_receiving")
          .update({
            estoque_confirmado: true,
            data_confirmacao_estoque: new Date().toISOString(),
          })
          .in("id", processedIds);
        if (updErr) throw updErr;
      }

      // 4) Update purchase status if fully received
      const { data: allItems } = await supabase
        .from("purchase_items")
        .select("id, quantity, received_quantity")
        .eq("purchase_id", purchaseId);
      const allFullyReceived = (allItems || []).every(
        (it: any) => Number(it.received_quantity || 0) >= Number(it.quantity || 0)
      );
      if (allFullyReceived) {
        await supabase.from("purchases").update({ status: "recebido" }).eq("id", purchaseId);
        await supabase.from("purchase_status_history").insert({
          purchase_id: purchaseId,
          status: "recebido",
          observacao: `Itens lançados no estoque (${processedIds.length} recebimento(s))`,
          changed_by: user?.id,
        });
      }

      if (errors.length > 0) {
        throw new Error(
          `Processados: ${processedIds.length}. Falhas: ${errors.length}. ${errors.join(" | ")}`
        );
      }

      return { processed: processedIds.length };
    },
    onSuccess: (res: any) => {
      toast({
        title: "Itens lançados no estoque com sucesso!",
        description: res?.processed ? `${res.processed} item(ns) processado(s).` : undefined,
      });
      queryClient.invalidateQueries({ queryKey: ["purchases"] });
      queryClient.invalidateQueries({ queryKey: ["purchases-receiving"] });
      queryClient.invalidateQueries({ queryKey: ["stock-movements"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-products"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-products-stock"] });
      queryClient.invalidateQueries({ queryKey: ["list-receiving-history"] });
      queryClient.invalidateQueries({ queryKey: ["product-serials"] });
    },
    onError: (err: any) => {
      toast({ title: "Erro ao lançar no estoque", description: err.message, variant: "destructive" });
      queryClient.invalidateQueries({ queryKey: ["purchases-receiving"] });
      queryClient.invalidateQueries({ queryKey: ["list-receiving-history"] });
    },
  });

  // Reverte o recebimento de uma compra (estorna estoque, limpa recebimentos e zera quantidades recebidas)
  const revertReceivingMutation = useMutation({
    mutationFn: async (purchaseId: string) => {
      const { data, error } = await (supabase as any).rpc("revert_purchase_receiving", {
        p_purchase_id: purchaseId,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: (res: any) => {
      toast({
        title: "Recebimento revertido",
        description: res?.quantidade_estornada
          ? `${res.quantidade_estornada} unidade(s) estornada(s) do estoque.`
          : "A compra voltou para pendente de recebimento.",
      });
      setRevertPurchaseId(null);
      queryClient.invalidateQueries({ queryKey: ["purchases"] });
      queryClient.invalidateQueries({ queryKey: ["purchases-receiving"] });
      queryClient.invalidateQueries({ queryKey: ["purchases-receiving-divergent"] });
      queryClient.invalidateQueries({ queryKey: ["stock-movements"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-products"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-products-stock"] });
      queryClient.invalidateQueries({ queryKey: ["list-receiving-history"] });
      queryClient.invalidateQueries({ queryKey: ["purchase-items-receiving"] });
      queryClient.invalidateQueries({ queryKey: ["purchase-receiving-history"] });
    },
    onError: (err: any) => {
      toast({ title: "Erro ao reverter recebimento", description: err?.message || "Tente novamente", variant: "destructive" });
    },
  });

  // ── RECEBIMENTO EM LOTE ──
  // Recebe integralmente todas as compras selecionadas na listagem.
  const batchReceiveMutation = useMutation({
    mutationFn: async (purchaseIds: string[]) => {
      const okList: string[] = [];
      const errors: string[] = [];
      const now = new Date().toISOString();

      setProcessing(true);
      setProgress(0);
      setStatus("Recebimento em lote...");

      let done = 0;
      for (const pid of purchaseIds) {
        const purchase: any = pendingPurchases.find((p: any) => p.id === pid);
        setTaskDetails(pid, purchase?.supplier_name || "Compra");
        try {
          const targetCompanyId = purchase?.company_id || companyId;

          const { data: items, error: itemsErr } = await supabase
            .from("purchase_items")
            .select("*")
            .eq("purchase_id", pid);
          if (itemsErr) throw itemsErr;

          for (const it of (items || []) as any[]) {
            const qty = Number(it.quantity || 0);
            const already = Number(it.received_quantity || 0);
            const remaining = qty - already;

            let productId: string | null = it.product_id;
            if (!productId) {
              const { data: newProduct, error: createErr } = await supabase
                .from("products")
                .insert({
                  company_id: targetCompanyId,
                  name: it.product_name,
                  unit: it.unit || "un",
                  cost: it.unit_cost,
                  price: 0,
                  stock_quantity: 0,
                  sku: it.sku || null,
                  codigo_fiscal: it.sku || null,
                  ncm: it.ncm || null,
                  cfop: it.cfop || null,
                  cest: it.cest || null,
                } as any)
                .select("id")
                .single();
              if (createErr) throw createErr;
              productId = newProduct.id;
              await supabase.from("purchase_items").update({ product_id: productId }).eq("id", it.id);
            }

            if (remaining <= 0) continue;

            if (productId) {
              const { error: smErr } = await supabase.from("stock_movements").insert({
                company_id: targetCompanyId,
                product_id: productId,
                type: purchase?.tipo === "importacao" ? "importacao" : "compra",
                quantity: remaining,
                unit_cost: it.unit_cost,
                reference_id: pid,
                created_by: user?.id,
                notes: `Recebimento em lote - ${remaining} un de ${it.product_name}`,
              } as any);
              if (smErr) throw new Error(`Estoque de ${it.product_name}: ${smErr.message}`);

              const { error: prErr } = await (supabase as any).from("purchase_receiving").insert({
                purchase_id: pid,
                purchase_item_id: it.id,
                product_id: productId,
                company_id: targetCompanyId,
                quantidade_recebida: remaining,
                fornecedor: purchase?.supplier_name || null,
                transportadora: purchase?.transportadora || null,
                condicao: "sem_avaria",
                data_recebimento: now,
                recebido_por: user?.id,
                serial_numbers: [],
                estoque_confirmado: true,
                data_confirmacao_estoque: now,
              });
              if (prErr) throw new Error(`Registro de ${it.product_name}: ${prErr.message}`);
            }

            const { error: itemUpdErr } = await supabase
              .from("purchase_items")
              .update({ received_quantity: qty })
              .eq("id", it.id);
            if (itemUpdErr) throw new Error(`Item ${it.product_name}: ${itemUpdErr.message}`);
          }

          // Confirma no estoque recebimentos parciais que ainda estavam pendentes
          const { data: pendingRecs } = await (supabase as any)
            .from("purchase_receiving")
            .select("id, product_id, quantidade_recebida, serial_numbers")
            .eq("purchase_id", pid)
            .eq("estoque_confirmado", false);

          const confirmedIds: string[] = [];
          for (const rec of (pendingRecs || []) as any[]) {
            if (rec.product_id && Number(rec.quantidade_recebida || 0) > 0) {
              const sns: string[] = Array.isArray(rec.serial_numbers)
                ? rec.serial_numbers.filter((s: any) => typeof s === "string" && s.trim())
                : [];
              if (sns.length > 0) {
                const { error: snErr } = await supabase.from("product_serial_numbers").insert(
                  sns.map((sn) => ({
                    product_id: rec.product_id,
                    company_id: (purchase?.company_id || companyId) as string,
                    serial_number: sn,
                    status: "disponivel" as const,
                  }))
                );
                if (snErr && !/duplicate|unique/i.test(snErr.message || "")) throw snErr;
              }
              const { error: smErr } = await supabase.from("stock_movements").insert({
                company_id: purchase?.company_id || companyId,
                product_id: rec.product_id,
                type: purchase?.tipo === "importacao" ? "importacao" : "compra",
                quantity: rec.quantidade_recebida,
                reference_id: pid,
                created_by: user?.id,
                notes: "Entrada em estoque a partir de recebimento parcial (lote)",
              } as any);
              if (smErr) throw smErr;
            }
            confirmedIds.push(rec.id);
          }
          if (confirmedIds.length > 0) {
            await (supabase as any)
              .from("purchase_receiving")
              .update({ estoque_confirmado: true, data_confirmacao_estoque: now })
              .in("id", confirmedIds);
          }

          const { error: statusErr } = await supabase
            .from("purchases")
            .update({ status: "recebido" })
            .eq("id", pid);
          if (statusErr) throw new Error(statusErr.message);

          await supabase.from("purchase_status_history").insert({
            purchase_id: pid,
            status: "recebido",
            observacao: "Recebimento em lote: itens recebidos integralmente e lançados no estoque",
            changed_by: user?.id,
          });

          okList.push(pid);
        } catch (e: any) {
          errors.push(`${purchase?.supplier_name || pid.slice(0, 8)}: ${e?.message || "erro"}`);
        }
        done++;
        setProgress(Math.round((done / purchaseIds.length) * 100));
      }

      return { ok: okList.length, errors };
    },
    onSuccess: (res: any) => {
      setProcessing(false);
      setProgress(0);
      setTaskDetails(null, null);
      setStatus(null);
      setBatchSelectedIds([]);
      setBatchConfirmOpen(false);
      if (res.errors.length > 0) {
        toast({
          title: `Lote concluído com ${res.errors.length} falha(s)`,
          description: `${res.ok} compra(s) recebida(s). ${res.errors.join(" | ")}`,
          variant: "destructive",
        });
      } else {
        toast({ title: `Recebimento em lote concluído`, description: `${res.ok} compra(s) recebida(s) e lançada(s) no estoque.` });
      }
      queryClient.invalidateQueries({ queryKey: ["purchases"] });
      queryClient.invalidateQueries({ queryKey: ["purchases-receiving"] });
      queryClient.invalidateQueries({ queryKey: ["stock-movements"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-products"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-products-stock"] });
      queryClient.invalidateQueries({ queryKey: ["list-receiving-history"] });
      queryClient.invalidateQueries({ queryKey: ["product-serials"] });
    },
    onError: (err: any) => {
      setProcessing(false);
      setProgress(0);
      setStatus(null);
      toast({ title: "Erro no recebimento em lote", description: err.message, variant: "destructive" });
      queryClient.invalidateQueries({ queryKey: ["purchases-receiving"] });
    },
  });





  const inputCls = cn(isDark ? "bg-white/10 border-white/20 text-white placeholder:text-slate-400" : "");
  const cardCls = cn("border", isDark ? "bg-white/5 border-white/10" : "border-border");

  // ── RECEIVING DETAIL VIEW ──
  if (selectedPurchaseId) {
    const purchase = pendingPurchases.find((p) => p.id === selectedPurchaseId);
    const checkedItems = receivingItems.filter(i => i.checked && i.remaining > 0);
    const totalSNs = receivingItems.reduce((s, i) => s + i.serialNumbers.length + (i.alreadyReceivedSerialNumbers?.length || 0), 0);
    const totalExpectedSNs = receivingItems.reduce((s, i) => s + (i.trackBySN ? i.quantity : 0), 0);
    const allSNsComplete = receivingItems.every(i => !i.trackBySN || (i.serialNumbers.length + (i.alreadyReceivedSerialNumbers?.length || 0)) >= i.quantity);
    
    // Items that will be fully received after this confirmation
    const itemsCompletingNow = checkedItems.filter(i => (i.already_received + getReceivedCount(i)) >= i.quantity).length;
    const itemsAlreadyComplete = receivingItems.filter(i => i.already_received >= i.quantity).length;
    const fullyReceivedCount = itemsAlreadyComplete + itemsCompletingNow;

    const someIncomplete = checkedItems.some(i => getReceivedCount(i) < i.remaining);
    const canConfirm = checkedItems.length > 0 && checkedItems.every(i => getReceivedCount(i) > 0);
    const isPartial = (checkedItems.length + itemsAlreadyComplete) < receivingItems.length || someIncomplete;


    return (
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => { setSelectedPurchaseId(null); setReceivingItems([]); }}
            className={cn(isDark && "hover:bg-white/10")}
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h3 className={cn("text-lg font-bold", theme.textPrimary)}>
              Recebimento de Mercadoria
            </h3>
            <p className={cn("text-sm", theme.textSecondary)}>
              {purchase?.supplier_name || "Sem fornecedor"} · {purchase?.data_pedido
                ? format(new Date(purchase.data_pedido + "T12:00:00"), "dd/MM/yyyy", { locale: ptBR })
                : "-"}
            </p>
          </div>
        </div>

        {/* Purchase info */}
        {purchase && (
          <Card className={cardCls}>
            <CardContent className="p-4 space-y-2">
              <h4 className={cn("text-sm font-semibold flex items-center gap-2", theme.textPrimary)}>
                <Package className="h-4 w-4" /> Dados da Compra
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
                <div>
                  <p className={cn("text-xs opacity-70", theme.textSecondary)}>Fornecedor</p>
                  <p className={cn("font-medium", theme.textPrimary)}>{purchase.supplier_name || "-"}</p>
                </div>
                <div>
                  <p className={cn("text-xs opacity-70", theme.textSecondary)}>Tipo</p>
                  <p className={cn("font-medium", theme.textPrimary)}>{purchase.tipo === "importacao" ? "Importação" : "Nacional"}</p>
                </div>
                <div>
                  <p className={cn("text-xs opacity-70", theme.textSecondary)}>Data do Pedido</p>
                  <p className={cn("font-medium", theme.textPrimary)}>
                    {purchase.data_pedido ? format(new Date(purchase.data_pedido + "T12:00:00"), "dd/MM/yyyy", { locale: ptBR }) : "-"}
                  </p>
                </div>
                <div>
                  <p className={cn("text-xs opacity-70", theme.textSecondary)}>Valor Total</p>
                  <p className={cn("font-bold", theme.accent)}>R$ {Number(purchase.total).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</p>
                </div>
                {(purchase as any).invoice_number && (
                  <div>
                    <p className={cn("text-xs opacity-70", theme.textSecondary)}>Nota Fiscal</p>
                    <p className={cn("font-medium", theme.textPrimary)}>
                      {(purchase as any).nota_url ? (
                        <button
                          type="button"
                          onClick={() => openMedia((purchase as any).nota_url, `Nota Fiscal ${purchase.invoice_number}`)}
                          className="text-blue-400 hover:underline"
                        >
                          {(purchase as any).invoice_number}
                        </button>
                      ) : (purchase as any).invoice_number}
                    </p>
                  </div>
                )}
                {Number((purchase as any).icms_aliquota) > 0 && (
                  <div>
                    <p className={cn("text-xs opacity-70", theme.textSecondary)}>ICMS Alíquota</p>
                    <p className={cn("font-medium", theme.textPrimary)}>{Number((purchase as any).icms_aliquota)}%</p>
                  </div>
                )}
                {Number((purchase as any).icms_valor) > 0 && (
                  <div>
                    <p className={cn("text-xs opacity-70", theme.textSecondary)}>ICMS Valor</p>
                    <p className={cn("font-medium", theme.textPrimary)}>R$ {Number((purchase as any).icms_valor).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</p>
                  </div>
                )}
                {purchase.tipo === "importacao" && (purchase as any).bl_number && (
                  <div>
                    <p className={cn("text-xs opacity-70", theme.textSecondary)}>BL</p>
                    <p className={cn("font-medium", theme.textPrimary)}>{(purchase as any).bl_number}</p>
                  </div>
                )}
                {purchase.notes && (
                  <div className="col-span-2 sm:col-span-4">
                    <p className={cn("text-xs opacity-70", theme.textSecondary)}>Observações</p>
                    <p className={cn("font-medium", theme.textPrimary)}>{purchase.notes}</p>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Summary */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Card className={cardCls}>
            <CardContent className="p-3 text-center">
              <p className={cn("text-2xl font-bold", theme.textPrimary)}>{receivingItems.length}</p>
              <p className={cn("text-xs", theme.textSecondary)}>Itens do Pedido</p>
            </CardContent>
          </Card>
          <Card className={cardCls}>
            <CardContent className="p-3 text-center">
              <p className={cn("text-2xl font-bold", isDark ? "text-emerald-300" : "text-emerald-600")}>
                {fullyReceivedCount}
              </p>
              <p className={cn("text-xs", theme.textSecondary)}>Itens Completos</p>
              <p className="text-[10px] opacity-60">({itemsAlreadyComplete} já + {itemsCompletingNow} novos)</p>
            </CardContent>
          </Card>
          <Card className={cardCls}>
            <CardContent className="p-3 text-center">
              <p className={cn("text-2xl font-bold", isDark ? "text-blue-300" : "text-blue-600")}>{totalSNs}</p>
              <p className={cn("text-xs", theme.textSecondary)}>SNs Registrados</p>
            </CardContent>
          </Card>
          <Card className={cardCls}>
            <CardContent className="p-3 text-center">
              <p className={cn("text-2xl font-bold", allSNsComplete ? (isDark ? "text-emerald-300" : "text-emerald-600") : (isDark ? "text-slate-200" : "text-slate-700"))}>
                {totalSNs}/{totalExpectedSNs}
              </p>
              <p className={cn("text-xs", theme.textSecondary)}>Total de SNs</p>
            </CardContent>
          </Card>
        </div>

        {/* Search bar for items */}
        <div className="relative">
          <Search className={cn("absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4", theme.textSecondary)} />
          <Input
            value={itemSearchTerm}
            onChange={(e) => { setItemSearchTerm(e.target.value); setCurrentPage(1); }}
            placeholder="Pesquisar item por nome, SKU ou NCM..."
            className={cn("pl-9", inputCls)}
          />
        </div>

        {(() => {
          const displayedItems = receivingItems.filter(item => {
            // Em recebimentos parciais (aba "parcial"), ocultamos itens que já foram totalmente recebidos
            if (isPartialMode) {
              return item.already_received < item.quantity;
            }
            return true;
          });

          const filteredItems = displayedItems.filter((item) => {
            const term = itemSearchTerm.trim().toLowerCase();
            if (!term) return true;
            return (
              item.product_name?.toLowerCase().includes(term) ||
              item.stock_name?.toLowerCase().includes(term) ||
              item.product_sku?.toLowerCase().includes(term) ||
              item.nf_sku?.toLowerCase().includes(term) ||
              item.ncm?.toLowerCase().includes(term)
            );
          });

          const selectableItems = filteredItems.filter(item => item.remaining > 0);
          const isAllSelected = selectableItems.length > 0 && selectableItems.every(item => item.checked);

          // "Selecionar todos" só é acionado por decisão explícita do usuário.
          const toggleSelectAll = (checked: boolean) => {
            setReceivingItems(prev => {
              const filteredIds = new Set(selectableItems.map(i => i.id));
              return prev.map(item =>
                filteredIds.has(item.id) && item.remaining > 0 ? { ...item, checked } : item
              );
            });
          };

          const totalPages = Math.max(1, Math.ceil(filteredItems.length / ITEMS_PER_PAGE));
          const safePage = Math.min(currentPage, totalPages);
          const pagedItems = filteredItems.slice((safePage - 1) * ITEMS_PER_PAGE, safePage * ITEMS_PER_PAGE);
          return (
            <>
        {/* Selection Bar */}
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2">
            <Checkbox
              checked={isAllSelected}
              disabled={selectableItems.length === 0}
              onCheckedChange={(checked) => toggleSelectAll(checked === true)}
              className={cn(isDark && "border-white/30 data-[state=checked]:bg-emerald-500 data-[state=checked]:border-emerald-500")}
            />
            <span className={cn("text-xs font-medium", theme.textPrimary)}>
              {isAllSelected ? "Desmarcar todos" : "Selecionar todos os itens filtrados"}
            </span>
          </div>
          {filteredItems.some(i => i.checked) && (
            <p className={cn("text-[10px] uppercase tracking-wider font-bold", isDark ? "text-emerald-400" : "text-emerald-600")}>
              {filteredItems.filter(i => i.checked).length} selecionado(s)
            </p>
          )}
        </div>

        {/* Items list */}
        <div className="space-y-2">
          {pagedItems
            .map((item) => {
            const isExpanded = expandedItem === item.id;
            const missingReceivedSNCount = Math.max(0, item.already_received - item.alreadyReceivedSerialNumbers.length);
            const fullyReceived = item.already_received >= item.quantity && item.quantity > 0;
            const partiallyReceived = item.already_received > 0 && !fullyReceived;
            const statusStripe = fullyReceived
              ? "before:absolute before:inset-y-0 before:left-0 before:w-1.5 before:bg-emerald-500"
              : partiallyReceived
                ? "before:absolute before:inset-y-0 before:left-0 before:w-1.5 before:bg-blue-500"
                : "";
            return (
              <div
                key={item.id}
                className={cn(
                  "relative rounded-lg border overflow-hidden transition-all",
                  statusStripe,
                  fullyReceived
                    ? isDark ? "border-emerald-500/40 bg-emerald-500/10" : "border-emerald-400 bg-emerald-100"
                    : partiallyReceived
                      ? isDark ? "border-blue-500/40 bg-blue-500/10" : "border-blue-300 bg-blue-50"
                      : item.checked
                        ? isDark ? "border-emerald-500/30 bg-emerald-500/5" : "border-emerald-300 bg-emerald-50"
                        : isDark ? "border-white/10 bg-white/5" : "border-border"
                )}
              >
                {/* Item header */}
                <div
                  className="flex items-center gap-3 p-3 cursor-pointer"
                  onClick={() => setExpandedItem(isExpanded ? null : item.id)}
                >
                  <Checkbox
                    checked={item.checked}
                    disabled={item.remaining <= 0}
                    onCheckedChange={() => toggleItemChecked(item.id)}
                    onClick={(e) => e.stopPropagation()}
                    className={cn(isDark && "border-white/30 data-[state=checked]:bg-emerald-500 data-[state=checked]:border-emerald-500")}
                  />
                  <div className="flex-1 min-w-0">
                    {item.stock_name ? (
                      <>
                        <p className={cn("font-medium text-sm truncate", theme.textPrimary)}>
                          {item.stock_name}
                        </p>
                        <p className={cn("text-xs truncate", theme.textSecondary)} title={item.product_name}>
                          <span className="opacity-70">NF:</span> {item.product_name}
                        </p>
                      </>
                    ) : (
                      <p className={cn("font-medium text-sm truncate", theme.textPrimary)}>
                        {item.product_name}
                      </p>
                    )}
                    <div className="flex items-center gap-3 mt-0.5 flex-wrap">
                      <span className={cn("text-xs", theme.textSecondary)}>
                        Qtd: {item.quantity} {item.unit || "un"}
                      </span>
                      {item.already_received > 0 && (
                        <Badge className="text-[10px] px-1.5 py-0 bg-blue-500/20 text-blue-400">
                          Já recebido: {item.already_received}
                        </Badge>
                      )}
                      <Badge className={cn("text-[10px] px-1.5 py-0", isDark ? "bg-white/10 text-slate-200 border border-white/10" : "bg-slate-100 text-slate-700 border border-slate-200")}>
                        Faltam: {item.remaining}
                      </Badge>
                      <Badge 
                        className={cn(
                          "text-[10px] px-1.5 py-0 border",
                          item.serialNumbers.length >= item.remaining
                            ? isDark ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30" : "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : isDark ? "bg-white/10 text-slate-200 border-white/10" : "bg-slate-100 text-slate-700 border-slate-200"
                        )}
                      >
                        {item.serialNumbers.length}/{item.remaining} SN
                      </Badge>
                      {!item.product_id && (
                        <Badge variant="outline" className={cn("text-[10px]", isDark ? "border-blue-500/40 text-blue-300" : "border-blue-300 text-blue-600")}>
                          Novo produto
                        </Badge>
                      )}
                    </div>
                  </div>
                  {isExpanded ? (
                    <ChevronDown className={cn("h-4 w-4 shrink-0", theme.textSecondary)} />
                  ) : (
                    <ChevronRight className={cn("h-4 w-4 shrink-0", theme.textSecondary)} />
                  )}
                </div>

                {/* Expanded: redesigned receiving layout */}
                {isExpanded && (() => {
                  const receivedCount = getReceivedCount(item);
                  const totalNeeded = item.quantity;
                  const pct = totalNeeded > 0 ? Math.min(100, Math.round(((item.already_received + receivedCount) / totalNeeded) * 100)) : 0;
                  const hasLogicError = (item.already_received + receivedCount) >= item.quantity && item.remaining > 0 && item.checked;
                  const sectionBar = cn(
                    "flex items-center px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider rounded-t-sm",
                    isDark ? "bg-white/[0.04] text-slate-300 border-b border-white/5" : "bg-slate-100 text-slate-600 border-b border-slate-200"
                  );
                  const sectionBody = cn(
                    "p-2.5 rounded-b-sm border border-t-0",
                    isDark ? "border-white/10 bg-transparent" : "border-slate-200 bg-white"
                  );
                  return (
                    <div className={cn("border-t px-2.5 pb-2.5 pt-2.5 space-y-2", isDark ? "border-white/10 bg-white/[0.01]" : "border-border bg-slate-50/40")}>
                      {/* Top summary bar */}
                      <div className={cn("rounded-sm border px-2.5 py-2 grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-x-3 gap-y-1", isDark ? "border-white/10 bg-white/[0.02]" : "border-slate-200 bg-white")}>
                        <div className="col-span-2 min-w-0">
                          <p className={cn("text-[9px] uppercase tracking-wide", theme.textSecondary)}>Produto</p>
                          <p className={cn("font-medium text-xs truncate", theme.textPrimary)} title={item.stock_name || item.product_name}>
                            {item.stock_name || item.product_name}
                          </p>
                          {item.stock_name && (
                            <p className={cn("text-[10px] truncate", theme.textSecondary)} title={item.product_name}>NF: {item.product_name}</p>
                          )}
                        </div>
                        <div>
                          <p className={cn("text-[9px] uppercase tracking-wide", theme.textSecondary)}>NF-e</p>
                          <p className={cn("font-medium text-xs", theme.textPrimary)}>{(purchase as any)?.invoice_number || "—"}</p>
                        </div>
                        <div className="min-w-0">
                          <p className={cn("text-[9px] uppercase tracking-wide", theme.textSecondary)}>Fornecedor</p>
                          <p className={cn("font-medium text-xs truncate", theme.textPrimary)} title={purchase?.supplier_name || ""}>
                            {purchase?.supplier_name || "—"}
                          </p>
                        </div>
                        <div>
                          <p className={cn("text-[9px] uppercase tracking-wide", theme.textSecondary)}>Conferência</p>
                          <div className="flex items-center gap-1.5">
                            <div className={cn("h-1 flex-1 rounded-full overflow-hidden", isDark ? "bg-white/10" : "bg-slate-200")}>
                              <div className="h-full bg-emerald-500" style={{ width: `${pct}%` }} />
                            </div>
                            <span className={cn("text-[10px] font-semibold", theme.textPrimary)}>{item.already_received + receivedCount}/{totalNeeded}</span>
                          </div>
                        </div>
                      </div>


                      {/* Section: VÍNCULO COM ESTOQUE */}
                      <div>
                        <div className={sectionBar}>Vínculo com Estoque</div>
                        <div className={sectionBody}>
                          {linkingItemId === item.id ? (
                            <div className="space-y-2">
                              <div className="relative">
                                <Search className={cn("absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5", theme.textSecondary)} />
                                <Input
                                  autoFocus
                                  value={productLinkSearch}
                                  onChange={(e) => setProductLinkSearch(e.target.value)}
                                  placeholder="Buscar por nome, SKU ou código de barras..."
                                  className={cn("h-8 pl-7 text-xs", inputCls)}
                                />
                              </div>
                              <div className={cn(
                                "max-h-52 overflow-y-auto rounded-md border",
                                isDark ? "bg-[#111111] border-white/10" : "bg-white border-slate-200"
                              )}>
                                {filteredLinkableProducts.length === 0 ? (
                                  <div className={cn("text-xs px-2 py-3 text-center", theme.textSecondary)}>
                                    Nenhum produto encontrado
                                  </div>
                                ) : (
                                  filteredLinkableProducts.map((p: any) => {
                                    const isSel = p.id === selectedLinkProductId;
                                    return (
                                      <button
                                        key={p.id}
                                        type="button"
                                        onClick={() => setSelectedLinkProductId(p.id)}
                                        className={cn(
                                          "w-full text-left px-2 py-1.5 text-xs flex items-center justify-between gap-2 transition-colors",
                                          isSel
                                            ? (isDark ? "bg-emerald-500/20 text-emerald-300" : "bg-emerald-100 text-emerald-800")
                                            : (isDark ? "hover:bg-white/5 text-white" : "hover:bg-slate-100 text-slate-800")
                                        )}
                                      >
                                        <span className="truncate">{p.name}</span>
                                        {p.sku && <span className="font-mono opacity-70 shrink-0">{p.sku}</span>}
                                      </button>
                                    );
                                  })
                                )}
                              </div>
                              <div className="flex items-center gap-2 justify-end">
                                <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={cancelLinking}>
                                  Cancelar
                                </Button>
                                <Button
                                  size="sm"
                                  className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                                  disabled={!selectedLinkProductId || linkProductMutation.isPending}
                                  onClick={() => linkProductMutation.mutate({ itemId: item.id, productId: selectedLinkProductId })}
                                >
                                  Vincular
                                </Button>
                              </div>
                            </div>
                          ) : item.product_id ? (
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <div className="flex items-center gap-2 min-w-0">
                                <Badge variant="outline" className={cn("text-xs", isDark ? "border-emerald-500/40 text-emerald-300" : "border-emerald-300 text-emerald-700")}>
                                  ✓ {item.stock_name || linkedProductNameMap[item.product_id] || "Vinculado"}
                                </Badge>
                              </div>
                              <div className="flex items-center gap-1">
                                <Button
                                  variant="ghost" size="sm"
                                  className={cn("h-7 text-xs gap-1", isDark ? "text-sky-300 hover:bg-white/10" : "text-sky-700 hover:bg-sky-50")}
                                  onClick={() => startLinking(item.id, item.product_id)}
                                >
                                  <Pencil className="h-3.5 w-3.5" /> Trocar vínculo
                                </Button>
                                <Button
                                  variant="ghost" size="sm"
                                  className={cn("h-7 text-xs gap-1", isDark ? "text-rose-300 hover:bg-white/10" : "text-rose-700 hover:bg-rose-50")}
                                  disabled={unlinkProductMutation.isPending}
                                  onClick={() => {
                                    if (confirm("Remover vínculo deste item com o estoque?")) {
                                      unlinkProductMutation.mutate(item.id);
                                    }
                                  }}
                                >
                                  <Link2Off className="h-3.5 w-3.5" /> Remover vínculo
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <p className={cn("text-xs", isDark ? "text-blue-300" : "text-blue-600")}>
                                <Package className="h-3 w-3 inline mr-1" />
                                Sem vínculo. Selecione um produto existente ou confirme para cadastrar automaticamente.
                              </p>
                              <Button
                                size="sm"
                                className="h-7 text-xs gap-1 bg-emerald-600 hover:bg-emerald-700 text-white"
                                onClick={() => startLinking(item.id)}
                              >
                                <Link2 className="h-3.5 w-3.5" /> Vincular a produto existente
                              </Button>
                            </div>
                          )}
                        </div>
                      </div>



                      {/* Section: DADOS DO PRODUTO */}
                      <div>
                        <div className={sectionBar}>Dados do Produto</div>
                        <div className={sectionBody}>
                          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-2">
                            <div>
                              <label className={cn("text-[9px] uppercase tracking-wide block", isDark ? "text-emerald-300" : "text-emerald-700")}>Código (Sistema)</label>
                              <Input
                                value={item.product_sku}
                                onChange={(e) => updateItemField(item.id, "product_sku", e.target.value)}
                                placeholder="SKU"
                                className={cn("h-7 text-xs font-medium", inputCls, isDark ? "border-emerald-500/40" : "border-emerald-300")}
                              />
                            </div>
                            <div>
                              <label className={cn("text-[9px] uppercase tracking-wide block", isDark ? "text-amber-300" : "text-amber-700")}>Código da NF</label>
                              <Input
                                value={item.nf_sku}
                                readOnly
                                placeholder="—"
                                className={cn("h-7 text-xs font-medium bg-transparent border-dashed cursor-not-allowed", isDark ? "text-amber-100 border-amber-500/40" : "border-amber-300")}
                              />
                            </div>
                            <div>
                              <label className={cn("text-[9px] uppercase tracking-wide block", theme.textSecondary)}>NCM</label>
                              <Input value={item.ncm} onChange={(e) => updateItemField(item.id, "ncm", e.target.value)} placeholder="00000000" className={cn("h-7 text-xs", inputCls)} />
                            </div>
                            <div>
                              <label className={cn("text-[9px] uppercase tracking-wide block", theme.textSecondary)}>CFOP</label>
                              <Input value={item.cfop} onChange={(e) => updateItemField(item.id, "cfop", e.target.value)} placeholder="0000" className={cn("h-7 text-xs", inputCls)} />
                            </div>
                            <div>
                              <label className={cn("text-[9px] uppercase tracking-wide block", theme.textSecondary)}>CEST</label>
                              <Input value={item.cest} onChange={(e) => updateItemField(item.id, "cest", e.target.value)} placeholder="opcional" className={cn("h-7 text-xs", inputCls)} />
                            </div>
                            <div>
                              <label className={cn("text-[9px] uppercase tracking-wide block", theme.textSecondary)}>Unidade</label>
                              <div className={cn("h-7 flex items-center px-2 rounded-md border text-xs font-medium", isDark ? "border-white/10 bg-white/5 text-slate-100" : "border-slate-200 bg-slate-50 text-slate-800")}>
                                {item.unit || "UN"}
                              </div>
                            </div>
                          </div>

                          {item.product_sku && item.nf_sku && item.product_sku !== item.nf_sku && (
                            <p className={cn("text-[10px] mt-1.5", isDark ? "text-amber-400" : "text-amber-600")}>
                              ⚠ Divergência entre o código do sistema e o código da NF-e — o código do sistema será mantido.
                            </p>
                          )}
                        </div>
                      </div>


                      {/* Grid: CONTROLE + CONFERÊNCIA */}
                      <div className="grid grid-cols-1 lg:grid-cols-5 gap-2">
                        {/* CONTROLE DO PRODUTO */}
                        <div className="lg:col-span-2">
                          <div className={sectionBar}>Controle do Produto</div>
                          <div className={cn(sectionBody, "space-y-1.5")}>
                            <button
                              type="button"
                              onClick={() => { if (!item.trackBySN) toggleTrackBySN(item.id); }}
                              className={cn(
                                "w-full text-left rounded-sm border px-2 py-1.5 flex gap-2 transition-colors",
                                item.trackBySN
                                  ? (isDark ? "border-blue-500/60 bg-blue-500/10" : "border-blue-400 bg-blue-50")
                                  : (isDark ? "border-white/10 hover:border-white/20" : "border-slate-200 hover:border-slate-300")
                              )}
                            >
                              <div className={cn("h-3.5 w-3.5 mt-0.5 rounded-full border-2 flex items-center justify-center shrink-0", item.trackBySN ? "border-blue-500" : (isDark ? "border-white/30" : "border-slate-400"))}>
                                {item.trackBySN && <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />}
                              </div>
                              <div className="min-w-0">
                                <p className={cn("text-xs font-medium", item.trackBySN ? (isDark ? "text-blue-300" : "text-blue-700") : theme.textPrimary)}>
                                  Controlar por Número de Série (SN)
                                </p>
                                <p className={cn("text-[10px] leading-tight mt-0.5", theme.textSecondary)}>
                                  SNs gravados no estoque e usados nas movimentações.
                                </p>
                              </div>
                            </button>

                            <button
                              type="button"
                              onClick={() => { if (item.trackBySN) toggleTrackBySN(item.id); }}
                              className={cn(
                                "w-full text-left rounded-sm border px-2 py-1.5 flex gap-2 transition-colors",
                                !item.trackBySN
                                  ? (isDark ? "border-blue-500/60 bg-blue-500/10" : "border-blue-400 bg-blue-50")
                                  : (isDark ? "border-white/10 hover:border-white/20" : "border-slate-200 hover:border-slate-300")
                              )}
                            >
                              <div className={cn("h-3.5 w-3.5 mt-0.5 rounded-full border-2 flex items-center justify-center shrink-0", !item.trackBySN ? "border-blue-500" : (isDark ? "border-white/30" : "border-slate-400"))}>
                                {!item.trackBySN && <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />}
                              </div>
                              <div className="min-w-0">
                                <p className={cn("text-xs font-medium", !item.trackBySN ? (isDark ? "text-blue-300" : "text-blue-700") : theme.textPrimary)}>
                                  Não controlar por Número de Série
                                </p>
                                <p className={cn("text-[10px] leading-tight mt-0.5", theme.textSecondary)}>
                                  Informe apenas a quantidade recebida.
                                </p>
                              </div>
                            </button>

                            {!item.trackBySN && (
                              <p className={cn("text-[10px] px-1", isDark ? "text-amber-300" : "text-amber-700")}>
                                ⚠ SNs não serão gravados no estoque.
                              </p>
                            )}
                          </div>
                        </div>


                        {/* CONFERÊNCIA */}
                        <div className="lg:col-span-3">
                          <div className={sectionBar}>
                            {item.trackBySN ? "Conferência dos Números de Série (SN)" : "Quantidade Recebida"}
                          </div>
                          <div className={cn(sectionBody, "space-y-3")}>
                            {item.trackBySN ? (
                              <>
                                <p className={cn("text-xs", theme.textSecondary)}>Bipe ou digite o número de série de cada unidade recebida.</p>

                                <div className="flex flex-wrap gap-2">
                                  <div className="relative flex-1 min-w-[220px]">
                                    <ScanLine className={cn("absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5", theme.textSecondary)} />
                                    <Input
                                      value={snInput}
                                      onChange={(e) => setSnInput(e.target.value)}
                                      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addSerialNumber(item.id); } }}
                                      placeholder="Digite ou bipe o SN..."
                                      className={cn("pl-8 h-9 text-sm", inputCls)}
                                      data-barcode-input="true"
                                    />
                                  </div>
                                  <Button size="sm" onClick={() => addSerialNumber(item.id)} className="h-9 gap-1.5 bg-gradient-to-b from-blue-500 to-blue-600 hover:from-blue-500 hover:to-blue-700 text-white shadow-sm shadow-blue-900/30 border border-blue-400/30">
                                    <Plus className="h-3.5 w-3.5" /> Adicionar
                                  </Button>
                                </div>

                                <div className="flex flex-wrap gap-2">
                                  <Button size="sm" variant="outline" onClick={() => { setImportingItemId(item.id); fileInputRef.current?.click(); }}
                                    className="h-8 gap-1.5 bg-violet-500/10 border-violet-500/30 text-violet-300 hover:bg-violet-500/20 hover:text-violet-200">
                                    <Upload className="h-3.5 w-3.5" /> Importar lista
                                  </Button>
                                  <Button size="sm" variant="outline" onClick={handleDownloadSNTemplate}
                                    className="h-8 gap-1.5 bg-emerald-500/10 border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/20 hover:text-emerald-300">
                                    <Download className="h-3.5 w-3.5" /> Baixar modelo
                                  </Button>
                                  <input ref={fileInputRef} type="file" accept=".xlsx,.xls,.csv" className="hidden"
                                    onChange={(e) => { const file = e.target.files?.[0]; if (file && importingItemId) { handleImportSNs(importingItemId, file); } e.target.value = ""; }} />
                                </div>

                                {item.already_received > 0 && item.alreadyReceivedSerialNumbers.length > 0 && (
                                  <div className={cn("rounded-md border p-2 space-y-1.5", isDark ? "border-white/10 bg-white/[0.02]" : "border-slate-200 bg-slate-50")}>
                                    <p className={cn("text-[11px] font-medium", theme.textSecondary)}>SNs já recebidos anteriormente ({item.alreadyReceivedSerialNumbers.length})</p>
                                    <div className="flex flex-wrap gap-1">
                                      {item.alreadyReceivedSerialNumbers.map((serial, idx) => (
                                        <Badge key={`${item.id}-received-${serial}-${idx}`} variant="outline"
                                          className={cn("text-[11px]", isDark ? "border-emerald-500/30 text-emerald-300 bg-emerald-500/10" : "border-emerald-200 text-emerald-700 bg-emerald-50")}>
                                          {serial}
                                        </Badge>
                                      ))}
                                    </div>
                                  </div>
                                )}

                                <div className="flex items-center justify-between">
                                  <p className={cn("text-xs font-semibold", theme.textPrimary)}>
                                    SNs conferidos ({item.serialNumbers.length}/{item.remaining})
                                  </p>
                                  {item.serialNumbers.length > 0 && (
                                    <Button size="sm" variant="outline"
                                      onClick={() => item.serialNumbers.forEach(sn => removeSerialNumber(item.id, sn))}
                                      className="h-7 gap-1.5 text-red-500 border-red-500/30 hover:bg-red-500/10">
                                      <Trash2 className="h-3 w-3" /> Limpar todos
                                    </Button>
                                  )}
                                </div>

                                {item.serialNumbers.length > 0 ? (
                                  <div className={cn("rounded-md border max-h-52 overflow-y-auto", isDark ? "border-white/10" : "border-slate-200")}>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-px bg-slate-200/10">
                                      {item.serialNumbers.map((sn, idx) => (
                                        <div key={idx} className={cn("flex items-center gap-2 px-2.5 py-1.5", isDark ? "bg-white/[0.02]" : "bg-white")}>
                                          <span className={cn("text-[11px] font-mono w-6 text-right", theme.textSecondary)}>{idx + 1}</span>
                                          <Check className={cn("h-3.5 w-3.5 shrink-0", isDark ? "text-emerald-400" : "text-emerald-600")} />
                                          <span className={cn("text-xs font-mono truncate flex-1", theme.textPrimary)} title={sn}>{sn}</span>
                                          <button onClick={() => removeSerialNumber(item.id, sn)}
                                            className={cn("rounded-full p-0.5 hover:bg-red-500/20", isDark ? "text-red-400" : "text-red-500")}>
                                            <Trash2 className="h-3 w-3" />
                                          </button>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                ) : (
                                  <div className={cn("rounded-md border border-dashed p-4 text-center text-xs", isDark ? "border-white/10 text-slate-400" : "border-slate-300 text-slate-500")}>
                                    Nenhum SN conferido ainda.
                                  </div>
                                )}

                                <p className={cn(
                                  "text-[11px] font-medium",
                                  item.serialNumbers.length >= item.remaining
                                    ? (isDark ? "text-emerald-400" : "text-emerald-600")
                                    : (isDark ? "text-amber-400" : "text-amber-600")
                                )}>
                                  {item.serialNumbers.length} de {item.remaining} SN(s) informado(s)
                                  {item.serialNumbers.length < item.remaining && ` — faltam ${item.remaining - item.serialNumbers.length}`}
                                </p>
                              </>
                            ) : (
                              <>
                                <label className={cn("text-xs font-medium", theme.textPrimary)}>Informe a quantidade recebida</label>
                                <div className="flex flex-wrap items-center gap-2">
                                  <Input
                                    type="number"
                                    min={0}
                                    max={item.remaining}
                                    value={item.receivedQty}
                                    onChange={(e) => {
                                      const raw = e.target.value;
                                      const num = raw === "" ? 0 : Number(raw);
                                      const clamped = Math.max(0, Math.min(isNaN(num) ? 0 : num, item.remaining));
                                      updateItemField(item.id, "receivedQty", clamped);
                                    }}
                                    className={cn("h-10 w-28 text-lg font-semibold text-center", inputCls)}
                                  />
                                  <span className={cn("text-sm", theme.textSecondary)}>
                                    de {item.remaining} {item.unit || "un"} restantes
                                  </span>
                                  <Button size="sm" variant="outline"
                                    onClick={() => {
                                      // Ação explícita do usuário: define a quantidade e marca este item.
                                      updateItemField(item.id, "receivedQty", item.remaining);
                                      setReceivingItems((prev) =>
                                        prev.map((it) =>
                                          it.id === item.id && it.remaining > 0 ? { ...it, checked: true } : it
                                        )
                                      );
                                    }}
                                    className={cn("h-9 text-xs ml-auto", isDark ? "border-white/20 text-slate-200 hover:bg-white/10" : "")}>
                                    Receber tudo
                                  </Button>
                                </div>
                                <div className={cn("h-2 rounded-full overflow-hidden", isDark ? "bg-white/10" : "bg-slate-200")}>
                                  <div className={cn("h-full transition-all", Number(item.receivedQty) >= item.remaining ? "bg-emerald-500" : "bg-amber-500")}
                                    style={{ width: `${item.remaining > 0 ? Math.min(100, (Number(item.receivedQty) / item.remaining) * 100) : 0}%` }} />
                                </div>
                                <p className={cn(
                                  "text-[11px] font-medium",
                                  Number(item.receivedQty) >= item.remaining
                                    ? (isDark ? "text-emerald-400" : "text-emerald-600")
                                    : (isDark ? "text-amber-400" : "text-amber-600")
                                )}>
                                  {Number(item.receivedQty) < item.remaining
                                    ? `Recebimento parcial: ${item.receivedQty}/${item.remaining} — faltam ${item.remaining - Number(item.receivedQty)}`
                                    : `Recebimento completo: ${item.receivedQty}/${item.remaining}`}
                                </p>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>
            );
          })}
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-1 flex-wrap pt-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={safePage === 1}
            >
              Anterior
            </Button>
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
              <Button
                key={page}
                variant={page === safePage ? "default" : "outline"}
                size="sm"
                className="min-w-[36px]"
                onClick={() => setCurrentPage(page)}
              >
                {page}
              </Button>
            ))}
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={safePage === totalPages}
            >
              Próxima
            </Button>
          </div>
        )}
            </>
          );
        })()}

        {/* Confirm button */}
        <div className="flex flex-col gap-3">
          {confirmReceivingMutation.isPending && (
            <div className="space-y-1.5 animate-in fade-in slide-in-from-top-2 duration-300">
              <div className="flex justify-between items-center px-1">
                <span className={cn("text-[10px] font-medium uppercase tracking-wider", theme.textSecondary)}>
                  {receivingProgress === 100 ? "Finalizando..." : "Processando itens..."}
                </span>
                <span className={cn("text-xs font-bold font-mono", theme.accent)}>
                  {receivingProgress}%
                </span>
              </div>
              <div className={cn("h-1.5 w-full rounded-full overflow-hidden", isDark ? "bg-white/10" : "bg-slate-200")}>
                <div 
                  className="h-full bg-emerald-500 transition-all duration-300 ease-out shadow-[0_0_8px_rgba(16,185,129,0.4)]" 
                  style={{ width: `${receivingProgress}%` }} 
                />
              </div>
            </div>
          )}
          
          <Button
            className={cn(
              "w-full font-semibold shadow-md transition-all active:scale-[0.98]",
              isPartial 
                ? "bg-cyan-600 hover:bg-cyan-700 text-white" 
                : "bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-900/20"
            )}
            disabled={!canConfirm || confirmReceivingMutation.isPending}
            onClick={() => confirmReceivingMutation.mutate()}
          >
            {confirmReceivingMutation.isPending ? (
              <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Processando {receivingProgress}%</>
            ) : (
              <><PackageCheck className="h-4 w-4 mr-2" /> {isPartial ? "Confirmar Recebimento Parcial" : "Confirmar Recebimento"} ({checkedItems.length}/{receivingItems.length} itens)</>
            )}
          </Button>
        </div>
        {isPartial && checkedItems.length > 0 && (
          <div className="space-y-2">
            <p className={cn("text-xs text-center", isDark ? "text-blue-400" : "text-blue-600")}>
              {someIncomplete 
                ? "SNs incompletos — os itens irão para recebimento parcial aguardando os demais SNs."
                : "Os itens não marcados permanecerão pendentes para recebimento futuro."}
            </p>
            {checkedItems.length < receivingItems.length && (
              <div className={cn("text-[10px] text-center px-4 py-2 rounded border border-dashed", isDark ? "border-amber-500/30 text-amber-400/80 bg-amber-500/5" : "border-amber-400 text-amber-700 bg-amber-50")}>
                A nota está sendo recebida parcialmente (em lote), por isso ela não aparecerá na área de "Recebimentos Parciais" até que o processamento do lote atual seja concluído.
              </div>
            )}
          </div>
        )}
        {!canConfirm && receivingItems.length > 0 && (
          <div className={cn("text-xs text-center space-y-0.5", isDark ? "text-amber-400" : "text-amber-600")}>
            {checkedItems.length === 0 && <p>Selecione ao menos um item marcando o checkbox.</p>}
          </div>
        )}
      </div>
    );
  }

  // Filter purchases by origin + search term
  const filteredPurchases = pendingPurchases.filter((purchase: any) => {
    if (originFilter === "matriz" && purchase.company_id !== companyId) return false;
    if (originFilter === "filiais" && purchase.company_id === companyId) return false;
    if (originFilter !== "todas" && originFilter !== "matriz" && originFilter !== "filiais" && purchase.company_id !== originFilter) return false;

    if (!searchTerm.trim()) return true;
    const term = searchTerm.toLowerCase();
    const matchSupplier = (purchase.supplier_name || "").toLowerCase().includes(term);
    const matchInvoice = (purchase.invoice_number || "").toLowerCase().includes(term);
    const matchDate = purchase.data_pedido ? format(new Date(purchase.data_pedido + "T12:00:00"), "dd/MM/yyyy").includes(term) : false;
    const items = purchase.purchase_items || [];
    const matchProduct = items.some((item: any) => (item.product_name || "").toLowerCase().includes(term));
    return matchSupplier || matchInvoice || matchDate || matchProduct;
  });

  // ── LIST OF PURCHASES PENDING RECEIVING ──
  return (
    <div className="space-y-4">
      <div>
        <h3 className={cn("text-lg font-semibold", theme.textPrimary)}>
          {isPartialMode ? "Recebimento Parcial" : "Receber Mercadoria"}
        </h3>
        <p className={cn("text-sm", theme.textSecondary)}>
          {isPartialMode
            ? "Compras parcialmente recebidas aguardando os itens e SNs restantes"
            : "Selecione uma compra para conferir os itens e registrar os números de série"}
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-2">
        {isMatriz && branches.length > 0 && (
          <Select value={originFilter} onValueChange={setOriginFilter}>
            <SelectTrigger className={cn("h-10 text-sm w-full sm:w-56", isDark && "bg-white/10 border-white/20 text-white")}>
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
        <div className="relative flex-1">
          <Search className={cn("absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4", theme.textSecondary)} />
          <Input
            value={searchTerm}
            onChange={(e) => { setSearchTerm(e.target.value); setPurchasesPage(1); }}
            placeholder="Buscar por fornecedor, nota fiscal, produto..."
            className={cn("pl-9", isDark ? "bg-white/10 border-white/20 text-white placeholder:text-slate-400" : "")}
          />
        </div>
      </div>

      {/* Aviso de divergência: status "Parcial" sem saldo pendente (não altera dados) */}
      {isPartialMode && divergentPartialPurchases.length > 0 && (
        <div className={cn(
          "rounded-lg border p-3 text-xs",
          isDark ? "bg-amber-500/10 border-amber-500/30 text-amber-200" : "bg-amber-50 border-amber-300 text-amber-800"
        )}>
          <p className="font-semibold mb-1">
            {divergentPartialPurchases.length} nota(s) com status "Parcial" sem saldo pendente
          </p>
          <p className={cn(isDark ? "text-amber-200/80" : "text-amber-700")}>
            Todos os itens dessas notas já estão totalmente recebidos, por isso elas não aparecem na lista abaixo.
            Nenhuma movimentação de estoque será gerada.
          </p>
          <ul className="mt-1.5 space-y-0.5">
            {divergentPartialPurchases.slice(0, 5).map((p: any) => (
              <li key={p.id} className="truncate">
                • {p.supplier_name || "Fornecedor"} {p.invoice_number ? `— NF ${p.invoice_number}` : ""}
              </li>
            ))}
            {divergentPartialPurchases.length > 5 && (
              <li>• e mais {divergentPartialPurchases.length - 5} nota(s)</li>
            )}
          </ul>
        </div>
      )}

      {/* Barra de recebimento em lote */}
      {!isLoading && filteredPurchases.length > 0 && (
        <div className={cn(
          "flex flex-col sm:flex-row sm:items-center gap-3 rounded-lg border p-3",
          isDark ? "bg-white/5 border-white/10" : "bg-slate-50 border-border"
        )}>
          <label className="flex items-center gap-2 cursor-pointer">
            <Checkbox
              checked={batchSelectedIds.length > 0 && batchSelectedIds.length === filteredPurchases.length}
              onCheckedChange={(v) =>
                setBatchSelectedIds(v ? filteredPurchases.map((p: any) => p.id) : [])
              }
            />
            <span className={cn("text-sm font-medium", theme.textPrimary)}>
              Marcar todos ({filteredPurchases.length})
            </span>
          </label>
          <span className={cn("text-sm", theme.textSecondary)}>
            {batchSelectedIds.length > 0
              ? `${batchSelectedIds.length} compra(s) selecionada(s)`
              : "Selecione compras para receber em lote"}
          </span>
          <div className="sm:ml-auto flex items-center gap-2">
            {batchSelectedIds.length > 0 && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setBatchSelectedIds([])}
                className={cn(isDark && "border-white/20 text-slate-200 hover:bg-white/10")}
              >
                Limpar
              </Button>
            )}
            <Button
              size="sm"
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
              disabled={batchSelectedIds.length === 0 || batchReceiveMutation.isPending}
              onClick={() => setBatchConfirmOpen(true)}
            >
              {batchReceiveMutation.isPending ? (
                <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Processando...</>
              ) : (
                <><PackageCheck className="h-4 w-4 mr-2" /> Continuar recebimento{batchSelectedIds.length > 0 ? ` (${batchSelectedIds.length})` : ""}</>
              )}
            </Button>
          </div>
        </div>
      )}

      {isLoading ? (
        <p className={cn("text-center py-8", theme.textSecondary)}>{t.loading}</p>
      ) : filteredPurchases.length > 0 ? (
        <div className="overflow-x-auto">
          {(() => {
            const totalPurchasePages = Math.max(1, Math.ceil(filteredPurchases.length / PURCHASES_PER_PAGE));
            const safePurchasesPage = Math.min(purchasesPage, totalPurchasePages);
            const pagedPurchases = filteredPurchases.slice((safePurchasesPage - 1) * PURCHASES_PER_PAGE, safePurchasesPage * PURCHASES_PER_PAGE);
            const pageIds = pagedPurchases.map((p: any) => p.id);
            const allPageSelected = pageIds.length > 0 && pageIds.every((id) => batchSelectedIds.includes(id));
            return (
          <Table>
            <TableHeader>
              <TableRow className={cn(isDark && "border-white/10")}>
                <TableHead className="w-8 px-2">
                  <Checkbox
                    checked={allPageSelected}
                    onCheckedChange={(v) =>
                      setBatchSelectedIds((prev) =>
                        v ? Array.from(new Set([...prev, ...pageIds])) : prev.filter((id) => !pageIds.includes(id))
                      )
                    }
                    aria-label="Selecionar página"
                  />
                </TableHead>
                <TableHead className="w-8"></TableHead>
                {isMatriz && <TableHead className={cn("whitespace-nowrap", theme.textSecondary)}>Origem</TableHead>}
                <TableHead className={cn("whitespace-nowrap", theme.textSecondary)}>Data</TableHead>
                <TableHead className={cn("whitespace-nowrap", theme.textSecondary)}>Tipo</TableHead>
                <TableHead className={cn("whitespace-nowrap", theme.textSecondary)}>Nº Nota</TableHead>
                <TableHead className={cn("whitespace-nowrap", theme.textSecondary)}>Fornecedor</TableHead>
                <TableHead className={cn("whitespace-nowrap", theme.textSecondary)}>Status</TableHead>
                <TableHead className={cn("text-center whitespace-nowrap", theme.textSecondary)}>Qtd / Und</TableHead>
                <TableHead className={cn("text-right whitespace-nowrap", theme.textSecondary)}>Total</TableHead>
                <TableHead className="w-12"></TableHead>
              </TableRow>
            </TableHeader>

            <TableBody>
              {pagedPurchases.map((purchase) => {
                const items = (purchase as any).purchase_items || [];
                const summary = summarizePurchaseReceiving(items, purchase.status);
                const totalQty = summary.totalQty;
                const totalReceivedQty = summary.receivedQty;
                const units = Array.from(new Set(items.map((i: any) => i.unit).filter(Boolean)));
                const isPartiallyReceived = summary.isPartial || purchase.status === "parcialmente_recebido";
                const isExpanded = expandedPurchaseId === purchase.id;

                return (
                  <React.Fragment key={purchase.id}>
                    <TableRow
                      className={cn(
                        "cursor-pointer data-[state=selected]:!bg-transparent",
                        isDark && "border-white/10",
                        isPartiallyReceived
                          ? "!bg-cyan-500/10 hover:!bg-cyan-500/15"
                          : "hover:!bg-transparent"
                      )}
                      onClick={() => setExpandedPurchaseId(isExpanded ? null : purchase.id)}
                    >
                      <TableCell className="w-8 px-2" onClick={(e) => e.stopPropagation()}>
                        <Checkbox
                          checked={batchSelectedIds.includes(purchase.id)}
                          onCheckedChange={(v) =>
                            setBatchSelectedIds((prev) =>
                              v ? [...prev, purchase.id] : prev.filter((id) => id !== purchase.id)
                            )
                          }
                          aria-label="Selecionar compra"
                        />
                      </TableCell>
                      <TableCell className="w-8 px-2">
                        {isExpanded
                          ? <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                          : <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />}
                      </TableCell>
                      {isMatriz && (
                        <TableCell>
                          {purchase.company_id === companyId ? (
                            <Badge className="bg-blue-500/20 text-blue-400 text-[10px]">Matriz</Badge>
                          ) : (
                            <Badge className="bg-purple-500/20 text-purple-400 text-[10px]" title={companyNameMap[purchase.company_id] || ""}>
                              {companyNameMap[purchase.company_id] || "Filial"}
                            </Badge>
                          )}
                        </TableCell>
                      )}
                      <TableCell className={cn("whitespace-nowrap", theme.textPrimary)}>
                        {purchase.data_pedido
                          ? format(new Date(purchase.data_pedido + "T12:00:00"), "dd/MM/yy", { locale: ptBR })
                          : "-"}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className={cn("text-xs", isDark ? "border-white/20 text-slate-300" : "")}>
                          {purchase.tipo === "importacao" ? "Importação" : "Nacional"}
                        </Badge>
                      </TableCell>
                      <TableCell className={cn("text-xs whitespace-nowrap", theme.textSecondary)}>
                        {(purchase as any).invoice_number || "-"}
                      </TableCell>
                      <TableCell className={cn(theme.textPrimary)}>{purchase.supplier_name || "-"}</TableCell>
                      <TableCell>
                        {isPartiallyReceived ? (
                          <Badge className="bg-cyan-500/20 text-cyan-400 text-xs">
                            Parcial {totalReceivedQty}/{totalQty}
                            {summary.pendingQty > 0 ? ` · faltam ${summary.pendingQty}` : ""}
                          </Badge>
                        ) : (
                          <Badge className="bg-amber-500/20 text-amber-400 text-xs">Aguardando</Badge>
                        )}
                      </TableCell>
                      <TableCell className={cn("text-center text-xs whitespace-nowrap", theme.textPrimary)}>
                        {totalQty > 0
                          ? (units.length > 0 ? `${totalQty} ${units.join(", ")}` : `${totalQty}`)
                          : "-"}
                      </TableCell>
                      <TableCell className={cn("text-right font-medium whitespace-nowrap", theme.accent)}>
                        R$ {Number(purchase.total).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                      </TableCell>
                      <TableCell onClick={(e) => e.stopPropagation()} className="w-12">
                        <Button
                          size="sm"
                          className="h-7 px-2 bg-emerald-600 hover:bg-emerald-700 text-white"
                          onClick={() => handleSelectPurchase(purchase.id)}
                          title="Iniciar recebimento"
                        >
                          <PackageCheck className="h-3.5 w-3.5" />
                        </Button>
                      </TableCell>
                    </TableRow>
                    {isExpanded && (
                      <TableRow className={cn("hover:!bg-transparent", isDark ? "border-white/5" : "border-slate-100")}>
                        <TableCell colSpan={10 + (isMatriz ? 1 : 0)} className="p-0">
                          <div className={cn("p-3", isDark ? "bg-white/[0.02]" : "bg-slate-50/80")}>
                            <div className="overflow-x-auto">
                              <Table>
                                <TableHeader>
                                  <TableRow className={cn(isDark && "border-white/10")}>
                                    <TableHead className={cn("text-xs whitespace-nowrap", theme.textSecondary)}>Produto</TableHead>
                                    <TableHead className={cn("text-xs whitespace-nowrap", theme.textSecondary)}>Código</TableHead>
                                    <TableHead className={cn("text-xs whitespace-nowrap", theme.textSecondary)}>NCM</TableHead>
                                    <TableHead className={cn("text-xs whitespace-nowrap", theme.textSecondary)}>CFOP</TableHead>
                                    <TableHead className={cn("text-xs whitespace-nowrap", theme.textSecondary)}>CEST</TableHead>
                                    <TableHead className={cn("text-xs whitespace-nowrap", theme.textSecondary)}>Vínculo Estoque</TableHead>
                                    <TableHead className={cn("text-xs text-right whitespace-nowrap", theme.textSecondary)}>Qtd</TableHead>
                                    <TableHead className={cn("text-xs text-right whitespace-nowrap", theme.textSecondary)}>Custo Unit.</TableHead>
                                    <TableHead className={cn("text-xs text-right whitespace-nowrap", theme.textSecondary)}>Total</TableHead>
                                    <TableHead className={cn("text-xs text-right whitespace-nowrap", theme.textSecondary)}>ICMS %</TableHead>
                                    <TableHead className={cn("text-xs text-right whitespace-nowrap", theme.textSecondary)}>ICMS R$</TableHead>
                                  </TableRow>
                                </TableHeader>
                                <TableBody>
                                  {(() => {
                                    const itemsPage = listItemsPageByPurchase[purchase.id] || 1;
                                    const startIdx = (itemsPage - 1) * LIST_ITEMS_PER_PAGE;
                                    return items.slice(startIdx, startIdx + LIST_ITEMS_PER_PAGE);
                                  })().map((item: any) => {
                                    const itemSNs = listSNsByItem[item.id] || [];
                                    const receivedQty = Number(item.received_quantity || 0);
                                    const isItemExpanded = expandedListItemId === item.id;
                                    return (
                                      <React.Fragment key={item.id}>
                                        <TableRow
                                          className={cn(isDark && "border-white/10", itemSNs.length > 0 && "cursor-pointer hover:!bg-transparent data-[state=selected]:!bg-transparent")}
                                          onClick={() => itemSNs.length > 0 && setExpandedListItemId(isItemExpanded ? null : item.id)}
                                        >
                                          <TableCell className={cn("text-sm py-2", theme.textPrimary)}>
                                            <div className="flex items-center gap-1.5">
                                              {itemSNs.length > 0 && (
                                                isItemExpanded
                                                  ? <ChevronDown className="h-3 w-3 shrink-0 text-muted-foreground" />
                                                  : <ChevronRight className="h-3 w-3 shrink-0 text-muted-foreground" />
                                              )}
                                              <span className="line-clamp-1">{item.product_name}</span>
                                            </div>
                                            {receivedQty > 0 && (
                                              <div className="flex items-center gap-1.5 mt-1">
                                                <Badge className={cn("text-[10px] px-1.5 py-0", receivedQty >= Number(item.quantity) ? "bg-emerald-500/20 text-emerald-400" : "bg-cyan-500/20 text-cyan-400")}>
                                                  Recebido: {receivedQty}/{item.quantity}
                                                </Badge>
                                                {itemSNs.length > 0 && (
                                                  <Badge variant="outline" className={cn("text-[10px] px-1.5 py-0", isDark ? "border-white/20 text-slate-300" : "")}>
                                                    {itemSNs.length} SN(s)
                                                  </Badge>
                                                )}
                                              </div>
                                            )}
                                          </TableCell>
                                          <TableCell className={cn("text-xs py-2 whitespace-nowrap", theme.textSecondary)}>{item.sku || "-"}</TableCell>
                                          <TableCell className={cn("text-xs py-2 whitespace-nowrap", theme.textSecondary)}>{item.ncm || "-"}</TableCell>
                                          <TableCell className={cn("text-xs py-2 whitespace-nowrap", theme.textSecondary)}>{item.cfop || "-"}</TableCell>
                                          <TableCell className={cn("text-xs py-2 whitespace-nowrap", theme.textSecondary)}>{item.cest || "-"}</TableCell>
                                          <TableCell className={cn("text-xs py-2 whitespace-nowrap", theme.textPrimary)}>
                                            {item.product_id ? (
                                              <Badge className="bg-emerald-500/20 text-emerald-400 text-[10px]">Vinculado</Badge>
                                            ) : (
                                              <Badge variant="outline" className={cn("text-[10px]", isDark ? "border-blue-500/40 text-blue-300" : "border-blue-300 text-blue-600")}>Novo produto</Badge>
                                            )}
                                          </TableCell>
                                          <TableCell className={cn("text-sm text-right py-2 whitespace-nowrap", theme.textPrimary)}>
                                            {item.quantity} {item.unit || "un"}
                                          </TableCell>
                                          <TableCell className={cn("text-sm text-right py-2 whitespace-nowrap", theme.textSecondary)}>
                                            R$ {Number(item.unit_cost || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                                          </TableCell>
                                          <TableCell className={cn("text-sm text-right py-2 whitespace-nowrap font-medium", theme.accent)}>
                                            R$ {Number(item.total || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                                          </TableCell>
                                          <TableCell className={cn("text-sm text-right py-2 whitespace-nowrap", theme.textSecondary)}>
                                            {Number(item.icms_aliquota || 0) > 0 ? `${Number(item.icms_aliquota).toFixed(2)}%` : "-"}
                                          </TableCell>
                                          <TableCell className={cn("text-sm text-right py-2 whitespace-nowrap", theme.textSecondary)}>
                                            {Number(item.icms_valor || 0) > 0 ? `R$ ${Number(item.icms_valor).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}` : "-"}
                                          </TableCell>
                                        </TableRow>
                                        {isItemExpanded && itemSNs.length > 0 && (
                                          <TableRow className={cn("hover:!bg-transparent", isDark && "border-white/10")}>
                                            <TableCell colSpan={11} className="py-2 px-4">
                                              <p className={cn("text-[10px] font-medium mb-1.5", theme.textSecondary)}>Números de Série Recebidos:</p>
                                              <div className="flex flex-wrap gap-1.5">
                                                {itemSNs.map((sn: string, idx: number) => (
                                                  <Badge
                                                    key={`${item.id}-sn-${idx}`}
                                                    variant="outline"
                                                    className={cn(
                                                      "text-xs",
                                                      isDark ? "border-emerald-500/30 text-emerald-300 bg-emerald-500/10" : "border-emerald-200 text-emerald-700 bg-emerald-50"
                                                    )}
                                                  >
                                                    {sn}
                                                  </Badge>
                                                ))}
                                              </div>
                                            </TableCell>
                                          </TableRow>
                                        )}
                                      </React.Fragment>
                                    );
                                  })}
                                </TableBody>
                              </Table>
                            </div>
                            {(() => {
                              const totalItemsPages = Math.max(1, Math.ceil(items.length / LIST_ITEMS_PER_PAGE));
                              if (totalItemsPages <= 1) return null;
                              const currentItemsPage = Math.min(listItemsPageByPurchase[purchase.id] || 1, totalItemsPages);
                              const startIdx = (currentItemsPage - 1) * LIST_ITEMS_PER_PAGE;
                              const endIdx = Math.min(startIdx + LIST_ITEMS_PER_PAGE, items.length);
                              return (
                                <div className="flex items-center justify-between gap-2 mt-3 flex-wrap" onClick={(e) => e.stopPropagation()}>
                                  <span className={cn("text-[11px]", theme.textSecondary)}>
                                    Mostrando {startIdx + 1}-{endIdx} de {items.length} itens
                                  </span>
                                  <div className="flex items-center gap-1 flex-wrap">
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      className="h-7 px-2 text-xs"
                                      disabled={currentItemsPage === 1}
                                      onClick={() => setListItemsPageByPurchase(prev => ({ ...prev, [purchase.id]: currentItemsPage - 1 }))}
                                    >
                                      Anterior
                                    </Button>
                                    {Array.from({ length: totalItemsPages }, (_, i) => i + 1).map((p) => (
                                      <Button
                                        key={p}
                                        variant={p === currentItemsPage ? "default" : "outline"}
                                        size="sm"
                                        className="h-7 min-w-7 px-2 text-xs"
                                        onClick={() => setListItemsPageByPurchase(prev => ({ ...prev, [purchase.id]: p }))}
                                      >
                                        {p}
                                      </Button>
                                    ))}
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      className="h-7 px-2 text-xs"
                                      disabled={currentItemsPage === totalItemsPages}
                                      onClick={() => setListItemsPageByPurchase(prev => ({ ...prev, [purchase.id]: currentItemsPage + 1 }))}
                                    >
                                      Próxima
                                    </Button>
                                  </div>
                                </div>
                              );
                            })()}
                            <div className="pt-3 flex flex-col sm:flex-row gap-2">
                              <Button
                                size="sm"
                                className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleSelectPurchase(purchase.id);
                                }}
                              >
                                <PackageCheck className="h-4 w-4 mr-2" /> Continuar Recebimento
                              </Button>
                              {isPartialMode && (
                                <Button
                                  size="sm"
                                  className="flex-1 bg-gradient-to-b from-blue-500 to-blue-600 hover:from-blue-500 hover:to-blue-700 text-white border border-blue-400/30"
                                  disabled={finalizeToStockMutation.isPending}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    finalizeToStockMutation.mutate(purchase.id);
                                  }}
                                >
                                  {finalizeToStockMutation.isPending
                                    ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Lançando...</>
                                    : <><Package className="h-4 w-4 mr-2" /> Receber no Estoque</>}
                                </Button>
                              )}
                              {(summary.receivedQty > 0 || purchase.status === "parcialmente_recebido" || purchase.status === "recebido") && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="flex-1 border-red-500/40 text-red-500 hover:bg-red-500/10 hover:text-red-500"
                                  disabled={revertReceivingMutation.isPending}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setRevertPurchaseId(purchase.id);
                                  }}
                                >
                                  <ArrowLeft className="h-4 w-4 mr-2" /> Reverter recebimento
                                </Button>
                              )}
                            </div>

                          </div>
                        </TableCell>
                      </TableRow>
                    )}
                  </React.Fragment>
                );
              })}
            </TableBody>
          </Table>
            );
          })()}
          {(() => {
            const totalPurchasePages = Math.max(1, Math.ceil(filteredPurchases.length / PURCHASES_PER_PAGE));
            if (totalPurchasePages <= 1) return null;
            const safePurchasesPage = Math.min(purchasesPage, totalPurchasePages);
            return (
              <div className="flex items-center justify-center gap-1 mt-4 flex-wrap">
                <Button variant="outline" size="sm" disabled={safePurchasesPage === 1} onClick={() => setPurchasesPage(safePurchasesPage - 1)}>Anterior</Button>
                {Array.from({ length: totalPurchasePages }, (_, i) => i + 1).map((p) => (
                  <Button key={p} variant={p === safePurchasesPage ? "default" : "outline"} size="sm" className="min-w-9" onClick={() => setPurchasesPage(p)}>{p}</Button>
                ))}
                <Button variant="outline" size="sm" disabled={safePurchasesPage === totalPurchasePages} onClick={() => setPurchasesPage(safePurchasesPage + 1)}>Próxima</Button>
              </div>
            );
          })()}
        </div>
      ) : (
        <div className={cn("text-center py-12 rounded-lg border border-dashed", isDark ? "border-white/15 text-slate-400" : "border-border text-muted-foreground")}>
          <PackageCheck className="h-10 w-10 mx-auto mb-3 opacity-40" />
          <p className="font-medium">
            {isPartialMode ? "Nenhuma compra em recebimento parcial" : "Nenhuma compra pendente de recebimento"}
          </p>
          <p className="text-xs mt-1">
            {isPartialMode ? "As compras parciais aparecerão aqui" : "Todas as compras já foram recebidas"}
          </p>
        </div>
      )}

      {/* Confirmação do recebimento em lote */}
      <AlertDialog open={batchConfirmOpen} onOpenChange={(o) => { if (!batchReceiveMutation.isPending) setBatchConfirmOpen(o); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Continuar recebimento em lote?</AlertDialogTitle>
            <AlertDialogDescription>
              {batchSelectedIds.length} compra(s) serão recebidas integralmente: as quantidades restantes de todos
              os itens entram no estoque, produtos ainda não cadastrados são criados automaticamente e as compras
              passam para o status "Recebido". Números de série não são registrados neste modo — use o recebimento
              individual se precisar informar SNs.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={batchReceiveMutation.isPending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
              disabled={batchReceiveMutation.isPending}
              onClick={(e) => {
                e.preventDefault();
                batchReceiveMutation.mutate(batchSelectedIds);
              }}
            >
              {batchReceiveMutation.isPending
                ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Processando...</>
                : "Continuar recebimento"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Confirmação de reversão de recebimento */}
      <AlertDialog open={!!revertPurchaseId} onOpenChange={(o) => { if (!o && !revertReceivingMutation.isPending) setRevertPurchaseId(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reverter recebimento desta nota?</AlertDialogTitle>
            <AlertDialogDescription>
              As quantidades recebidas voltam ao estoque por meio de um lançamento de estorno (o histórico de
              movimentações é preservado), os registros de recebimento da nota são removidos, os números de série
              ainda disponíveis são excluídos e a nota volta para "Pedido feito". Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={revertReceivingMutation.isPending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700 text-white"
              disabled={revertReceivingMutation.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (revertPurchaseId) revertReceivingMutation.mutate(revertPurchaseId);
              }}
            >
              {revertReceivingMutation.isPending
                ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Revertendo...</>
                : "Reverter recebimento"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>

  );
};

export default PurchaseReceivingTab;
