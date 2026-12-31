import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useMediaViewer } from "@/components/ui/MediaViewer";
import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useAuth } from "@/contexts/AuthContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";


import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Popover, PopoverContent, PopoverTrigger,
} from "@/components/ui/popover";

import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import {
  Plus, Trash2, Upload, FileText, Package, AlertTriangle, X, Minus,
  DollarSign, Hash, Search, ScanLine, Sparkles, Boxes, Barcode, ChevronDown, Warehouse,
  PackageCheck, ListChecks, ArrowRight, Check, RefreshCw

} from "lucide-react";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { SnImportButton } from "./SnImportButton";
import { BulkSnImportButton } from "./BulkSnImportButton";
import ExpeditionSnConfirmDialog, { SnConfirmItem } from "./ExpeditionSnConfirmDialog";
import ExpeditionNotasImportDialog, { type NotaImportada, type NotaImportItem } from "./ExpeditionNotasImportDialog";
import type { WarehouseExpeditionRequest } from "@/lib/warehouse-flow";

const MAX_PHOTO_MB = 20;
const MAX_TERMO_MB = 15;
const MAX_PHOTOS = 10;
const IMAGE_EXT = ["jpg", "jpeg", "png", "webp", "gif", "heic", "heif", "bmp"];


const expeditionSchema = z.object({
  numeroNota: z.string().trim().max(50, "Máx. 50 caracteres").optional(),
  valorNota: z.number().min(0, "Valor inválido").max(99999999, "Valor muito alto").optional(),
  observacao: z.string().trim().max(1000, "Máx. 1000 caracteres").optional(),
  items: z.array(z.object({
    product_id: z.string().uuid(),
    product_name: z.string().min(1).max(200),
    quantity: z.number().int().positive("Quantidade deve ser > 0").max(99999, "Quantidade muito alta"),
  })).min(1, "Adicione pelo menos um produto"),
});

interface ProductItem {
  id?: string;
  product_id: string;
  product_name: string;
  product_sku?: string | null;
  product_code?: string | null;
  quantity: number;
  unit_price?: number;
  stock_quantity?: number;
  serial_number_ids?: string[];
  source_company_id?: string;
  is_unlinked?: boolean;
  components?: any[];
  component_selections?: Record<string, string[]>; // { component_product_id: serial_number_ids[] }
  /** Nota fiscal de origem (importação de uma ou mais NFs) */
  nota_numero?: string | null;
  /** Quantidade original do item na nota (para detectar expedição parcial) */
  nota_qty_original?: number | null;
  ncm?: string | null;
  cfop?: string | null;
}

interface ExpeditionPayment {
  id?: string;
  valor: number;
  data_pagamento: string;
  forma_pagamento: string;
  descricao: string;
}

interface ExpeditionFormDialogProps {

  open: boolean;
  onOpenChange: (open: boolean) => void;
  expedition?: any;
  /** Solicitação vinda da aba "Pedidos" (separação já concluída + NF emitida) */
  orderPrefill?: WarehouseExpeditionRequest | null;
}

const normalizeSerialProductName = (value?: string | null) =>
  (value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const getSerialProductIdentity = (value?: string | null) => {
  const normalized = normalizeSerialProductName(value);
  const tokens = normalized.split(" ").filter(Boolean);
  const findCode = (pattern: RegExp) => tokens.find((token) => pattern.test(token));

  const batteryCode = findCode(/^db\d+[a-z0-9]*$/);
  if (batteryCode) return `bateria:${batteryCode}`;

  const chargerCode = findCode(/^c\d+[a-z0-9]*$/);
  if (chargerCode) return `carregador:${chargerCode}`;

  const droneCode = findCode(/^t\d+[a-z0-9]*$/);
  if (droneCode && (tokens.includes("drone") || tokens.includes("agras"))) {
    return `drone:${droneCode}`;
  }

  return findCode(/^(?=.*[a-z])(?=.*\d)[a-z0-9]+$/) || normalized;
};

const serialNamesReferToSameProduct = (left?: string | null, right?: string | null) => {
  const a = normalizeSerialProductName(left);
  const b = normalizeSerialProductName(right);
  if (!a || !b) return false;
  if (a === b || a.startsWith(`${b} `) || b.startsWith(`${a} `)) return true;
  return getSerialProductIdentity(a) === getSerialProductIdentity(b);
};

const ExpeditionFormDialog = ({ open, onOpenChange, expedition, orderPrefill }: ExpeditionFormDialogProps) => {
  const { openMedia } = useMediaViewer();
  const handleOpenChange = (newOpen: boolean) => {
    if (!newOpen) {
      const hasChanges =
        numeroNota !== "" ||
        valorNota !== "" ||
        observacao !== "" ||
        items.length > 0 ||
        notasImportadas.length > 0 ||
        fotos.length > 0 ||
        termoUrls.length > 0;
        
      if (hasChanges) {
        if (!confirm("Deseja mesmo fechar o formulário? As alterações não salvas serão perdidas.")) {
          return;
        }
      }
      onOpenChange(false);
    } else {
      onOpenChange(true);
    }
  };

  const { selectedCompany } = useClient();
  const { user } = useAuth();
  const { isDark, theme } = useClientThemeClasses();
  const queryClient = useQueryClient();

  const [numeroNota, setNumeroNota] = useState("");
  const [valorNota, setValorNota] = useState("");
  const [observacao, setObservacao] = useState("");
  const [items, setItems] = useState<ProductItem[]>([]);
  const [productSearch, setProductSearch] = usePersistentFilter("ExpeditionFormDialog:productSearch", "");
  const [scanMode, setScanMode] = useState(false);
  const [shouldDecrementStock, setShouldDecrementStock] = useState(false);
  const [lastAddedId, setLastAddedId] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const rehydratedIds = useRef<Set<string>>(new Set());
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [photoProgress, setPhotoProgress] = useState({ done: 0, total: 0 });
  const [fotos, setFotos] = useState<string[]>([]);
  const [termoUrls, setTermoUrls] = useState<string[]>([]);
  const [uploadingTermo, setUploadingTermo] = useState(false);
  const [notaFiscalUrl, setNotaFiscalUrl] = useState<string | null>(null);
  const [uploadingNota, setUploadingNota] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [snPickerProduct, setSnPickerProduct] = useState<string | null>(null);
  const [snSearch, setSnSearch] = usePersistentFilter("ExpeditionFormDialog:snSearch", "");
  const [nfeDetails, setNfeDetails] = useState<any>(null);
  const [notasImportadas, setNotasImportadas] = useState<NotaImportada[]>([]);
  const [notasImportOpen, setNotasImportOpen] = useState(false);
  const [dataEmissao, setDataEmissao] = useState("");
  const [payments, setPayments] = useState<ExpeditionPayment[]>([]);
  const [activeTab, setActiveTab] = useState("produtos");
  const [snConfirmOpen, setSnConfirmOpen] = useState(false);
  const [snConfirmItems, setSnConfirmItems] = useState<SnConfirmItem[]>([]);
  const snOverridesRef = useRef<Record<string, string[]>>({});


  // Origem de estoque agora é detectada automaticamente pelo produto selecionado.
  // Sempre buscamos em Matriz + Filiais quando aplicável.
  const [sourceScope, setSourceScope] = useState<"matriz" | "filial" | "ambas">("ambas");
  const [sourceFilialId, setSourceFilialId] = useState<string>("");
  const [warehouseId, setWarehouseId] = useState<string>("all");
  const [showImportSeparacao, setShowImportSeparacao] = useState(false);
  const [separacaoSearch, setSeparacaoSearch] = usePersistentFilter("ExpeditionFormDialog:separacaoSearch", "");
  const nowLocal = () => {
    const d = new Date();
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 16);
  };
  const toLocalDateTime = (value?: string | null) => {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
    return date.toISOString().slice(0, 16);
  };
  const [acaoEm, setAcaoEm] = useState<string>(nowLocal());
  // Removido toggle manual de baixa de estoque conforme solicitado: sempre false no ato de salvar.

  const companyId = selectedCompany?.id;
  
  const [importedSeparationId, setImportedSeparationId] = useState<string | null>(null);

  const isFromNfe = !!nfeDetails?.chave;
  const canEditItems = !isFromNfe || notasImportadas.length > 0;
  const isMatriz = !selectedCompany?.matriz_id;

  const { data: branches = [] } = useQuery({
    queryKey: ["expedition-branches", companyId],
    queryFn: async () => {
      if (!companyId || !isMatriz) return [];
      const { data, error } = await supabase.rpc("get_company_branches", { p_company_id: companyId });
      if (error) throw error;
      return (data || []) as Array<{ id: string; razao_social: string; nome_fantasia: string | null }>;
    },
    enabled: !!companyId && isMatriz && open,
  });

  const sourceCompanyIds = useMemo<string[]>(() => {
    if (!companyId) return [];
    if (!isMatriz) {
      // Branch view: include the matrix (parent) so matrix-registered products/SNs are reachable
      const parentId = selectedCompany?.matriz_id;
      return parentId ? [companyId, parentId] : [companyId];
    }
    if (sourceScope === "matriz") return [companyId];
    if (sourceScope === "filial") return sourceFilialId ? [sourceFilialId] : [];
    return [companyId, ...branches.map((b: any) => b.id)];
  }, [companyId, isMatriz, sourceScope, sourceFilialId, branches, selectedCompany?.matriz_id]);

  const { data: warehouses = [] } = useQuery({
    queryKey: ["expedition-warehouses", sourceCompanyIds],
    queryFn: async () => {
      if (sourceCompanyIds.length === 0) return [];
      const { data, error } = await supabase
        .from("warehouses")
        .select("id, nome, company_id")
        .in("company_id", sourceCompanyIds)
        .eq("ativo", true)
        .order("nome");
      if (error) throw error;
      return data || [];
    },
    enabled: sourceCompanyIds.length > 0 && open,
  });

  useEffect(() => {
    if (open) {
      setErrors({});
    }
  }, [open]);

  useEffect(() => {
    if (open && companyId && !expedition) {
      const storageKey = `expedition_draft_${companyId}`;
      const draftData: any = {
        numeroNota, valorNota, observacao, items, fotos, termoUrls, notaFiscalUrl, warehouseId, sourceScope, sourceFilialId, nfeDetails, acaoEm, dataEmissao, notasImportadas,
        isEditing: false
      };

      try {
        const currentSaved = localStorage.getItem(storageKey);
        if (currentSaved) {
          const parsed = JSON.parse(currentSaved);
          if (parsed.importedSeparationId) {
            draftData.importedSeparationId = parsed.importedSeparationId;
          }
        }
      } catch (e) {}

      localStorage.setItem(storageKey, JSON.stringify(draftData));
    }
  }, [numeroNota, valorNota, observacao, items, fotos, termoUrls, notaFiscalUrl, warehouseId, sourceScope, sourceFilialId, notasImportadas, open, companyId, expedition]);

  useEffect(() => {
    if (open && companyId && !expedition) {
      const storageKey = `expedition_draft_${companyId}`;
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        try {
          const draft = JSON.parse(saved);
          if (!draft.isEditing) {
            setNumeroNota(draft.numeroNota || "");
            setValorNota(draft.valorNota || "");
            setObservacao(draft.observacao || "");
            setFotos(draft.fotos || []);
            setTermoUrls(draft.termoUrls || (draft.termoUrl ? [draft.termoUrl] : []));
            setNotaFiscalUrl(draft.notaFiscalUrl || null);
            setWarehouseId(draft.warehouseId || "all");
            setSourceScope(draft.sourceScope || "ambas");
            setSourceFilialId(draft.sourceFilialId || "");
            setNfeDetails(draft.nfeDetails || null);
            setNotasImportadas(Array.isArray(draft.notasImportadas) ? draft.notasImportadas : []);
            setAcaoEm(draft.acaoEm || nowLocal());
            setDataEmissao(draft.dataEmissao || "");
            setImportedSeparationId(draft.importedSeparationId || null);
          }
        } catch (e) {}
      }
    } else if (open && expedition) {
      setNumeroNota(expedition.numero_nota || "");
      setValorNota(expedition.valor_nota?.toString() || "");
      setObservacao(expedition.observacao || "");
      setFotos(expedition.fotos || []);
      setTermoUrls(
        expedition.termos_autorizacao_urls?.length
          ? expedition.termos_autorizacao_urls
          : expedition.termo_autorizacao_url
            ? [expedition.termo_autorizacao_url]
            : [],
      );
      setNotaFiscalUrl(expedition.nota_fiscal_url || null);
      setWarehouseId(expedition.warehouse_id || "all");
      setSourceScope(expedition.source_branch_id ? (expedition.source_branch_id === companyId ? "matriz" : "filial") : "ambas");
      setSourceFilialId(expedition.source_branch_id || "");
      setAcaoEm(toLocalDateTime(expedition.acao_em || expedition.created_at) || nowLocal());
      setDataEmissao(toLocalDateTime(expedition.data_venda || expedition.nfe_details?.dataEmissao));
      setNotasImportadas(Array.isArray(expedition.notas_fiscais) ? expedition.notas_fiscais : []);
      
      if (expedition.nfe_details) {
        setNfeDetails(expedition.nfe_details);
      } else if (expedition.destinatario) {
        setNfeDetails({
          destinatario: expedition.destinatario,
          totais: expedition.totais,
          emitente: expedition.emitente,
          chave: expedition.chave,
          protocolo: expedition.protocolo || ""
        });
      }
    }
  }, [open, companyId, expedition]);

  useEffect(() => {
    if (!open) return;

    if (expedition?.id) {
      console.log("[ExpeditionFormDialog] Fetching items for expedition:", expedition.id);
      (async () => {
        try {
          console.log("[ExpeditionFormDialog] Fetching linked items...");
          const { data: linked, error: linkedErr } = await supabase
            .from("warehouse_expedition_items")
            .select("*, serial_numbers:product_serial_numbers(id, serial_number)")
            .eq("expedition_id", expedition.id);
          
          if (linkedErr) throw linkedErr;
          console.log("[ExpeditionFormDialog] Linked items fetched:", linked?.length);

          console.log("[ExpeditionFormDialog] Fetching unlinked items...");
          const { data: unlinked, error: unlinkedErr } = await supabase
            .from("warehouse_expedition_unlinked_items")
            .select("*")
            .eq("expedition_id", expedition.id);
          
          if (unlinkedErr) throw unlinkedErr;
          console.log("[ExpeditionFormDialog] Unlinked items fetched:", unlinked?.length);

          const linkedItems: ProductItem[] = await Promise.all((linked || []).map(async (d: any) => {
            const sns = [...(d.serial_numbers || [])];
            
            // If we have serial_number_ids but not all are in sns, fetch from standalone_serials
            if (d.serial_number_ids && d.serial_number_ids.length > 0) {
              const fetchedIds = new Set(sns.map(s => s.id));
              const missingIds = d.serial_number_ids.filter((id: string) => !fetchedIds.has(id));
              
              if (missingIds.length > 0) {
                const { data: standaloneData } = await supabase
                  .from("standalone_serials")
                  .select("id, serial_number")
                  .in("id", missingIds);
                
                if (standaloneData) {
                  sns.push(...standaloneData);
                }
              }
            }
            
            return {
              id: d.id,
              product_id: d.product_id,
              product_name: d.product_name,
              quantity: d.quantity,
              unit_price: d.valor_unitario,
              serial_number_ids: d.serial_number_ids || sns.map((s: any) => s.id) || [],
              no_sn: (d.serial_number_ids === null || d.serial_number_ids === undefined || d.serial_number_ids.length === 0) && (!d.component_selections || Object.keys(d.component_selections).length === 0),
              source_company_id: d.source_company_id,
              serial_details: sns,
              component_selections: d.component_selections || {},
              nota_numero: d.nota_numero || null,
              nota_qty_original: d.nota_qty_original ?? null,
              ncm: d.ncm || null,
              cfop: d.cfop || null,
            };

          }));

          const unlinkedItems: ProductItem[] = (unlinked || []).map((d: any) => ({
            id: d.id,
            product_id: `unlinked-${d.id}`,
            product_name: d.product_description || d.product_code || "Produto novo",
            product_code: d.product_code,
            quantity: Number(d.quantity) || 1,
            unit_price: Number(d.unit_price ?? d.valor_unitario) || 0,
            is_unlinked: true,
            nota_numero: d.nota_numero || null,
            nota_qty_original: d.nota_qty_original ?? null,
            ncm: d.ncm || null,
            cfop: d.cfop || null,
          }));

          // Busca SKU / estoque / preço dos produtos vinculados no mesmo carregamento
          const productIds = Array.from(new Set(linkedItems.map((i) => i.product_id).filter(Boolean)));
          let productMap: Record<string, any> = {};
          if (productIds.length > 0) {
            const { data: prodData } = await supabase
              .from("products")
              .select("id, sku, stock_quantity, price")
              .in("id", productIds as string[]);
            (prodData || []).forEach((p: any) => { productMap[p.id] = p; });
          }

          const enrichedLinked = linkedItems.map((i) => {
            const p = productMap[i.product_id];
            return {
              ...i,
              product_sku: p?.sku ?? null,
              stock_quantity: p?.stock_quantity ?? i.stock_quantity ?? 0,
              unit_price: i.unit_price && i.unit_price > 0 ? i.unit_price : (p?.price ?? 0),
            };
          });

          const finalItems = [...enrichedLinked, ...unlinkedItems];
          console.log("[ExpeditionFormDialog] Final items loaded:", finalItems.length, finalItems);
          
          setItems(finalItems);
          rehydratedIds.current = new Set();

        } catch (err) {
          console.error("[ExpeditionFormDialog] Error loading items:", err);
          const errorMsg = err instanceof Error ? err.message : JSON.stringify(err);
          toast.error(`Erro ao carregar itens da expedição: ${errorMsg}`);
        }
      })();
    } else {
      // Modo nova expedição: limpa ou carrega rascunho
      const storageKey = `expedition_draft_${companyId}`;
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        try {
          const draft = JSON.parse(saved);
          if (!draft.isEditing) {
            setItems(draft.items || []);
            setNotasImportadas(Array.isArray(draft.notasImportadas) ? draft.notasImportadas : []);
          } else {
            setItems([]);
            setNotasImportadas([]);
          }
        } catch (e) {
          setItems([]);
          setNotasImportadas([]);
        }
      } else {
        setItems([]);
        setNotasImportadas([]);
      }
    }
  }, [expedition?.id, open, companyId]);

  useEffect(() => {
    if (expedition?.id && open) {
      supabase
        .from("warehouse_expedition_payments")
        .select("*")
        .eq("expedition_id", expedition.id)
        .order("data_pagamento")
        .then(({ data }) => {
          if (data) {
            setPayments(data.map((d: any) => ({
              id: d.id,
              valor: Number(d.valor),
              data_pagamento: d.data_pagamento ? new Date(d.data_pagamento).toISOString().slice(0, 16) : nowLocal(),
              forma_pagamento: d.forma_pagamento || "pix",
              descricao: d.descricao || ""
            })));
          }
        });
    }
  }, [expedition?.id, open]);


  // Re-hidratar estoque e preço para itens vindos de rascunho ou importação
  useEffect(() => {
    if (!open || !companyId || items.length === 0) return;
    
    // Filtra apenas itens que podem estar com dados incompletos e que ainda não tentamos reidratar
    const incompleteItems = items.filter(i => 
      !i.is_unlinked &&
      !rehydratedIds.current.has(i.product_id) && 
      (i.stock_quantity === undefined || i.stock_quantity === 0 || i.unit_price === undefined || i.unit_price === 0)
    );

    if (incompleteItems.length > 0) {
      const ids = incompleteItems.map(i => i.product_id);
      ids.forEach(id => rehydratedIds.current.add(id));

      supabase
        .from("products")
        .select("id, stock_quantity, price")
        .in("id", ids)
        .then(({ data }) => {
          if (data && data.length > 0) {
            setItems(current => {
              let changed = false;
              const next = current.map(item => {
                const pData = data.find(p => p.id === item.product_id);
                if (pData) {
                  const needsUpdate = (item.stock_quantity === undefined || (item.stock_quantity === 0 && pData.stock_quantity > 0)) ||
                                    (item.unit_price === undefined || (item.unit_price === 0 && (pData.price || 0) > 0 && !item.unit_price));
                  
                  if (needsUpdate) {
                    changed = true;
                    return {
                      ...item,
                      stock_quantity: pData.stock_quantity ?? 0,
                      unit_price: item.unit_price && item.unit_price > 0 ? item.unit_price : (pData.price ?? 0)
                    };
                  }
                }
                return item;
              });
              return changed ? next : current;
            });
          }
        });
    }
  }, [items.length, open, companyId]);

  // Carregar componentes de kits para os itens da expedição. Em pedidos de
  // matriz/filial, o kit pertence à empresa de origem do item, não
  // necessariamente à empresa aberta no formulário.
  useEffect(() => {
    if (!open || !companyId || items.length === 0) return;

    const itemsToLoad = items.filter(i => i.product_sku && !i.components && !i.is_unlinked);
    if (itemsToLoad.length === 0) return;

    let cancelled = false;

    const loadKits = async () => {
      const { loadKitComponentsForProduct } = await import("../KitComponentsEditor");

      const results: Record<string, any[]> = {};
      for (const item of itemsToLoad) {
        try {
          const candidateCompanyIds = Array.from(new Set([
            item.source_company_id,
            companyId,
            ...sourceCompanyIds,
          ].filter((id): id is string => Boolean(id))));

          let components: any[] = [];
          for (const candidateCompanyId of candidateCompanyIds) {
            components = await loadKitComponentsForProduct(candidateCompanyId, item.product_sku);
            if (components.length > 0) break;
          }
          results[item.id || item.product_id] = components;
        } catch (e) {
          console.error("Erro ao carregar kit:", e);
        }
      }

      if (cancelled || Object.keys(results).length === 0) return;

      // Atualização funcional: mescla apenas os componentes, sem descartar estoque/preço
      setItems((current) =>
        current.map((it) => {
          if (!it.product_sku || it.components || it.is_unlinked) return it;
          const comps = results[it.id || it.product_id];
          if (comps === undefined) return it;
          return { ...it, components: comps };
        })
      );
    };


    loadKits();
    return () => {
      cancelled = true;
    };
  }, [items, open, companyId, sourceCompanyIds]);

  // A composição é mantida apenas para conferência; somente a unidade do kit movimenta estoque.

  const { data: products = [] } = useQuery({
    queryKey: ["expedition-products", sourceCompanyIds, productSearch],
    enabled: open && sourceCompanyIds.length > 0 && productSearch.trim().length > 0,
    queryFn: async () => {
      const term = productSearch.trim();
      const { data, error } = await supabase
        .from("products")
        .select("id, company_id, name, sku, barcode, price, stock_quantity")
        .in("company_id", sourceCompanyIds)
        .eq("active", true)
        .eq("is_service", false)
        .or(`name.ilike.%${term}%,sku.ilike.%${term}%,barcode.ilike.%${term}%`)
        .limit(50);
      if (error) throw error;
      return data || [];
    },
  });

  const { data: separacoes = [] } = useQuery({
    queryKey: ["expedition-separations", sourceCompanyIds],
    enabled: open && sourceCompanyIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("warehouse_separations")
        .select("*, items:warehouse_separation_items(*)")
        .in("company_id", sourceCompanyIds)
        .in("status", ["concluido", "expedido"])
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return data || [];
    },
  });

  const snTargets = useMemo(() => {
    const map = new Map<string, string>();
    items.forEach((i) => {
      if (i.is_unlinked) return;
      if (i.product_id) map.set(i.product_id, i.product_name || "");
    });
    return Array.from(map.entries()).map(([product_id, product_name]) => ({ product_id, product_name }));
  }, [items]);
  const productIdsInItems = useMemo(() => snTargets.map((t) => t.product_id), [snTargets]);
  const snCompanyIds = useMemo(() => Array.from(new Set([
    ...sourceCompanyIds,
    ...items.map((item) => item.source_company_id).filter((id): id is string => Boolean(id)),
  ])).sort(), [sourceCompanyIds, items]);
  const serialTargetKey = useMemo(
    () => snTargets.map((target) => `${target.product_id}:${normalizeSerialProductName(target.product_name)}`).sort(),
    [snTargets],
  );
  const {
    data: serialNumbers = [],
    isError: isSerialNumbersError,
    error: serialNumbersError,
    refetch: refetchSerialNumbers,
    isFetching: isFetchingSerialNumbers,
  } = useQuery({
    queryKey: ["expedition-serials", snCompanyIds, serialTargetKey, expedition?.id],
    queryFn: async () => {
      if (snCompanyIds.length === 0 || productIdsInItems.length === 0) return [];

      // Paginação para buscar TODOS os SNs disponíveis (limite de 1000 por padrão)
      const fetchAllAvailable = async (tableName: string, filterByProduct = true) => {
        let all: any[] = [];
        let from = 0;
        const step = 1000;
        let hasMore = true;
        
        while (hasMore) {
          let query = (supabase.from(tableName as any) as any)
            .select(tableName === "product_serial_numbers" ? "id, product_id, serial_number, status" : "id, product_id, product_name, serial_number, status, expedition_id")
            .in("company_id", snCompanyIds);
          
          if (expedition?.id && tableName === "standalone_serials") {
            // Include SNs already linked to THIS expedition (even if status is expedido)
            query = query.or(`status.eq.disponivel,expedition_id.eq.${expedition.id}`);
          } else {
            query = query.eq("status", "disponivel");
          }
          
          if (tableName === "product_serial_numbers" && filterByProduct) {
             query = query.in("product_id", productIdsInItems);
          }
          
          const { data, error } = await query
            .order("serial_number")
            .range(from, from + step - 1);
            
          if (error) throw error;
          if (data && data.length > 0) {
            all = [...all, ...data];
            from += step;
            hasMore = data.length === step;
          } else {
            hasMore = false;
          }
        }
        return all;
      };

      // 1. Buscar SNs de produtos
      const serials = await fetchAllAvailable("product_serial_numbers");
      
      // 2. Buscar SNs em kit
      const fetchKits = async () => {
        let all: any[] = [];
        let from = 0;
        const step = 1000;
        let hasMore = true;
        while (hasMore) {
          let query = (supabase.from("product_serial_numbers" as any) as any)
            .select("id, product_id, serial_number, status")
            .in("company_id", snCompanyIds)
            .in("product_id", productIdsInItems);

          query = query.eq("status", "em_kit");

          const { data, error } = await query
            .order("serial_number")
            .range(from, from + step - 1);
          if (error) throw error;
          if (data && data.length > 0) {
            all = [...all, ...data];
            from += step;
            hasMore = data.length === step;
          } else {
            hasMore = false;
          }
        }
        return all;
      };

      const kitSerials = await fetchKits();
      const combinedSerials = [...serials, ...kitSerials];

      // Load kit info for em_kit SNs
      const emKitIds = combinedSerials.filter((s: any) => s.status === "em_kit").map((s: any) => s.id);
      let kitMap: Record<string, { kit_instance_id: string; kit_name: string }> = {};
      if (emKitIds.length > 0) {
        const { data: ks } = await supabase
          .from("kit_instance_serials")
          .select("serial_number_id, kit_instance_id, kit_instances(id, name, status, product_kits(name))")
          .in("serial_number_id", emKitIds);
        (ks || []).forEach((k: any) => {
          if (k.kit_instances?.status === "montado") {
            kitMap[k.serial_number_id] = {
              kit_instance_id: k.kit_instance_id,
              kit_name: k.kit_instances?.name || k.kit_instances?.product_kits?.name || "Kit",
            };
          }
        });
      }
      const withKit = combinedSerials.map((s: any) => ({ ...s, kit: kitMap[s.id] || null, origem: "produto" }));

      // 3. Buscar SNs da base "Controle de SN" (standalone_serials)
      const standalone = await fetchAllAvailable("standalone_serials", false);
      const standaloneMapped = new Map<string, any>();
      const rows = standalone || [];
      const generic = rows.filter((s: any) => !s.product_id);

      const addStandalone = (serial: any, targetProductId: string) => {
        const key = `${targetProductId}:${serial.id}`;
        if (standaloneMapped.has(key)) return;
        standaloneMapped.set(key, {
          id: serial.id,
          product_id: targetProductId,
          serial_number: serial.serial_number,
          status: serial.status,
          kit: null,
          origem: "controle_sn",
        });
      };
      
      snTargets.forEach(({ product_id: pid, product_name }) => {
        // 1) SNs do controle já vinculados a este product_id
        rows.forEach((s: any) => {
          if (s.product_id === pid) {
            addStandalone(s, pid);
          }
          // 2) Por nome/código equivalente. O Controle de SN pode apontar para um
          // cadastro antigo do mesmo produto, enquanto o kit referencia o cadastro novo.
          else if (s.product_name && product_name &&
                    serialNamesReferToSameProduct(s.product_name, product_name)) {
            addStandalone(s, pid);
          }
        });

        // 3) SNs genéricos (avulsos) ficam disponíveis como opção global
        generic.forEach((s: any) => {
          addStandalone(s, pid);
        });
      });

      return [...withKit, ...standaloneMapped.values()];
    },
    enabled: snCompanyIds.length > 0 && productIdsInItems.length > 0 && open,
    staleTime: 0,
    refetchOnMount: "always",
  });

  const serialsByProduct = useMemo(() => {
    const map: Record<string, Array<{ id: string; serial_number: string; status?: string; origem?: string; kit?: { kit_instance_id: string; kit_name: string } | null }>> = {};
    serialNumbers.forEach((s: any) => {
      if (!map[s.product_id]) map[s.product_id] = [];
      map[s.product_id].push({ id: s.id, serial_number: s.serial_number, status: s.status, origem: s.origem, kit: s.kit });
    });
    return map;
  }, [serialNumbers]);



  const addProduct = useCallback(async (product: any, opts?: { keepSearch?: boolean }) => {
    if (isFromNfe && notasImportadas.length === 0) return;
    const term = productSearch.trim();

    // Se o termo for um SN deste produto: anexa o SN com dedupe (mesmo fluxo da Separação)
    if (term) {
      try {
        const [psnRes, ssnRes] = await Promise.all([
          supabase
            .from("product_serial_numbers")
            .select("id, status, serial_number")
            .in("company_id", sourceCompanyIds)
            .eq("product_id", product.id)
            .eq("serial_number", term)
            .maybeSingle(),
          supabase
            .from("standalone_serials")
            .select("id, status, serial_number")
            .in("company_id", sourceCompanyIds)
            .eq("product_id", product.id)
            .eq("serial_number", term)
            .maybeSingle()
        ]);

        const sn = psnRes.data || ssnRes.data;

        if (sn?.id) {
          if (sn.status && sn.status !== "disponivel" && sn.status !== "em_kit") {
            toast.error(`SN ${sn.serial_number} não está disponível (status: ${sn.status})`);
            return;
          }
          if (sn.status === "em_kit") {
            toast.warning(`SN ${term} está em um kit. Será confirmada a desmontagem ao expedir.`);
          }

          setItems((prev) => {
            const existing = prev.find((i) => i.product_id === product.id);
            if (existing) {
              const currentSns = existing.serial_number_ids || [];
              if (currentSns.includes(sn.id)) {
                toast.info(`SN ${term} já adicionado`);
                return prev;
              }
              return prev.map((i) =>
                i.product_id === product.id
                  ? { ...i, quantity: i.quantity + 1, serial_number_ids: [...currentSns, sn.id] }
                  : i
              );
            }
            return [...prev, {
              product_id: product.id,
              product_name: product.name,
              product_sku: product.sku,
              quantity: 1,
              unit_price: product.price ?? 0,
              stock_quantity: product.stock_quantity ?? 0,
              serial_number_ids: [sn.id],
              source_company_id: product.company_id || companyId,
            }];
          });
          setLastAddedId(product.id);
          if (!opts?.keepSearch) setProductSearch("");
          setTimeout(() => searchInputRef.current?.focus(), 30);
          return;
        }
      } catch (e) {
        console.warn("[Expedition] SN check error:", e);
      }
    }

    setItems((prev) => {
      const existing = prev.find((i) => i.product_id === product.id);
      if (existing) {
        return prev.map((i) =>
          i.product_id === product.id ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [...prev, {
        product_id: product.id,
        product_name: product.name,
        product_sku: product.sku,
        quantity: 1,
        unit_price: product.price ?? 0,
        stock_quantity: product.stock_quantity ?? 0,
        serial_number_ids: [],
        source_company_id: product.company_id || companyId,
      }];
    });
    setLastAddedId(product.id);
    if (!opts?.keepSearch) setProductSearch("");
    setTimeout(() => searchInputRef.current?.focus(), 30);
  }, [productSearch, sourceCompanyIds, companyId]);

  const importSeparacao = async (draft: any) => {
    // Buscar estoque e preço atualizado dos produtos da separação
    const productIds = draft.items.map((i: any) => i.product_id);
    const { data: productsData } = await supabase
      .from("products")
      .select("id, stock_quantity, price")
      .in("id", productIds);

    const newItems = [...items];
    draft.items.forEach((sItem: any) => {
      const pData = productsData?.find(p => p.id === sItem.product_id);
      const existing = newItems.find(i => i.product_id === sItem.product_id);
      if (existing) {
        existing.quantity += sItem.quantity;
        if (pData) {
          existing.stock_quantity = pData.stock_quantity ?? 0;
          existing.unit_price = pData.price ?? 0;
        }
      } else {
        newItems.push({
          product_id: sItem.product_id,
          product_name: sItem.product_name,
          product_sku: sItem.product_sku,
          quantity: sItem.quantity,
          unit_price: pData?.price ?? 0, 
          stock_quantity: pData?.stock_quantity ?? 0,
          serial_number_ids: sItem.serial_number_ids || [],
          source_company_id: sItem.source_company_id || companyId,
        });
      }
    });
    setItems(newItems);
    setShowImportSeparacao(false);
    toast.success(`Importados ${draft.items.length} itens de "${draft.titulo || draft.title || 'Separação'}"`);
    
    if (companyId) {
      const storageKey = `expedition_draft_${companyId}`;
      try {
        const saved = localStorage.getItem(storageKey);
        const data = saved ? JSON.parse(saved) : {};
        data.importedSeparationId = draft.id;
        localStorage.setItem(storageKey, JSON.stringify(data));
      } catch (e) {}
    }

    // Se a separação tinha SNs, vamos tentar importar eles também
    const { data: sItems } = await supabase
      .from("warehouse_separation_items")
      .select("product_id, serial_number_ids")
      .eq("separation_id", draft.id);

    if (sItems && sItems.length > 0) {
      setItems(current => current.map(item => {
        const sepItem = sItems.find(si => si.product_id === item.product_id);
        if (sepItem && sepItem.serial_number_ids && sepItem.serial_number_ids.length > 0) {
          const existingSns = item.serial_number_ids || [];
          const newSns = [...new Set([...existingSns, ...sepItem.serial_number_ids])].slice(0, item.quantity);
          return { ...item, serial_number_ids: newSns };
        }
        return item;
      }));
    }

    const refTitle = draft.titulo || draft.title;
    if (refTitle) {
      setObservacao(prev => prev ? `${prev}\nRef: Separação ${refTitle}` : `Ref: Separação ${refTitle}`);
    }
  };

  // Pré-preenchimento a partir de um pedido do armazém (NF já emitida + separação concluída)
  const prefillDoneRef = useRef<string | null>(null);
  useEffect(() => {
    if (!open || !orderPrefill || !companyId) return;
    if (prefillDoneRef.current === orderPrefill.separationId) return;
    prefillDoneRef.current = orderPrefill.separationId;

    (async () => {
      if (orderPrefill.numeroNota) setNumeroNota(orderPrefill.numeroNota);
      if (orderPrefill.valorNota != null) setValorNota(String(orderPrefill.valorNota));
      if (orderPrefill.notaFiscalUrl) setNotaFiscalUrl(orderPrefill.notaFiscalUrl);

      const { data: sep } = await supabase
        .from("warehouse_separations")
        .select("*, warehouse_separation_items(*)")
        .eq("id", orderPrefill.separationId)
        .maybeSingle();

      if (sep) {
        await importSeparacao({ ...sep, itens: (sep as any).warehouse_separation_items });
        setImportedSeparationId(sep.id);
      }

      setObservacao((prev) => {
        const ref = `Pedido ${orderPrefill.orderNumber || ""}`.trim();
        return prev ? `${prev}\n${ref}` : ref;
      });
    })();
  }, [open, orderPrefill, companyId]);



  const handleScanEnter = useCallback(() => {
    const term = productSearch.trim();
    if (!term) return;
    
    // Prioridade 1: Buscar por SN exato
    const withSN = (products as any[]).find(p => 
      p.found_serials?.some((s: any) => s.serial_number.toLowerCase() === term.toLowerCase())
    );
    
    if (withSN) {
      const targetSN = withSN.found_serials.find((s: any) => s.serial_number.toLowerCase() === term.toLowerCase());
      addProduct(withSN);
      // Auto-selecionar o SN encontrado
      setItems(prev => prev.map(item => {
        if (item.product_id === withSN.id) {
          const current = item.serial_number_ids || [];
          if (!current.includes(targetSN.id) && current.length < item.quantity) {
            return { ...item, serial_number_ids: [...current, targetSN.id] };
          }
        }
        return item;
      }));
      toast.success(`SN ${targetSN.serial_number} adicionado`);
      return;
    }

    // Prioridade 2: Buscar por SKU exato
    const exactSku = (products as any[]).find((p) => (p.sku || "").toLowerCase() === term.toLowerCase());
    const target = exactSku || ((products as any[]).length === 1 ? (products as any[])[0] : null);
    
    if (target) {
      addProduct(target);
      toast.success(`Adicionado: ${target.name}`);
    } else {
      toast.error("Nenhum produto correspondente.");
    }
  }, [productSearch, products, addProduct]);

  const processBulkSnTerm = useCallback(async (term: string): Promise<boolean> => {
    const t = term.trim();
    if (!t || sourceCompanyIds.length === 0) return false;
    try {
      const { data: sn } = await supabase
        .from("product_serial_numbers")
        .select("id, product_id, serial_number, status, company_id")
        .in("company_id", sourceCompanyIds)
        .eq("serial_number", t)
        .maybeSingle();
      if (!sn?.product_id) return false;
      if (sn.status && sn.status !== "disponivel" && sn.status !== "em_kit") return false;
      const { data: prod } = await supabase
        .from("products")
        .select("id, name, sku, stock_quantity, company_id, price")
        .eq("id", sn.product_id)
        .maybeSingle();
      if (!prod) return false;
      let added = true;
      setItems((prev) => {
        const existing = prev.find((i) => i.product_id === prod.id);
        if (existing) {
          const currentSns = existing.serial_number_ids || [];
          if (currentSns.includes(sn.id)) { added = false; return prev; }
          return prev.map((i) =>
            i.product_id === prod.id
              ? { ...i, quantity: i.quantity + 1, serial_number_ids: [...currentSns, sn.id] }
              : i
          );
        }
        return [...prev, {
          product_id: prod.id,
          product_name: prod.name,
          product_sku: prod.sku,
          quantity: 1,
          unit_price: (prod as any).price ?? 0,
          stock_quantity: Number(prod.stock_quantity) || 0,
          serial_number_ids: [sn.id],
          source_company_id: prod.company_id || companyId,
        } as ProductItem];
      });
      return added;
    } catch (e) {
      console.error("[Expedition] bulk SN error:", e);
      return false;
    }
  }, [sourceCompanyIds, companyId]);

  const updateQty = (productId: string, qty: number, notaNumero?: string | null) => {
    setItems(items.map((i) => {
      if (i.product_id !== productId) return i;
      if (notaNumero !== undefined && (i.nota_numero || null) !== (notaNumero || null)) return i;
      const newQty = Math.max(1, Math.min(99999, qty));
      // se reduzir abaixo dos SNs selecionados, corta
      const sns = (i.serial_number_ids || []).slice(0, newQty);
      return { ...i, quantity: newQty, serial_number_ids: sns };
    }));
  };

  const addPayment = () => {
    setPayments([...payments, {
      valor: 0,
      data_pagamento: nowLocal(),
      forma_pagamento: "pix",
      descricao: ""
    }]);
  };

  const removePayment = (index: number) => {
    setPayments(payments.filter((_, i) => i !== index));
  };

  const updatePayment = (index: number, field: keyof ExpeditionPayment, value: any) => {
    setPayments(payments.map((p, i) => i === index ? { ...p, [field]: value } : p));
  };


  const removeItem = (productId: string, notaNumero?: string | null) => {
    if (isFromNfe && notasImportadas.length === 0) return;
    setItems(items.filter((i) => {
      if (i.product_id !== productId) return true;
      if (notaNumero !== undefined && (i.nota_numero || null) !== (notaNumero || null)) return true;
      return false;
    }));
  };

  const toggleSerial = (productId: string, serialId: string, notaNumero?: string | null) => {
    setItems((prev) => prev.map((i) => {
      if (i.product_id !== productId) return i;
      if (notaNumero !== undefined && (i.nota_numero || null) !== (notaNumero || null)) return i;
      const current = i.serial_number_ids || [];
      const isSelected = current.includes(serialId);
      let next: string[];
      if (isSelected) {
        next = current.filter((s) => s !== serialId);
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

  const totalItems = useMemo(() => items.reduce((s, i) => s + i.quantity, 0), [items]);
  const totalValor = useMemo(
    () => items.reduce((s, i) => s + (i.quantity * (i.unit_price ?? 0)), 0),
    [items]
  );

  // Expedição parcial: usa mais de uma nota OU algum item sai com quantidade menor que a da nota
  const isExpedicaoParcial = useMemo(() => {
    if (notasImportadas.length > 1) return true;
    return items.some((i) => {
      const orig = Number(i.nota_qty_original || 0);
      return orig > 0 && i.quantity < orig;
    });
  }, [items, notasImportadas]);

  const handleNotasImport = async (notas: NotaImportada[], novosItens: NotaImportItem[]) => {
    setNotasImportadas((prev) => {
      const map = new Map(prev.map((n) => [n.chave || n.numero, n]));
      notas.forEach((n) => map.set(n.chave || n.numero, n));
      return Array.from(map.values());
    });

    // Busca estoque/preço atual dos produtos vinculados para validar a saída
    const linkedIds = Array.from(new Set(novosItens.filter((i) => !i.is_unlinked).map((i) => i.product_id)));
    let stockMap: Record<string, { stock_quantity: number; price: number }> = {};
    if (linkedIds.length > 0) {
      const { data } = await supabase
        .from("products")
        .select("id, stock_quantity, price")
        .in("id", linkedIds);
      (data || []).forEach((p: any) => { stockMap[p.id] = { stock_quantity: Number(p.stock_quantity) || 0, price: Number(p.price) || 0 }; });
    }

    setItems((prev) => {
      const next = [...prev];
      novosItens.forEach((ni) => {
        const key = ni.product_id;
        const existingIdx = next.findIndex((i) => i.product_id === key && (i.nota_numero || null) === (ni.nota_numero || null));
        if (existingIdx >= 0) {
          const cur = next[existingIdx];
          const mergedQty = cur.quantity + ni.quantity;
          next[existingIdx] = {
            ...cur,
            quantity: mergedQty,
            nota_qty_original: (cur.nota_qty_original || 0) + (ni.nota_qty_original || ni.quantity),
          };
        } else {
          const st = stockMap[ni.product_id];
          next.push({
            product_id: ni.product_id,
            product_name: ni.product_name,
            product_sku: ni.product_sku ?? null,
            product_code: ni.product_code ?? null,
            quantity: ni.quantity,
            unit_price: ni.unit_price || st?.price || 0,
            stock_quantity: ni.is_unlinked ? undefined : (st?.stock_quantity ?? 0),
            source_company_id: ni.source_company_id,
            is_unlinked: ni.is_unlinked,
            nota_numero: ni.nota_numero,
            nota_qty_original: ni.nota_qty_original,
            ncm: ni.ncm ?? null,
            cfop: ni.cfop ?? null,
          });
        }
      });
      return next;
    });

    // Preenche cabeçalho com a primeira nota (se ainda vazio) e soma os valores
    const primeira = notas[0];
    if (primeira) {
      if (!numeroNota.trim()) setNumeroNota(primeira.numero);
      if (!dataEmissao && primeira.dataEmissao) setDataEmissao(toLocalDateTime(primeira.dataEmissao));
      if (!nfeDetails) {
        setNfeDetails({
          destinatario: primeira.destinatario,
          emitente: primeira.emitente,
          totais: primeira.totais,
          transporte: primeira.transporte,
          naturezaOperacao: primeira.naturezaOperacao,
          serie: primeira.serie,
          infoAdicional: primeira.infoAdicional,
          chave: primeira.chave,
          protocolo: primeira.protocolo,
          dataEmissao: primeira.dataEmissao,
        });
      }
    }
    const somaNotas = notas.reduce((s, n) => s + (Number(n.valor) || 0), 0);
    if (somaNotas > 0) {
      const atual = parseFloat(valorNota) || 0;
      setValorNota(String(Number((atual + somaNotas).toFixed(2))));
    }
    setNotasImportOpen(false);
    toast.success(`${notas.length} nota(s) importada(s) — ${novosItens.length} item(ns) adicionado(s)`);
  };
  const hasOverstock = useMemo(
    () => items.some((i) => !i.is_unlinked && (i.stock_quantity ?? 0) < i.quantity),
    [items]
  );

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const files = input.files;
    if (!files || files.length === 0) return;
    if (!companyId) {
      toast.error("Empresa não identificada");
      input.value = "";
      return;
    }
    const arr = Array.from(files);
    if (fotos.length + arr.length > MAX_PHOTOS) {
      toast.error(`Máximo de ${MAX_PHOTOS} fotos`);
      input.value = "";
      return;
    }
    // Validate by mime OR extension (HEIC/iOS often comes with empty type)
    for (const f of arr) {
      const ext = f.name.split(".").pop()?.toLowerCase() || "";
      const isImageMime = f.type.startsWith("image/");
      const isImageExt = IMAGE_EXT.includes(ext);
      if (!isImageMime && !isImageExt) {
        toast.error(`${f.name}: tipo de arquivo inválido`);
        input.value = "";
        return;
      }
      if (f.size > MAX_PHOTO_MB * 1024 * 1024) {
        toast.error(`${f.name}: máximo ${MAX_PHOTO_MB}MB`);
        input.value = "";
        return;
      }
    }
    setUploadingPhotos(true);
    setPhotoProgress({ done: 0, total: arr.length });
    const newUrls: string[] = [];
    try {
      for (let i = 0; i < arr.length; i++) {
        const file = arr[i];
        const rawExt = file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
        const ext = rawExt.length > 5 ? "jpg" : rawExt;
        const path = `${companyId}/expeditions/${Date.now()}_${i}_${Math.random().toString(36).slice(2)}.${ext}`;
        const { error: upErr } = await supabase.storage
          .from("company-documents")
          .upload(path, file, {
            cacheControl: "3600",
            upsert: false,
            contentType: file.type || `image/${ext === "jpg" ? "jpeg" : ext}`,
          });
        if (upErr) {
          console.error("[expedition photo upload] failed for", file.name, upErr);
          throw new Error(`${file.name}: ${upErr.message}`);
        }
        const { data: urlData, error: urlErr } = await supabase.storage
          .from("company-documents")
          .createSignedUrl(path, 60 * 60 * 24 * 365);
        if (urlErr) {
          console.error("[expedition photo upload] sign failed", urlErr);
          throw new Error(`${file.name}: ${urlErr.message}`);
        }
        if (urlData?.signedUrl) newUrls.push(urlData.signedUrl);
        setPhotoProgress({ done: i + 1, total: arr.length });
      }
      if (newUrls.length > 0) {
        setFotos((prev) => [...prev, ...newUrls]);
        toast.success(`${newUrls.length} foto(s) anexada(s)`);
      }
    } catch (err: any) {
      console.error("[expedition photo upload]", err);
      toast.error(err?.message || "Falha ao enviar fotos");
      // Keep any photos that succeeded before the failure
      if (newUrls.length > 0) setFotos((prev) => [...prev, ...newUrls]);
    } finally {
      setUploadingPhotos(false);
      setPhotoProgress({ done: 0, total: 0 });
      input.value = "";
    }
  };

  const handleTermoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0 || !companyId) return;
    const allowed = ["application/pdf", "image/jpeg", "image/png", "image/jpg"];
    const invalid = files.find((file) => !allowed.includes(file.type) || file.size > MAX_TERMO_MB * 1024 * 1024);
    if (invalid) {
      toast.error(!allowed.includes(invalid.type) ? `${invalid.name}: tipo inválido (PDF, JPG, PNG)` : `${invalid.name}: máximo ${MAX_TERMO_MB}MB`);
      e.target.value = "";
      return;
    }
    setUploadingTermo(true);
    try {
      const uploadedUrls: string[] = [];
      for (const [index, file] of files.entries()) {
        const ext = file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "pdf";
        const path = `${companyId}/termos/${Date.now()}_${index}_${Math.random().toString(36).slice(2)}.${ext}`;
        const { error } = await supabase.storage.from("company-documents").upload(path, file);
        if (error) throw error;
        const { data: urlData, error: urlError } = await supabase.storage.from("company-documents").createSignedUrl(path, 60 * 60 * 24 * 365);
        if (urlError) throw urlError;
        if (urlData?.signedUrl) uploadedUrls.push(urlData.signedUrl);
      }
      setTermoUrls((current) => [...current, ...uploadedUrls]);
      toast.success(`${uploadedUrls.length} termo(s) anexado(s)`);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setUploadingTermo(false);
      e.target.value = "";
    }
  };

  const handleNotaFiscalUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !companyId) return;
    const allowed = ["application/pdf", "image/jpeg", "image/png", "image/jpg", "application/xml", "text/xml"];
    if (!allowed.includes(file.type)) { toast.error("Tipo inválido (PDF, XML, JPG, PNG)"); return; }
    if (file.size > MAX_TERMO_MB * 1024 * 1024) { toast.error(`Máx ${MAX_TERMO_MB}MB`); return; }
    setUploadingNota(true);
    try {
      const ext = file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "pdf";
      const path = `${companyId}/notas-fiscais/${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from("company-documents").upload(path, file);
      if (error) throw error;
      const { data: urlData } = await supabase.storage.from("company-documents").createSignedUrl(path, 60 * 60 * 24 * 365);
      setNotaFiscalUrl(urlData?.signedUrl ?? "");
      toast.success("Nota fiscal anexada");
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setUploadingNota(false);
      e.target.value = "";
    }
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const linkedForValidation = items.filter((i) => !i.is_unlinked);
      if (items.length === 0) {
        setErrors({ items: "Adicione pelo menos um produto" });
        throw new Error("Adicione pelo menos um produto");
      }
      const baseParsed = expeditionSchema.omit({ items: true }).safeParse({
        numeroNota: numeroNota || undefined,
        valorNota: valorNota ? parseFloat(valorNota) : undefined,
        observacao: observacao || undefined,
      });
      if (!baseParsed.success) {
        const errs: Record<string, string> = {};
        baseParsed.error.issues.forEach(iss => { errs[iss.path.join(".")] = iss.message; });
        setErrors(errs);
        throw new Error(baseParsed.error.issues[0].message);
      }
      if (linkedForValidation.length > 0) {
        const itemsParsed = expeditionSchema.shape.items.safeParse(
          linkedForValidation.map(i => ({ product_id: i.product_id, product_name: i.product_name, quantity: i.quantity }))
        );
        if (!itemsParsed.success) {
          const errs: Record<string, string> = {};
          itemsParsed.error.issues.forEach(iss => { errs[iss.path.join(".")] = iss.message; });
          setErrors(errs);
          throw new Error(itemsParsed.error.issues[0].message);
        }
      }
      setErrors({});

      // Aplica os SNs informados na confirmação de saída
      const overrides = snOverridesRef.current || {};
      const effectiveItems: ProductItem[] = items.map((i) => {
        const itemKey = `${i.id || i.product_id}::${i.nota_numero || ""}`;
        // Prioridade: overrides da confirmação > serial_number_ids no estado
        const sns = overrides[itemKey]?.length ? overrides[itemKey] : (i.serial_number_ids || []);
        return { ...i, serial_number_ids: sns, component_selections: {} };
      });

      const payload = {
        company_id: companyId!,
        numero_nota: numeroNota.trim() || null,
        valor_nota: valorNota ? parseFloat(valorNota) : 0,
        observacao: observacao.trim() || null,
        fotos,
        termo_autorizacao_url: termoUrls[0] || null,
        termos_autorizacao_urls: termoUrls,
        nota_fiscal_url: notaFiscalUrl,
        created_by: user?.id || null,
        status: "concluido",
        baixa_estoque: false, // Forçamos false: a baixa deve ser manual via WarehouseExpeditionTab
        warehouse_id: warehouseId === "all" ? null : warehouseId,
        source_scope: sourceScope,
        source_branch_id: (sourceFilialId && typeof sourceFilialId === 'string' && sourceFilialId !== "undefined" && sourceFilialId.length === 36) ? sourceFilialId : null,
        acao_em: acaoEm ? new Date(acaoEm).toISOString() : new Date().toISOString(),
        data_venda: dataEmissao ? new Date(dataEmissao).toISOString() : null,
        nfe_details: {
          ...(nfeDetails || {}),
          dataEmissao: dataEmissao ? new Date(dataEmissao).toISOString() : null,
        },
        warehouse_order_id: orderPrefill?.orderId || expedition?.warehouse_order_id || null,
        notas_fiscais: notasImportadas.map((nota) => ({ ...nota })),
        expedicao_parcial: isExpedicaoParcial,
      };

      let expeditionId = expedition?.id;
      let savedExpedition: any = null;
      if (expeditionId) {
        const { data, error } = await supabase
          .from("warehouse_expeditions")
          .update(payload)
          .eq("id", expeditionId)
          .eq("company_id", companyId!)
          .select("*")
          .single();
        if (error) throw error;
        if (!data) throw new Error("A expedição não foi encontrada para atualização.");
        savedExpedition = data;
        await supabase.from("warehouse_expedition_items").delete().eq("expedition_id", expeditionId);
        await supabase.from("warehouse_expedition_unlinked_items").delete().eq("expedition_id", expeditionId);
      } else {
        const { data, error } = await supabase.from("warehouse_expeditions").insert(payload).select("*").single();
        if (error) throw error;
        expeditionId = data.id;
        savedExpedition = data;
      }

      if (items.length > 0) {
        const allSelectedSnIds = effectiveItems.flatMap(i => i.serial_number_ids || []);

        const itemsPayload = effectiveItems.filter((i) => !i.is_unlinked).map((i) => {
          const snapshot = (i.components || []).length > 0
            ? (i.components || []).map((c: any) => ({
                product_id: c.product_id || null,
                name: c.product_name || null,
                sku: c.product_sku || null,
                unit: c.product_unit || null,
                quantity_per_kit: Number(c.quantity) || 1,
                total_quantity: (Number(c.quantity) || 1) * (Number(i.quantity) || 1),
                is_loose: !c.product_id,
                deduct_stock: c.product_id ? c.deduct_stock !== false : false,
              }))
            : null;
          return {
            expedition_id: expeditionId,
            product_id: i.product_id,
            product_name: i.product_name,
            quantity: i.quantity,
            serial_number_ids: i.serial_number_ids && i.serial_number_ids.length > 0 ? i.serial_number_ids : null,
            component_selections: null,
            kit_components_snapshot: snapshot,
            source_company_id: (i.source_company_id && typeof i.source_company_id === 'string' && i.source_company_id !== "undefined" && i.source_company_id.length === 36)
              ? i.source_company_id
              : ((sourceFilialId && typeof sourceFilialId === 'string' && sourceFilialId !== "undefined" && sourceFilialId.length === 36) ? sourceFilialId : companyId),
            nota_numero: i.nota_numero || null,
            nota_qty_original: i.nota_qty_original ?? null,
            ncm: i.ncm || null,
            cfop: i.cfop || null,
          };

        });
        const { error } = itemsPayload.length > 0
          ? await supabase.from("warehouse_expedition_items").insert(itemsPayload)
          : { error: null } as any;
        if (error) throw error;

        // Itens importados de NF sem vínculo com o cadastro de produtos
        const unlinkedPayload = effectiveItems.filter((i) => i.is_unlinked).map((i) => ({
          expedition_id: expeditionId,
          product_code: i.product_code || i.product_sku || "S/C",
          product_description: i.product_name,
          quantity: i.quantity,
          unit_price: i.unit_price ?? 0,
          total_price: (i.unit_price ?? 0) * i.quantity,
          ncm: i.ncm || null,
          cfop: i.cfop || null,
          nota_numero: i.nota_numero || null,
          nota_qty_original: i.nota_qty_original ?? null,
        }));
        if (unlinkedPayload.length > 0) {
          const { error: unlinkedErr } = await supabase.from("warehouse_expedition_unlinked_items").insert(unlinkedPayload as any);
          if (unlinkedErr) throw unlinkedErr;
        }


        // Marcar SNs da base "Controle de SN" (avulsos) como expedidos nesta nota
        if (allSelectedSnIds.length > 0) {
          // Atualiza na standalone_serials: vincula à expedição mas NÃO marca como 'expedido' ainda
          // se não estivermos realizando a baixa imediata.
          // Como baixa_estoque é forçado a false aqui, apenas vinculamos.
          // Primeiro limpamos o vínculo de qualquer SN que não esteja mais na lista (caso de edição)
          await supabase
            .from("standalone_serials")
            .update({ expedition_id: null } as any)
            .eq("expedition_id", expeditionId);

          // Agora vinculamos os SNs atuais
          await supabase
            .from("standalone_serials")
            .update({ 
              expedition_id: expeditionId
            } as any)
            .in("id", allSelectedSnIds);
            
          // Registra movimento de saída APENAS se fôssemos baixar estoque agora.
          // Removido o bloco de stock_movements daqui pois a baixa agora é manual no WarehouseExpeditionTab.
        }

        // Se por algum motivo estivéssemos baixando estoque agora (shouldDecrementStock), 
        // o que não ocorre no save padrão deste form.
        if (shouldDecrementStock && allSelectedSnIds.length > 0) {
          await supabase
            .from("product_serial_numbers")
            .update({ status: "vendido" })
            .in("id", allSelectedSnIds);

          await supabase
            .from("standalone_serials")
            .update({ status: "expedido" } as any)
            .in("id", allSelectedSnIds);
        }
        // If there was an imported separation, update its status only now
        const draftKey = `expedition_draft_${companyId}`;
        const draftStr = localStorage.getItem(draftKey);
        if (draftStr) {
          const draftData = JSON.parse(draftStr);
          if (draftData.importedSeparationId) {
            await supabase
              .from("warehouse_separations")
              .update({ status: "incorporado", expedited_at: new Date().toISOString() })
              .eq("id", draftData.importedSeparationId);
          }
        }
      }

      // Verificação de recebimento para mudança de unidade removida conforme solicitado pelo usuário
      // O usuário questionou o erro que impedia a alteração da unidade após o recebimento/conclusão.


      // Salvar Recebimentos (Baixas)
      if (expedition?.id) {
        await supabase.from("warehouse_expedition_payments").delete().eq("expedition_id", expeditionId);
      }
      
      if (payments.length > 0) {
        const paymentsPayload = payments.map(p => ({
          expedition_id: expeditionId,
          company_id: companyId!,
          valor: p.valor,
          data_pagamento: p.data_pagamento,
          forma_pagamento: p.forma_pagamento,
          descricao: p.descricao,
          created_by: user?.id || null
        }));
        const { error: pError } = await supabase.from("warehouse_expedition_payments").insert(paymentsPayload);
        if (pError) throw pError;
      }

      return savedExpedition;
    },
    onSuccess: async (savedExpedition) => {
      snOverridesRef.current = {};
      queryClient.setQueriesData<any[]>(
        { queryKey: ["warehouse-expeditions"] },
        (current) => Array.isArray(current)
          ? current.map((item) => item.id === savedExpedition?.id ? { ...item, ...savedExpedition } : item)
          : current,
      );
      // Limpa o draft APENAS após sucesso no salvamento
      localStorage.removeItem(`expedition_draft_${companyId}`);
      await queryClient.invalidateQueries({ queryKey: ["warehouse-expeditions"], refetchType: "active" });
      toast.success(expedition ? "Expedição atualizada" : "Expedição criada");
      onOpenChange(false);
    },
    onError: (err: any) => {
      if (!err.message?.includes("Adicione")) toast.error(err.message);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    // Validation removed: sourceScope defines access scope, not mandatory selection if multiple companies exist
    // as it's now handled by the item's source_company_id or the companyId default.
    // Warn about kit disassembly when any selected SN is currently em_kit
    const kitWarnings: string[] = [];
    items.forEach((i) => {
      const av = serialsByProduct[i.product_id] || [];
      (i.serial_number_ids || []).forEach((sid) => {
        const sn = av.find((s) => s.id === sid) as any;
        if (sn?.status === "em_kit" && sn.kit) {
          kitWarnings.push(`${sn.serial_number} (kit "${sn.kit.kit_name}")`);
        }
      });
    });
    if (kitWarnings.length > 0) {
      const ok = window.confirm(
        `Os seguintes SNs pertencem a kits montados e serão desmontados na expedição. Os componentes não expedidos retornarão ao estoque em unidade:\n\n• ${kitWarnings.join("\n• ")}\n\nDeseja continuar?`
      );
      if (!ok) return;
    }

    // 1. Verificar estoque negativo (quantidade > estoque disponível)
    const itemsWithNegativeStock = items.filter(i => {
      if (i.is_unlinked) return false;
      const stock = i.stock_quantity ?? 0;
      return i.quantity > stock;
    });

    if (itemsWithNegativeStock.length > 0) {
      const first = itemsWithNegativeStock[0];
      toast.error(`Estoque insuficiente para "${first.product_name}". Disponível: ${first.stock_quantity ?? 0}, Solicitado: ${first.quantity}. A saída não pode ser processada para evitar estoque negativo.`);
      return;
    }


    // 2. Verificar se algum item que deveria ter SN está sem seleção.
    // Se o produto NÃO tem SNs disponíveis na base, assume-se que é um produto sem controle de SN.
    const missingSn = items
      .filter((i) => {
        if (i.is_unlinked || (i as any).no_sn) return false;
        
        // 1. Verificar SNs do produto principal
        const av = serialsByProduct[i.product_id] || [];
        const hasMainSns = av.length > 0;
        const mainSnMissing = hasMainSns && (i.serial_number_ids || []).length === 0;

        return mainSnMissing;
      })
      .map((i) => ({
        key: `${i.id || i.product_id}::${i.nota_numero || ""}`,
        product_id: i.product_id,
        product_name: i.product_name,
        quantity: i.quantity,
        serial_number_ids: i.serial_number_ids || [],
        components: [],
        component_selections: {}
      }));


    if (missingSn.length > 0) {
      setSnConfirmItems(missingSn);
      setSnConfirmOpen(true);
      return;
    }

    saveMutation.mutate();
  };

  const handleSnConfirm = (selections: Record<string, string[]>) => {
    snOverridesRef.current = selections;
    setItems((prev) =>
      prev.map((i) => {
        const itemKey = `${i.id || i.product_id}::${i.nota_numero || ""}`;
        const nextItem = { ...i };
        if (selections[itemKey]?.length) {
          nextItem.serial_number_ids = selections[itemKey];
        }
        nextItem.component_selections = {};
        return nextItem;
      })
    );
    setSnConfirmOpen(false);
    saveMutation.mutate();
  };



  const fmtMoney = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className={cn(
        "max-w-6xl w-[98vw] sm:w-[95vw] h-[95dvh] sm:h-[90vh] flex flex-col p-0 gap-0 overflow-hidden",
        isDark ? "bg-[#161b22] border-white/10 scrollbar-thin scrollbar-thumb-white/10" : "bg-white scrollbar-thin scrollbar-thumb-slate-200"
      )}>
        <DialogHeader className={cn(
          "px-4 py-3 border-b shrink-0",
          isDark ? "bg-slate-900/50 border-white/10" : "bg-slate-50 border-slate-200"
        )}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className={cn(
                "p-2 rounded-lg",
                isDark ? "bg-blue-500/10 text-blue-400" : "bg-blue-50 text-blue-600"
              )}>
                <PackageCheck className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle className={cn("text-base font-bold", isDark ? "text-white" : "text-slate-900")}>
                  {expedition ? "Editar Expedição" : "Nova Expedição por Nota"}
                </DialogTitle>
                <p className={cn("text-[10px] font-medium", isDark ? "text-slate-400" : "text-slate-500")}>
                  {expedition ? `Editando registro #${expedition.id.slice(0, 8)}` : "Registre a saída de mercadorias via Nota Fiscal"}
                </p>
              </div>
            </div>
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-hidden">
          <ScrollArea className="h-full">
            <div className="px-3 sm:px-6 py-4">
              <form onSubmit={handleSubmit} id="expedition-form">
                <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
                  <div className="lg:col-span-3">
                    <Tabs defaultValue="identificacao" className="w-full">
                      <TabsList className="grid grid-cols-3 sm:grid-cols-5 w-full bg-muted/20">
                        <TabsTrigger value="identificacao" className="text-xs">Identificação</TabsTrigger>
                        <TabsTrigger value="fiscal" className="text-xs">Documento Fiscal</TabsTrigger>
                        <TabsTrigger value="destinatario" className="text-xs">Emitente/Dest.</TabsTrigger>
                        <TabsTrigger value="transporte" className="text-xs">Transporte</TabsTrigger>
                        <TabsTrigger value="outros" className="text-xs">Impostos/Obs</TabsTrigger>
                      </TabsList>

                      <TabsContent value="identificacao" className="space-y-4 mt-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                          <div className="space-y-1">
                            <Label className="text-xs">Nº da Nota</Label>
                            <Input value={numeroNota} onChange={(e) => setNumeroNota(e.target.value)} placeholder="001234" />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs">Valor (R$)</Label>
                            <Input type="number" value={valorNota} onChange={(e) => setValorNota(e.target.value)} placeholder="0,00" />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs">Data da Expedição</Label>
                            <Input type="datetime-local" value={acaoEm} onChange={(e) => setAcaoEm(e.target.value)} />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs">Data de Emissão da Nota</Label>
                            <Input type="datetime-local" value={dataEmissao} onChange={(e) => setDataEmissao(e.target.value)} />
                          </div>
                        </div>
                      </TabsContent>

                      <TabsContent value="fiscal" className="space-y-4 mt-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div className="space-y-1">
                            <Label className="text-xs">Protocolo de Autorização</Label>
                            <Input value={nfeDetails?.protocolo || ""} onChange={(e) => setNfeDetails((prev: any) => ({ ...prev, protocolo: e.target.value }))} placeholder="Ex: 123456789..." />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs">Série</Label>
                            <Input value={nfeDetails?.serie || ""} onChange={(e) => setNfeDetails((prev: any) => ({ ...prev, serie: e.target.value }))} placeholder="1" />
                          </div>
                          <div className="sm:col-span-2 space-y-1">
                            <Label className="text-xs">Natureza da Operação</Label>
                            <Input value={nfeDetails?.naturezaOperacao || ""} onChange={(e) => setNfeDetails((prev: any) => ({ ...prev, naturezaOperacao: e.target.value }))} placeholder="Ex: Venda de mercadoria" />
                          </div>
                          <div className="sm:col-span-2 space-y-1">
                            <Label className="text-xs">Chave de Acesso</Label>
                            <Input value={nfeDetails?.chave || ""} onChange={(e) => setNfeDetails((prev: any) => ({ ...prev, chave: e.target.value }))} placeholder="44 dígitos" className="font-mono text-xs" />
                          </div>
                        </div>
                      </TabsContent>

                      <TabsContent value="destinatario" className="mt-4">
                        <ScrollArea className="h-[400px] pr-4">
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            {(["emitente", "destinatario"] as const).map((parte) => {
                              const p: any = nfeDetails?.[parte] || {};
                              const setP = (field: string, value: string) =>
                                setNfeDetails((prev: any) => ({ ...prev, [parte]: { ...prev?.[parte], [field]: value } }));
                              const inputCls = cn("h-8 text-xs", isDark && "bg-white/5 border-white/20 text-white placeholder:text-white/30");
                              const lblCls = "text-[10px] text-muted-foreground uppercase";
                              return (
                                <div key={parte} className={cn("rounded-md border p-3 space-y-2", isDark ? "border-white/10 bg-white/[0.02]" : "border-slate-200 bg-slate-50/60")}>
                                  <p className={cn("text-[11px] font-semibold uppercase tracking-wide", isDark ? "text-slate-200" : "text-slate-700")}>
                                    {parte === "emitente" ? "Emitente" : "Destinatário"}
                                  </p>
                                  <div className="space-y-1">
                                    <Label className={lblCls}>Nome / Razão Social</Label>
                                    <Input value={p.nome || p.razaoSocial || ""} onChange={(e) => setP("nome", e.target.value)} placeholder="Razão Social" className={inputCls} />
                                  </div>
                                  <div className="grid grid-cols-2 gap-2">
                                    <div className="space-y-1">
                                      <Label className={lblCls}>CNPJ/CPF</Label>
                                      <Input value={p.cnpj || ""} onChange={(e) => setP("cnpj", e.target.value)} placeholder="00.000.000/0000-00" className={inputCls} />
                                    </div>
                                    <div className="space-y-1">
                                      <Label className={lblCls}>IE</Label>
                                      <Input value={p.ie || ""} onChange={(e) => setP("ie", e.target.value)} placeholder="ISENTO" className={inputCls} />
                                    </div>
                                  </div>
                                  <div className="space-y-1">
                                    <Label className={lblCls}>Endereço</Label>
                                    <Input value={p.endereco || ""} onChange={(e) => setP("endereco", e.target.value)} placeholder="Logradouro, nº" className={inputCls} />
                                  </div>
                                  <div className="grid grid-cols-2 gap-2">
                                    <div className="space-y-1">
                                      <Label className={lblCls}>Município</Label>
                                      <Input value={p.municipio || ""} onChange={(e) => setP("municipio", e.target.value)} placeholder="Cidade" className={inputCls} />
                                    </div>
                                    <div className="space-y-1">
                                      <Label className={lblCls}>UF</Label>
                                      <Input value={p.uf || ""} onChange={(e) => setP("uf", e.target.value.toUpperCase())} maxLength={2} placeholder="MA" className={inputCls} />
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </ScrollArea>
                      </TabsContent>

                      <TabsContent value="transporte" className="mt-4">
                        <ScrollArea className="h-[400px] pr-4">
                          {(() => {
                            const t: any = nfeDetails?.transporte || {};
                            const setT = (field: string, value: string) =>
                              setNfeDetails((prev: any) => ({ ...prev, transporte: { ...prev?.transporte, [field]: value } }));
                            const fields: Array<[string, string, string]> = [
                              ["transportadorNome", "Transportador", "Razão Social"],
                              ["transportadorCnpj", "CNPJ/CPF", "00.000.000/0000-00"],
                              ["placa", "Placa", "ABC-1234"],
                              ["modFrete", "Modalidade Frete", "0-Emitente / 1-Destinatário..."],
                              ["pesoLiquido", "Peso Líq (kg)", "0,000"],
                              ["pesoBruto", "Peso Bruto (kg)", "0,000"],
                            ];
                            return (
                              <div className="grid grid-cols-2 gap-4">
                                {fields.map(([key, label, ph]) => (
                                  <div className="space-y-1" key={key}>
                                    <Label className="text-xs">{label}</Label>
                                    <Input value={t[key] || ""} onChange={(e) => setT(key, e.target.value)} placeholder={ph} className="h-8 text-xs" />
                                  </div>
                                ))}
                              </div>
                            );
                          })()}
                        </ScrollArea>
                      </TabsContent>

                      <TabsContent value="outros" className="space-y-4 mt-4">
                        <ScrollArea className="h-[400px] pr-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                          <div className="space-y-4">
                            <div className="space-y-1">
                              <Label className="text-xs">Impostos e Totais</Label>
                              <div className="grid grid-cols-2 gap-2">
                                {([["valorProdutos", "Produtos"], ["valorFrete", "Frete"], ["valorNF", "Total NF"]] as const).map(([key, label]) => (
                                  <div className="space-y-1" key={key}>
                                    <Label className="text-[10px] uppercase text-muted-foreground">{label}</Label>
                                    <Input type="number" step="0.01" value={nfeDetails?.totais?.[key] ?? ""} onChange={(e) => setNfeDetails((p:any)=>({...p, totais: {...p.totais, [key]: e.target.value}}))} className="h-8 text-xs" />
                                  </div>
                                ))}
                              </div>
                            </div>
                            <div className="space-y-1">
                              <Label className="text-xs">Observação</Label>
                              <Textarea value={observacao} onChange={(e) => setObservacao(e.target.value)} rows={3} className="text-xs" />
                            </div>
                          </div>
                          <div className="space-y-4">
                            <div className="space-y-1">
                              <Label className="text-xs">Arquivos (NF / Fotos / Termo)</Label>
                              <div className="space-y-4">
                                {/* Nota Fiscal */}
                                <div className="space-y-1">
                                  <Label className="text-[10px] uppercase text-muted-foreground">Nota Fiscal</Label>
                                  <div className="flex gap-2">
                                    <label className="flex-1">
                                      <div className={cn(
                                        "flex items-center gap-2 p-2 rounded-md border cursor-pointer text-xs transition-all",
                                        isDark ? "bg-white/[0.03] border-white/10" : "bg-slate-50 border-slate-200",
                                        notaFiscalUrl && (isDark ? "border-emerald-500/30 bg-emerald-500/5" : "border-emerald-500/40 bg-emerald-50/50")
                                      )}>
                                        <FileText className={cn("h-4 w-4 shrink-0", notaFiscalUrl ? "text-emerald-500" : "text-muted-foreground")} />
                                        <span className="truncate">{uploadingNota ? "Enviando..." : notaFiscalUrl ? "NF Anexada" : "Anexar NF"}</span>
                                      </div>
                                      <input type="file" accept=".pdf,.xml,.jpg,.jpeg,.png" onChange={handleNotaFiscalUpload} className="hidden" disabled={uploadingNota} />
                                    </label>
                                    {notaFiscalUrl && (
                                      <Button type="button" variant="outline" size="icon" className="h-9 w-9 text-destructive" onClick={() => setNotaFiscalUrl(null)}><Trash2 className="h-3.5 w-3.5" /></Button>
                                    )}
                                  </div>
                                </div>
                                
                                {/* Fotos */}
                                <div className="space-y-1">
                                  <Label className="text-[10px] uppercase text-muted-foreground">Fotos ({fotos.length}/{MAX_PHOTOS})</Label>
                                  <div className="flex gap-1 flex-wrap">
                                    {fotos.map((url, i) => (
                                      <div key={i} className="relative w-10 h-10 rounded overflow-hidden border cursor-pointer" onClick={() => openMedia(url, "Foto da Expedição", fotos)}>
                                        <img src={url} alt="Foto" className="w-full h-full object-cover" />
                                        <button type="button" onClick={(e) => { e.stopPropagation(); setFotos(fotos.filter((_, idx) => idx !== i)); }} className="absolute top-0 right-0 bg-destructive/80 text-white rounded-full w-3 h-3 flex items-center justify-center text-[8px]"><X className="h-2 w-2" /></button>
                                      </div>
                                    ))}
                                    {fotos.length < MAX_PHOTOS && (
                                      <label className={cn("w-10 h-10 rounded border-2 border-dashed flex items-center justify-center cursor-pointer", isDark ? "border-white/20 hover:bg-white/5" : "border-slate-300 hover:bg-slate-50")}>
                                        <Upload className="h-4 w-4 text-muted-foreground" />
                                        <input type="file" accept="image/*" multiple onChange={handlePhotoUpload} className="hidden" disabled={uploadingPhotos} />
                                      </label>
                                    )}
                                  </div>
                                </div>

                                {/* Termos */}
                                <div className="space-y-1">
                                  <Label className="text-[10px] uppercase text-muted-foreground">Termos de Autorização ({termoUrls.length})</Label>
                                  <div className="space-y-2">
                                    {termoUrls.map((url, index) => (
                                      <div key={`${url}-${index}`} className="flex items-center gap-2">
                                        <Button type="button" variant="outline" className="h-9 min-w-0 flex-1 justify-start gap-2" onClick={() => openMedia(url, `Termo de Autorização ${index + 1}`, termoUrls)}>
                                          <FileText className="h-4 w-4 shrink-0 text-emerald-500" />
                                          <span className="truncate">Termo {index + 1}</span>
                                        </Button>
                                        <Button type="button" variant="outline" size="icon" className="h-9 w-9 shrink-0 text-destructive" onClick={() => setTermoUrls((current) => current.filter((_, itemIndex) => itemIndex !== index))}>
                                          <Trash2 className="h-3.5 w-3.5" />
                                        </Button>
                                      </div>
                                    ))}
                                    <label className="block">
                                      <div className={cn(
                                        "flex items-center gap-2 p-2 rounded-md border cursor-pointer text-xs transition-all",
                                        isDark ? "bg-white/[0.03] border-white/10" : "bg-slate-50 border-slate-200",
                                        termoUrls.length > 0 && (isDark ? "border-emerald-500/30 bg-emerald-500/5" : "border-emerald-500/40 bg-emerald-50/50")
                                      )}>
                                        <Upload className={cn("h-4 w-4 shrink-0", termoUrls.length > 0 ? "text-emerald-500" : "text-muted-foreground")} />
                                        <span className="truncate">{uploadingTermo ? "Enviando..." : termoUrls.length > 0 ? "Anexar mais termos" : "Anexar termos"}</span>
                                      </div>
                                      <input type="file" accept=".pdf,.jpg,.jpeg,.png" multiple onChange={handleTermoUpload} className="hidden" disabled={uploadingTermo} />
                                    </label>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                        </ScrollArea>
                      </TabsContent>
                    </Tabs>
                  </div>

                {/* Coluna direita: Tabs */}
                <div className="lg:col-span-2 space-y-3">
                  <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                    <TabsList className="grid w-full grid-cols-2 bg-muted/20">
                    <TabsTrigger value="produtos" className="gap-2 text-xs">
                      <Boxes className="h-4 w-4" />
                      Produtos
                    </TabsTrigger>
                    <TabsTrigger value="financeiro" className="gap-2 text-xs">
                      <DollarSign className="h-4 w-4" />
                      Recebimentos
                    </TabsTrigger>
                  </TabsList>

                  <TabsContent value="produtos" className="space-y-3 mt-4">

                <div className={cn(
                  "rounded-xl border px-3 py-2.5 flex items-center justify-between flex-wrap gap-2",
                  isDark ? "bg-gradient-to-r from-white/[0.04] to-transparent border-white/10" : "bg-gradient-to-r from-slate-50 to-white border-slate-200"
                )}>
                  <div className="flex items-center gap-2 min-w-0">
                    <div className={cn(
                      "h-7 w-7 rounded-lg flex items-center justify-center shrink-0",
                      isDark ? "bg-indigo-500/15 text-indigo-300" : "bg-indigo-100 text-indigo-700"
                    )}>
                      <Boxes className="h-3.5 w-3.5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className={cn("text-[11px] font-semibold uppercase tracking-wider leading-none", isDark ? "text-slate-100" : "text-slate-700")}>
                        Produtos <span className="text-destructive">*</span>
                      </h3>
                      <p className={cn("text-[10px] mt-0.5 truncate", theme.textSecondary)}>
                        Busque, bipe ou importe uma separação concluída
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setNotasImportOpen(true)}
                      className={cn(
                        "h-7 text-[10px] gap-1.5 font-medium",
                        isDark ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/20" : "bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100"
                      )}
                      title="Importar uma ou mais notas fiscais (XML) e escolher itens/quantidades"
                    >
                      <FileText className="h-3 w-3" />
                      Importar Notas (XML)
                    </Button>
                    <BulkSnImportButton onScan={processBulkSnTerm} />
                    <div className={cn(
                      "flex items-center divide-x rounded-lg overflow-hidden border",
                      isDark ? "bg-white/[0.03] border-white/10 divide-white/10" : "bg-white border-slate-200 divide-slate-200"
                    )}>
                      <div className="px-2.5 py-1 flex items-baseline gap-1">
                        <span className={cn("text-xs font-bold tabular-nums", isDark ? "text-slate-100" : "text-slate-800")}>{items.length}</span>
                        <span className={cn("text-[9px] uppercase tracking-wider", theme.textSecondary)}>{items.length === 1 ? "item" : "itens"}</span>
                      </div>
                      <div className="px-2.5 py-1 flex items-baseline gap-1">
                        <span className={cn("text-xs font-bold tabular-nums", isDark ? "text-slate-100" : "text-slate-800")}>{totalItems}</span>
                        <span className={cn("text-[9px] uppercase tracking-wider", theme.textSecondary)}>un.</span>
                      </div>
                      {totalValor > 0 && (
                        <div className="px-2.5 py-1 flex items-baseline gap-1">
                          <span className={cn("text-xs font-bold tabular-nums", isDark ? "text-emerald-400" : "text-emerald-600")}>{fmtMoney(totalValor)}</span>
                        </div>
                      )}
                    </div>

                    <Popover open={showImportSeparacao} onOpenChange={setShowImportSeparacao}>
                      <PopoverTrigger asChild>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={!canEditItems}
                          title={!canEditItems ? "Não é possível adicionar itens a uma expedição importada por NFe" : ""}
                          className={cn(
                            "h-7 text-[10px] gap-1.5 font-medium",
                            isDark ? "bg-indigo-500/10 border-indigo-500/30 text-indigo-300 hover:bg-indigo-500/20" : "bg-indigo-50 border-indigo-200 text-indigo-700 hover:bg-indigo-100",
                            !canEditItems && "opacity-50 cursor-not-allowed"
                          )}
                        >
                          <PackageCheck className="h-3 w-3" />
                          Importar Separadas
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-[300px] p-0" align="end">
                        <div className="p-3 border-b bg-muted/30">
                          <h4 className="text-xs font-semibold">Mercadorias Separadas</h4>
                          <p className="text-[10px] text-muted-foreground">Selecione uma separação concluída para importar</p>
                          <div className="relative mt-2">
                            <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3 w-3 text-muted-foreground" />
                            <Input
                              value={separacaoSearch}
                              onChange={(e) => setSeparacaoSearch(e.target.value)}
                              placeholder="Pesquisar separação..."
                              className="h-7 pl-7 text-[11px]"
                            />
                          </div>
                        </div>
                        <ScrollArea className="h-60">
                          {(() => {
                            const q = separacaoSearch.trim().toLowerCase();
                            const filtered = q
                              ? separacoes.filter((s: any) =>
                                  (s.titulo || s.title || "").toLowerCase().includes(q)
                                )
                              : separacoes;
                            if (filtered.length === 0) {
                              return (
                                <div className="p-4 text-center text-xs text-muted-foreground">
                                  {separacoes.length === 0
                                    ? "Nenhuma separação concluída encontrada no sistema."
                                    : `Nenhuma separação encontrada para "${separacaoSearch}"`}
                                </div>
                              );
                            }
                            return (
                              <div className="p-1 space-y-1">
                                {filtered.map((s: any) => (
                                  <button
                                    key={s.id}
                                    type="button"
                                    onClick={() => importSeparacao(s)}
                                    className={cn(
                                      "w-full text-left p-2 rounded-md text-xs transition-colors",
                                      isDark ? "hover:bg-white/10" : "hover:bg-accent"
                                    )}
                                  >
                                    <div className="flex items-center justify-between">
                                      <div className="font-medium truncate">{s.titulo || s.title}</div>
                                      {s.status === "expedido" && (
                                        <Badge variant="outline" className="text-[9px] h-3.5 px-1 py-0 bg-emerald-500/10 text-emerald-500 border-emerald-500/20">
                                          Expedido
                                        </Badge>
                                      )}
                                    </div>
                                    <div className="flex items-center justify-between mt-1 text-[10px] text-muted-foreground">
                                      <span>{s.items.length} itens • {s.items.reduce((acc: number, i: any) => acc + i.quantity, 0)} un.</span>
                                      <span>{new Date(s.separated_at || s.created_at).toLocaleDateString()}</span>
                                    </div>
                                  </button>
                                ))}
                              </div>
                            );
                          })()}
                        </ScrollArea>
                      </PopoverContent>
                    </Popover>

                  </div>
                </div>


                {/* Notas fiscais importadas (múltiplas) */}
                {notasImportadas.length > 0 && (
                  <div className={cn(
                    "rounded-lg border p-2.5 space-y-2",
                    isDark ? "bg-emerald-500/5 border-emerald-500/25" : "bg-emerald-50/60 border-emerald-200"
                  )}>
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5">
                        <FileText className={cn("h-3.5 w-3.5", isDark ? "text-emerald-300" : "text-emerald-600")} />
                        <span className={cn("text-[10px] font-bold uppercase tracking-wider", isDark ? "text-emerald-300" : "text-emerald-700")}>
                          Notas importadas ({notasImportadas.length})
                        </span>
                        {isExpedicaoParcial && (
                          <Badge variant="outline" className="text-[9px] h-4 px-1 border-none bg-amber-500/15 text-amber-600">
                            Expedição parcial
                          </Badge>
                        )}
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-6 text-[10px] text-destructive hover:bg-destructive/10"
                        onClick={() => {
                          setNotasImportadas([]);
                          setItems((prev) => prev.filter((i) => !i.nota_numero));
                        }}
                      >
                        Remover notas
                      </Button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {notasImportadas.map((n, idx) => (
                        <Badge
                          key={`${n.chave || n.numero}-${idx}`}
                          variant="outline"
                          className={cn(
                            "text-[10px] font-mono gap-1",
                            isDark ? "border-white/15 text-slate-200" : "border-slate-300 text-slate-700"
                          )}
                          title={`${n.destinatario?.nome || ""} • ${fmtMoney(Number(n.valor) || 0)}`}
                        >
                          NF {n.numero}{n.serie ? `/${n.serie}` : ""}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}

                {/* Busca + Scanner */}
                <div className={cn(
                  "rounded-lg border p-3 space-y-3",
                  isDark ? "bg-white/5 border-white/10" : "bg-slate-50 border-slate-200",
                  !canEditItems && "opacity-60"
                )}>
                  {isFromNfe && notasImportadas.length === 0 && (
                    <div className="flex items-center gap-2 text-[10px] text-amber-500 font-medium mb-1">
                      <AlertTriangle className="h-3 w-3" />
                      Itens bloqueados: Esta expedição foi importada via Nota Fiscal.
                    </div>
                  )}
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <div className="relative flex-1">
                      <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input
                        ref={searchInputRef}
                        autoFocus
                        value={productSearch}
                        onChange={(e) => setProductSearch(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleScanEnter();
                          }
                        }}
                        placeholder="Buscar por nome, SKU ou bipar código de barras..."
                        className={cn("h-10 pl-8 text-sm", isDark && "bg-white/5 border-white/20 text-white placeholder:text-white/30")}
                      />
                      {productSearch.trim().length > 0 && (
                        <div className={cn(
                          "absolute top-full left-0 right-0 z-50 mt-1 max-h-[300px] overflow-y-auto rounded-xl border shadow-2xl",
                          isDark ? "bg-[#0a0a0a] border-white/10" : "bg-white border-slate-200"
                        )}>
                          {products.length === 0 ? (
                            <div className="p-4 text-center text-xs text-muted-foreground">
                              Nenhum produto encontrado para "{productSearch}"
                            </div>
                          ) : (
                            <div className="p-1.5 space-y-1">
                              {products.map((p: any) => {
                                const stock = Number(p.stock_quantity) || 0;
                                const lowStock = stock <= 0;
                                const already = items.find((i) => i.product_id === p.id);
                                const isOwn = p.company_id === companyId;
                                const branchName = branches.find((b: any) => b.id === p.company_id)?.nome_fantasia
                                  || branches.find((b: any) => b.id === p.company_id)?.razao_social;
                                const parentName = (!isMatriz && p.company_id === selectedCompany?.matriz_id)
                                  ? "Matriz"
                                  : null;
                                const sourceLabel = isOwn
                                  ? (isMatriz ? "Matriz" : (selectedCompany?.nome_fantasia || selectedCompany?.razao_social || "Filial"))
                                  : (branchName || parentName || "Filial");
                                return (
                                  <button
                                    key={p.id}
                                    type="button"
                                    onClick={() => addProduct(p)}
                                    className={cn(
                                      "w-full text-left p-2.5 rounded-lg flex items-center justify-between transition-all",
                                      isDark ? "hover:bg-white/5" : "hover:bg-slate-50",
                                      already && (isDark ? "bg-emerald-500/5" : "bg-emerald-50")
                                    )}
                                  >
                                    <div className="flex-1 min-w-0">
                                      <p className={cn("text-xs font-bold break-words leading-tight mb-0.5", isDark ? "text-white" : "text-slate-900")}>{p.name}</p>
                                      <div className="flex items-center gap-2 flex-wrap">
                                        <p className="text-[10px] text-muted-foreground font-mono">{p.sku || "S/ SKU"}</p>
                                        <span className="text-[9px] font-bold text-blue-400 opacity-80">
                                          📦 {sourceLabel}
                                        </span>
                                        {already && (
                                          <Badge variant="secondary" className="text-[9px] h-4">{already.quantity}x na lista</Badge>
                                        )}
                                      </div>
                                      {p.found_serials?.length > 0 && (
                                        <div className="flex flex-wrap gap-1 mt-1">
                                          {p.found_serials.map((s: any) => (
                                            <Badge key={s.id} variant="outline" className="bg-blue-500/10 border-blue-500/20 text-blue-400 text-[9px] h-4">
                                              SN: {s.serial_number}
                                            </Badge>
                                          ))}
                                        </div>
                                      )}
                                    </div>
                                    <div className="text-right ml-3 shrink-0">
                                      <p className={cn("text-xs font-bold flex items-center gap-1", lowStock ? "text-red-500" : "text-emerald-500")}>
                                        {lowStock && <AlertTriangle className="h-3 w-3" />}
                                        {stock} un
                                      </p>
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                    <Button
                      type="button"
                      variant={scanMode ? "default" : "outline"}
                      size="sm"
                      className="gap-1.5 h-10 w-full sm:w-auto"
                      onClick={() => {
                        setScanMode((s) => !s);
                        setTimeout(() => searchInputRef.current?.focus(), 50);
                      }}
                    >
                      <ScanLine className="h-4 w-4" />
                      {scanMode ? "Bipar ON" : "Bipar"}
                    </Button>
                  </div>

                {errors.items && <p className="text-xs text-destructive">{errors.items}</p>}

                {items.length > 0 && (
                  <div className="space-y-2">
                    <div className={cn("px-1 py-1 flex items-center justify-between")}>
                      <span className={cn("text-[10px] font-bold uppercase tracking-wider opacity-60", isDark ? "text-slate-400" : "text-slate-500")}>
                        Itens Selecionados ({items.length})
                      </span>
                      {canEditItems && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setItems([]);
                            setNotasImportadas([]);
                            if (companyId) {
                              const storageKey = `expedition_draft_${companyId}`;
                              try {
                                const saved = localStorage.getItem(storageKey);
                                if (saved) {
                                  const data = JSON.parse(saved);
                                  data.items = [];
                                  // Also clear importedSeparationId if we are clearing the list
                                  delete data.importedSeparationId;
                                  localStorage.setItem(storageKey, JSON.stringify(data));
                                }
                              } catch (e) {}
                            }
                          }} 
                          className="h-6 text-[10px] text-destructive hover:bg-destructive/10"
                        >
                          Limpar Lista
                        </Button>
                      )}
                    </div>
                    <ScrollArea className="h-[260px] lg:h-[360px] pr-2">
                      <div className="space-y-2">
                        {items.map((item) => {
                          const stock = item.stock_quantity ?? 0;
                          const overStock = item.quantity > stock;
                          const availableSerials = serialsByProduct[item.product_id] || [];
                          const selectedSerials = item.serial_number_ids || [];
                          return (
                            <div
                              key={`${item.id || item.product_id}::${item.nota_numero || ""}`}
                              className={cn(
                                "p-2.5 rounded-xl border flex flex-col gap-2 group transition-all",
                                isDark ? "bg-white/[0.02] border-white/5 hover:border-white/20" : "bg-white border-slate-200 shadow-sm",
                                isFromNfe && "opacity-90"
                              )}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex-1 min-w-0">
                                  <p className={cn("text-[11px] font-bold break-words leading-tight", isDark ? "text-slate-200" : "text-slate-900")}>
                                    {item.product_name}
                                  </p>
                                  <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                                    {item.product_sku && (
                                      <span className="text-[10px] font-mono text-muted-foreground">SKU: {item.product_sku}</span>
                                    )}
                                    {item.is_unlinked && item.product_code && (
                                      <span className="text-[10px] font-mono text-muted-foreground">Cód: {item.product_code}</span>
                                    )}
                                    {item.is_unlinked ? (
                                      <Badge variant="outline" className="text-[9px] h-3.5 px-1 border-none bg-blue-500/10 text-blue-500">
                                        Novo
                                      </Badge>
                                    ) : (
                                      <Badge variant="outline" className={cn("text-[9px] h-3.5 px-1 border-none",
                                        overStock ? "bg-red-500/10 text-red-500" : "bg-emerald-500/10 text-emerald-500")}>
                                        {overStock && <AlertTriangle className="h-2.5 w-2.5 mr-0.5" />}
                                        Estoque: {stock}
                                      </Badge>
                                    )}
                                    {item.nota_numero && (
                                      <Badge variant="outline" className="text-[9px] h-3.5 px-1 border-none bg-indigo-500/10 text-indigo-500 font-mono">
                                        NF {item.nota_numero}
                                      </Badge>
                                    )}
                                    {item.nota_qty_original && item.quantity < item.nota_qty_original && (
                                      <Badge variant="outline" className="text-[9px] h-3.5 px-1 border-none bg-amber-500/10 text-amber-600">
                                        Parcial: {item.quantity}/{item.nota_qty_original}
                                      </Badge>
                                    )}
                                  </div>
                                </div>
                                {canEditItems && (
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    className="h-6 w-6 text-destructive"
                                    onClick={() => removeItem(item.product_id, item.nota_numero)}
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </Button>
                                )}
                              </div>
                              <div className="flex items-center justify-between">
                                <div className={cn(
                                  "flex items-center gap-1 bg-muted/40 rounded-lg p-0.5",
                                  !canEditItems && "opacity-60"
                                )}>
                                  <Button type="button" variant="ghost" size="icon" className="h-6 w-6" onClick={() => updateQty(item.product_id, item.quantity - 1, item.nota_numero)} disabled={!canEditItems}>
                                    <Minus className="h-3 w-3" />
                                  </Button>
                                  <Input
                                    type="number"
                                    min={1}
                                    max={99999}
                                    value={item.quantity}
                                    readOnly={!canEditItems}
                                    onChange={(e) => {
                                      if (!canEditItems) return;
                                      const val = Number(e.target.value) || 1;
                                      const stock = item.stock_quantity ?? 0;
                                      if (val > stock && !item.is_unlinked) {
                                        toast.error(`Quantidade (${val}) excede o estoque disponível (${stock}). A saída não pode ser processada para evitar estoque negativo.`);
                                        updateQty(item.product_id, stock > 0 ? stock : 1, item.nota_numero);

                                      } else {
                                        updateQty(item.product_id, val, item.nota_numero);
                                      }
                                    }}
                                    className={cn(
                                      "h-6 w-10 text-center text-xs font-bold bg-transparent border-none p-0 focus-visible:ring-0",
                                      overStock && !item.is_unlinked ? "text-red-500" : ""
                                    )}
                                  />
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    className="h-6 w-6"
                                    onClick={() => {
                                      if (!canEditItems) return;
                                      const next = item.quantity + 1;
                                      const stock = item.stock_quantity ?? 0;
                                      if (next > stock && !item.is_unlinked) {
                                        toast.error("Não é possível exceder o estoque disponível");
                                      } else {
                                        updateQty(item.product_id, next, item.nota_numero);
                                      }
                                    }}
                                    disabled={!canEditItems}
                                  >
                                    <Plus className="h-3 w-3" />
                                  </Button>
                                </div>

                                <div className="flex items-center gap-3">
                                  <Label className="text-[10px] text-muted-foreground flex items-center gap-1 cursor-pointer">
                                    <Checkbox 
                                      checked={!!(item as any).no_sn}
                                      onCheckedChange={(checked) => {
                                        setItems(prev => prev.map(i => 
                                          i.product_id === item.product_id 
                                            ? { 
                                                ...i, 
                                                no_sn: !!checked, 
                                                serial_number_ids: checked ? [] : i.serial_number_ids,
                                                component_selections: {}
                                              } 
                                            : i
                                        ));


                                      }}
                                      className="h-3 w-3"
                                    />
                                    Produto sem SN
                                  </Label>

                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="h-6 px-2 text-[10px] gap-1 text-blue-500 hover:text-blue-600 hover:bg-blue-500/10"
                                    onClick={() => {
                                      const availableKeys = items.map(i => ({
                                        key: `${i.id || i.product_id}::${i.nota_numero || ""}`,
                                        product_id: i.product_id,
                                        product_name: i.product_name,
                                        quantity: i.quantity,
                                        serial_number_ids: i.serial_number_ids || [],
                                        components: [],
                                        component_selections: {}
                                      }));
                                      setSnConfirmItems(availableKeys);
                                      setSnConfirmOpen(true);
                                      setSnPickerProduct(null);
                                    }}
                                  >
                                    <Search className="h-3 w-3" />
                                    Usar Sn do controle de SN
                                  </Button>
                                </div>
                              </div>


                              {/* Seletor de SNs específicos */}
                              <div className="mt-1">
                                <Popover
                                  open={snPickerProduct === `${item.product_id}::${item.nota_numero || ""}`}
                                  onOpenChange={(o) => setSnPickerProduct(o ? `${item.product_id}::${item.nota_numero || ""}` : null)}
                                >
                                  <PopoverTrigger asChild>
                                    <Button
                                      type="button"
                                      variant="outline"
                                      size="sm"
                                      className={cn(
                                        "h-7 w-full justify-between text-[10px] gap-1 px-2 border-dashed",
                                        (availableSerials.length === 0 && !isFromNfe) || (item as any).no_sn
                                          ? "opacity-60 cursor-not-allowed" 

                                          : selectedSerials.length === item.quantity
                                            ? "border-blue-500/50 text-blue-400"
                                            : "border-amber-500/50 text-amber-400"
                                      )}
                                      title={
                                        (item as any).no_sn 
                                          ? "Produto marcado como sem SN. Desmarque para selecionar SNs." 
                                          : availableSerials.length === 0 
                                            ? "Não há SNs disponíveis em estoque ou no controle para este produto." 
                                            : ""
                                      }
                                      disabled={(availableSerials.length === 0 && !isFromNfe) || (item as any).no_sn}
                                    >
                                      <div className="flex items-center gap-1">
                                        <Barcode className="h-3 w-3" />
                                        {(item as any).no_sn 
                                          ? "Marcado como sem SN"
                                          : availableSerials.length === 0 
                                            ? "Sem SNs sugeridos" 
                                            : selectedSerials.length === 0
                                              ? "Vincular SNs"
                                              : `SNs: ${selectedSerials.length}/${item.quantity}`}
                                      </div>

                                      {availableSerials.length > 0 && (
                                        <ChevronDown className={cn("h-3 w-3 transition-transform", snPickerProduct === `${item.product_id}::${item.nota_numero || ""}` && "rotate-180")} />
                                      )}
                                    </Button>
                                  </PopoverTrigger>

                                    <PopoverContent className="w-[300px] p-0" align="start">
                                      <div className="p-2 border-b bg-muted/20">
                                        <div className="flex items-center justify-between mb-2">
                                          <span className="text-[10px] font-bold uppercase">Selecionar SNs</span>
                                          <Badge variant="outline" className="text-[9px] h-4">
                                            {selectedSerials.length}/{item.quantity}
                                          </Badge>
                                        </div>
                                        <div className="relative">
                                          <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3 w-3 text-muted-foreground" />
                                          <Input
                                            value={snSearch}
                                            onChange={(e) => {
                                              const val = e.target.value;
                                              setSnSearch(val);
                                              const exactMatch = availableSerials.find(
                                                sn => sn.serial_number.toLowerCase() === val.trim().toLowerCase()
                                              );
                                              if (exactMatch && !selectedSerials.includes(exactMatch.id)) {
                                                if (selectedSerials.length < item.quantity) {
                                                  toggleSerial(item.product_id, exactMatch.id, item.nota_numero);
                                                  setSnSearch("");
                                                  toast.success(`SN ${exactMatch.serial_number} vinculado`);
                                                } else {
                                                  toast.warning(`Limite de ${item.quantity} atingido`);
                                                }
                                              }
                                            }}
                                            placeholder="Buscar SN..."
                                            className="h-7 pl-6 text-xs"
                                            autoFocus
                                          />
                                        </div>
                                          <div className="mt-2 flex flex-col gap-1 px-2 pb-2">
                                            <Button
                                              type="button"
                                              variant="outline"
                                              size="sm"
                                              className="h-7 w-full text-[10px] gap-1 border-dashed"
                                              onClick={() => {
                                                const availableKeys = items.map(i => ({
                                                  key: `${i.id || i.product_id}::${i.nota_numero || ""}`,
                                                  product_id: i.product_id,
                                                  product_name: i.product_name,
                                                  quantity: i.quantity,
                                                  serial_number_ids: i.serial_number_ids || []
                                                }));
                                                setSnConfirmItems(availableKeys);
                                                setSnConfirmOpen(true);
                                                setSnPickerProduct(null);
                                              }}
                                            >
                                              <Search className="h-3 w-3" />
                                              Buscar no Controle de SN
                                            </Button>

                                            <SnImportButton
                                              productId={item.product_id}
                                              productName={item.product_name}
                                              availableSerials={availableSerials}
                                              selectedSerialIds={selectedSerials}
                                              maxQuantity={item.quantity}
                                              onAdd={(pid, sid) => toggleSerial(pid, sid, item.nota_numero)}
                                            />
                                          </div>
                                        </div>
                                        <ScrollArea className="h-40">
                                          <div className="p-1 space-y-0.5">
                                            {availableSerials
                                              .filter(sn => sn.serial_number.toLowerCase().includes(snSearch.toLowerCase()))
                                              .map(sn => {
                                                const isSelected = selectedSerials.includes(sn.id);
                                                return (
                                                  <div
                                                    key={sn.id}
                                                    onClick={() => toggleSerial(item.product_id, sn.id, item.nota_numero)}
                                                    className={cn(
                                                      "flex items-center justify-between gap-2 p-1.5 rounded text-[11px] cursor-pointer transition-colors",
                                                      isSelected
                                                        ? "bg-blue-500/10 text-blue-400"
                                                        : (sn as any).status === "em_kit"
                                                          ? (isDark ? "hover:bg-amber-500/10" : "hover:bg-amber-50")
                                                          : (isDark ? "hover:bg-white/5" : "hover:bg-accent")
                                                    )}
                                                  >
                                                    <div className="flex items-center gap-2 min-w-0">
                                                      <Checkbox checked={isSelected} onCheckedChange={() => {}} className="h-3 w-3" />
                                                      <span className="font-mono truncate">{sn.serial_number}</span>
                                                      <Badge variant="outline" className="text-[8px] h-3 px-1 leading-none shrink-0 opacity-70">
                                                        {sn.origem === "controle_sn" ? "Controle" : "Estoque"}
                                                      </Badge>
                                                    </div>
                                                    {(sn as any).status === "em_kit" && (sn as any).kit && (
                                                      <Badge variant="outline" className="text-[9px] h-4 px-1 border-amber-500/50 text-amber-500 shrink-0" title={`Pertence ao kit ${(sn as any).kit.kit_name} - será desmontado na expedição`}>
                                                        <Boxes className="h-2.5 w-2.5 mr-0.5" /> {(sn as any).kit.kit_name}
                                                      </Badge>
                                                    )}
                                                  </div>
                                                );
                                              })}
                                          </div>
                                        </ScrollArea>
                                    </PopoverContent>
                                  </Popover>
                                  {selectedSerials.length > 0 && (
                                    <div className="mt-1.5 space-y-1">
                                      <p className="text-[10px] font-semibold text-blue-500">SN(s) selecionado(s):</p>
                                      <div className="flex flex-wrap gap-1">
                                        {selectedSerials.map((sid) => {
                                          const sn = availableSerials.find((s) => s.id === sid) || 
                                                    serialNumbers.find((s: any) => s.id === sid) ||
                                                    (item as any).serial_details?.find((s: any) => s.id === sid) ||
                                                    (expedition?.items || [])
                                                      .flatMap((ei: any) => ei.serial_numbers || ei.serial_details || [])
                                                      .find((s: any) => s.id === sid);
                                          
                                          if (!sn) return null;
                                          return (
                                            <Badge
                                              key={sid}
                                              variant="secondary"
                                              className="text-[10px] font-mono gap-1 pr-1 border-blue-500/20 bg-blue-500/5 text-blue-400"
                                            >
                                              {sn.serial_number}
                                              <button
                                                type="button"
                                                onClick={() => toggleSerial(item.product_id, sid, item.nota_numero)}
                                                className="hover:text-destructive transition-colors"
                                              >
                                                <X className="h-2.5 w-2.5" />
                                              </button>
                                            </Badge>
                                          );
                                        })}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              {/* A composição permanece visível, mas não movimenta estoque nesta expedição. */}
                              {item.components && item.components.length > 0 && (
                                <div className={cn(
                                  "mt-2 rounded-lg border border-dashed p-2",
                                  isDark ? "bg-white/[0.01] border-white/10" : "bg-slate-50/50 border-slate-200"
                                )}>
                                  <div className="flex items-center gap-1.5">
                                    <Boxes className="h-3 w-3 text-blue-500" />
                                    <span className="text-[10px] font-bold uppercase text-blue-500">Composição informativa</span>
                                  </div>
                                  <p className="mt-1 text-[10px] text-muted-foreground">
                                    A baixa e o retorno movimentam somente {item.quantity} unidade(s) deste kit.
                                  </p>
                                  <div className="mt-2 space-y-1">
                                    {item.components.map((comp: any) => (
                                      <div key={comp.product_id || comp.local_id} className="flex justify-between gap-3 text-[10px]">
                                        <span>{comp.product_name}</span>
                                        <span className="text-muted-foreground">{comp.quantity} por kit</span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}






                      </div>
                    </ScrollArea>
                  </div>
                )}


                {items.length === 0 && (

                  <div className={cn(
                    "border border-dashed rounded-md py-8 text-center",
                    isDark ? "bg-white/[0.02] border-white/20" : "border-slate-300"
                  )}>
                    <Package className={cn("h-7 w-7 mx-auto mb-1.5 opacity-40", isDark ? "text-white" : "text-slate-400")} />
                    <p className={cn("text-xs font-medium", isDark ? "text-slate-300" : "text-muted-foreground")}>Nenhum produto adicionado ainda</p>
                    <p className={cn("text-[10px] mt-0.5", isDark ? "text-slate-500" : "text-muted-foreground")}>Use a busca acima para incluir itens</p>
                  </div>
                )}

                </div>
                
                {hasOverstock && (
                  <div className="flex items-start gap-2 text-xs text-amber-600 dark:text-amber-500 mt-3">
                    <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                    <span>Atenção: há itens com quantidade acima do estoque disponível.</span>
                  </div>
                )}

                </TabsContent>

                <TabsContent value="financeiro" className="space-y-4 mt-4">
                  <div className={cn(
                    "rounded-xl border p-4 space-y-4",
                    isDark ? "bg-white/[0.03] border-white/10" : "bg-slate-50 border-slate-200"
                  )}>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className={cn(
                          "h-7 w-7 rounded-lg flex items-center justify-center shrink-0",
                          isDark ? "bg-emerald-500/15 text-emerald-300" : "bg-emerald-100 text-emerald-700"
                        )}>
                          <DollarSign className="h-3.5 w-3.5" />
                        </div>
                        <div>
                          <h3 className={cn("text-[11px] font-semibold uppercase tracking-wider leading-none", isDark ? "text-slate-100" : "text-slate-700")}>
                            Recebimentos / Baixas
                          </h3>
                          <p className={cn("text-[10px] mt-0.5", theme.textSecondary)}>
                            Informe os pagamentos recebidos desta nota
                          </p>
                        </div>
                      </div>
                      <Button 
                        type="button"
                        variant="outline" 
                        size="sm" 
                        onClick={addPayment}
                        className={cn(
                          "h-7 text-[10px] gap-1.5",
                          isDark ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300" : "bg-emerald-50 border-emerald-200 text-emerald-700"
                        )}
                      >
                        <Plus className="h-3 w-3" />
                        Adicionar
                      </Button>
                    </div>

                    <ScrollArea className="h-[300px] pr-2">
                      <div className="space-y-3">
                        {payments.length === 0 ? (
                          <div className={cn(
                            "border border-dashed rounded-lg py-12 text-center",
                            isDark ? "bg-white/[0.01] border-white/10" : "bg-white/50 border-slate-200"
                          )}>
                            <DollarSign className="h-8 w-8 mx-auto mb-2 opacity-20" />
                            <p className="text-xs text-muted-foreground">Nenhum recebimento registrado</p>
                          </div>
                        ) : (
                          payments.map((p, i) => (
                            <div key={i} className={cn(
                              "p-3 rounded-xl border space-y-3 relative group transition-all",
                              isDark ? "bg-white/[0.02] border-white/10 hover:border-white/20" : "bg-white border-slate-200 shadow-sm"
                            )}>
                              <Button 
                                type="button"
                                variant="ghost" 
                                size="icon" 
                                className="absolute -top-2 -right-2 h-6 w-6 rounded-full bg-destructive/10 text-destructive border border-destructive/20 opacity-0 group-hover:opacity-100 transition-opacity"
                                onClick={() => removePayment(i)}
                              >
                                <X className="h-3 w-3" />
                              </Button>
                              
                              <div className="grid grid-cols-2 gap-3">
                                <div className="space-y-1">
                                  <label className="text-[10px] uppercase tracking-wider font-semibold opacity-60">Valor (R$)</label>
                                  <Input 
                                    type="number" 
                                    step="0.01"
                                    value={p.valor} 
                                    onChange={e => updatePayment(i, 'valor', parseFloat(e.target.value) || 0)} 
                                    className="h-8 text-xs font-bold"
                                  />
                                </div>
                                <div className="space-y-1">
                                  <label className="text-[10px] uppercase tracking-wider font-semibold opacity-60">Data/Hora</label>
                                  <Input 
                                    type="datetime-local" 
                                    value={p.data_pagamento} 
                                    onChange={e => updatePayment(i, 'data_pagamento', e.target.value)} 
                                    className="h-8 text-xs"
                                  />
                                </div>
                              </div>

                              <div className="grid grid-cols-2 gap-3">
                                <div className="space-y-1">
                                  <label className="text-[10px] uppercase tracking-wider font-semibold opacity-60">Forma de Pagto</label>
                                  <Select 
                                    value={p.forma_pagamento} 
                                    onValueChange={val => updatePayment(i, 'forma_pagamento', val)}
                                  >
                                    <SelectTrigger className="h-8 text-xs">
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      <SelectItem value="pix">Pix</SelectItem>
                                      <SelectItem value="cartao_credito">Cartão de Crédito</SelectItem>
                                      <SelectItem value="cartao_debito">Cartão de Débito</SelectItem>
                                      <SelectItem value="dinheiro">Dinheiro</SelectItem>
                                      <SelectItem value="transferencia">Transferência</SelectItem>
                                      <SelectItem value="boleto">Boleto</SelectItem>
                                      <SelectItem value="outro">Outro</SelectItem>
                                    </SelectContent>
                                  </Select>
                                </div>
                                <div className="space-y-1">
                                  <label className="text-[10px] uppercase tracking-wider font-semibold opacity-60">Descrição / Obs</label>
                                  <Input 
                                    value={p.descricao} 
                                    onChange={e => updatePayment(i, 'descricao', e.target.value)} 
                                    placeholder="Ex: Ref. parcela 01"
                                    className="h-8 text-xs"
                                  />
                                </div>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </ScrollArea>
                    
                    {payments.length > 0 && (
                      <div className={cn(
                        "p-2.5 rounded-lg flex items-center justify-between",
                        isDark ? "bg-emerald-500/10" : "bg-emerald-50"
                      )}>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-500">Total Recebido</span>
                        <span className="text-sm font-bold text-emerald-500">
                          {fmtMoney(payments.reduce((acc, p) => acc + p.valor, 0))}
                        </span>
                      </div>
                    )}
                  </div>
                </TabsContent>
                  </Tabs>
                </div>
              </div>
            </form>
          </div>
        </ScrollArea>
      </div>

        <DialogFooter className="px-4 sm:px-6 py-3 sm:py-4 border-t border-border/50 gap-2 flex-shrink-0">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            type="submit"
            form="expedition-form"
            disabled={saveMutation.isPending || items.length === 0}
            className={cn(theme.accentBg, "text-white hover:opacity-90")}
          >
            {saveMutation.isPending ? "Salvando..." : expedition ? "Atualizar" : "Criar Expedição"}
          </Button>
        </DialogFooter>
      </DialogContent>

      <ExpeditionSnConfirmDialog
        open={snConfirmOpen}
        onOpenChange={setSnConfirmOpen}
        companyIds={sourceCompanyIds}
        items={snConfirmItems}
        description="Há produtos sem SN informado nesta nota de saída. Confirme se algum SN sai junto com o produto — os SNs listados vêm do próprio produto ou da base de Controle de SN."
        confirmLabel="Confirmar e salvar"
        onConfirm={handleSnConfirm}
      />

      <ExpeditionNotasImportDialog
        open={notasImportOpen}
        onOpenChange={setNotasImportOpen}
        companyIds={sourceCompanyIds}
        onImport={handleNotasImport}
      />
    </Dialog>
  );
};

export default ExpeditionFormDialog;
