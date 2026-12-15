import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  Plus, Search, Trash2, Package, CheckCircle2, Clock, Minus, AlertTriangle, X, ScanLine, Boxes, Sparkles, Truck, ArrowRight, FileText, Edit2, User, Barcode, ChevronDown, ChevronRight
} from "lucide-react";
import { z } from "zod";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SnImportButton } from "./SnImportButton";
import { BulkSnImportButton } from "./BulkSnImportButton";
import KitSeparationPicker, { KitAllocation } from "./KitSeparationPicker";
import KitSnDecisionDialog, { KitDecisionResult } from "./KitSnDecisionDialog";
import { WAREHOUSE_SEPARATION_EVENT, consumeSeparationRequest } from "@/lib/warehouse-flow";
import { SeparationAttachments, SeparationAttachment } from "./SeparationAttachments";
import ExpedirSeparacaoDialog from "./ExpedirSeparacaoDialog";

const CHECKLIST_ITEMS = [
  "Quantidades conferidas",
  "Números de série conferidos",
  "Produtos sem avarias",
  "Embalagem e proteção OK",
  "Lacre/etiqueta aplicados",
];

interface SeparacaoItem {
  product_id: string;
  product_name: string;
  product_sku?: string | null;
  product_observacoes?: string | null;
  stock_quantity?: number;
  quantity: number;
  source_company_id: string;
  source_company_name?: string;
  /** Item do pedido que originou esta linha (atendimento parcial). */
  order_item_id?: string | null;
  serial_number_ids?: string[];
  // Kit-related fields when the SN selected for this item belongs to an existing kit
  kit_action?: "desmontar" | "substituir" | null;
  source_kit_instance_id?: string | null;
  source_kit_name?: string | null;
  kit_replacement_serial_id?: string | null;
  kit_replacement_serial_number?: string | null;
}

interface SeparacaoDraft {
  id: string;
  title: string;
  destination: string | null;
  notes: string | null;
  priority: "baixa" | "normal" | "alta";
  status: "pendente" | "separado" | "cancelado" | "expedido" | "incorporado";
  items: SeparacaoItem[];
  created_at: string;
  separated_at?: string | null;
  source_scope?: "matriz" | "filial" | "ambas";
  source_branch_id?: string | null;
}

const separacaoSchema = z.object({
  title: z.string().trim().min(2, "Mínimo 2 caracteres").max(100, "Máx. 100 caracteres"),
  destination: z.string().trim().max(150, "Máx. 150 caracteres").optional(),
  notes: z.string().trim().max(1000, "Máx. 1000 caracteres").optional(),
  priority: z.enum(["baixa", "normal", "alta"]),
  items: z.array(z.object({
    product_id: z.string().uuid(),
    product_name: z.string(),
    quantity: z.number().int().positive("Quantidade deve ser > 0").max(99999, "Máx. 99999"),
    source_company_id: z.string().uuid(),
  })).min(1, "Adicione pelo menos um produto"),
});

const SeparacaoMercadoriaTab = () => {
  const { selectedCompany } = useClient();
  const { isDark, theme } = useClientThemeClasses();
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const companyId = selectedCompany?.id;
  const queryClient = useQueryClient();

  const [openNew, setOpenNew] = useState(false);
  
  // Persistence logic for draft
  const storageKey = useMemo(() => `separacao_draft_${companyId}`, [companyId]);
  const getSavedDraft = useCallback(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      return saved ? JSON.parse(saved) : null;
    } catch { return null; }
  }, [storageKey]);

  const [title, setTitle] = useState("");
  const [destination, setDestination] = useState("");
  const [notes, setNotes] = useState("");
  const [priority, setPriority] = useState<"baixa" | "normal" | "alta">("normal");
  const [items, setItems] = useState<SeparacaoItem[]>([]);
  const [separationPhotos, setSeparationPhotos] = useState<string[]>([]);
  const [attachments, setAttachments] = useState<SeparationAttachment[]>([]);
  const [conferente, setConferente] = useState("");
  const [volumes, setVolumes] = useState<string>("");
  const [pesoKg, setPesoKg] = useState<string>("");
  const [transportadora, setTransportadora] = useState("");
  const [checklist, setChecklist] = useState<Record<string, boolean>>({});
  const [expedirSeparation, setExpedirSeparation] = useState<any | null>(null);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [productSearch, setProductSearch] = usePersistentFilter("SeparacaoMercadoriaTab:productSearch", "");
  const [scanMode, setScanMode] = useState(false);
  const [lastAddedId, setLastAddedId] = useState<string | null>(null);
  const [snPickerProduct, setSnPickerProduct] = useState<string | null>(null);
  const [snSearch, setSnSearch] = usePersistentFilter("SeparacaoMercadoriaTab:snSearch", "");
  const searchInputRef = useRef<HTMLInputElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [filter, setFilter] = useState<"todos" | "pendente" | "separado" | "expedido" | "incorporado">("todos");
  const [searchList, setSearchList] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<"complete" | "delete" | "expedite" | null>(null);
  const nowLocal = () => {
    const d = new Date();
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 16);
  };
  const [actionAt, setActionAt] = useState<string>(nowLocal());
  const [createdAtLocal, setCreatedAtLocal] = useState<string>(nowLocal());
  // Origem agora é detectada automaticamente pelo produto escolhido (Matriz/Filial)
  const [sourceScope, setSourceScope] = useState<"matriz" | "filial" | "ambas">("ambas");
  const [sourceFilialId, setSourceFilialId] = useState<string>("");
  const [kitPickerOpen, setKitPickerOpen] = useState(false);
  const [kitAllocations, setKitAllocations] = useState<KitAllocation[]>([]);
  const [warehouseOrderId, setWarehouseOrderId] = useState<string | null>(null);

  // Solicitação vinda da aba "Pedidos": abre o formulário já preenchido
  useEffect(() => {
    const handler = async () => {
      const req = consumeSeparationRequest();
      if (!req) return;
      setEditingId(null);
      setWarehouseOrderId(req.orderId);
      setTitle(`Pedido ${req.orderNumber || ""}`.trim());
      setDestination(req.customerName || "");
      setNotes(req.notes || `Separação gerada a partir do pedido ${req.orderNumber || ""}`.trim());
      setPriority("normal");
      setSeparationPhotos([]);
      setKitAllocations([]);
      setSourceScope("ambas");
      setSourceFilialId("");
      setCreatedAtLocal(nowLocal());

      const productIds = req.items.map((i) => i.product_id).filter(Boolean);
      let stockMap: Record<string, { stock: number; company: string }> = {};
      if (productIds.length > 0) {
        const { data } = await supabase
          .from("products")
          .select("id, stock_quantity, company_id")
          .in("id", productIds);
        (data || []).forEach((p: any) => {
          stockMap[p.id] = { stock: Number(p.stock_quantity) || 0, company: p.company_id };
        });
      }

      setItems(
        req.items.map((i) => ({
          product_id: i.product_id,
          product_name: i.product_name,
          product_sku: i.product_sku ?? null,
          stock_quantity: stockMap[i.product_id]?.stock ?? 0,
          quantity: i.quantity,
          source_company_id: i.source_company_id || stockMap[i.product_id]?.company || companyId || "",
          source_company_name: i.source_company_name || undefined,
          order_item_id: i.order_item_id ?? null,
          serial_number_ids: [],
        })),
      );
      setOpenNew(true);
      toast.info(`Separação iniciada a partir do pedido ${req.orderNumber || ""}`.trim());
    };
    window.addEventListener(WAREHOUSE_SEPARATION_EVENT, handler);
    return () => window.removeEventListener(WAREHOUSE_SEPARATION_EVENT, handler);
  }, [companyId]);

  // Load draft on mount or when company changes
  useEffect(() => {
    if (companyId) {
      const draft = getSavedDraft();
      if (draft) {
        setEditingId(draft.editingId || null);
        setTitle(draft.title || "");
        setDestination(draft.destination || "");
        setNotes(draft.notes || "");
        setPriority(draft.priority || "normal");
        setItems(draft.items || []);
        setSourceScope(draft.sourceScope === "filial" && draft.sourceFilialId ? "filial" : "ambas");
        setSourceFilialId(draft.sourceFilialId || "");
        setSeparationPhotos(draft.separationPhotos || []);
        setAttachments(draft.attachments || []);
        setConferente(draft.conferente || "");
        setVolumes(draft.volumes || "");
        setPesoKg(draft.pesoKg || "");
        setTransportadora(draft.transportadora || "");
        setChecklist(draft.checklist || {});
        setWarehouseOrderId(draft.warehouseOrderId || null);
      }
    }
  }, [companyId, getSavedDraft]);

  // Save draft
  useEffect(() => {
    if (openNew && companyId) {
      localStorage.setItem(storageKey, JSON.stringify({
        title, destination, notes, priority, items, sourceScope, sourceFilialId, editingId, separationPhotos,
        attachments, conferente, volumes, pesoKg, transportadora, checklist, warehouseOrderId
      }));
    }
  }, [title, destination, notes, priority, items, sourceScope, sourceFilialId, openNew, storageKey, companyId, editingId, separationPhotos, attachments, conferente, volumes, pesoKg, transportadora, checklist, warehouseOrderId]);


  const { data: drafts = [], isLoading, refetch } = useQuery({
    queryKey: ["separacao-drafts", companyId],
    queryFn: async () => {
      if (!companyId) return [];
      const { data: separations, error: sepError } = await supabase
        .from("warehouse_separations")
        .select("*")
        .eq("company_id", companyId)
        .order("status", { ascending: true }) // Pendente, Separado, Cancelado, Expedido
        .order("created_at", { ascending: false });
      
      if (sepError) throw sepError;

      const sepIds = separations.map(s => s.id);
      if (sepIds.length === 0) return separations.map(s => ({ ...s, items: [] }));

      const { data: items, error: itemError } = await supabase
        .from("warehouse_separation_items")
        .select("*")
        .in("separation_id", sepIds);
      
      if (itemError) throw itemError;

      // Buscar estoque atual dos produtos para exibir na edição
      const allItemProductIds = Array.from(new Set(items.map(i => i.product_id).filter(Boolean)));
      const { data: currentStocks } = allItemProductIds.length > 0
        ? await supabase.from("products").select("id, stock_quantity").in("id", allItemProductIds)
        : { data: [] };
      
      const stockMap: Record<string, number> = {};
      (currentStocks || []).forEach(ps => { 
        stockMap[ps.id] = Number(ps.stock_quantity) || 0; 
      });

      const creatorIds = Array.from(new Set(separations.map(s => s.created_by).filter(Boolean)));
      const { data: profiles } = creatorIds.length > 0 
        ? await supabase.from("profiles").select("id, full_name").in("id", creatorIds)
        : { data: [] };
      
      const profilesMap: Record<string, string> = {};
      (profiles || []).forEach(p => { 
        profilesMap[p.id] = p.full_name || "Usuário"; 
      });

      return separations.map(s => ({
        ...s,
        items: items.filter(i => i.separation_id === s.id).map(i => ({
          ...i,
          stock_quantity: stockMap[i.product_id] || 0,
          serial_number_ids: i.serial_number_ids || []
        })),
        creator_name: s.created_by ? profilesMap[s.created_by] : null
      }));
    },
    enabled: !!companyId,
  });

  // Detecta se é matriz e busca filiais
  const isMatriz = !selectedCompany?.matriz_id;
  const { data: branches = [] } = useQuery({
    queryKey: ["separacao-branches", companyId],
    queryFn: async () => {
      if (!companyId || !isMatriz) return [];
      const { data, error } = await supabase.rpc("get_company_branches", { p_company_id: companyId });
      if (error) throw error;
      return (data || []) as Array<{ id: string; razao_social: string; nome_fantasia: string | null }>;
    },
    enabled: !!companyId && isMatriz && openNew,
  });

  const sourceCompanyIds = useMemo<string[]>(() => {
    if (!companyId) return [];
    if (!isMatriz) {
      const parentId = selectedCompany?.matriz_id;
      return parentId ? [companyId, parentId] : [companyId];
    }
    if (sourceScope === "matriz") return [companyId];
    if (sourceScope === "filial") return sourceFilialId ? [sourceFilialId] : [];
    return [companyId, ...branches.map((b: any) => b.id)];
  }, [companyId, isMatriz, sourceScope, sourceFilialId, branches, selectedCompany?.matriz_id]);

  const companyNameMap = useMemo<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    if (selectedCompany?.id) {
      map[selectedCompany.id] = selectedCompany.nome_fantasia || selectedCompany.razao_social || "Matriz";
    }
    branches.forEach((b: any) => {
      map[b.id] = b.nome_fantasia || b.razao_social;
    });
    return map;
  }, [selectedCompany, branches]);

  const { data: products = [] } = useQuery({
    queryKey: ["separacao-products-v2", sourceCompanyIds, productSearch],
    queryFn: async () => {
      if (sourceCompanyIds.length === 0) return [];
      const term = productSearch.trim();

      // SN lookup — if the typed/pasted term matches a serial number,
      // include the related product in the results
      let snProductIds: string[] = [];
      if (term) {
        const safeSn = term.replace(/"/g, "");
        const { data: sns } = await supabase
          .from("product_serial_numbers")
          .select("product_id")
          .in("company_id", sourceCompanyIds)
          .or(`serial_number.ilike."%${safeSn}%",serial_number.eq."${safeSn}"`)
          .limit(50);
        snProductIds = Array.from(new Set((sns || []).map((s: any) => s.product_id).filter(Boolean)));
      }

      let query = supabase
        .from("products")
        .select("id, name, sku, stock_quantity, reserved_quantity, observacoes, company_id")
        .in("company_id", sourceCompanyIds)
        .order("name", { ascending: true })
        .limit(100);

      if (term) {
        const safe = term.replace(/"/g, "").trim();
        if (safe) {
          const q = `"%${safe}%"`;
          if (snProductIds.length > 0) {
            query = query.or(`name.ilike.${q},sku.ilike.${q},id.in.(${snProductIds.join(",")})`);
          } else {
            query = query.or(`name.ilike.${q},sku.ilike.${q}`);
          }
        }
      }
      const { data, error } = await query;
      if (error) throw error;
      return data || [];
    },
    enabled: sourceCompanyIds.length > 0 && openNew,
  });


  const resetForm = () => {
    setTitle("");
    setDestination("");
    setNotes("");
    setPriority("normal");
    setItems([]);
    setKitAllocations([]);
    setSeparationPhotos([]);
    setAttachments([]);
    setConferente("");
    setVolumes("");
    setPesoKg("");
    setTransportadora("");
    setChecklist({});
    setProductSearch("");
    setSourceScope("ambas");
    setSourceFilialId("");
    setEditingId(null);
    setWarehouseOrderId(null);
    setCreatedAtLocal(nowLocal());
    localStorage.removeItem(storageKey);
  };


  const handleEdit = async (d: any) => {
    setEditingId(d.id);
    setTitle(d.title);
    setDestination(d.destination || "");
    setNotes(d.notes || "");
    setPriority(d.priority);
    setWarehouseOrderId(d.warehouse_order_id || null);
    setSourceScope(d.source_scope === "filial" && d.source_branch_id ? "filial" : "ambas");
    setSourceFilialId(d.source_branch_id || "");
    setSeparationPhotos(d.separation_photos || []);
    setAttachments(
      Array.isArray(d.attachments) && d.attachments.length > 0
        ? (d.attachments as SeparationAttachment[])
        : ((d.separation_photos || []) as string[]).map((url) => ({ url, kind: "mercadoria" as const })),
    );
    setConferente(d.conferente || "");
    setVolumes(d.volumes != null ? String(d.volumes) : "");
    setPesoKg(d.peso_kg != null ? String(d.peso_kg) : "");
    setTransportadora(d.transportadora || "");
    setChecklist((d.checklist as Record<string, boolean>) || {});
    if (d.created_at) {
      const dt = new Date(d.created_at);
      dt.setMinutes(dt.getMinutes() - dt.getTimezoneOffset());
      setCreatedAtLocal(dt.toISOString().slice(0, 16));
    } else {
      setCreatedAtLocal(nowLocal());
    }


    // Refetch current stock for each item directly (avoid stale/blocked values)
    const productIds: string[] = Array.from(new Set(((d.items || []) as any[]).map((i: any) => i.product_id).filter(Boolean) as string[]));
    const freshStock: Record<string, number> = {};
    if (productIds.length > 0) {
      const { data: prods, error: prodErr } = await supabase
        .from("products")
        .select("id, stock_quantity")
        .in("id", productIds);
      if (prodErr) console.warn("[Separacao] stock refetch error:", prodErr);
      (prods || []).forEach((p: any) => { freshStock[p.id] = Number(p.stock_quantity) || 0; });
    }

    setItems(d.items.map((i: any) => ({
      product_id: i.product_id,
      product_name: i.product_name,
      product_sku: i.product_sku,
      stock_quantity: freshStock[i.product_id] ?? (i.stock_quantity ?? 0),
      quantity: i.quantity,
      source_company_id: i.source_company_id,
      source_company_name: companyNameMap[i.source_company_id] || "Origem",
      order_item_id: i.order_item_id ?? null,
      serial_number_ids: i.serial_number_ids || [],
    })));
    setOpenNew(true);
  };

  const addItem = async (p: any, opts?: { keepSearch?: boolean }) => {
    const term = productSearch.trim();

    // If the search term matches a serial number of this product, use SN flow with dedupe
    if (term) {
      try {
        const { data: sn } = await supabase
          .from("product_serial_numbers")
          .select("id, status")
          .in("company_id", sourceCompanyIds)
          .eq("product_id", p.id)
          .eq("serial_number", term)
          .maybeSingle();

        if (sn?.id) {
          if (sn.status && sn.status !== "disponivel" && sn.status !== "em_kit") {
            toast.error(`SN ${term} não está disponível (status: ${sn.status})`);
            return;
          }
          if (sn.status === "em_kit") {
            toast.warning(`SN ${term} está em um kit. A decisão (desmontar/substituir) ocorrerá na expedição.`);
          }

          setItems((prev) => {
            const existing = prev.find((i) => i.product_id === p.id);
            if (existing) {
              const currentSns = existing.serial_number_ids || [];
              if (currentSns.includes(sn.id)) {
                toast.info(`SN ${term} já adicionado`);
                return prev;
              }
              return prev.map((i) =>
                i.product_id === p.id
                  ? { ...i, quantity: i.quantity + 1, serial_number_ids: [...currentSns, sn.id] }
                  : i
              );
            }
            return [...prev, {
              product_id: p.id,
              product_name: p.name,
              product_sku: p.sku,
              product_observacoes: (p as any).observacoes ?? null,
              stock_quantity: Number(p.stock_quantity) || 0,
              quantity: 1,
              source_company_id: p.company_id || companyId!,
              source_company_name: companyNameMap[p.company_id || companyId!],
              serial_number_ids: [sn.id],
            }];
          });
          setLastAddedId(p.id);
          if (!opts?.keepSearch) setProductSearch("");
          setTimeout(() => searchInputRef.current?.focus(), 30);
          return;
        }
      } catch (e) {
        console.warn("[Separacao] SN check error:", e);
      }
    }

    setItems((prev) => {
      const existing = prev.find((i) => i.product_id === p.id);
      if (existing) {
        return prev.map((i) => (i.product_id === p.id ? { ...i, quantity: i.quantity + 1 } : i));
      }
      return [...prev, {
        product_id: p.id,
        product_name: p.name,
        product_sku: p.sku,
        product_observacoes: (p as any).observacoes ?? null,
        stock_quantity: Number(p.stock_quantity) || 0,
        quantity: 1,
        source_company_id: p.company_id || companyId!,
        source_company_name: companyNameMap[p.company_id || companyId!],
        serial_number_ids: [],
      }];
    });
    setLastAddedId(p.id);
    if (!opts?.keepSearch) setProductSearch("");
    setTimeout(() => searchInputRef.current?.focus(), 30);
  };

  const processScanTerm = async (term: string): Promise<boolean> => {
    if (!term || !companyId || sourceCompanyIds.length === 0) return false;


    // 1) Try exact SKU match in already-loaded products
    const exactSku = (products as any[]).find((p) => (p.sku || "").toLowerCase() === term.toLowerCase());
    if (exactSku) {
      addItem(exactSku);
      toast.success(`Adicionado: ${exactSku.name}`);
      return true;
    }

    // 2) Try serial number lookup (exact match)
    try {
      const { data: sn, error: snErr } = await supabase
        .from("product_serial_numbers")
        .select("id, product_id, serial_number, status, company_id")
        .in("company_id", sourceCompanyIds)
        .eq("serial_number", term)
        .maybeSingle();

      if (snErr) console.warn("[Separacao] SN lookup error:", snErr);

      if (sn?.product_id) {
        if (sn.status && sn.status !== "disponivel" && sn.status !== "em_kit") {
          toast.error(`SN ${term} não está disponível (status: ${sn.status})`);
          return false;
        }
        if (sn.status === "em_kit") {
          toast.warning(`SN ${term} está em um kit. A decisão (desmontar/substituir) ocorrerá na expedição.`);
        }

        const { data: prod, error: prodErr } = await supabase
          .from("products")
          .select("id, name, sku, stock_quantity, reserved_quantity, observacoes, company_id")
          .eq("id", sn.product_id)
          .maybeSingle();
        if (prodErr || !prod) {
          toast.error("Produto do SN não encontrado.");
          return false;
        }

        let ok = true;
        setItems((prev) => {
          const existing = prev.find((i) => i.product_id === prod.id);
          if (existing) {
            const currentSns = existing.serial_number_ids || [];
            if (currentSns.includes(sn.id)) {
              ok = false;
              return prev;
            }
            return prev.map((i) =>
              i.product_id === prod.id
                ? { ...i, quantity: i.quantity + 1, serial_number_ids: [...currentSns, sn.id] }
                : i
            );
          }
          return [
            ...prev,
            {
              product_id: prod.id,
              product_name: prod.name,
              product_sku: prod.sku,
              product_observacoes: (prod as any).observacoes ?? null,
              stock_quantity: Number(prod.stock_quantity) || 0,
              quantity: 1,
              source_company_id: prod.company_id || companyId!,
              source_company_name: companyNameMap[prod.company_id || companyId!],
              serial_number_ids: [sn.id],
            },
          ];
        });
        setLastAddedId(prod.id);
        return ok;
      }
    } catch (e) {
      console.error("[Separacao] SN scan error:", e);
    }

    // 3) Fallback: single search result
    if ((products as any[]).length === 1) {
      const target = (products as any[])[0];
      addItem(target);
      toast.success(`Adicionado: ${target.name}`);
      return true;
    }

    return false;
  };

  const handleScanEnter = async () => {
    const term = productSearch.trim();
    if (!term) return;
    const ok = await processScanTerm(term);
    if (ok) {
      setProductSearch("");
      setTimeout(() => searchInputRef.current?.focus(), 30);
    } else {
      toast.error("Nenhum produto ou SN correspondente.");
    }
  };

  const updateQty = (productId: string, qty: number) => {
    setItems((prev) => prev.map((i) => {
      if (i.product_id !== productId) return i;
      const newQty = Math.max(1, Math.min(99999, qty));
      const sns = (i.serial_number_ids || []).slice(0, newQty);
      return { ...i, quantity: newQty, serial_number_ids: sns };
    }));
  };

  // Kit decision dialog state
  const [kitDecision, setKitDecision] = useState<null | {
    productId: string;
    productName: string;
    serialId: string;
    serialNumber: string;
    kitInstanceId: string;
    kitName: string;
  }>(null);

  const applyKitDecision = (r: KitDecisionResult) => {
    if (!kitDecision) return;
    const { productId, serialId } = kitDecision;
    setItems((prev) => prev.map((i) => {
      if (i.product_id !== productId) return i;
      // Force this item to a single SN representing the kit-bound unit
      return {
        ...i,
        quantity: 1,
        serial_number_ids: [serialId],
        kit_action: r.action,
        source_kit_instance_id: r.source_kit_instance_id,
        source_kit_name: r.source_kit_name,
        kit_replacement_serial_id: r.replacement_serial_id || null,
        kit_replacement_serial_number: r.replacement_serial_number || null,
      };
    }));
    setKitDecision(null);
  };

  const toggleSerial = (productId: string, serialId: string) => {
    // Allow selecting kit-bound SNs on separation. The final decision (dismount
    // or replace the component) happens at NF expedition time. Here we only
    // show a non-blocking warning to the user.
    const sn = (serialsByProduct[productId] || []).find((s) => s.id === serialId);
    const item = items.find((i) => i.product_id === productId);
    const alreadySelected = (item?.serial_number_ids || []).includes(serialId);
    if (!alreadySelected && sn?.status === "em_kit" && sn.kit) {
      toast.warning(
        "Este SN faz parte de um kit. Caso ele seja expedido individualmente, o kit poderá ser desmontado e isso pode gerar divergência no estoque.",
      );
    }

    setItems((prev) => prev.map((i) => {
      if (i.product_id !== productId) return i;
      const current = i.serial_number_ids || [];
      const isSelected = current.includes(serialId);
      let next: string[];
      if (isSelected) {
        next = current.filter((s) => s !== serialId);
        // If we removed the kit-bound SN, clear kit fields
        const wasKitSn = i.source_kit_instance_id && current.includes(serialId);
        return {
          ...i,
          serial_number_ids: next,
          ...(wasKitSn ? { kit_action: null, source_kit_instance_id: null, source_kit_name: null, kit_replacement_serial_id: null, kit_replacement_serial_number: null } : {}),
        };
      } else {
        if (current.length >= i.quantity) {
          toast.warning(`Máximo de ${i.quantity} SN(s) para este item`);
          return i;
        }
        next = [...current, serialId];
      }
      return { ...i, serial_number_ids: next };
    }));
  };

  const { data: serialNumbers = [] } = useQuery({
    queryKey: ["separacao-serials", sourceCompanyIds, items.map(i => i.product_id)],
    queryFn: async () => {
      if (sourceCompanyIds.length === 0 || items.length === 0) return [];
      const productIds = items.map(i => i.product_id);
      const { data, error } = await supabase
        .from("product_serial_numbers")
        .select("id, product_id, serial_number, status")
        .in("company_id", sourceCompanyIds)
        .in("product_id", productIds)
        .in("status", ["disponivel", "em_kit"])
        .order("serial_number");
      if (error) throw error;
      const serials = data || [];
      // Fetch kit info for em_kit SNs
      const emKitIds = serials.filter((s: any) => s.status === "em_kit").map((s: any) => s.id);
      let kitMap: Record<string, { kit_instance_id: string; kit_name: string }> = {};
      if (emKitIds.length > 0) {
        const { data: kis } = await supabase
          .from("kit_instance_serials")
          .select("serial_number_id, kit_instance_id, kit_instances(id, name, status, product_kits(name))")
          .in("serial_number_id", emKitIds);
        (kis || []).forEach((k: any) => {
          if (k.kit_instances?.status === "montado") {
            kitMap[k.serial_number_id] = {
              kit_instance_id: k.kit_instance_id,
              kit_name: k.kit_instances?.name || k.kit_instances?.product_kits?.name || "Kit",
            };
          }
        });
      }
      return serials.map((s: any) => ({ ...s, kit: kitMap[s.id] || null }));
    },
    enabled: sourceCompanyIds.length > 0 && items.length > 0 && openNew,
  });

  const serialsByProduct = useMemo(() => {
    const map: Record<string, Array<{ id: string; serial_number: string; status: string; kit: { kit_instance_id: string; kit_name: string } | null }>> = {};
    serialNumbers.forEach((s: any) => {
      if (!map[s.product_id]) map[s.product_id] = [];
      map[s.product_id].push({ id: s.id, serial_number: s.serial_number, status: s.status, kit: s.kit });
    });
    return map;
  }, [serialNumbers]);

  const handleUploadPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const files = input.files;
    if (!files || files.length === 0) return;
    if (!companyId) {
      toast.error("Empresa não identificada");
      input.value = "";
      return;
    }

    setUploadingPhotos(true);
    const newPhotos: string[] = [];

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (file.size > 20 * 1024 * 1024) {
          toast.error(`Arquivo ${file.name} muito grande (máx 20MB)`);
          continue;
        }

        const rawExt = file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
        const ext = rawExt.length > 5 ? "jpg" : rawExt;
        const path = `${companyId}/separations/${Date.now()}_${i}_${Math.random().toString(36).slice(2)}.${ext}`;

        const { error: uploadError } = await supabase.storage
          .from("company-documents")
          .upload(path, file, {
            cacheControl: "3600",
            upsert: false,
            contentType: file.type || `image/${ext === "jpg" ? "jpeg" : ext}`,
          });

        if (uploadError) {
          console.error("[separacao photo upload] failed for", file.name, uploadError);
          throw new Error(`${file.name}: ${uploadError.message}`);
        }

        const { data: urlData, error: urlErr } = await supabase.storage
          .from("company-documents")
          .createSignedUrl(path, 60 * 60 * 24 * 365);

        if (urlErr) throw new Error(`${file.name}: ${urlErr.message}`);
        if (urlData?.signedUrl) newPhotos.push(urlData.signedUrl);
      }

      if (newPhotos.length > 0) {
        setSeparationPhotos(prev => [...prev, ...newPhotos]);
        toast.success(`${newPhotos.length} foto(s) adicionada(s)`);
      }
    } catch (error: any) {
      console.error("Erro upload fotos:", error);
      toast.error(error?.message || "Erro ao enviar fotos");
      if (newPhotos.length > 0) {
        setSeparationPhotos(prev => [...prev, ...newPhotos]);
      }
    } finally {
      setUploadingPhotos(false);
      if (photoInputRef.current) photoInputRef.current.value = "";
    }
  };

  const removePhoto = (url: string) => {
    setSeparationPhotos(prev => prev.filter(p => p !== url));
  };

  const removeItem = (productId: string) => {
    setItems((prev) => prev.filter((i) => i.product_id !== productId));
  };

  const createMutation = useMutation({
    mutationFn: async () => {
      if (!companyId) throw new Error("Empresa não selecionada");
      if (isMatriz && sourceScope === "filial" && !sourceFilialId) {
        throw new Error("Selecione a filial de origem do estoque");
      }
      
      if (items.length === 0 && kitAllocations.length === 0) {
        throw new Error("Adicione pelo menos um produto ou kit");
      }

      const parsed = separacaoSchema.safeParse({
        title,
        destination: destination || undefined,
        notes: notes || undefined,
        priority,
        items: items.length > 0
          ? items.map((i) => ({
              product_id: i.product_id,
              product_name: i.product_name,
              quantity: i.quantity,
              source_company_id: i.source_company_id,
            }))
          : [{ product_id: "00000000-0000-0000-0000-000000000000", product_name: "kit", quantity: 1, source_company_id: companyId }],
      });

      if (!parsed.success) {
        throw new Error(parsed.error.issues[0]?.message || "Dados inválidos");
      }

      const { data: { user } } = await supabase.auth.getUser();

      // Process inside a single operation if possible, but for Supabase we'll do sequential correctly
      let finalSeparationId = editingId;

      if (editingId) {
        const { data: existingSep, error: fetchError } = await supabase
          .from("warehouse_separations")
          .select("id")
          .eq("id", editingId)
          .maybeSingle();
        
        if (fetchError) throw fetchError;
        
        if (!existingSep) {
          console.warn("Separação não encontrada para edição, criando uma nova.");
          finalSeparationId = null;
        } else {
          const { error: updateError } = await supabase
            .from("warehouse_separations")
            .update({
              title: parsed.data.title,
              destination: parsed.data.destination || null,
              notes: parsed.data.notes || null,
              priority: parsed.data.priority,
              source_scope: isMatriz ? sourceScope : "ambas",
              source_branch_id: sourceScope === "filial" ? sourceFilialId : null,
              separation_photos: separationPhotos,
              attachments: attachments as any,
              conferente: conferente || null,
              volumes: volumes ? Number(volumes) : null,
              peso_kg: pesoKg ? Number(String(pesoKg).replace(",", ".")) : null,
              transportadora: transportadora || null,
              checklist: checklist as any,
              warehouse_order_id: warehouseOrderId,
              created_at: new Date(createdAtLocal).toISOString(),
              updated_at: new Date().toISOString()
            })
            .eq("id", editingId);

          if (updateError) throw updateError;
          
          const { error: deleteError } = await supabase
            .from("warehouse_separation_items")
            .delete()
            .eq("separation_id", editingId);

          if (deleteError) throw deleteError;
        }
      }

      if (!finalSeparationId) {
        const { data: sep, error: sepError } = await supabase
          .from("warehouse_separations")
          .insert({
            company_id: companyId,
            title: parsed.data.title,
            destination: parsed.data.destination || null,
            notes: parsed.data.notes || null,
            priority: parsed.data.priority,
            status: "pendente",
            source_scope: isMatriz ? sourceScope : "ambas",
            source_branch_id: sourceScope === "filial" ? sourceFilialId : null,
            separation_photos: separationPhotos,
            attachments: attachments as any,
            conferente: conferente || null,
            volumes: volumes ? Number(volumes) : null,
            peso_kg: pesoKg ? Number(String(pesoKg).replace(",", ".")) : null,
            transportadora: transportadora || null,
            checklist: checklist as any,
            warehouse_order_id: warehouseOrderId,
            created_by: user?.id || null,
            created_at: new Date(createdAtLocal).toISOString(),
          })
          .select("id")
          .single();

        if (sepError) throw sepError;
        finalSeparationId = sep.id;
      }

      // Add items (handles both new and editing cases)
      if (finalSeparationId && items.length > 0) {
        // Log to console for debugging
        console.log("Saving items for separation:", finalSeparationId, items);
        
        const itemsToInsert = items.map(i => ({
          separation_id: finalSeparationId,
          product_id: i.product_id,
          product_name: i.product_name,
          product_sku: i.product_sku || null,
          quantity: i.quantity,
          source_company_id: i.source_company_id,
          order_item_id: i.order_item_id || null,
          serial_number_ids: i.serial_number_ids && i.serial_number_ids.length > 0 ? i.serial_number_ids : null,
          kit_action: i.kit_action || null,
          source_kit_instance_id: i.source_kit_instance_id || null,
          kit_replacement_serial_id: i.kit_replacement_serial_id || null,
        }));

        const { error: itemError } = await supabase
          .from("warehouse_separation_items")
          .insert(itemsToInsert);

        if (itemError) {
          console.error("Error inserting separation items:", itemError);
          throw itemError;
        }
      }

      // Process kit allocations: persist kit_instances / kit_instance_serials
      // and append component-level separation items so stock baixa works.
      if (finalSeparationId && kitAllocations.length > 0) {
        // Validate completeness one more time
        for (const k of kitAllocations) {
          if (k.mode === "build" && k.components.some((c) => !c.selected_serial_id)) {
            throw new Error(`Kit "${k.kit_name}" está incompleto.`);
          }
          if (k.mode === "reuse" && !k.reused_instance_id) {
            throw new Error(`Kit "${k.kit_name}" sem instância selecionada.`);
          }
        }

        const extraItems: any[] = [];

        for (const k of kitAllocations) {
          if (k.mode === "reuse") {
            // Just tag the reused instance with a note pointing to this separation
            await supabase
              .from("kit_instances")
              .update({ notes: `Reservado p/ separação ${finalSeparationId}` })
              .eq("id", k.reused_instance_id!);
            for (const c of k.components) {
              extraItems.push({
                separation_id: finalSeparationId,
                product_id: c.product_id,
                product_name: `[Kit ${k.kit_name}] ${c.product_name}`,
                product_sku: null,
                quantity: 1,
                source_company_id: companyId,
                serial_number_ids: [c.selected_serial_id],
              });
            }
          } else {
            // Build new kit instance
            const { data: newInst, error: instErr } = await supabase
              .from("kit_instances")
              .insert({
                kit_id: k.kit_id,
                company_id: companyId,
                name: `${k.kit_name} (sep ${String(finalSeparationId).slice(0, 6)})`,
                assembled_by: user?.id || null,
                status: "montado",
                notes: `Montado na separação ${finalSeparationId}`,
              })
              .select("id")
              .single();
            if (instErr) throw instErr;

            for (const c of k.components) {
              // If SN comes from another kit, swap: remove old link, insert replacement
              if (c.source_kit_instance_id && c.replacement_serial_id) {
                await supabase
                  .from("kit_instance_serials")
                  .delete()
                  .eq("kit_instance_id", c.source_kit_instance_id)
                  .eq("serial_number_id", c.selected_serial_id);
                await supabase.from("kit_instance_serials").insert({
                  kit_instance_id: c.source_kit_instance_id,
                  product_id: c.product_id,
                  serial_number_id: c.replacement_serial_id,
                });
                // replacement SN now em_kit (in source kit)
                await supabase
                  .from("product_serial_numbers")
                  .update({ status: "em_kit" })
                  .eq("id", c.replacement_serial_id);
              }

              // Insert serial into the new kit instance
              await supabase.from("kit_instance_serials").insert({
                kit_instance_id: newInst.id,
                product_id: c.product_id,
                serial_number_id: c.selected_serial_id,
              });
              // Selected SN is now em_kit (in the new kit)
              await supabase
                .from("product_serial_numbers")
                .update({ status: "em_kit" })
                .eq("id", c.selected_serial_id);

              extraItems.push({
                separation_id: finalSeparationId,
                product_id: c.product_id,
                product_name: `[Kit ${k.kit_name}] ${c.product_name}`,
                product_sku: null,
                quantity: 1,
                source_company_id: companyId,
                serial_number_ids: [c.selected_serial_id],
              });
            }
          }
        }

        if (extraItems.length > 0) {
          const { error: kErr } = await supabase
            .from("warehouse_separation_items")
            .insert(extraItems);
          if (kErr) throw kErr;
        }
      }
    },
    onSuccess: () => {
      toast.success(editingId ? "Separação atualizada" : "Separação criada");
      localStorage.removeItem(storageKey);
      setOpenNew(false);
      resetForm();
      queryClient.invalidateQueries({ queryKey: ["separacao-drafts"] });
    },
    onError: (e: any) => {
      console.error("Erro ao criar/editar separação:", e);
      toast.error(e.message || "Erro inesperado ao salvar");
    },
  });

  const completeMutation = useMutation({
    mutationFn: async ({ id, at }: { id: string; at: string }) => {
      const { error } = await supabase
        .from("warehouse_separations")
        .update({ status: "separado", separated_at: new Date(at).toISOString() })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Separação concluída");
      setConfirmId(null);
      setConfirmAction(null);
      queryClient.invalidateQueries({ queryKey: ["separacao-drafts"] });
    },
    onError: (e: any) => toast.error(e.message),
  });




  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("warehouse_separations").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Separação removida");
      setConfirmId(null);
      setConfirmAction(null);
      queryClient.invalidateQueries({ queryKey: ["separacao-drafts"] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const filtered = useMemo(() => {
    let list = drafts;
    
    // Filtro padrão: exibe pendentes e separadas por padrão.
    // Expedidas só aparecem se o filtro "Expedidas" for selecionado.
    if (filter === "todos") {
      list = list.filter((d: any) => d.status !== "expedido" && d.status !== "incorporado");
    } else if (filter === "expedido") {
      list = list.filter((d: any) => d.status === "expedido" || d.status === "incorporado");
    } else {
      list = list.filter((d: any) => d.status === filter);
    }

    if (searchList.trim()) {
      const q = searchList.toLowerCase();
      list = list.filter(
        (d: any) =>
          d.title.toLowerCase().includes(q) ||
          (d.destination || "").toLowerCase().includes(q) ||
          d.items.some((i: any) => i.product_name.toLowerCase().includes(q))
      );
    }
    return list;
  }, [drafts, filter, searchList]);

  const stats = useMemo(() => ({
    pending: drafts.filter((d: any) => d.status === "pendente").length,
    done: drafts.filter((d: any) => d.status === "separado").length,
    expedited: drafts.filter((d: any) => d.status === "expedido" || d.status === "incorporado").length,
  }), [drafts]);

  const prioridadeColor = (p: string) =>
    p === "alta" ? "border-red-500/40 text-red-600"
    : p === "baixa" ? "border-slate-500/40 text-slate-500"
    : "border-blue-500/40 text-blue-600";

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <Badge variant="outline" className={cn(isDark ? "border-amber-500/30 text-amber-400" : "border-amber-500/40 text-amber-700")}>
            <Clock className="h-3 w-3 mr-1" /> Pendentes: {stats.pending}
          </Badge>
          <Badge variant="outline" className={cn(isDark ? "border-emerald-500/30 text-emerald-400" : "border-emerald-500/40 text-emerald-700")}>
            <CheckCircle2 className="h-3 w-3 mr-1" /> Separadas: {stats.done}
          </Badge>
          {stats.expedited > 0 && (
            <Badge variant="outline" className={cn(isDark ? "border-blue-500/30 text-blue-400" : "border-blue-500/40 text-blue-700")}>
              <Truck className="h-3 w-3 mr-1" /> Expedidas: {stats.expedited}
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="absolute left-2 top-2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              value={searchList}
              onChange={(e) => setSearchList(e.target.value)}
              placeholder="Buscar..."
              className="h-8 w-40 pl-7 text-xs"
            />
          </div>
          <Select value={filter} onValueChange={(v: any) => setFilter(v)}>
            <SelectTrigger className="h-8 w-32 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos</SelectItem>
              <SelectItem value="pendente">Pendentes</SelectItem>
              <SelectItem value="separado">Separadas</SelectItem>
              <SelectItem value="expedido">Expedidas</SelectItem>
            </SelectContent>
          </Select>
          <Button size="sm" onClick={() => { resetForm(); setOpenNew(true); }} className="gap-1.5">
            <Plus className="h-4 w-4" /> Nova separação
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="py-10 text-center text-sm text-muted-foreground">Carregando...</div>
      ) : filtered.length === 0 ? (
        <Card className={cn(isDark ? "bg-white/5 border-white/10" : "bg-white")}>
          <CardContent className="py-10 text-center">
            <Package className={cn("h-10 w-10 mx-auto mb-2 opacity-40", isDark ? "text-white" : "text-slate-500")} />
            <p className={cn("text-sm", isDark ? "text-slate-400" : "text-slate-500")}>
              Nenhuma separação {filter !== "todos" ? `(${filter})` : "registrada"}
            </p>
          </CardContent>
        </Card>
      ) : (
        <ScrollArea className="h-[600px] pr-2">
          <div className="divide-y" style={{ borderColor: "hsl(var(--border))" }}>
            {filtered.map((d: any) => {
              const totalQty = d.items.reduce((s: number, i: any) => s + i.quantity, 0);
              const isExpanded = expandedId === d.id;
              const statusLabel =
                d.status === "pendente" ? "Pendente" :
                d.status === "separado" ? "Separada" :
                (d.status === "expedido" || d.status === "incorporado") ? "Expedida" : "Cancelada";
              const statusClass =
                d.status === "pendente" ? theme.warningText :
                d.status === "separado" ? theme.successText :
                (d.status === "expedido" || d.status === "incorporado") ? "text-blue-400" :
                theme.textSecondary;
              return (
                <div key={d.id} style={{ borderColor: "hsl(var(--border))" }}>
                  <div
                    className="flex items-center justify-between gap-3 py-2.5 cursor-pointer hover:bg-muted/50 px-2 rounded-lg transition-colors"
                    onClick={() => setExpandedId(isExpanded ? null : d.id)}
                  >
                    <div className="min-w-0 flex-1 overflow-hidden">
                      <div className="mb-1 flex items-center gap-2 flex-wrap text-xs">
                        <span className={cn("font-mono", theme.textPrimary)}>{d.title}</span>
                        <span className={cn("text-[11px]", statusClass)}>• {statusLabel}</span>
                        {d.priority && d.priority !== "normal" && (
                          <span className={cn("text-[11px]", d.priority === "alta" ? "text-red-400" : theme.textSecondary)}>
                            • {d.priority === "alta" ? "🔴 Alta" : "⚪ Baixa"}
                          </span>
                        )}
                        {d.creator_name && (
                          <span className={cn("text-[11px]", theme.textSecondary)}>• 👤 {d.creator_name}</span>
                        )}
                      </div>
                      {d.destination && (
                        <p className={cn("text-sm font-medium line-clamp-1 break-all", theme.textPrimary)} title={d.destination}>
                          {d.destination}
                        </p>
                      )}
                      <p className={cn("text-xs", theme.textSecondary)}>
                        {d.items.length} {d.items.length === 1 ? "item" : "itens"}
                        {totalQty > 0 && ` (${totalQty} un.)`}
                        {` · ${format(new Date(d.created_at), "dd/MM/yyyy HH:mm")}`}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
                      {d.status === "pendente" && (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleEdit(d)}
                            className={cn("shrink-0 h-8 w-8 p-0",
                              isDark ? "bg-blue-500/10 border-white/15 text-blue-300 hover:bg-blue-500/20" : "bg-blue-50 border-blue-300 text-blue-700 hover:bg-blue-100"
                            )}
                            title="Editar"
                          >
                            <Edit2 className="h-4 w-4" />
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => { setConfirmId(d.id); setConfirmAction("complete"); setActionAt(nowLocal()); }}
                            className={cn("shrink-0 gap-2 h-8 text-xs",
                              isDark ? "bg-emerald-500/10 border-white/15 text-emerald-300 hover:bg-emerald-500/20" : "bg-emerald-50 border-emerald-300 text-emerald-700 hover:bg-emerald-100"
                            )}
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            Concluir
                          </Button>
                        </>
                      )}
                      {d.status === "separado" && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setExpedirSeparation(d)}
                          className={cn("shrink-0 gap-2 h-8 text-xs",
                            isDark ? "bg-blue-500/10 border-white/15 text-blue-300 hover:bg-blue-500/20" : "bg-blue-50 border-blue-300 text-blue-700 hover:bg-blue-100"
                          )}
                        >
                          <Truck className="h-4 w-4" />
                          Expedir
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => { setConfirmId(d.id); setConfirmAction("delete"); }}
                        className={cn("shrink-0 h-8 w-8 p-0",
                          isDark ? "bg-red-500/10 border-white/15 text-red-300 hover:bg-red-500/20" : "bg-red-50 border-red-300 text-red-700 hover:bg-red-100"
                        )}
                        title="Remover"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setExpandedId(isExpanded ? null : d.id)}
                        className="h-8 w-8 p-0 shrink-0"
                        title={isExpanded ? "Recolher" : "Ver itens"}
                      >
                        {isExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                      </Button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="px-3 pb-3 pt-1">
                      {d.items.length > 0 ? (
                        <div className="space-y-0.5 text-xs">
                          {d.items.map((item: any) => (
                            <div key={item.id} className="flex items-start justify-between gap-3 py-1">
                              <div className="min-w-0 flex-1">
                                <span className={cn("font-medium", theme.textPrimary)}>{item.product_name}</span>
                                {item.product_sku && (
                                  <span className={cn("ml-2 font-mono text-[11px]", theme.textSecondary)}>
                                    SKU: {item.product_sku}
                                  </span>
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

                      {d.notes && (
                        <p className={cn("text-xs italic mt-2", theme.textSecondary)}>"{d.notes}"</p>
                      )}

                      {(() => {
                        const atts: SeparationAttachment[] = Array.isArray(d.attachments) && d.attachments.length > 0
                          ? d.attachments
                          : ((d.separation_photos || []) as string[]).map((url) => ({ url, kind: "mercadoria" as const }));
                        if (atts.length === 0) return null;
                        return (
                          <div className="flex -space-x-2 mt-3">
                            {atts.slice(0, 6).map((a, i) => (
                              <div key={i} className="w-8 h-8 rounded-lg border-2 border-[#161b22] overflow-hidden cursor-pointer bg-muted flex items-center justify-center" onClick={() => window.open(a.url, "_blank")} title={a.caption || a.name || a.kind}>
                                {(a.mime || "").startsWith("image/") || /\.(png|jpe?g|webp|gif)(\?|$)/i.test(a.url)
                                  ? <img src={a.url} className="w-full h-full object-cover" />
                                  : <FileText className="h-3.5 w-3.5 text-muted-foreground" />}
                              </div>
                            ))}
                            {atts.length > 6 && (
                              <div className="w-8 h-8 rounded-lg border-2 border-[#161b22] bg-white/5 flex items-center justify-center text-[10px] text-white font-bold">
                                +{atts.length - 6}
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </ScrollArea>
      )}

      <Dialog open={openNew} onOpenChange={setOpenNew}>
        <DialogContent className={cn("max-w-4xl max-h-[95vh] flex flex-col p-0 overflow-hidden", isDark ? "bg-[#161b22] border-white/10" : "bg-white")}>
          <DialogHeader className={cn("px-6 py-4 border-b flex flex-row items-center justify-between", isDark ? "border-white/10" : "border-slate-100")}>
            <div className="flex items-center gap-2">
              <div className={cn("p-2 rounded-lg bg-primary/10")}>
                <Boxes className="h-5 w-5 text-primary" />
              </div>
              <div>
                <DialogTitle className={cn("text-lg font-bold tracking-tight", isDark ? "text-white" : "text-slate-900")}>
                  {editingId ? "Editar Separação de Mercadorias" : "Nova Separação de Mercadorias"}
                </DialogTitle>
                <p className={cn("text-xs font-medium opacity-60", isDark ? "text-slate-400" : "text-slate-500")}>
                  Preencha os dados abaixo para iniciar o processo de separação
                </p>
              </div>
            </div>
          </DialogHeader>

          <div className="flex-1 overflow-hidden grid grid-cols-1 lg:grid-cols-5 gap-0">
            {/* Esquerda: Itens e Busca (60%) */}
            <div className={cn("lg:col-span-3 flex flex-col overflow-hidden border-r", isDark ? "border-white/10" : "border-slate-100")}>
              <ScrollArea className="flex-1">
                <div className="p-6 space-y-6">
                  {/* Dados Básicos */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label className={cn("text-xs font-bold uppercase tracking-wide opacity-70", isDark && "text-slate-300")}>
                        Título / Identificação
                      </Label>
                      <div className="relative">
                        <FileText className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                        <Input 
                          value={title} 
                          onChange={(e) => setTitle(e.target.value)} 
                          placeholder="Ex: Pedido João Silva" 
                          className={cn("pl-8 h-9 text-sm", isDark && "bg-white/5 border-white/20 text-white placeholder:text-white/30")} 
                        />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Label className={cn("text-xs font-bold uppercase tracking-wide opacity-70", isDark && "text-slate-300")}>
                        Prioridade
                      </Label>
                      <Select value={priority} onValueChange={(v: any) => setPriority(v)}>
                        <SelectTrigger className={cn("h-9 text-sm", isDark && "bg-white/5 border-white/20 text-white")}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="baixa">Baixa</SelectItem>
                          <SelectItem value="normal">Normal</SelectItem>
                          <SelectItem value="alta">Alta</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label className={cn("text-xs font-bold uppercase tracking-wide opacity-70", isDark && "text-slate-300")}>
                      Destino / Cliente
                    </Label>
                    <div className="relative">
                      <Truck className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                      <Input 
                        value={destination} 
                        onChange={(e) => setDestination(e.target.value)} 
                        placeholder="Ex: Balcão, Transportadora X..." 
                        className={cn("pl-8 h-9 text-sm", isDark && "bg-white/5 border-white/20 text-white placeholder:text-white/30")} 
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label className={cn("text-xs font-bold uppercase tracking-wide opacity-70", isDark && "text-slate-300")}>
                      Data / Hora da Separação
                      <span className="ml-1 font-normal opacity-70 normal-case">(editável)</span>
                    </Label>
                    <Input
                      type="datetime-local"
                      value={createdAtLocal}
                      onChange={(e) => setCreatedAtLocal(e.target.value)}
                      className={cn("h-9 text-sm", isDark && "bg-white/5 border-white/20 text-white")}
                    />
                  </div>


                  {/* Origem do estoque é identificada automaticamente pelo produto escolhido na busca */}


                  <div className="space-y-3">
                    <h3 className={cn("text-xs font-semibold uppercase tracking-wide opacity-70", isDark ? "text-slate-200" : "text-slate-500")}>
                      Observações
                    </h3>
                    <Textarea 
                      value={notes} 
                      onChange={(e) => setNotes(e.target.value)} 
                      placeholder="Detalhes adicionais para a equipe de separação..." 
                        className={cn("text-sm min-h-[80px]", isDark && "bg-white/5 border-white/20 text-white placeholder:text-white/30")} 
                    />
                  </div>

                  {/* Conferência da separação */}
                  <div className="space-y-3">
                    <h3 className={cn("text-xs font-semibold uppercase tracking-wide opacity-70", isDark ? "text-slate-200" : "text-slate-500")}>
                      Conferência e volumes
                    </h3>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs">Conferente</Label>
                        <Input value={conferente} onChange={(e) => setConferente(e.target.value)} placeholder="Quem conferiu"
                          className={cn("h-9 text-sm", isDark && "bg-white/5 border-white/20 text-white placeholder:text-white/30")} />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">Transportadora</Label>
                        <Input value={transportadora} onChange={(e) => setTransportadora(e.target.value)} placeholder="Opcional"
                          className={cn("h-9 text-sm", isDark && "bg-white/5 border-white/20 text-white placeholder:text-white/30")} />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">Volumes</Label>
                        <Input type="number" min={0} value={volumes} onChange={(e) => setVolumes(e.target.value)} placeholder="0"
                          className={cn("h-9 text-sm", isDark && "bg-white/5 border-white/20 text-white placeholder:text-white/30")} />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">Peso total (kg)</Label>
                        <Input value={pesoKg} onChange={(e) => setPesoKg(e.target.value)} placeholder="0,00"
                          className={cn("h-9 text-sm", isDark && "bg-white/5 border-white/20 text-white placeholder:text-white/30")} />
                      </div>
                    </div>

                    <div className="space-y-2">
                      {CHECKLIST_ITEMS.map((label) => (
                        <label key={label} className="flex items-center gap-2 text-sm cursor-pointer">
                          <Checkbox
                            checked={!!checklist[label]}
                            onCheckedChange={(v) => setChecklist((prev) => ({ ...prev, [label]: !!v }))}
                          />
                          <span className={theme.textSecondary}>{label}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  {/* Anexos da Separação */}
                  <div className="space-y-3">
                    <h3 className={cn("text-xs font-semibold uppercase tracking-wide opacity-70", isDark ? "text-slate-200" : "text-slate-500")}>
                      Anexos da separação
                    </h3>
                    <SeparationAttachments
                      companyId={companyId}
                      value={attachments}
                      onChange={setAttachments}
                      isDark={isDark}
                    />
                  </div>
                </div>
              </ScrollArea>
            </div>

            {/* Direita: Busca e Itens (40%) */}
            <div className={cn("lg:col-span-2 flex flex-col overflow-hidden", isDark ? "bg-white/[0.01]" : "bg-slate-50/50")}>
              {/* Header de Busca */}
              <div className={cn("p-4 border-b space-y-3", isDark ? "border-white/10" : "border-slate-100")}>
                <h3 className={cn("text-xs font-bold uppercase tracking-wider opacity-70", isDark ? "text-slate-300" : "text-slate-500")}>
                  Adicionar Produtos
                </h3>

                <div className="grid grid-cols-2 gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-9 w-full text-xs gap-1.5 border-blue-500/40 text-blue-500"
                    onClick={() => setKitPickerOpen(true)}
                  >
                    <Boxes className="h-3.5 w-3.5" /> Adicionar Kit
                  </Button>
                  <BulkSnImportButton onScan={processScanTerm} />
                  <Button
                    variant={scanMode ? "default" : "outline"}
                    size="sm"
                    className={cn("h-9 w-full text-xs gap-1.5", scanMode && "bg-primary text-white border-none")}
                    onClick={() => setScanMode(!scanMode)}
                  >
                    <ScanLine className="h-3.5 w-3.5" /> {scanMode ? "Scanner Ativo" : "Usar Scanner"}
                  </Button>
                </div>

                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    ref={searchInputRef}
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && scanMode) handleScanEnter();
                    }}
                    placeholder={scanMode ? "Bipe o código de barras..." : "Nome ou SKU..."}
                    className={cn("pl-8 h-9 text-sm", isDark && "bg-white/5 border-white/20 text-white placeholder:text-white/30")}
                    autoFocus
                  />
                  {productSearch && (
                    <div className={cn(
                      "absolute top-full left-0 right-0 z-50 mt-1 max-h-[300px] overflow-y-auto rounded-xl border shadow-2xl",
                      isDark ? "bg-[#161b22] border-white/10" : "bg-white border-slate-200"
                    )}>
                      {products.length === 0 ? (
                        <div className="p-4 text-center text-xs text-muted-foreground">Nenhum produto encontrado</div>
                      ) : (
                        <div className="p-1.5 space-y-1">
                          {products.map((p: any) => (
                            <button
                              key={p.id}
                              onClick={() => addItem(p)}
                              className={cn(
                                "w-full text-left p-2.5 rounded-lg flex items-center justify-between transition-all",
                                isDark ? "hover:bg-white/5" : "hover:bg-slate-50"
                              )}
                            >
                              <div className="flex-1 min-w-0">
                                <p className={cn("text-xs font-bold break-words leading-tight mb-0.5", isDark ? "text-white" : "text-slate-900")}>{p.name}</p>
                                <div className="flex items-center gap-2">
                                  <p className="text-[10px] text-muted-foreground font-mono">{p.sku || "S/ SKU"}</p>
                                  {isMatriz && (
                                    <span className="text-[9px] font-bold text-blue-400 opacity-80">
                                      📦 {p.company_id === companyId ? "Matriz" : (companyNameMap[p.company_id] || "Filial")}
                                    </span>
                                  )}
                                </div>
                              </div>
                              <div className="text-right ml-3 shrink-0">
                                {(() => {
                                  const reserved = Number((p as any).reserved_quantity) || 0;
                                  const disponivel = Math.max(0, Number(p.stock_quantity) - reserved);
                                  return (
                                    <>
                                      <p className={cn("text-xs font-bold", disponivel <= 0 ? "text-red-500" : "text-emerald-500")}>
                                        {disponivel} un disp.
                                      </p>
                                      {reserved > 0 && (
                                        <p className="text-[10px] text-orange-500">🔒 {reserved} reservado</p>
                                      )}
                                    </>
                                  );
                                })()}
                              </div>

                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Kits a separar */}
              {kitAllocations.length > 0 && (
                <div className={cn("px-4 py-2 border-b space-y-1.5", isDark ? "border-white/10 bg-blue-500/5" : "border-slate-100 bg-blue-50/40")}>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-blue-500">
                      Kits a Separar ({kitAllocations.length})
                    </span>
                  </div>
                  {kitAllocations.map((k) => (
                    <div key={k.local_id} className={cn("p-2 rounded-lg border flex items-start justify-between gap-2", isDark ? "border-white/10 bg-white/[0.02]" : "border-blue-200 bg-white")}>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <Boxes className="h-3 w-3 text-blue-500" />
                          <span className={cn("text-[11px] font-bold", isDark && "text-slate-200")}>{k.kit_name}</span>
                          <Badge variant="outline" className="text-[9px] h-3.5 px-1 border-blue-500/40 text-blue-500">
                            {k.mode === "reuse" ? "Aproveitado" : "Novo"}
                          </Badge>
                        </div>
                        <div className="mt-0.5 text-[10px] text-muted-foreground font-mono break-all">
                          {k.components.map((c) => c.selected_serial_number).filter(Boolean).join(" · ")}
                        </div>
                      </div>
                      <Button variant="ghost" size="icon" className="h-6 w-6 text-destructive shrink-0"
                        onClick={() => setKitAllocations((p) => p.filter((x) => x.local_id !== k.local_id))}
                      >
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}

              {/* Lista de Itens Adicionados */}
              <div className="flex-1 overflow-hidden flex flex-col">
                <div className={cn("px-4 py-2 border-b flex items-center justify-between bg-muted/20", isDark ? "border-white/10" : "border-slate-100")}>
                  <span className={cn("text-[10px] font-bold uppercase tracking-wider opacity-60", isDark ? "text-slate-400" : "text-slate-500")}>
                    Itens Selecionados ({items.length})
                  </span>
                  {items.length > 0 && (
                    <Button variant="ghost" size="sm" onClick={() => setItems([])} className="h-6 text-[10px] text-destructive hover:bg-destructive/10">
                      Limpar Lista
                    </Button>
                  )}
                </div>
                <ScrollArea className="flex-1">
                  <div className="p-4 space-y-2">
                    {items.length === 0 ? (
                      <div className="py-12 flex flex-col items-center justify-center text-muted-foreground opacity-30">
                        <Boxes className="h-10 w-10 mb-2" />
                        <p className="text-xs font-medium text-center px-4">Utilize a busca ou scanner para adicionar produtos</p>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {items.map((item) => (
                          <div 
                            key={item.product_id} 
                            className={cn(
                              "p-2.5 rounded-xl border flex flex-col gap-2 group transition-all",
                              isDark ? "bg-white/[0.02] border-white/5 hover:border-white/20" : "bg-white border-slate-200 shadow-sm"
                            )}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex-1 min-w-0">
                                <p className={cn("text-[11px] font-bold break-words leading-tight", isDark ? "text-slate-200" : "text-slate-900")}>
                                  {item.product_name}
                                </p>
                                <div className="flex items-center gap-2 mt-0.5">
                                  {item.product_sku && <span className="text-[10px] font-mono text-muted-foreground">SKU: {item.product_sku}</span>}
                                  <Badge variant="outline" className={cn("text-[9px] h-3.5 px-1 border-none", 
                                    item.stock_quantity! < item.quantity ? "bg-red-500/10 text-red-500" : "bg-emerald-500/10 text-emerald-500")}>
                                    Estoque: {item.stock_quantity}
                                  </Badge>
                                </div>
                                {item.product_observacoes && (
                                  <p className="text-[10px] text-amber-500 mt-0.5 whitespace-pre-wrap break-words">
                                    Obs.: {item.product_observacoes}
                                  </p>
                                )}
                              </div>

                              <Button 
                                variant="ghost" 
                                size="icon" 
                                className="h-6 w-6 text-destructive" 
                                onClick={(e) => {
                                  e.stopPropagation();
                                  removeItem(item.product_id);
                                }}
                              >
                                <X className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-1 bg-muted/40 rounded-lg p-0.5">
                                <Button variant="ghost" size="icon" className="h-6 w-6" onClick={(e) => { e.stopPropagation(); updateQty(item.product_id, item.quantity - 1); }}>
                                  <Minus className="h-3 w-3" />
                                </Button>
                                <Input 
                                  type="number" 
                                  value={item.quantity} 
                                  onChange={(e) => { e.stopPropagation(); updateQty(item.product_id, parseInt(e.target.value)); }} 
                                  onClick={(e) => e.stopPropagation()}
                                  className="h-6 w-10 text-center text-xs font-bold bg-transparent border-none p-0 focus-visible:ring-0" 
                                />
                                <Button variant="ghost" size="icon" className="h-6 w-6" onClick={(e) => { e.stopPropagation(); updateQty(item.product_id, item.quantity + 1); }}>
                                  <Plus className="h-3 w-3" />
                                </Button>
                              </div>
                            </div>

                            {/* Aviso de kit afetado */}
                            {item.kit_action && item.source_kit_instance_id && (
                              <div className={cn(
                                "mt-1 px-2 py-1 rounded text-[10px] flex items-center gap-1.5 border",
                                item.kit_action === "desmontar"
                                  ? "border-red-500/40 text-red-500 bg-red-500/5"
                                  : "border-emerald-500/40 text-emerald-500 bg-emerald-500/5",
                              )}>
                                <Boxes className="h-3 w-3 shrink-0" />
                                <span className="truncate">
                                  {item.kit_action === "desmontar"
                                    ? `Kit "${item.source_kit_name}" será DESMONTADO ao expedir`
                                    : `Componente do kit "${item.source_kit_name}" será SUBSTITUÍDO por SN ${item.kit_replacement_serial_number}`}
                                </span>
                              </div>
                            )}

                            {serialsByProduct[item.product_id]?.length > 0 && (
                              <div className="mt-1">
                                <Popover
                                  open={snPickerProduct === item.product_id}
                                  onOpenChange={(o) => setSnPickerProduct(o ? item.product_id : null)}
                                >
                                  <PopoverTrigger asChild>
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      className={cn(
                                        "h-7 w-full justify-between text-[10px] gap-1 px-2 border-dashed",
                                        (item.serial_number_ids?.length || 0) === item.quantity
                                          ? "border-blue-500/50 text-blue-400"
                                          : "border-amber-500/50 text-amber-400"
                                      )}
                                    >
                                      <div className="flex items-center gap-1">
                                        <Barcode className="h-3 w-3" />
                                        {(item.serial_number_ids?.length || 0) === 0
                                          ? "Vincular SNs"
                                          : `SNs: ${item.serial_number_ids?.length}/${item.quantity}`}
                                      </div>
                                      <ChevronDown className={cn("h-3 w-3 transition-transform", snPickerProduct === item.product_id && "rotate-180")} />
                                    </Button>
                                  </PopoverTrigger>
                                  <PopoverContent className="w-[300px] p-0" align="start">
                                    <div className="p-2 border-b bg-muted/20">
                                      <div className="flex items-center justify-between mb-2">
                                        <span className="text-[10px] font-bold uppercase">Selecionar SNs</span>
                                        <Badge variant="outline" className="text-[9px] h-4">
                                          {(item.serial_number_ids?.length || 0)}/{item.quantity}
                                        </Badge>
                                      </div>
                                      <div className="relative">
                                        <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3 w-3 text-muted-foreground" />
                                        <Input
                                          value={snSearch}
                                          onChange={(e) => setSnSearch(e.target.value)}
                                          placeholder="Buscar SN..."
                                          className="h-7 pl-6 text-xs"
                                          autoFocus
                                        />
                                      </div>
                                      <div className="mt-2">
                                        <SnImportButton
                                          productId={item.product_id}
                                          productName={item.product_name}
                                          availableSerials={serialsByProduct[item.product_id] || []}
                                          selectedSerialIds={item.serial_number_ids || []}
                                          maxQuantity={item.quantity}
                                          onAdd={(pid, sid) => toggleSerial(pid, sid)}
                                        />
                                      </div>
                                    </div>
                                    <ScrollArea className="h-40">
                                      <div className="p-1 space-y-0.5">
                                        {(serialsByProduct[item.product_id] || [])
                                          .filter(sn => sn.serial_number.toLowerCase().includes(snSearch.toLowerCase()))
                                          .map(sn => {
                                            const isSelected = (item.serial_number_ids || []).includes(sn.id);
                                            return (
                                              <div
                                                key={sn.id}
                                                onClick={() => toggleSerial(item.product_id, sn.id)}
                                                className={cn(
                                                  "flex items-center justify-between gap-2 p-1.5 rounded text-[11px] cursor-pointer transition-colors",
                                                  isSelected
                                                    ? "bg-blue-500/10 text-blue-400"
                                                    : sn.status === "em_kit"
                                                      ? (isDark ? "hover:bg-amber-500/10" : "hover:bg-amber-50")
                                                      : (isDark ? "hover:bg-white/5" : "hover:bg-accent"),
                                                )}
                                              >
                                                <div className="flex items-center gap-2 min-w-0">
                                                  <Checkbox checked={isSelected} onCheckedChange={() => {}} className="h-3 w-3" />
                                                  <span className="font-mono truncate">{sn.serial_number}</span>
                                                </div>
                                                {sn.status === "em_kit" && sn.kit && (
                                                  <Badge
                                                    variant="outline"
                                                    className="text-[9px] h-4 px-1 border-amber-500/50 text-amber-500 shrink-0"
                                                    title={`Pertence ao kit ${sn.kit.kit_name}`}
                                                  >
                                                    <Boxes className="h-2.5 w-2.5 mr-0.5" /> {sn.kit.kit_name}
                                                  </Badge>
                                                )}
                                              </div>
                                            );
                                          })}
                                      </div>
                                    </ScrollArea>
                                  </PopoverContent>
                                </Popover>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </ScrollArea>
              </div>
            </div>
          </div>

          <DialogFooter className={cn("p-4 border-t flex items-center justify-between", isDark ? "border-white/10 bg-white/[0.02]" : "border-slate-100 bg-slate-50/50")}>
            <div className="hidden sm:block">
              {items.length > 0 && (
                <div className="flex flex-col">
                  <span className={cn("text-[10px] font-bold uppercase tracking-wider opacity-60", isDark ? "text-slate-400" : "text-slate-500")}>
                    Resumo do Pedido
                  </span>
                  <span className={cn("text-xs font-bold", isDark ? "text-white" : "text-slate-900")}>
                    {items.reduce((acc, curr) => acc + curr.quantity, 0)} unidades em {items.length} itens
                  </span>
                </div>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button variant="ghost" onClick={() => setOpenNew(false)} className={cn(isDark && "text-slate-400")}>
                Cancelar
              </Button>
              <Button 
                disabled={(items.length === 0 && kitAllocations.length === 0) || createMutation.isPending} 
                onClick={() => createMutation.mutate()}
                className="bg-primary text-white font-bold px-6 shadow-lg shadow-primary/20 hover:scale-[1.02] transition-transform"
              >
                {createMutation.isPending ? (editingId ? "Salvando..." : "Criando...") : (editingId ? "Salvar Alterações" : "Criar Separação")}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <KitSeparationPicker
        open={kitPickerOpen}
        onOpenChange={setKitPickerOpen}
        sourceCompanyIds={sourceCompanyIds}
        isDark={isDark}
        onConfirm={(alloc) => setKitAllocations((p) => [...p, alloc])}
      />

      {kitDecision && (
        <KitSnDecisionDialog
          open={!!kitDecision}
          onOpenChange={(o) => { if (!o) setKitDecision(null); }}
          isDark={isDark}
          serialId={kitDecision.serialId}
          serialNumber={kitDecision.serialNumber}
          productId={kitDecision.productId}
          productName={kitDecision.productName}
          kitInstanceId={kitDecision.kitInstanceId}
          kitName={kitDecision.kitName}
          sourceCompanyIds={sourceCompanyIds}
          onConfirm={applyKitDecision}
        />
      )}

      <ExpedirSeparacaoDialog
        open={!!expedirSeparation}
        onOpenChange={(v) => { if (!v) setExpedirSeparation(null); }}
        companyId={companyId}
        separation={expedirSeparation}
        isDark={isDark}
        onDone={() => { setExpedirSeparation(null); refetch(); }}
      />

      {/* Alerta de Confirmação */}
      <AlertDialog open={!!confirmId} onOpenChange={() => setConfirmId(null)}>
        <AlertDialogContent className={cn(isDark && "bg-[#1e1e1e] border-white/10")}>
          <AlertDialogHeader>
            <AlertDialogTitle className={isDark ? "text-white" : ""}>
              {confirmAction === "delete" ? "Remover separação?" : "Concluir separação?"}
            </AlertDialogTitle>
            <AlertDialogDescription className={isDark ? "text-slate-400" : ""}>
              {confirmAction === "delete"
                ? "Esta ação removerá permanentemente esta lista de separação."
                : "Deseja marcar esta separação como concluída? Depois disso ela poderá ser expedida com o XML e o PDF da nota fiscal."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {confirmAction !== "delete" && (
            <div className="space-y-1.5 px-1">
              <Label className={cn("text-xs", isDark ? "text-slate-300" : "text-muted-foreground")}>
                Data/Hora da separação
                <span className="ml-1 font-normal opacity-70">(editável)</span>
              </Label>
              <Input
                type="datetime-local"
                value={actionAt}
                onChange={(e) => setActionAt(e.target.value)}
                className={cn("h-9 text-sm", isDark && "bg-white/5 border-white/20 text-white")}
              />
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel className={isDark ? "bg-white/5 border-white/10 text-white" : ""}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className={confirmAction === "delete" ? "bg-destructive text-white hover:bg-destructive/90" : ""}
              onClick={() => {
                if (confirmAction === "delete") deleteMutation.mutate(confirmId!);
                else completeMutation.mutate({ id: confirmId!, at: actionAt });
              }}
            >
              Confirmar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default SeparacaoMercadoriaTab;
