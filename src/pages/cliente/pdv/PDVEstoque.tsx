import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { ReorderableTabsList } from "@/components/ui/reorderable-tabs-list";
import { useState, useMemo, useEffect, useRef } from "react";
import { extractTrustConfig, getTrustLevelDisplay } from "@/lib/trust-levels";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { IBPTTributosSection } from "@/components/cliente/pdv/IBPTTributosSection";
import { useModuleWriteAccess } from "@/hooks/useModuleWriteAccess";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Plus,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  Pencil,
  Trash2,
  Package,
  Search,
  Layers,
  CheckSquare,
  DollarSign,
  PackageCheck,
  ArrowUpDown,
  Copy,
  Info,
  ChevronDown,
  ChevronUp,
  Upload,
  Download,
  ImagePlus,
  X,
  Filter,
  ChevronLeft,
  ChevronRight,
  Activity,
  Clock,
  User,
  ArrowRightLeft,
  Building2,
  Settings,
  ArrowUpCircle,
  ArrowDownCircle,
  ShoppingCart,
  Briefcase,
  Replace,
  ScanBarcode,
  RotateCcw,
  RefreshCw,
} from "lucide-react";

import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import BarcodeScanner from "@/components/cliente/BarcodeScanner";
import StandaloneSerialsTab from "@/components/cliente/armazem/StandaloneSerialsTab";

import KitManagement from "@/components/cliente/KitManagement";
import MercadoriasEmprestadasTab from "@/components/cliente/MercadoriasEmprestadasTab";
import ProductModelsManager from "@/components/cliente/ProductModelsManager";
import ProductCategoriesManager from "@/components/cliente/ProductCategoriesManager";
import ProductColorsManager from "@/components/cliente/ProductColorsManager";
import StockLocationManager from "@/components/cliente/StockLocationManager";
import SerialEditDialog from "@/components/cliente/SerialEditDialog";
import ProductStockFilters, { StockFilters, initialFilters, getActiveFilterCount } from "@/components/cliente/ProductStockFilters";
import StockReportDialog from "@/components/cliente/StockReportDialog";
import { ProductImportDialog } from "@/components/cliente/ProductImportDialog";
import { generateProductTemplateXLSX } from "@/lib/product-import-template";
import { downloadSerialImportTemplate, parseSerialImportFile } from "@/lib/serial-import-template";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/contexts/LanguageContext";
import * as XLSX from "xlsx";
import { UnitCombobox, isBundleUnit } from "@/components/cliente/UnitCombobox";
import ProductMergeDialog from "@/components/cliente/ProductMergeDialog";
import {
  KitComponentsEditor,
  loadKitComponentsForProduct,
  persistKitComponentsForProduct,
  type KitComponent,
} from "@/components/cliente/KitComponentsEditor";

interface StockMovement {
  id: string;
  product_id: string;
  type: string;
  quantity: number;
  notes: string | null;
  created_at: string;
  created_by: string | null;
  products: { name: string } | null;
}

interface ProductForm {
  id?: string;
  name: string;
  sku: string;
  barcode: string;
  description: string;
  observacoes?: string;

  image_url: string;
  unit: string;
  price: number;
  price_bronze: number;
  price_prata: number;
  price_ouro: number;
  fixed_discount_percentage: number;
  cost: number;
  stock_quantity: number;
  min_stock: number;
  warehouse_id: string;
  is_service: boolean;
  active: boolean;
  category_id: string;
  zona: string;
  corredor: string;
  prateleira: string;
  nivel_prateleira: string;
  bloco_prateleira: string;
  lado: string;
  peso_kg: number;
  largura_cm: number;
  altura_cm: number;
  profundidade_cm: number;
  ncm: string;
  nome_fiscal?: string;
  codigo_fiscal: string;
  cfop: string;
  cest: string;
  origem: number;
  cst_icms: string;
  cst_pis: string;
  cst_cofins: string;
  aliquota_icms: number;
  aliquota_pis: number;
  aliquota_cofins: number;
  aliquota_ipi: number;
  color_id: string;
}

interface BulkEditForm {
  price?: number;
  price_bronze?: number;
  price_prata?: number;
  price_ouro?: number;
  fixed_discount_percentage?: number;
  cost?: number;
  unit?: string;
  stock_quantity?: number;
  min_stock?: number;
  warehouse_id?: string;
  category_id?: string;
  zona?: string;
  corredor?: string;
  prateleira?: string;
  nivel_prateleira?: string;
  bloco_prateleira?: string;
  lado?: string;
  peso_kg?: number;
  largura_cm?: number;
  altura_cm?: number;
  profundidade_cm?: number;
  model_ids?: string[];
  ncm?: string;
  cfop?: string;
  cest?: string;
  origem?: number;
  cst_icms?: string;
  cst_pis?: string;
  cst_cofins?: string;
  aliquota_icms?: number;
  aliquota_pis?: number;
  aliquota_cofins?: number;
  aliquota_ipi?: number;
  active?: boolean;
}

const EMPTY_MOVEMENT_USERS_DATA: Record<string, { name: string; avatar_url: string | null }> = {};

const initialForm: ProductForm = {
  name: "",
  sku: "",
  barcode: "",
  description: "",
  observacoes: "",

  image_url: "",
  unit: "un",
  price: 0,
  price_bronze: 0,
  price_prata: 0,
  price_ouro: 0,
  fixed_discount_percentage: 0,
  cost: 0,
  stock_quantity: 0,
  min_stock: 0,
  warehouse_id: "",
  is_service: false,
  active: true,
  category_id: "",
  zona: "",
  corredor: "",
  prateleira: "",
  nivel_prateleira: "",
  bloco_prateleira: "",
  lado: "",
  peso_kg: 0,
  largura_cm: 0,
  altura_cm: 0,
  profundidade_cm: 0,
  ncm: "",
  nome_fiscal: "",
  codigo_fiscal: "",
  cfop: "",
  cest: "",
  origem: 0,
  cst_icms: "",
  cst_pis: "",
  cst_cofins: "",
  aliquota_icms: 0,
  aliquota_pis: 0,
  aliquota_cofins: 0,
  aliquota_ipi: 0,
  color_id: "",
};

const ORIGEM_OPTIONS = [
  { value: 0, label: "0 - Nacional" },
  { value: 1, label: "1 - Estrangeira - Importação direta" },
  { value: 2, label: "2 - Estrangeira - Adquirida no mercado interno" },
  { value: 3, label: "3 - Nacional - Conteúdo de Importação > 40%" },
  { value: 4, label: "4 - Nacional - Processos básicos" },
  { value: 5, label: "5 - Nacional - Conteúdo de Importação ≤ 40%" },
  { value: 6, label: "6 - Estrangeira - Importação direta, sem similar" },
  { value: 7, label: "7 - Estrangeira - Mercado interno, sem similar" },
  { value: 8, label: "8 - Nacional - Conteúdo de Importação > 70%" },
];

const CST_ICMS_OPTIONS = [
  { value: "00", label: "00 - Tributada integralmente" },
  { value: "10", label: "10 - Tributada com cobrança do ICMS por ST" },
  { value: "20", label: "20 - Com redução da BC" },
  { value: "30", label: "30 - Isenta/não tributada e com cobrança do ICMS por ST" },
  { value: "40", label: "40 - Isenta" },
  { value: "41", label: "41 - Não tributada" },
  { value: "50", label: "50 - Suspensão" },
  { value: "51", label: "51 - Diferimento" },
  { value: "60", label: "60 - ICMS cobrado por ST" },
  { value: "70", label: "70 - Com redução da BC e cobrança do ICMS por ST" },
  { value: "90", label: "90 - Outros" },
  { value: "101", label: "CSOSN 101 - Tributada pelo Simples Nacional com permissão de crédito" },
  { value: "102", label: "CSOSN 102 - Tributada pelo Simples Nacional sem permissão de crédito" },
  { value: "103", label: "CSOSN 103 - Isenção do ICMS no Simples Nacional para faixa de receita bruta" },
  { value: "201", label: "CSOSN 201 - Tributada pelo Simples Nacional com permissão de crédito e cobrança do ICMS por ST" },
  { value: "202", label: "CSOSN 202 - Tributada sem permissão de crédito e com cobrança do ICMS por ST" },
  { value: "203", label: "CSOSN 203 - Isenção do ICMS no Simples Nacional para faixa de receita bruta e cobrança do ICMS por ST" },
  { value: "300", label: "CSOSN 300 - Imune" },
  { value: "400", label: "CSOSN 400 - Não tributada pelo Simples Nacional" },
  { value: "500", label: "CSOSN 500 - ICMS cobrado anteriormente por ST ou por antecipação" },
  { value: "900", label: "CSOSN 900 - Outros" },
];

const CST_PIS_COFINS_OPTIONS = [
  { value: "01", label: "01 - Operação Tributável - Alíquota normal" },
  { value: "02", label: "02 - Operação Tributável - Alíquota diferenciada" },
  { value: "03", label: "03 - Operação Tributável - Alíquota por unidade" },
  { value: "04", label: "04 - Tributação Monofásica - Alíquota Zero" },
  { value: "05", label: "05 - Operação Tributável por ST" },
  { value: "06", label: "06 - Operação Tributável - Alíquota Zero" },
  { value: "07", label: "07 - Operação Isenta" },
  { value: "08", label: "08 - Operação sem Incidência" },
  { value: "09", label: "09 - Operação com Suspensão" },
  { value: "49", label: "49 - Outras Operações de Saída" },
  { value: "99", label: "99 - Outras Operações" },
];

const PDVEstoque = () => {
  const { selectedCompany, memberModules } = useClient();
  const { user, roles } = useAuth();
  const { toast } = useToast();
  const { isDark, theme } = useClientThemeClasses();
  const { t } = useLanguage();
  const queryClient = useQueryClient();

  const hasEstoqueTab = (tabKey: string): boolean => {
    if (memberModules === null) return true;
    const hasEstoqueTabKeys = memberModules.some((m) => m.startsWith("estoque_"));
    if (!hasEstoqueTabKeys) return true;
    return memberModules.includes(tabKey);
  };

  const estoqueTabMap = [
    { id: "produtos", key: "estoque_produtos" },
    { id: "controle_sn", key: "estoque_produtos" },
    { id: "movimentacoes", key: "estoque_movimentacoes" },
    { id: "kits", key: "estoque_kits" },
    { id: "baixo_estoque", key: "estoque_baixo" },
    
    { id: "configuracoes", key: "estoque_configuracoes" },
  ];


  const allowedTabs = estoqueTabMap.filter((t) => hasEstoqueTab(t.key));
  const firstAllowedTab = allowedTabs[0]?.id || "produtos";
  
  const [activeTab, setActiveTab] = useState(() => {
    const savedTab = sessionStorage.getItem("estoque_active_tab");
    return savedTab || firstAllowedTab;
  });

  useEffect(() => {
    sessionStorage.setItem("estoque_active_tab", activeTab);
  }, [activeTab]);
  
  const [movementDialogOpen, setMovementDialogOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState("");
  const [movementType, setMovementType] = useState<string>("entrada");
  const [quantity, setQuantity] = useState(0);
  const [notes, setNotes] = useState("");
  const [editingMovement, setEditingMovement] = useState<StockMovement | null>(null);
  const [deleteMovement, setDeleteMovement] = useState<StockMovement | null>(null);
  
  const [productDialogOpen, setProductDialogOpen] = useState(false);
  const [productForm, setProductForm] = useState<ProductForm>(initialForm);
  const [deleteProduct, setDeleteProduct] = useState<any>(null);
  const [deleteProductDeps, setDeleteProductDeps] = useState<any>(null);
  const [deleteReplacementId, setDeleteReplacementId] = useState<string>("");
  const [mergeState, setMergeState] = useState<{ sourceId: string; targetId: string } | null>(null);
  const [replacementSearch, setReplacementSearch] = usePersistentFilter("PDVEstoque:replacementSearch", "");
  const [checkingProductDeps, setCheckingProductDeps] = useState(false);
  const [newSerialInput, setNewSerialInput] = useState("");
  const [serialSearch, setSerialSearch] = usePersistentFilter("PDVEstoque:serialSearch", "");
  const [productDialogTab, setProductDialogTab] = useState("geral");
  const [uploadingImage, setUploadingImage] = useState(false);
  const [extraImages, setExtraImages] = useState<{ id?: string; image_url: string }[]>([]);
  const [uploadingExtraImage, setUploadingExtraImage] = useState(false);
  const [selectedModelIds, setSelectedModelIds] = useState<string[]>([]);
  const [kitComponents, setKitComponents] = useState<KitComponent[]>([]);
  
  const [transferMode, setTransferMode] = useState<"mover" | "copiar">("copiar");
  const [transferTargetId, setTransferTargetId] = useState<string>("");
  const [transferring, setTransferring] = useState(false);
  const [selectedTransferSerials, setSelectedTransferSerials] = useState<string[]>([]);
  const [transferSnSearch, setTransferSnSearch] = usePersistentFilter("PDVEstoque:transferSnSearch", "");

  const [bulkDeleteDialogOpen, setBulkDeleteDialogOpen] = useState(false);
  const [deletingBulk, setDeletingBulk] = useState(false);

  const companyId = selectedCompany?.id;
  const matrizId = (selectedCompany as any)?.matriz_id as string | null;
  const { data: warehouseCompanyOptions = [] } = useQuery({
    queryKey: ["pdv-warehouse-companies", companyId, matrizId],
    queryFn: async () => {
      if (!companyId) return [] as { id: string; name: string }[];

      const { data: currentCompany } = await supabase
        .from("companies")
        .select("id, matriz_id, razao_social, nome_fantasia")
        .eq("id", companyId)
        .maybeSingle();

      // Prefer DB matriz_id, then context-provided matrizId (set by
      // BranchCompanyProvider), then fall back to companyId itself.
      const rootId =
        (currentCompany as any)?.matriz_id || matrizId || companyId;
      const list: { id: string; name: string }[] = [];

      if (rootId === companyId) {
        list.push({
          id: companyId,
          name:
            currentCompany?.nome_fantasia ||
            currentCompany?.razao_social ||
            "Matriz",
        });
      } else {
        const { data: rootCompany } = await supabase
          .from("companies")
          .select("id, razao_social, nome_fantasia")
          .eq("id", rootId)
          .maybeSingle();
        // Always include rootId even if the branch user cannot read the matriz row —
        // RLS on warehouses still allows viewing matriz warehouses from a branch.
        list.push({
          id: rootId,
          name: rootCompany
            ? rootCompany.nome_fantasia || rootCompany.razao_social
            : "Matriz",
        });
      }

      const { data: branches } = await supabase.rpc("get_company_branches", { p_company_id: rootId });

      (branches || []).forEach((branch: any) => {
        list.push({ id: branch.id, name: branch.nome_fantasia || branch.razao_social });
      });

      // Fallback: ensure the currently selected branch is always in the list
      if (!list.some((c) => c.id === companyId)) {
        list.push({
          id: companyId,
          name: currentCompany?.nome_fantasia || currentCompany?.razao_social || "Filial",
        });
      }

      const seen = new Set<string>();
      return list.filter((company) => {
        if (seen.has(company.id)) return false;
        seen.add(company.id);
        return true;
      });
    },
    enabled: !!companyId,
  });
  const warehouseCompanyIds = useMemo(() => warehouseCompanyOptions.map((company) => company.id), [warehouseCompanyOptions]);
  const [conflictPage, setConflictPage] = useState(0);
  const CONFLICT_ITEMS_PER_PAGE = 5;

  const { data: transferTargets = [] } = useQuery({
    queryKey: ["transfer-targets", companyId, matrizId],
    queryFn: async () => {
      if (!companyId) return [];
      const targets: { id: string; label: string }[] = [];
      if (matrizId) {
        const { data: parent } = await supabase
          .from("companies")
          .select("id, razao_social, nome_fantasia")
          .eq("id", matrizId)
          .single();
        if (parent) targets.push({ id: parent.id, label: parent.nome_fantasia || parent.razao_social + " (Matriz)" });
      }
      const parentId = matrizId || companyId;
      const { data: branches } = await supabase.rpc("get_company_branches", { p_company_id: parentId });
      (branches || []).forEach((b: any) => {
        if (b.id !== companyId) {
          targets.push({ id: b.id, label: b.nome_fantasia || b.razao_social });
        }
      });
      return targets;
    },
    enabled: !!companyId,
  });

  const handleTransferProduct = async () => {
    if (!productForm.id || !transferTargetId || !companyId) return;
    setTransferring(true);
    try {
      if (transferMode === "mover") {
        if (selectedTransferSerials.length > 0) {
          const { data: original } = await supabase
            .from("products")
            .select("*")
            .eq("id", productForm.id)
            .single();
          
          if (!original) throw new Error("Produto original não encontrado");

          let targetProductId: string;
          const { data: existingTarget } = await supabase
            .from("products")
            .select("id")
            .eq("company_id", transferTargetId)
            .eq(original.sku ? "sku" : "name", original.sku || original.name)
            .maybeSingle();

          if (existingTarget) {
            targetProductId = existingTarget.id;
          } else {
            const { id: _, created_at, updated_at, ...rest } = original;
            const { data: newProduct, error: createError } = await supabase
              .from("products")
              .insert({ ...rest, company_id: transferTargetId, stock_quantity: 0 })
              .select("id")
              .single();
            
            if (createError) throw createError;
            targetProductId = newProduct.id;

            const { data: imgs } = await supabase
              .from("product_images")
              .select("image_url, sort_order")
              .eq("product_id", productForm.id);
            
            if (imgs && imgs.length > 0) {
              await supabase.from("product_images").insert(
                imgs.map((img: any) => ({ 
                  product_id: targetProductId, 
                  image_url: img.image_url, 
                  sort_order: img.sort_order, 
                  company_id: transferTargetId 
                }))
              );
            }
          }

          const { error: snError } = await supabase
            .from("product_serial_numbers")
            .update({ 
              company_id: transferTargetId, 
              product_id: targetProductId,
              updated_at: new Date().toISOString()
            })
            .in("id", selectedTransferSerials);
          
          if (snError) throw snError;

          const newOriginStock = (original.stock_quantity || 0) - selectedTransferSerials.length;
          await supabase.from("products").update({ stock_quantity: newOriginStock }).eq("id", productForm.id);

          const { data: targetProdData } = await supabase.from("products").select("stock_quantity").eq("id", targetProductId).single();
          const newTargetStock = (targetProdData?.stock_quantity || 0) + selectedTransferSerials.length;
          await supabase.from("products").update({ stock_quantity: newTargetStock }).eq("id", targetProductId);

          await supabase.from("stock_movements").insert([
            {
              company_id: companyId,
              product_id: productForm.id,
              type: "mover",
              quantity: -selectedTransferSerials.length,
              notes: `Transferência parcial de SNs para filial. SNs: ${selectedTransferSerials.length} unidades.`,
              created_by: user?.id
            },
            {
              company_id: transferTargetId,
              product_id: targetProductId,
              type: "mover",
              quantity: selectedTransferSerials.length,
              notes: `Recebido por transferência parcial de SNs da matriz/filial.`,
              created_by: user?.id
            }
          ]);

          toast({ title: `${selectedTransferSerials.length} SNs transferidos com sucesso!` });
        } else {
          const { error } = await supabase
            .from("products")
            .update({ company_id: transferTargetId, updated_at: new Date().toISOString() })
            .eq("id", productForm.id);
          if (error) throw error;
          
          await supabase
            .from("product_serial_numbers")
            .update({ company_id: transferTargetId, updated_at: new Date().toISOString() })
            .eq("product_id", productForm.id)
            .eq("company_id", companyId);
          
          await supabase
            .from("stock_movements")
            .update({ company_id: transferTargetId })
            .eq("product_id", productForm.id)
            .eq("company_id", companyId);
            
          await supabase.from("stock_movements").insert({
            company_id: transferTargetId,
            product_id: productForm.id,
            type: "mover",
            quantity: productForm.stock_quantity || 0,
            notes: `Produto movido integralmente para esta unidade.`,
            created_by: user?.id
          });
          
          toast({ title: "Produto movido com sucesso!" });
        }
      } else {
        const { data: original } = await supabase
          .from("products")
          .select("*")
          .eq("id", productForm.id)
          .single();
        if (!original) throw new Error("Produto não encontrado");
        const { id, created_at, updated_at, ...rest } = original;
        const { data: newProduct, error } = await supabase
          .from("products")
          .insert({ ...rest, company_id: transferTargetId, stock_quantity: 0 })
          .select("id")
          .single();
        if (error) throw error;
        const { data: imgs } = await supabase
          .from("product_images")
          .select("image_url, sort_order")
          .eq("product_id", productForm.id);
        if (imgs && imgs.length > 0 && newProduct) {
          await supabase.from("product_images").insert(
            imgs.map((img: any) => ({ product_id: newProduct.id, image_url: img.image_url, sort_order: img.sort_order, company_id: transferTargetId }))
          );
        }
        if (newProduct) {
          await supabase.from("stock_movements").insert({
            company_id: transferTargetId,
            product_id: newProduct.id,
            type: "copiar",
            quantity: 0,
            notes: `Produto copiado da matriz/filial.`,
            created_by: user?.id
          });
        }
        toast({ title: "Produto copiado com sucesso!" });
      }
      setProductDialogOpen(false);
      setProductForm(initialForm);
      setTransferTargetId("");
      setSelectedTransferSerials([]);
      setTransferSnSearch("");
      queryClient.invalidateQueries({ queryKey: ["products"] });
      queryClient.invalidateQueries({ queryKey: ["warehouse"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-products-stock"] });
    } catch (err: any) {
      toast({ title: "Erro na transferência", description: err.message, variant: "destructive" });
    } finally {
      setTransferring(false);
    }
  };

  const [bulkEditOpen, setBulkEditOpen] = useState(false);
  const [bulkEditTab, setBulkEditTab] = useState("geral");
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [bulkForm, setBulkForm] = useState<BulkEditForm>({});
  const [bulkFieldsEnabled, setBulkFieldsEnabled] = useState<Record<string, boolean>>({});
  
  const [searchTerm, setSearchTerm] = usePersistentFilter("PDVEstoque:searchTerm", "");
  const [expandedProductId, setExpandedProductId] = useState<string | null>(null);
  const [importDialogOpen, setImportDialogOpen] = useState(false);
  const [stockFilters, setStockFilters] = usePersistentFilter<StockFilters>("PDVEstoque:stockFilters", initialFilters);
  const [sortField, setSortField] = usePersistentFilter<"name" | "stock_quantity" | "price" | "cost" | "sku">("PDVEstoque:sortField", "name");
  const [sortDirection, setSortDirection] = usePersistentFilter<"asc" | "desc">("PDVEstoque:sortDirection", "asc");

  const handleSortToggle = (field: typeof sortField) => {
    if (sortField === field) {
      setSortDirection((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDirection(field === "name" || field === "sku" ? "asc" : "desc");
    }
  };

  const handleDownloadTemplate = () => {
    const blob = generateProductTemplateXLSX();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "template_produtos.xlsx";
    a.click();
    URL.revokeObjectURL(url);
  };

  const { canWrite } = useModuleWriteAccess();
  const canManageStock = canWrite("armazem_estoque") || canWrite("pdv") || canWrite("gestao_armazem");

  const {
    data: products,
    isLoading: productsLoading,
    isFetching: productsFetching,
    refetch: refetchProducts,
  } = useQuery({
    queryKey: ["pdv-products-stock", selectedCompany?.id],
    queryFn: async () => {
      if (!selectedCompany?.id) return [];
      let allProducts: any[] = [];
      let from = 0;
      const pageSize = 1000;
      while (true) {
        const { data, error } = await supabase
          .from("products")
          .select("*")
          .eq("company_id", selectedCompany.id)
          .eq("is_service", false)
          .order("name")
          .range(from, from + pageSize - 1);
        if (error) throw error;
        if (!data || data.length === 0) break;
        allProducts = allProducts.concat(data);
        if (data.length < pageSize) break;
        from += pageSize;
      }
      return allProducts;
    },
    enabled: !!selectedCompany?.id,
    refetchOnMount: "always",
    staleTime: 30000,
  });

  const { data: movements, isLoading: movementsLoading, isFetching: movementsFetching, refetch: refetchMovements } = useQuery({
    queryKey: ["stock-movements", selectedCompany?.id],
    queryFn: async () => {
      if (!selectedCompany?.id) return [];
      let allMovs: StockMovement[] = [];
      let from = 0;
      const pageSize = 1000;
      while (true) {
        const { data, error } = await supabase
          .from("stock_movements")
          .select(`*, products (name)`)
          .eq("company_id", selectedCompany.id)
          .order("created_at", { ascending: false })
          .range(from, from + pageSize - 1);
        if (error) throw error;
        if (!data || data.length === 0) break;
        allMovs = allMovs.concat(data as StockMovement[]);
        if (data.length < pageSize) break;
        from += pageSize;
      }
      return allMovs;
    },
    enabled: !!selectedCompany?.id,
  });

  const stableMovements = useMemo(() => movements || [], [movements]);

  const [movFilterType, setMovFilterType] = useState("all");
  const [movFilterProduct, setMovFilterProduct] = useState("");
  const [movFilterUser, setMovFilterUser] = useState("all");
  const [movPage, setMovPage] = useState(1);
  const movPerPage = 20;

  const filteredMovements = useMemo(() => {
    if (!movements) return [];
    return movements.filter((mov) => {
      const isSnEvent = String((mov as any).notes || "").startsWith("[Controle de SN]");
      if (movFilterType === "controle_sn") {
        if (!isSnEvent) return false;
      } else if (movFilterType !== "all" && mov.type !== movFilterType) return false;
      if (movFilterProduct) {
        const productName = mov.products?.name?.toLowerCase() || "";
        if (!productName.includes(movFilterProduct.toLowerCase())) return false;
      }
      if (movFilterUser !== "all" && mov.created_by !== movFilterUser) return false;
      return true;
    });
  }, [movements, movFilterType, movFilterProduct, movFilterUser]);



  const movTotalPages = Math.max(1, Math.ceil(filteredMovements.length / movPerPage));
  const paginatedMovements = useMemo(() => {
    const start = (movPage - 1) * movPerPage;
    return filteredMovements.slice(start, start + movPerPage);
  }, [filteredMovements, movPage]);

  useEffect(() => { setMovPage(1); }, [movFilterType, movFilterProduct, movFilterUser]);

  const movementUserIds = useMemo(() => {
    if (!movements) return [];
    return [...new Set(movements.map(m => m.created_by).filter(Boolean))] as string[];
  }, [movements]);

  const { data: movementUsersData } = useQuery({
    queryKey: ["movement-users", selectedCompany?.id, movementUserIds, user?.id],
    queryFn: async () => {
      if (movementUserIds.length === 0 || !selectedCompany?.id) return {};

      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token;
      if (!accessToken) {
        throw new Error("Sessão expirada. Faça login novamente.");
      }

      const { data, error } = await supabase.functions.invoke("activity-user-profiles", {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
        body: {
          company_id: selectedCompany.id,
          user_ids: movementUserIds,
        },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      const map: Record<string, { name: string; avatar_url: string | null }> = {};

      (Array.isArray(data?.profiles) ? data.profiles : []).forEach((profile: any) => {
        if (!profile?.id) return;
        map[profile.id] = {
          name: profile.full_name?.trim() || "Desconhecido",
          avatar_url: profile.avatar_url || null,
        };
      });

      movementUserIds.forEach((userId) => {
        if (!map[userId]) {
          map[userId] = { name: "Desconhecido", avatar_url: null };
        }
      });

      return map;
    },
    enabled: movementUserIds.length > 0 && !!selectedCompany?.id && !!user?.id,
  });

  const safeMovementUsersData = movementUsersData ?? EMPTY_MOVEMENT_USERS_DATA;

  const movementUsersMap = useMemo(() => {
    const map: Record<string, string> = {};
    Object.entries(safeMovementUsersData).forEach(([id, info]) => { map[id] = info.name; });
    return map;
  }, [safeMovementUsersData]);

  const { data: assembledKitInstances } = useQuery({
    queryKey: ["assembled-kit-usage", selectedCompany?.id],
    queryFn: async () => {
      if (!selectedCompany?.id) return [];
      const { data, error } = await supabase
        .from("kit_instances")
        .select("kit_id, product_kits(product_kit_items(product_id, quantity))")
        .eq("company_id", selectedCompany.id)
        .eq("status", "montado");
      if (error) throw error;
      return data;
    },
    enabled: !!selectedCompany?.id,
    refetchOnMount: "always",
    staleTime: 30000,
  });

  const { data: kitTemplatesWithItems } = useQuery({
    queryKey: ["kit-templates-with-items", selectedCompany?.id],
    queryFn: async () => {
      if (!selectedCompany?.id) return [];
      const { data, error } = await supabase
        .from("product_kits")
        .select("id, sku, name, product_kit_items(product_id, quantity)")
        .eq("company_id", selectedCompany.id);
      if (error) throw error;
      return data;
    },
    enabled: !!selectedCompany?.id,
  });

  const { data: availableModels } = useQuery({
    queryKey: ["product-models", selectedCompany?.id],
    queryFn: async () => {
      if (!selectedCompany?.id) return [];
      const { data, error } = await supabase
        .from("product_models" as any)
        .select("*")
        .eq("company_id", selectedCompany.id)
        .order("name");
      if (error) throw error;
      return data as any[];
    },
    enabled: !!selectedCompany?.id,
  });

  const { data: productCompat } = useQuery({
    queryKey: ["product-compat-edit", productForm.id],
    queryFn: async () => {
      if (!productForm.id) return [];
      const { data, error } = await supabase
        .from("product_model_compatibility" as any)
        .select("model_id")
        .eq("product_id", productForm.id);
      if (error) throw error;
      return (data || []).map((r: any) => r.model_id as string);
    },
    enabled: !!productForm.id && productDialogOpen,
  });

  const { data: productSerials, refetch: refetchSerials } = useQuery({
    queryKey: ["product-serials-edit", productForm.id],
    queryFn: async () => {
      if (!productForm.id || !selectedCompany?.id) return [];
      const { data, error } = await supabase
        .from("product_serial_numbers")
        .select("*")
        .eq("product_id", productForm.id)
        .eq("company_id", selectedCompany.id)
        .not("status", "in", "(vendido,desativado)")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!productForm.id && !!selectedCompany?.id && productDialogOpen,
  });

  const hasSerials = (productSerials?.length ?? 0) > 0;
  const filteredProductSerials = useMemo(() => {
    const serials = productSerials || [];
    const term = serialSearch.trim().toLowerCase();
    if (!term) return serials;
    return serials.filter((sn) => sn.serial_number?.toLowerCase().includes(term));
  }, [productSerials, serialSearch]);

  const { data: warehouses } = useQuery({
    queryKey: ["pdv-product-warehouses", warehouseCompanyIds.join(",")],
    queryFn: async () => {
      if (warehouseCompanyIds.length === 0) return [];

      const { data, error } = await supabase
        .from("warehouses")
        .select("id, nome, company_id")
        .in("company_id", warehouseCompanyIds)
        .eq("ativo", true)
        .order("nome");
      if (error) throw error;

      const nameMap = new Map(warehouseCompanyOptions.map((company) => [company.id, company.name]));
      const seen = new Set<string>();
      return ((data as any[]) ?? []).filter((warehouse) => {
        if (seen.has(warehouse.id)) return false;
        seen.add(warehouse.id);
        return true;
      }).map((warehouse) => ({
        ...warehouse,
        nome: `${warehouse.nome} — ${nameMap.get(warehouse.company_id) ?? ""}`.trim(),
      }));
    },
    enabled: warehouseCompanyIds.length > 0,
  });

  const { data: productCategories } = useQuery({
    queryKey: ["product-categories", selectedCompany?.id],
    queryFn: async () => {
      const { data, error } = await (supabase
        .from("product_categories" as any)
        .select("*")
        .eq("company_id", selectedCompany!.id)
        .order("name") as any);
      if (error) throw error;
      return data as any[];
    },
    enabled: !!selectedCompany?.id,
  });

  const { data: productColors } = useQuery({
    queryKey: ["product-colors", selectedCompany?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("product_colors")
        .select("*")
        .eq("company_id", selectedCompany!.id)
        .order("name");
      if (error) throw error;
      return data as any[];
    },
    enabled: !!selectedCompany?.id,
  });

  const { data: locationOptions } = useQuery({
    queryKey: ["stock-location-options", selectedCompany?.id],
    queryFn: async () => {
      if (!selectedCompany?.id) return [];
      const { data, error } = await supabase
        .from("stock_location_options" as any)
        .select("*")
        .eq("company_id", selectedCompany.id)
        .order("valor");
      if (error) throw error;
      return data as any[];
    },
    enabled: !!selectedCompany?.id,
  });

  const getLocationOpts = (tipo: string) =>
    (locationOptions || []).filter((o: any) => o.tipo === tipo).sort((a: any, b: any) => a.valor.localeCompare(b.valor, undefined, { numeric: true, sensitivity: "base" }));

  const { data: allModelCompat } = useQuery({
    queryKey: ["all-model-compat", selectedCompany?.id],
    queryFn: async () => {
      if (!selectedCompany?.id) return [];
      const { data, error } = await supabase
        .from("product_model_compatibility" as any)
        .select("product_id, model_id");
      if (error) throw error;
      const productIds = new Set((products || []).map((p: any) => p.id));
      return (data as any[]).filter((r: any) => productIds.has(r.product_id));
    },
    enabled: !!selectedCompany?.id && !!products,
  });

  const modelProductMap = useMemo(() => {
    const map: Record<string, Set<string>> = {};
    (allModelCompat || []).forEach((r: any) => {
      if (!map[r.model_id]) map[r.model_id] = new Set();
      map[r.model_id].add(r.product_id);
    });
    return map;
  }, [allModelCompat]);

  const productsInKits = useMemo(() => {
    const map: Record<string, number> = {};
    
    // 1. Process assembled kit instances (explicitly assembled)
    if (assembledKitInstances) {
      for (const inst of assembledKitInstances) {
        const items = (inst as any).product_kits?.product_kit_items;
        if (Array.isArray(items)) {
          for (const item of items) {
            map[item.product_id] = (map[item.product_id] || 0) + Number(item.quantity);
          }
        }
      }
    }

    // 2. Process products with unit='kit', 'KT', 'conjunto', or 'CJ' that have stock_quantity > 0
    // These are kits/sets represented as a single product entry with a balance.
    const kitProducts = products?.filter(p => isBundleUnit(p.unit) && Number(p.stock_quantity) > 0);
    
    if (kitProducts && kitProducts.length > 0 && kitTemplatesWithItems) {
      for (const kp of kitProducts) {
        // Find the kit template that matches this kit product by SKU
        const template = kitTemplatesWithItems.find(t => t.sku === kp.sku);
        if (template && Array.isArray(template.product_kit_items)) {
          const kitQty = Number(kp.stock_quantity);
          for (const item of template.product_kit_items) {
            map[item.product_id] = (map[item.product_id] || 0) + (Number(item.quantity) * kitQty);
          }
        }
      }
    }

    return map;
  }, [assembledKitInstances, products, kitTemplatesWithItems]);

  const { data: allSerials } = useQuery({
    queryKey: ["all-product-serials", selectedCompany?.id],
    queryFn: async () => {
      if (!selectedCompany?.id) return [];
      const { data, error } = await supabase
        .from("product_serial_numbers")
        .select("product_id, serial_number, status")
        .eq("company_id", selectedCompany.id);
      if (error) throw error;
      return data;
    },
    enabled: !!selectedCompany?.id,
    refetchOnMount: "always",
    staleTime: 30000,
  });

  const productsWithSerials = useMemo(() => {
    const set = new Set<string>();
    if (!allSerials) return set;
    for (const s of allSerials as any[]) {
      set.add(s.product_id);
    }
    return set;
  }, [allSerials]);

  const serialAvailableCountByProduct = useMemo(() => {
    const map: Record<string, number> = {};
    if (!allSerials) return map;
    for (const s of allSerials as any[]) {
      if (s.status === "disponivel" || s.status === "em_kit") {
        map[s.product_id] = (map[s.product_id] || 0) + 1;
      }
    }
    return map;
  }, [allSerials]);

  useEffect(() => {
    if (productForm.id) {
      const hasSerials = productsWithSerials.has(productForm.id);
      const availableCount = hasSerials 
        ? (serialAvailableCountByProduct[productForm.id] || 0)
        : Number(products?.find(p => p.id === productForm.id)?.stock_quantity || 0);
      const inKitsForProduct = productsInKits[productForm.id] || 0;
      
      const newTotal = availableCount + inKitsForProduct;
      if (productForm.stock_quantity !== newTotal) {
        setProductForm((prev) => ({ ...prev, stock_quantity: newTotal }));
      }
    }
  }, [allSerials, productsWithSerials, serialAvailableCountByProduct, productForm.id, productsInKits, products]);

  const serialMatchProductIds = useMemo(() => {
    if (!searchTerm || !allSerials) return new Set<string>();
    const term = searchTerm.toLowerCase();
    const ids = new Set<string>();
    for (const s of allSerials) {
      if (s.serial_number?.toLowerCase().includes(term)) {
        ids.add(s.product_id);
      }
    }
    return ids;
  }, [searchTerm, allSerials]);

  const matchedSerialsByProduct = useMemo(() => {
    if (!searchTerm || !allSerials) return {};
    const term = searchTerm.toLowerCase();
    const map: Record<string, string[]> = {};
    for (const s of allSerials) {
      if (s.serial_number?.toLowerCase().includes(term)) {
        if (!map[s.product_id]) map[s.product_id] = [];
        if (map[s.product_id].length < 5) {
          map[s.product_id].push(s.serial_number);
        }
      }
    }
    return map;
  }, [searchTerm, allSerials]);

  const serialDamagedCountByProduct = useMemo(() => {
    const map: Record<string, number> = {};
    if (!allSerials) return map;
    for (const s of allSerials as any[]) {
      if (s.status === "avariado") {
        map[s.product_id] = (map[s.product_id] || 0) + 1;
      }
    }
    return map;
  }, [allSerials]);

  const productModelIds = useMemo(() => {
    const map: Record<string, Set<string>> = {};
    (allModelCompat || []).forEach((r: any) => {
      if (!map[r.product_id]) map[r.product_id] = new Set();
      map[r.product_id].add(r.model_id);
    });
    return map;
  }, [allModelCompat]);

  const filteredProducts = useMemo(() => {
    let result = products?.filter((p) => {
      const term = searchTerm.toLowerCase();
      if (!term) return true;
      if (p.name.toLowerCase().includes(term)) return true;
      if (p.sku?.toLowerCase().includes(term)) return true;
      if (p.barcode?.includes(searchTerm)) return true;
      if (p.unit?.toLowerCase().includes(term)) return true;
      if (serialMatchProductIds.has(p.id)) return true;
      const pModelIds = productModelIds[p.id];
      if (pModelIds && availableModels) {
        for (const m of availableModels) {
          if (pModelIds.has(m.id)) {
            if (m.name?.toLowerCase().includes(term) || m.category?.toLowerCase().includes(term)) return true;
          }
        }
      }
      return false;
    });

    if (!result) return result;

    const f = stockFilters;

    if (f.activeStatus === "active") result = result.filter((p) => p.active);
    if (f.activeStatus === "inactive") result = result.filter((p) => !p.active);

    if (f.stockStatus === "out") result = result.filter((p) => {
      const hasSerials = productsWithSerials.has(p.id);
      const total = hasSerials ? (serialAvailableCountByProduct[p.id] || 0) : (Number(p.stock_quantity) + (productsInKits[p.id] || 0));
      return total <= 0;
    });
    if (f.stockStatus === "low") result = result.filter((p) => {
      const hasSerials = productsWithSerials.has(p.id);
      const total = hasSerials ? (serialAvailableCountByProduct[p.id] || 0) : (Number(p.stock_quantity) + (productsInKits[p.id] || 0));
      return total > 0 && total <= Number(p.min_stock);
    });
    if (f.stockStatus === "available") result = result.filter((p) => {
      const hasSerials = productsWithSerials.has(p.id);
      const total = hasSerials ? (serialAvailableCountByProduct[p.id] || 0) : (Number(p.stock_quantity) + (productsInKits[p.id] || 0));
      return total > 0;
    });

    if (f.zona) result = result.filter((p) => p.zona === f.zona);
    if (f.corredor) result = result.filter((p) => p.corredor === f.corredor);
    if (f.prateleira) result = result.filter((p) => p.prateleira === f.prateleira);
    if (f.nivel_prateleira) result = result.filter((p) => p.nivel_prateleira === f.nivel_prateleira);
    if (f.bloco_prateleira) result = result.filter((p) => p.bloco_prateleira === f.bloco_prateleira);

    if (f.categoryId) result = result.filter((p) => p.category_id === f.categoryId);

    if (f.modelId) {
      const compatibleIds = modelProductMap[f.modelId];
      if (compatibleIds) {
        result = result.filter((p) => compatibleIds.has(p.id));
      } else {
        result = [];
      }
    }

   return result;
  }, [products, searchTerm, serialMatchProductIds, stockFilters, productsInKits, modelProductMap, productModelIds, availableModels]);

  const sortedProducts = useMemo(() => {
    if (!filteredProducts) return filteredProducts;
    const sorted = [...filteredProducts];
    sorted.sort((a, b) => {
      let cmp = 0;
      switch (sortField) {
        case "name":
          cmp = (a.name || "").localeCompare(b.name || "", "pt-BR", { sensitivity: "base" });
          break;
        case "sku":
          cmp = (a.sku || "").localeCompare(b.sku || "", "pt-BR", { sensitivity: "base" });
          break;
        case "stock_quantity":
          const aHasSerials = productsWithSerials.has(a.id);
          const bHasSerials = productsWithSerials.has(b.id);
          const aTotal = (aHasSerials ? (serialAvailableCountByProduct[a.id] || 0) : Number(a.stock_quantity)) + (productsInKits[a.id] || 0);
          const bTotal = (bHasSerials ? (serialAvailableCountByProduct[b.id] || 0) : Number(b.stock_quantity)) + (productsInKits[b.id] || 0);
          cmp = aTotal - bTotal;
          break;
        case "price":
          cmp = Number(a.price || 0) - Number(b.price || 0);
          break;
        case "cost":
          cmp = Number(a.cost || 0) - Number(b.cost || 0);
          break;
      }
      return sortDirection === "asc" ? cmp : -cmp;
    });
    return sorted;
  }, [filteredProducts, sortField, sortDirection, productsInKits]);

  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 25;
  const totalPages = Math.max(1, Math.ceil((sortedProducts?.length || 0) / ITEMS_PER_PAGE));
  const paginatedProducts = useMemo(() => {
    if (!sortedProducts) return [];
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return sortedProducts.slice(start, start + ITEMS_PER_PAGE);
  }, [sortedProducts, currentPage]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, stockFilters, sortField, sortDirection]);

  const totalStockValue = useMemo(() => (filteredProducts || products || []).reduce((acc, p) => {
    const hasSerials = productsWithSerials.has(p.id);
    const snAvailableCount = serialAvailableCountByProduct[p.id] || 0;
    const totalQty = (hasSerials ? snAvailableCount : Number(p.stock_quantity)) + (productsInKits[p.id] || 0);
    return acc + (totalQty * Number(p.cost || 0));
  }, 0) || 0, [filteredProducts, products, productsInKits, productsWithSerials, serialAvailableCountByProduct]);

  const totalSaleValue = useMemo(() => (filteredProducts || products || []).reduce((acc, p) => {
    const hasSerials = productsWithSerials.has(p.id);
    const snAvailableCount = serialAvailableCountByProduct[p.id] || 0;
    const totalQty = (hasSerials ? snAvailableCount : Number(p.stock_quantity)) + (productsInKits[p.id] || 0);
    return acc + (totalQty * Number(p.price || 0));
  }, 0) || 0, [filteredProducts, products, productsInKits, productsWithSerials, serialAvailableCountByProduct]);

  const totalAvailableUnits = useMemo(() => (filteredProducts || products || []).reduce((acc, p) => {
    if (p.is_service) return acc;
    return acc + Number(p.stock_quantity || 0);
  }, 0) || 0, [filteredProducts, products]);

  const totalInKitsUnits = useMemo(() => (filteredProducts || products || []).reduce((acc, p) => acc + (productsInKits[p.id] || 0), 0) || 0, [filteredProducts, products, productsInKits]);

  const activeProducts = useMemo(() => (filteredProducts || products || []).filter(p => p.active)?.length || 0, [filteredProducts, products]);
  const totalProducts = (filteredProducts || products || [])?.length || 0;

  const totalProductsInKits = useMemo(() => {
    if (!filteredProducts) return 0;
    return filteredProducts.reduce((acc, p) => acc + (productsInKits[p.id] || 0), 0);
  }, [filteredProducts, productsInKits]);

  const totalProductsInUnits = useMemo(() => {
    if (!filteredProducts) return 0;
    return filteredProducts.reduce((acc, p) => {
      const hasSerials = productsWithSerials.has(p.id);
      const snAvailableCount = serialAvailableCountByProduct[p.id] || 0;
      const looseQty = hasSerials ? snAvailableCount : Number(p.stock_quantity || 0);
      return acc + looseQty;
    }, 0);
  }, [filteredProducts, productsWithSerials, serialAvailableCountByProduct]);


  const lowStockProducts = useMemo(() => {
    if (!products) return [];
    return products.filter((p) => {
      if (p.is_service) return false;
      const min = Number(p.min_stock || 0);
      if (min <= 0) return false;
      const hasSerials = productsWithSerials.has(p.id);
      const total = hasSerials ? (serialAvailableCountByProduct[p.id] || 0) : (Number(p.stock_quantity || 0) + (productsInKits[p.id] || 0));
      return total <= min;
    });
  }, [products, productsInKits, productsWithSerials, serialAvailableCountByProduct]);
  const lowStockCount = lowStockProducts?.length || 0;
  const recentMovements = movements?.length || 0;

  const totalKitsMontados = assembledKitInstances?.length || 0;
  const kitStockValue = useMemo(() => {
    if (!assembledKitInstances || !products) return 0;
    let total = 0;
    for (const inst of assembledKitInstances) {
      const items = (inst as any).product_kits?.product_kit_items;
      if (Array.isArray(items)) {
        for (const item of items) {
          const prod = products.find(p => p.id === item.product_id);
          if (prod) total += Number(item.quantity) * Number(prod.cost || 0);
        }
      }
    }
    return total;
  }, [assembledKitInstances, products]);
  const kitSaleValue = useMemo(() => {
    if (!assembledKitInstances || !products) return 0;
    let total = 0;
    for (const inst of assembledKitInstances) {
      const items = (inst as any).product_kits?.product_kit_items;
      if (Array.isArray(items)) {
        for (const item of items) {
          const prod = products.find(p => p.id === item.product_id);
          if (prod) total += Number(item.quantity) * Number(prod.price || 0);
        }
      }
    }
    return total;
  }, [assembledKitInstances, products]);

  const addMovementMutation = useMutation({
    mutationFn: async () => {
      if (!selectedCompany?.id || !selectedProduct) {
        throw new Error("Selecione um produto");
      }
      const finalQuantity =
        movementType === "saida" || movementType === "mover" || (movementType === "ajuste" && quantity < 0)
          ? -Math.abs(quantity)
          : movementType === "copiar" ? 0 : Math.abs(quantity);

      const { error } = await supabase.from("stock_movements").insert({
        company_id: selectedCompany.id,
        product_id: selectedProduct,
        type: movementType,
        quantity: finalQuantity,
        notes: notes || null,
        created_by: user?.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast({ title: "Movimentação registrada com sucesso!" });
      resetMovementForm();
      queryClient.invalidateQueries({ queryKey: ["stock-movements", selectedCompany?.id] });
      queryClient.invalidateQueries({ queryKey: ["pdv-products-stock", selectedCompany?.id] });
      queryClient.invalidateQueries({ queryKey: ["pdv-products", selectedCompany?.id] });
      queryClient.invalidateQueries({ queryKey: ["all-product-serials", selectedCompany?.id] });
      queryClient.invalidateQueries({ queryKey: ["assembled-kit-usage", selectedCompany?.id] });
    },
    onError: (error) => {
      toast({ title: "Erro ao registrar movimentação", description: error.message, variant: "destructive" });
    },
  });

  const updateMovementMutation = useMutation({
    mutationFn: async () => {
      if (!editingMovement) throw new Error("Nenhuma movimentação selecionada");
      const finalQuantity =
        movementType === "saida" || movementType === "mover" || (movementType === "ajuste" && quantity < 0)
          ? -Math.abs(quantity)
          : movementType === "copiar" ? 0 : Math.abs(quantity);

      const { error } = await supabase
        .from("stock_movements")
        .update({
          product_id: selectedProduct,
          type: movementType,
          quantity: finalQuantity,
          notes: notes || null,
        })
        .eq("id", editingMovement.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast({ title: "Movimentação atualizada com sucesso!" });
      resetMovementForm();
      queryClient.invalidateQueries({ queryKey: ["stock-movements", selectedCompany?.id] });
      queryClient.invalidateQueries({ queryKey: ["pdv-products-stock", selectedCompany?.id] });
      queryClient.invalidateQueries({ queryKey: ["pdv-products", selectedCompany?.id] });
      queryClient.invalidateQueries({ queryKey: ["all-product-serials", selectedCompany?.id] });
      queryClient.invalidateQueries({ queryKey: ["assembled-kit-usage", selectedCompany?.id] });
    },
    onError: (error) => {
      toast({ title: "Erro ao atualizar movimentação", description: error.message, variant: "destructive" });
    },
  });

  const deleteMovementMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("stock_movements").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast({ title: "Movimentação excluída com sucesso!" });
      setDeleteMovement(null);
      queryClient.invalidateQueries({ queryKey: ["stock-movements"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-products-stock"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-products"] });
    },
    onError: (error) => {
      toast({ title: "Erro ao excluir movimentação", description: error.message, variant: "destructive" });
    },
  });

  const [showLocationConflictDialog, setShowLocationConflictDialog] = useState<{
    show: boolean;
    conflictingProducts: any[];
    data: ProductForm;
  }>({
    show: false,
    conflictingProducts: [],
    data: initialForm
  });
  const bypassLocationCheckRef = useRef(false);


  const saveProductMutation = useMutation({
    mutationFn: async (data: ProductForm) => {
      if (!selectedCompany?.id) throw new Error("Empresa não selecionada");

      // Verificar se o local já está ocupado por outro produto
      if (!bypassLocationCheckRef.current && !data.is_service && data.warehouse_id && (data.zona || data.corredor || data.prateleira || data.nivel_prateleira || data.bloco_prateleira)) {
        let query = supabase
          .from("products")
          .select("id, name, zona, corredor, prateleira, nivel_prateleira, bloco_prateleira, warehouse_id")
          .eq("company_id", selectedCompany.id)
          .eq("warehouse_id", data.warehouse_id);

        if (data.zona) query = query.eq("zona", data.zona);
        else query = query.is("zona", null);

        if (data.corredor) query = query.eq("corredor", data.corredor);
        else query = query.is("corredor", null);

        if (data.prateleira) query = query.eq("prateleira", data.prateleira);
        else query = query.is("prateleira", null);

        if (data.nivel_prateleira) query = query.eq("nivel_prateleira", data.nivel_prateleira);
        else query = query.is("nivel_prateleira", null);

        if (data.bloco_prateleira) query = query.eq("bloco_prateleira", data.bloco_prateleira);
        else query = query.is("bloco_prateleira", null);

        if (data.id) {
          query = query.neq("id", data.id);
        }

        const { data: conflicts } = await query;

        if (conflicts && conflicts.length > 0) {
          setShowLocationConflictDialog({
            show: true,
            conflictingProducts: conflicts,
            data: data
          });
          return; // Interrompe para mostrar o diálogo
        }
      }
      bypassLocationCheckRef.current = false;



      const inKitsForProduct = data.id ? (productsInKits[data.id] || 0) : 0;
      const availableStockQuantity = data.is_service ? 0 : (Number(data.stock_quantity) - inKitsForProduct);

      const productData = {
        company_id: selectedCompany.id,
        name: data.name,
        sku: data.sku || null,
        barcode: data.barcode || null,
        description: data.description || null,
        observacoes: data.observacoes?.trim() ? data.observacoes.trim() : null,

        image_url: data.image_url || null,
        unit: data.unit,
        price: data.price,
        price_bronze: data.price_bronze || 0,
        price_prata: data.price_prata || 0,
        price_ouro: data.price_ouro || 0,
        fixed_discount_percentage: data.fixed_discount_percentage || 0,
        cost: data.cost,
        stock_quantity: availableStockQuantity,
        min_stock: data.min_stock,
        is_service: data.is_service,
        active: data.active,
        warehouse_id: data.warehouse_id || null,
        category_id: data.category_id || null,
        color_id: data.color_id || null,
        zona: data.zona || null,
        corredor: data.corredor || null,
        prateleira: data.prateleira || null,
        nivel_prateleira: data.nivel_prateleira || null,
        bloco_prateleira: data.bloco_prateleira || null,
        lado: data.lado || null,
        peso_kg: data.peso_kg || null,
        largura_cm: data.largura_cm || null,
        altura_cm: data.altura_cm || null,
        profundidade_cm: data.profundidade_cm || null,
        ncm: data.ncm || null,
        nome_fiscal: (data.nome_fiscal || data.name || "").trim() || null,
        codigo_fiscal: data.codigo_fiscal || null,
        cfop: data.cfop || null,
        cest: data.cest || null,
        origem: data.origem,
        cst_icms: data.cst_icms || null,
        cst_pis: data.cst_pis || null,
        cst_cofins: data.cst_cofins || null,
        aliquota_icms: data.aliquota_icms,
        aliquota_pis: data.aliquota_pis,
        aliquota_cofins: data.aliquota_cofins,
        aliquota_ipi: data.aliquota_ipi,
      };

      let productId = data.id;
      
      if (data.id) {
        const { data: oldProduct } = await supabase
          .from("products")
          .select("stock_quantity, name")
          .eq("id", data.id)
          .single();
        const oldStock = oldProduct?.stock_quantity ?? 0;

        const { error } = await supabase.from("products").update(productData).eq("id", data.id);
        if (error) throw error;

        const newStock = availableStockQuantity;
        const diff = newStock - oldStock;
        const stockChanged = oldStock !== newStock;
        const editNotes = stockChanged
          ? `Edição de produto – estoque alterado de ${oldStock} para ${newStock}`
          : `Edição de produto – "${oldProduct?.name || data.name}" atualizado`;
        await supabase.from("stock_movements").insert({
          company_id: selectedCompany.id,
          product_id: data.id,
          type: "edicao" as any,
          quantity: stockChanged ? diff : 0,
          notes: editNotes,
          created_by: user?.id || null,
        });

        await supabase.from("product_images").delete().eq("product_id", data.id);
        if (extraImages.length > 0) {
          await supabase.from("product_images").insert(
            extraImages.map((img, i) => ({
              product_id: data.id!,
              company_id: selectedCompany.id,
              image_url: img.image_url,
              sort_order: i,
            }))
          );
        }
      } else {
        const { data: inserted, error } = await supabase.from("products").insert(productData).select("id").single();
        if (error) throw error;
        productId = inserted?.id;
        if (inserted) {
          await supabase.from("stock_movements").insert({
            company_id: selectedCompany.id,
            product_id: inserted.id,
            type: "criacao" as any,
            quantity: availableStockQuantity,
            notes: `Produto criado – "${data.name}"`,
            created_by: user?.id || null,
          });
          if (extraImages.length > 0) {
            await supabase.from("product_images").insert(
              extraImages.map((img, i) => ({
                product_id: inserted.id,
                company_id: selectedCompany.id,
                image_url: img.image_url,
                sort_order: i,
              }))
            );
          }
        }
      }

      if (productId) {
        await (supabase.from("product_model_compatibility" as any).delete().eq("product_id", productId) as any);
        if (selectedModelIds.length > 0) {
          await (supabase.from("product_model_compatibility" as any).insert(
            selectedModelIds.map((modelId) => ({
              product_id: productId,
              model_id: modelId,
            }))
          ) as any);
        }

        // Persiste componentes do kit quando a unidade é composta
        if (isBundleUnit(data.unit)) {
          const res = await persistKitComponentsForProduct({
            companyId: selectedCompany.id,
            productId: productId,
            productName: data.name,
            productSku: data.sku || null,
            productPrice: data.price || 0,
            components: kitComponents,
          });
          if (!res.ok) {
            throw new Error(res.error || "Falha ao salvar componentes do kit");
          }
        }
      }
    },
    onSuccess: () => {
      toast({ title: `Produto ${productForm.id ? "atualizado" : "criado"} com sucesso!` });
      setProductDialogOpen(false);
      setProductForm(initialForm);
      setExtraImages([]);
      setSelectedModelIds([]);
      setKitComponents([]);
      queryClient.invalidateQueries({ queryKey: ["pdv-products-stock", selectedCompany?.id] });
      queryClient.invalidateQueries({ queryKey: ["pdv-products", selectedCompany?.id] });
      queryClient.invalidateQueries({ queryKey: ["pdv-all-products", selectedCompany?.id] });
      queryClient.invalidateQueries({ queryKey: ["stock-movements", selectedCompany?.id] });
      queryClient.invalidateQueries({ queryKey: ["all-product-serials", selectedCompany?.id] });
      queryClient.invalidateQueries({ queryKey: ["assembled-kit-usage", selectedCompany?.id] });
      queryClient.invalidateQueries({ queryKey: ["kit-editor-products", selectedCompany?.id] });
    },
    onError: (error) => {
      toast({ title: "Erro ao salvar produto", description: error.message, variant: "destructive" });
    },
  });

  const handleBulkDelete = async () => {
    if (selectedProductIds.length === 0) return;
    setDeletingBulk(true);
    const results = {
      success: [] as string[],
      failed: [] as { id: string; name: string; error: string }[]
    };

    try {
      for (const productId of selectedProductIds) {
        const product = products?.find(p => p.id === productId);
        try {
          const { error } = await (supabase.rpc as any)("force_delete_product", {
            p_product_id: productId,
          });
          if (error) throw error;
          results.success.push(productId);
        } catch (err: any) {
          results.failed.push({
            id: productId,
            name: product?.name || productId,
            error: err.message
          });
        }
      }

      if (results.success.length > 0) {
        toast({ title: `${results.success.length} produtos deletados com sucesso!` });
        setSelectedProductIds(prev => prev.filter(id => !results.success.includes(id)));
        
        queryClient.setQueryData(["pdv-products-stock", selectedCompany?.id], (old: any) => {
          if (!old) return [];
          return old.filter((p: any) => !results.success.includes(p.id));
        });
      }

      if (results.failed.length > 0) {
        toast({
          title: "Alguns produtos não puderam ser deletados",
          description: (
            <div className="mt-2 space-y-1">
              {results.failed.map((f, i) => (
                <div key={i} className="text-xs">
                  <span className="font-semibold">{f.name}:</span> {f.error}
                </div>
              ))}
            </div>
          ),
          variant: "destructive",
        });
      }

      if (results.failed.length === 0) {
        setBulkDeleteDialogOpen(false);
      }

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["pdv-all-products", selectedCompany?.id] }),
        queryClient.invalidateQueries({ queryKey: ["pdv-products", selectedCompany?.id] }),
        queryClient.invalidateQueries({ queryKey: ["pdv-products-stock", selectedCompany?.id] }),
        queryClient.invalidateQueries({ queryKey: ["all-product-serials", selectedCompany?.id] }),
        queryClient.invalidateQueries({ queryKey: ["assembled-kit-usage", selectedCompany?.id] }),
      ]);

    } catch (error: any) {
      toast({
        title: "Erro ao processar exclusão em lote",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setDeletingBulk(false);
    }
  };

  const deleteProductMutation = useMutation({
    mutationFn: async ({ productId, replacementId }: { productId: string; replacementId?: string }) => {
      const deletedProduct = products?.find((p: any) => p.id === productId);
      if (selectedCompany?.id && deletedProduct) {
        const { error: logError } = await supabase.from("stock_movements").insert({

          company_id: selectedCompany.id,
          product_id: replacementId || productId,
          type: "exclusao" as any,
          quantity: 0,
          notes: `Produto excluído – "${deletedProduct.name}"${replacementId ? " (registros migrados)" : ""}`,
          created_by: user?.id || null,
        });
      }
      if (replacementId) {
        const { error } = await supabase.rpc("reassign_and_delete_product", {
          p_product_id: productId,
          p_replacement_id: replacementId,
        });
        if (error) throw error;
      } else {
        const { error } = await (supabase.rpc as any)("force_delete_product", {
          p_product_id: productId,
        });
        if (error) throw error;
      }
    },
    onSuccess: async (_, variables) => {
      toast({ title: "Produto excluído com sucesso!" });
      setDeleteProduct(null);
      setDeleteProductDeps(null);
      setDeleteReplacementId("");

      // Optimistic local update
      if (variables.productId) {
        queryClient.setQueryData(["pdv-products-stock", selectedCompany?.id], (old: any) => {
          if (!old) return [];
          return old.filter((p: any) => p.id !== variables.productId);
        });
      }

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["pdv-products-stock", selectedCompany?.id] }),
        queryClient.invalidateQueries({ queryKey: ["pdv-products", selectedCompany?.id] }),
        queryClient.invalidateQueries({ queryKey: ["pdv-all-products", selectedCompany?.id] }),
        queryClient.invalidateQueries({ queryKey: ["stock-movements", selectedCompany?.id] }),
        queryClient.invalidateQueries({ queryKey: ["all-product-serials", selectedCompany?.id] }),
        queryClient.invalidateQueries({ queryKey: ["assembled-kit-usage", selectedCompany?.id] }),
        queryClient.refetchQueries({ queryKey: ["pdv-products-stock", selectedCompany?.id] }),
        queryClient.refetchQueries({ queryKey: ["pdv-products", selectedCompany?.id] })
      ]);
    },

    onError: (error) => {
      toast({ title: "Erro ao excluir produto", description: error.message, variant: "destructive" });
    },
  });

  const [forceSubstitute, setForceSubstitute] = useState(false);

  const handleDeleteProduct = async (product: any, forceSubstitute = false) => {
    setDeleteProduct(product);
    setDeleteReplacementId("");
    setForceSubstitute(forceSubstitute);
    setCheckingProductDeps(true);
    try {
      const { data, error } = await supabase.rpc("check_product_dependencies", { p_product_id: product.id });
      if (error) throw error;
      setDeleteProductDeps((data as any)?.total > 0 ? data : null);
    } catch {
      setDeleteProductDeps(null);
    } finally {
      setCheckingProductDeps(false);
    }
  };

  const bulkUpdateMutation = useMutation({
    mutationFn: async () => {
      if (selectedProductIds.length === 0) throw new Error("Nenhum produto selecionado");

      const updateData: Record<string, any> = {};
      
      if (bulkFieldsEnabled.price && bulkForm.price !== undefined) updateData.price = bulkForm.price;
      if (bulkFieldsEnabled.price_bronze && bulkForm.price_bronze !== undefined) updateData.price_bronze = bulkForm.price_bronze;
      if (bulkFieldsEnabled.price_prata && bulkForm.price_prata !== undefined) updateData.price_prata = bulkForm.price_prata;
      if (bulkFieldsEnabled.price_ouro && bulkForm.price_ouro !== undefined) updateData.price_ouro = bulkForm.price_ouro;
      if (bulkFieldsEnabled.fixed_discount_percentage && bulkForm.fixed_discount_percentage !== undefined) updateData.fixed_discount_percentage = bulkForm.fixed_discount_percentage;
      if (bulkFieldsEnabled.cost && bulkForm.cost !== undefined) updateData.cost = bulkForm.cost;
      if (bulkFieldsEnabled.unit && bulkForm.unit !== undefined) updateData.unit = bulkForm.unit;
      if (bulkFieldsEnabled.stock_quantity && bulkForm.stock_quantity !== undefined) updateData.stock_quantity = bulkForm.stock_quantity;
      if (bulkFieldsEnabled.min_stock && bulkForm.min_stock !== undefined) updateData.min_stock = bulkForm.min_stock;
      if (bulkFieldsEnabled.warehouse_id) updateData.warehouse_id = bulkForm.warehouse_id === "none" ? null : (bulkForm.warehouse_id || null);
      if (bulkFieldsEnabled.zona) updateData.zona = bulkForm.zona || null;
      if (bulkFieldsEnabled.corredor) updateData.corredor = bulkForm.corredor || null;
      if (bulkFieldsEnabled.prateleira) updateData.prateleira = bulkForm.prateleira || null;
      if (bulkFieldsEnabled.nivel_prateleira) updateData.nivel_prateleira = bulkForm.nivel_prateleira || null;
      if (bulkFieldsEnabled.bloco_prateleira) updateData.bloco_prateleira = bulkForm.bloco_prateleira || null;
      if (bulkFieldsEnabled.lado) updateData.lado = bulkForm.lado || null;
      if (bulkFieldsEnabled.peso_kg && bulkForm.peso_kg !== undefined) updateData.peso_kg = bulkForm.peso_kg;
      if (bulkFieldsEnabled.largura_cm && bulkForm.largura_cm !== undefined) updateData.largura_cm = bulkForm.largura_cm;
      if (bulkFieldsEnabled.altura_cm && bulkForm.altura_cm !== undefined) updateData.altura_cm = bulkForm.altura_cm;
      if (bulkFieldsEnabled.profundidade_cm && bulkForm.profundidade_cm !== undefined) updateData.profundidade_cm = bulkForm.profundidade_cm;
      if (bulkFieldsEnabled.ncm && bulkForm.ncm !== undefined) updateData.ncm = bulkForm.ncm || null;
      if (bulkFieldsEnabled.cfop && bulkForm.cfop !== undefined) updateData.cfop = bulkForm.cfop || null;
      if (bulkFieldsEnabled.cest && bulkForm.cest !== undefined) updateData.cest = bulkForm.cest || null;
      if (bulkFieldsEnabled.origem && bulkForm.origem !== undefined) updateData.origem = bulkForm.origem;
      if (bulkFieldsEnabled.cst_icms && bulkForm.cst_icms !== undefined) updateData.cst_icms = bulkForm.cst_icms || null;
      if (bulkFieldsEnabled.cst_pis && bulkForm.cst_pis !== undefined) updateData.cst_pis = bulkForm.cst_pis || null;
      if (bulkFieldsEnabled.cst_cofins && bulkForm.cst_cofins !== undefined) updateData.cst_cofins = bulkForm.cst_cofins || null;
      if (bulkFieldsEnabled.aliquota_icms && bulkForm.aliquota_icms !== undefined) updateData.aliquota_icms = bulkForm.aliquota_icms;
      if (bulkFieldsEnabled.aliquota_pis && bulkForm.aliquota_pis !== undefined) updateData.aliquota_pis = bulkForm.aliquota_pis;
      if (bulkFieldsEnabled.aliquota_cofins && bulkForm.aliquota_cofins !== undefined) updateData.aliquota_cofins = bulkForm.aliquota_cofins;
      if (bulkFieldsEnabled.aliquota_ipi && bulkForm.aliquota_ipi !== undefined) updateData.aliquota_ipi = bulkForm.aliquota_ipi;
      if (bulkFieldsEnabled.active && bulkForm.active !== undefined) updateData.active = bulkForm.active;
      if (bulkFieldsEnabled.category_id) updateData.category_id = bulkForm.category_id === "none" ? null : (bulkForm.category_id || null);

      const hasProductFields = Object.keys(updateData).length > 0;
      
      if (!hasProductFields && !bulkFieldsEnabled.model_ids) throw new Error("Nenhum campo habilitado para alteração");

      if (hasProductFields) {
        const BATCH_SIZE = 200;
        for (let i = 0; i < selectedProductIds.length; i += BATCH_SIZE) {
          const batch = selectedProductIds.slice(i, i + BATCH_SIZE);
          const { error } = await supabase
            .from("products")
            .update(updateData as any)
            .in("id", batch);
          if (error) throw error;
        }
      }

      if (bulkFieldsEnabled.model_ids) {
        const modelIds = bulkForm.model_ids || [];
        for (let i = 0; i < selectedProductIds.length; i += 200) {
          const batch = selectedProductIds.slice(i, i + 200);
          for (const pid of batch) {
            await (supabase.from("product_model_compatibility" as any).delete().eq("product_id", pid) as any);
          }
        }
        if (modelIds.length > 0) {
          const allRows = selectedProductIds.flatMap(pid =>
            modelIds.map(mid => ({ product_id: pid, model_id: mid }))
          );
          for (let i = 0; i < allRows.length; i += 500) {
            const batch = allRows.slice(i, i + 500);
            await (supabase.from("product_model_compatibility" as any).insert(batch) as any);
          }
        }
      }
    },
    onSuccess: () => {
      toast({ title: `${selectedProductIds.length} produtos atualizados com sucesso!` });
      setBulkEditOpen(false);
      setSelectedProductIds([]);
      setBulkForm({});
      setBulkFieldsEnabled({});
      queryClient.invalidateQueries({ queryKey: ["pdv-products-stock"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-products"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-all-products"] });
      queryClient.invalidateQueries({ queryKey: ["all-model-compat"] });
    },
    onError: (error) => {
      toast({ title: "Erro na alteração em lote", description: error.message, variant: "destructive" });
    },
  });

  const resetMovementForm = () => {
    setMovementDialogOpen(false);
    setEditingMovement(null);
    setSelectedProduct("");
    setMovementType("entrada");
    setQuantity(0);
    setNotes("");
  };

  const handleEditMovement = (movement: StockMovement) => {
    setEditingMovement(movement);
    setSelectedProduct(movement.product_id);
    setMovementType(movement.type);
    setQuantity(Math.abs(movement.quantity));
    setNotes(movement.notes || "");
    setMovementDialogOpen(true);
  };

  const handleSubmitMovement = () => {
    if (editingMovement) {
      updateMovementMutation.mutate();
    } else {
      addMovementMutation.mutate();
    }
  };

  const handleEditProduct = async (product: any) => {
    const inKitsForProduct = productsInKits[product.id] || 0;

    setProductForm({
      id: product.id,
      name: product.name,
      sku: product.sku || "",
      barcode: product.barcode || "",
      description: product.description || "",
      observacoes: product.observacoes || "",

      image_url: product.image_url || "",
      unit: product.unit || "un",
      price: Number(product.price),
      price_bronze: Number(product.price_bronze) || 0,
      price_prata: Number(product.price_prata) || 0,
      price_ouro: Number(product.price_ouro) || 0,
      fixed_discount_percentage: Number(product.fixed_discount_percentage) || 0,
      cost: Number(product.cost),
      stock_quantity: Number(product.stock_quantity) + inKitsForProduct,
      min_stock: Number(product.min_stock),
      warehouse_id: product.warehouse_id || "",
      is_service: product.is_service,
      active: product.active,
      category_id: product.category_id || "",
      color_id: product.color_id || "",
      zona: product.zona || "",
      corredor: product.corredor || "",
      prateleira: product.prateleira || "",
      nivel_prateleira: product.nivel_prateleira || "",
      bloco_prateleira: product.bloco_prateleira || "",
      lado: product.lado || "",
      peso_kg: Number(product.peso_kg) || 0,
      largura_cm: Number(product.largura_cm) || 0,
      altura_cm: Number(product.altura_cm) || 0,
      profundidade_cm: Number(product.profundidade_cm) || 0,
      ncm: product.ncm || "",
      nome_fiscal: product.nome_fiscal || product.name || "",
      codigo_fiscal: product.codigo_fiscal || "",
      cfop: product.cfop || "",
      cest: product.cest || "",
      origem: product.origem || 0,
      cst_icms: product.cst_icms || "",
      cst_pis: product.cst_pis || "",
      cst_cofins: product.cst_cofins || "",
      aliquota_icms: Number(product.aliquota_icms) || 0,
      aliquota_pis: Number(product.aliquota_pis) || 0,
      aliquota_cofins: Number(product.aliquota_cofins) || 0,
      aliquota_ipi: Number(product.aliquota_ipi) || 0,
    });
    const { data: imgs } = await supabase
      .from("product_images")
      .select("id, image_url")
      .eq("product_id", product.id)
      .order("sort_order");
    setExtraImages(imgs || []);
    const { data: compat } = await (supabase.from("product_model_compatibility" as any).select("model_id").eq("product_id", product.id) as any);
    setSelectedModelIds((compat || []).map((r: any) => r.model_id));
    // Carrega componentes do kit se a unidade for composta
    if (isBundleUnit(product.unit) && selectedCompany?.id) {
      const comps = await loadKitComponentsForProduct(selectedCompany.id, product.sku);
      setKitComponents(comps);
    } else {
      setKitComponents([]);
    }
    setProductDialogTab("geral");
    setNewSerialInput("");
    setProductDialogOpen(true);
  };

  const handleDuplicateProduct = (product: any) => {
    setProductForm({
      ...initialForm,
      name: `${product.name} (Cópia)`,
      description: product.description || "",
      observacoes: product.observacoes || "",

      image_url: product.image_url || "",
      unit: product.unit || "un",
      price: Number(product.price),
      price_bronze: Number(product.price_bronze) || 0,
      price_prata: Number(product.price_prata) || 0,
      price_ouro: Number(product.price_ouro) || 0,
      fixed_discount_percentage: Number(product.fixed_discount_percentage) || 0,
      cost: Number(product.cost),
      stock_quantity: 0,
      min_stock: Number(product.min_stock),
      is_service: product.is_service,
      active: true,
      category_id: product.category_id || "",
      ncm: product.ncm || "",
      nome_fiscal: product.nome_fiscal || product.name || "",
      codigo_fiscal: product.codigo_fiscal || "",
      cfop: product.cfop || "",
      cest: product.cest || "",
      origem: product.origem || 0,
      cst_icms: product.cst_icms || "",
      cst_pis: product.cst_pis || "",
      cst_cofins: product.cst_cofins || "",
      aliquota_icms: Number(product.aliquota_icms) || 0,
      aliquota_pis: Number(product.aliquota_pis) || 0,
      aliquota_cofins: Number(product.aliquota_cofins) || 0,
      aliquota_ipi: Number(product.aliquota_ipi) || 0,
    });
    setExtraImages([]);
    setKitComponents([]);
    setProductDialogTab("geral");
    setNewSerialInput("");
    setProductDialogOpen(true);
  };

  const handleProductImageUpload = async (file: File | null) => {
    if (!file || !selectedCompany?.id) return;

    setUploadingImage(true);
    try {
      const ext = file.name.split(".").pop() || "jpg";
      const filePath = `${selectedCompany.id}/${crypto.randomUUID()}.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from("product-images")
        .upload(filePath, file, { upsert: false });

      if (uploadError) throw uploadError;

      const { data } = supabase.storage.from("product-images").getPublicUrl(filePath);
      setProductForm((prev) => ({ ...prev, image_url: data.publicUrl }));
      toast({ title: "Imagem do produto enviada com sucesso!" });
    } catch (error: any) {
      toast({ title: "Erro ao enviar imagem", description: error.message, variant: "destructive" });
    } finally {
      setUploadingImage(false);
    }
  };

  const handleExtraImageUpload = async (file: File | null) => {
    if (!file || !selectedCompany?.id) return;

    setUploadingExtraImage(true);
    try {
      const ext = file.name.split(".").pop() || "jpg";
      const filePath = `${selectedCompany.id}/${crypto.randomUUID()}.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from("product-images")
        .upload(filePath, file, { upsert: false });

      if (uploadError) throw uploadError;

      const { data } = supabase.storage.from("product-images").getPublicUrl(filePath);
      setExtraImages((prev) => [...prev, { image_url: data.publicUrl }]);
      toast({ title: "Imagem adicional enviada!" });
    } catch (error: any) {
      toast({ title: "Erro ao enviar imagem", description: error.message, variant: "destructive" });
    } finally {
      setUploadingExtraImage(false);
    }
  };

  const handleSubmitProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!productForm.name.trim()) {
      toast({ title: "Nome é obrigatório", variant: "destructive" });
      return;
    }
    saveProductMutation.mutate(productForm);
  };

  const handleAddSerial = async (snInput?: string) => {
    const sn = (snInput ?? newSerialInput).trim();
    if (!sn) return;
    if (productSerials?.some(s => s.serial_number.toLowerCase() === sn.toLowerCase())) {
      toast({ title: "SN já cadastrado para este produto", variant: "destructive" });
      setNewSerialInput("");
      return;
    }
    if (selectedCompany?.id) {
      const { data: existing } = await supabase
        .from("product_serial_numbers")
        .select("id, serial_number")
        .eq("company_id", selectedCompany.id)
        .ilike("serial_number", sn)
        .limit(1);
      if (existing && existing.length > 0) {
        toast({ title: "Este número de série já está cadastrado em outro produto", variant: "destructive" });
        setNewSerialInput("");
        return;
      }
    }
    addSerialMutation.mutate(sn);
  };

  const addSerialMutation = useMutation({
    mutationFn: async (serialNumber: string) => {
      if (!selectedCompany?.id || !productForm.id) throw new Error("Produto não salvo");
      const { error } = await supabase.from("product_serial_numbers").insert({
        company_id: selectedCompany.id,
        product_id: productForm.id,
        serial_number: serialNumber,
        status: "disponivel",
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast({ title: "Número de série adicionado!" });
      setNewSerialInput("");
      refetchSerials();
      queryClient.invalidateQueries({ queryKey: ["pdv-products-stock"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-products"] });
    },
    onError: (error) => {
      toast({ title: "Erro ao adicionar SN", description: error.message, variant: "destructive" });
    },
  });

  const deleteSerialMutation = useMutation({
    mutationFn: async (serialId: string) => {
      const { data: kitLinks } = await supabase
        .from("kit_instance_serials")
        .select("kit_instance_id")
        .eq("serial_number_id", serialId);
      if (kitLinks && kitLinks.length > 0) {
        const kitInstanceIds = Array.from(new Set(kitLinks.map((k: any) => k.kit_instance_id)));
        await supabase.from("kit_instance_serials").delete().eq("serial_number_id", serialId);
        await supabase
          .from("kit_instances")
          .update({ status: "desmontado", updated_at: new Date().toISOString() })
          .in("id", kitInstanceIds);
      }
      await (supabase.from("product_damages" as any).delete().eq("serial_number_id", serialId) as any);
      const { error } = await supabase.from("product_serial_numbers").delete().eq("id", serialId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast({ title: "Número de série e vínculos removidos!" });
      refetchSerials();
      queryClient.invalidateQueries({ queryKey: ["pdv-products-stock"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-products"] });
      queryClient.invalidateQueries({ queryKey: ["warehouse-damages"] });
      queryClient.invalidateQueries({ queryKey: ["product-damages"] });
      queryClient.invalidateQueries({ queryKey: ["kit-instances"] });
      setConfirmDeleteSerial(null);
    },
    onError: (error) => {
      toast({ title: "Erro ao remover SN", description: error.message, variant: "destructive" });
    },
  });

  const [editSerialState, setEditSerialState] = useState<{ id: string; value: string; original: string } | null>(null);
  const [confirmDeleteSerial, setConfirmDeleteSerial] = useState<{ id: string; serial_number: string; status: string } | null>(null);
  const [selectedSerialIds, setSelectedSerialIds] = useState<Set<string>>(new Set());
  const [confirmBulkDeleteSerials, setConfirmBulkDeleteSerials] = useState(false);
  const [importingSerials, setImportingSerials] = useState(false);
  const serialImportInputRef = useRef<HTMLInputElement>(null);

  const bulkImportSerialsMutation = useMutation({
    mutationFn: async (serials: string[]) => {
      if (!selectedCompany?.id || !productForm.id) throw new Error("Salve o produto primeiro");
      // dedupe by lowercase
      const existingLower = new Set((productSerials || []).map((s: any) => s.serial_number.toLowerCase()));
      const toCheck = Array.from(new Set(serials.map((s) => s.trim()).filter(Boolean)));
      const fresh = toCheck.filter((s) => !existingLower.has(s.toLowerCase()));
      if (fresh.length === 0) return { inserted: 0, skippedLocal: toCheck.length, skippedOther: 0, errors: 0 };

      // Check duplicates across company
      const { data: existingOther } = await supabase
        .from("product_serial_numbers")
        .select("serial_number")
        .eq("company_id", selectedCompany.id)
        .in("serial_number", fresh);
      const conflictLower = new Set((existingOther || []).map((e: any) => e.serial_number.toLowerCase()));
      const toInsert = fresh.filter((s) => !conflictLower.has(s.toLowerCase()));

      let inserted = 0;
      let errors = 0;
      const chunkSize = 200;
      for (let i = 0; i < toInsert.length; i += chunkSize) {
        const chunk = toInsert.slice(i, i + chunkSize).map((sn) => ({
          company_id: selectedCompany.id,
          product_id: productForm.id!,
          serial_number: sn,
          status: "disponivel",
        }));
        const { error, count } = await supabase
          .from("product_serial_numbers")
          .insert(chunk, { count: "exact" });
        if (error) {
          errors += chunk.length;
          console.error("Bulk SN insert error:", error);
        } else {
          inserted += count ?? chunk.length;
        }
      }
      return {
        inserted,
        skippedLocal: toCheck.length - fresh.length,
        skippedOther: conflictLower.size,
        errors,
      };
    },
    onSuccess: (res) => {
      const parts = [`${res.inserted} adicionados`];
      if (res.skippedLocal) parts.push(`${res.skippedLocal} já existentes`);
      if (res.skippedOther) parts.push(`${res.skippedOther} duplicados em outro produto`);
      if (res.errors) parts.push(`${res.errors} com erro`);
      toast({ title: "Importação concluída", description: parts.join(" · ") });
      refetchSerials();
      queryClient.invalidateQueries({ queryKey: ["pdv-products-stock"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-products"] });
    },
    onError: (e: any) => {
      toast({ title: "Erro ao importar SNs", description: e.message, variant: "destructive" });
    },
    onSettled: () => setImportingSerials(false),
  });

  const handleSerialImportFile = async (file: File | null) => {
    if (!file) return;
    if (!productForm.id) {
      toast({ title: "Salve o produto primeiro", variant: "destructive" });
      return;
    }
    setImportingSerials(true);
    try {
      const serials = await parseSerialImportFile(file);
      if (serials.length === 0) {
        toast({ title: "Nenhum SN encontrado na planilha", variant: "destructive" });
        setImportingSerials(false);
        return;
      }
      bulkImportSerialsMutation.mutate(serials);
    } catch (err: any) {
      toast({ title: "Erro ao ler arquivo", description: err.message, variant: "destructive" });
      setImportingSerials(false);
    }
  };

  const toggleSerialSelected = (id: string) => {
    setSelectedSerialIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const bulkDeleteSerialsMutation = useMutation({
    mutationFn: async (ids: string[]) => {
      if (!ids.length) return;
      const { data: kitLinks } = await supabase
        .from("kit_instance_serials")
        .select("kit_instance_id")
        .in("serial_number_id", ids);
      if (kitLinks && kitLinks.length > 0) {
        const kitInstanceIds = Array.from(new Set(kitLinks.map((k: any) => k.kit_instance_id)));
        await supabase.from("kit_instance_serials").delete().in("serial_number_id", ids);
        await supabase
          .from("kit_instances")
          .update({ status: "desmontado", updated_at: new Date().toISOString() })
          .in("id", kitInstanceIds);
      }
      await (supabase.from("product_damages" as any).delete().in("serial_number_id", ids) as any);
      const { error } = await supabase.from("product_serial_numbers").delete().in("id", ids);
      if (error) throw error;
    },
    onSuccess: (_d, ids) => {
      toast({ title: `${ids.length} SN(s) removidos com sucesso!` });
      setSelectedSerialIds(new Set());
      setConfirmBulkDeleteSerials(false);
      refetchSerials();
      queryClient.invalidateQueries({ queryKey: ["pdv-products-stock"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-products"] });
      queryClient.invalidateQueries({ queryKey: ["warehouse-damages"] });
      queryClient.invalidateQueries({ queryKey: ["product-damages"] });
      queryClient.invalidateQueries({ queryKey: ["kit-instances"] });
    },
    onError: (error: any) => {
      toast({ title: "Erro ao remover SNs", description: error.message, variant: "destructive" });
    },
  });

  const updateSerialMutation = useMutation({
    mutationFn: async ({ serialId, newValue }: { serialId: string; newValue: string }) => {
      if (!selectedCompany?.id) throw new Error("Empresa não selecionada");
      const trimmed = newValue.trim();
      if (!trimmed) throw new Error("Número de série não pode ser vazio");
      const { data: existing } = await supabase
        .from("product_serial_numbers")
        .select("id")
        .eq("company_id", selectedCompany.id)
        .ilike("serial_number", trimmed)
        .neq("id", serialId)
        .limit(1);
      if (existing && existing.length > 0) {
        throw new Error("Já existe outro produto com este número de série");
      }
      const { error } = await supabase
        .from("product_serial_numbers")
        .update({ serial_number: trimmed, updated_at: new Date().toISOString() })
        .eq("id", serialId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast({ title: "Número de série atualizado!" });
      setEditSerialState(null);
      refetchSerials();
      queryClient.invalidateQueries({ queryKey: ["pdv-products-stock"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-products"] });
    },
    onError: (error: any) => {
      toast({ title: "Erro ao editar SN", description: error.message, variant: "destructive" });
    },
  });

  const [damageMotivo, setDamageMotivo] = useState("");
  const [damageSerialId, setDamageSerialId] = useState<string | null>(null);
  const [editSnDialog, setEditSnDialog] = useState<{ id: string; serial_number: string; status: string; warehouse_id?: string | null } | null>(null);

  const markDamageMutation = useMutation({
    mutationFn: async ({ serialId, motivo }: { serialId: string; motivo: string }) => {
      if (!selectedCompany?.id || !productForm.id) throw new Error("Produto não salvo");
      const { error: snError } = await supabase
        .from("product_serial_numbers")
        .update({ status: "avariado", updated_at: new Date().toISOString() })
        .eq("id", serialId);
      if (snError) throw snError;

      // Also decrement product stock_quantity so the DB stays in sync
      const { data: prodData } = await supabase
        .from("products")
        .select("stock_quantity")
        .eq("id", productForm.id)
        .single();
      const currentStock = Number(prodData?.stock_quantity || 0);
      const { error: prodError } = await supabase
        .from("products")
        .update({ stock_quantity: Math.max(0, currentStock - 1) })
        .eq("id", productForm.id);
      if (prodError) throw prodError;

      const { error: dmgError } = await (supabase.from("product_damages" as any).insert({
        company_id: selectedCompany.id,
        product_id: productForm.id,
        serial_number_id: serialId,
        motivo: motivo || "Avaria registrada via estoque",
        quantidade: 1,
        status: "pendente",
        created_by: user?.id || null,
      }) as any);
      if (dmgError) throw dmgError;
    },
    onSuccess: () => {
      toast({ title: "Produto marcado como avariado!" });
      setDamageSerialId(null);
      setDamageMotivo("");
      refetchSerials();
      queryClient.invalidateQueries({ queryKey: ["pdv-products-stock"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-products"] });
      queryClient.invalidateQueries({ queryKey: ["warehouse-damages"] });
      queryClient.invalidateQueries({ queryKey: ["product-damages"] });
    },
    onError: (error) => {
      toast({ title: "Erro ao marcar avaria", description: error.message, variant: "destructive" });
    },
  });

  const toggleProductSelection = (productId: string) => {
    setSelectedProductIds(prev =>
      prev.includes(productId)
        ? prev.filter(id => id !== productId)
        : [...prev, productId]
    );
  };

  const toggleSelectAll = () => {
    if (selectedProductIds.length === filteredProducts.length && filteredProducts.length > 0) {
      setSelectedProductIds([]);
    } else {
      setSelectedProductIds(filteredProducts.map(p => p.id));
    }
  };

  const getMovementIcon = (type: string) => {
    switch (type) {
      case "entrada": return <ArrowUpCircle className="h-3.5 w-3.5 text-emerald-500" />;
      case "saida": return <ArrowDownCircle className="h-3.5 w-3.5 text-red-500" />;
      case "compra": return <ShoppingCart className="h-3.5 w-3.5 text-blue-500" />;
      case "venda": return <DollarSign className="h-3.5 w-3.5 text-emerald-500" />;
      case "ajuste": return <Activity className="h-3.5 w-3.5 text-amber-500" />;
      case "retorno": return <RotateCcw className="h-3.5 w-3.5 text-emerald-500" />;
      default: return <Package className="h-3.5 w-3.5" />;
    }
  };

  const getMovementLabel = (type: string) => {
    switch (type) {
      case "entrada": return "Entrada";
      case "saida": return "Saída";
      case "compra": return "Compra";
      case "venda": return "Venda";
      case "retorno": return "Retorno de Mercadoria";
      case "ajuste": return "Ajuste";
      case "importacao": return "Importação";
      case "mover": return "Transferência";
      case "copiar": return "Cópia";
      case "emprestimo": return "Empréstimo";
      case "devolucao_emprestimo": return "Devolução";
      case "edicao": return "Edição";
      case "criacao": return "Criação";
      case "exclusao": return "Exclusão";
      default: return type;
    }
  };

  return (
    <div className="space-y-3">
      <div className={cn("p-4 sm:p-6 mb-6 rounded-none border-b", isDark ? "bg-[#0B1221] border-white/10" : "bg-white border-slate-200")}>
        <div className="flex flex-row gap-3 sm:gap-6">
          <div className="flex-1 flex flex-wrap gap-x-6 gap-y-2 items-start">
          {activeTab === "produtos" && (
            <>
              <div className="space-y-0.5">
                <p className={cn("text-[10px] sm:text-[11px] uppercase tracking-wider font-medium", theme.textSecondary)}>{t.stockValue}</p>
                <p className={cn("text-lg sm:text-2xl font-bold tabular-nums tracking-tight", isDark ? "text-[#5b9bd5]" : "text-[#1e3a5f]")}>
                  {totalStockValue.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}
                </p>
              </div>

              <div className="space-y-0.5">
                <p className={cn("text-[10px] sm:text-[11px] uppercase tracking-wider font-medium", theme.textSecondary)}>TOTAL DISPONÍVEL</p>
                <div>
                  <p className={cn("text-lg sm:text-2xl font-bold tracking-tight", theme.textPrimary)}>
                    {totalProductsInUnits + totalProductsInKits} <span className={cn("text-xs sm:text-sm font-normal", theme.textSecondary)}>UN total</span>
                  </p>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className={cn("text-[10px] sm:text-xs font-medium", theme.textSecondary)}>
                      {totalProductsInUnits} un
                    </span>
                    <span className={cn("text-[10px] sm:text-xs opacity-30", theme.textSecondary)}>·</span>
                    <span className={cn("text-[10px] sm:text-xs font-medium", isDark ? "text-amber-400" : "text-amber-600")}>
                      {totalProductsInKits} em composições
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-0.5">
                <p className={cn("text-[10px] sm:text-[11px] uppercase tracking-wider font-medium", theme.textSecondary)}>Valor se Vendido</p>
                <p className={cn("text-lg sm:text-2xl font-bold tabular-nums tracking-tight", isDark ? "text-emerald-400" : "text-emerald-600")}>
                  {totalSaleValue.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}
                </p>
                {lowStockCount > 0 && (
                  <p className="text-[10px] sm:text-xs text-orange-500 font-medium mt-0.5">{lowStockCount} {t.lowStock}</p>
                )}
              </div>
            </>
          )}

          {activeTab === "movimentacoes" && (() => {
            const entradas = movements?.filter(m => ["entrada", "compra", "importacao", "devolucao_emprestimo", "retorno"].includes(m.type)) || [];
            const saidas = movements?.filter(m => ["saida", "venda", "emprestimo"].includes(m.type)) || [];
            const totalEntradas = entradas.reduce((s, m) => s + Math.abs(Number(m.quantity)), 0);
            const totalSaidas = saidas.reduce((s, m) => s + Math.abs(Number(m.quantity)), 0);
            return (
              <>
                <div className="space-y-0.5">
                  <p className={cn("text-[10px] sm:text-[11px] uppercase tracking-wider font-medium", theme.textSecondary)}>Total de Movimentações</p>
                  <p className={cn("text-lg sm:text-2xl font-bold tracking-tight", theme.textPrimary)}>
                    {movements?.length || 0}
                  </p>
                </div>
                <div className="space-y-0.5">
                  <p className={cn("text-[10px] sm:text-[11px] uppercase tracking-wider font-medium", theme.textSecondary)}>Entradas</p>
                  <p className={cn("text-lg sm:text-2xl font-bold tracking-tight", isDark ? "text-emerald-400" : "text-emerald-600")}>
                    +{totalEntradas} <span className={cn("text-xs sm:text-sm font-normal", theme.textSecondary)}>un ({entradas.length} mov.)</span>
                  </p>
                </div>
                <div className="space-y-0.5">
                  <p className={cn("text-[10px] sm:text-[11px] uppercase tracking-wider font-medium", theme.textSecondary)}>Saídas</p>
                  <p className={cn("text-lg sm:text-2xl font-bold tracking-tight", isDark ? "text-red-400" : "text-red-600")}>
                    -{totalSaidas} <span className={cn("text-xs sm:text-sm font-normal", theme.textSecondary)}>un ({saidas.length} mov.)</span>
                  </p>
                </div>
              </>
            );
          })()}

          {activeTab === "kits" && (
            <>
              <div className="space-y-0.5">
                <p className={cn("text-[10px] sm:text-[11px] uppercase tracking-wider font-medium", theme.textSecondary)}>Valor dos Kits/Conjuntos (Custo)</p>
                <p className={cn("text-lg sm:text-2xl font-bold tabular-nums tracking-tight", isDark ? "text-[#5b9bd5]" : "text-[#1e3a5f]")}>
                  {kitStockValue.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}
                </p>
              </div>
              <div className="space-y-0.5">
                <p className={cn("text-[10px] sm:text-[11px] uppercase tracking-wider font-medium", theme.textSecondary)}>Total de Kits/Conjuntos</p>
                <p className={cn("text-lg sm:text-2xl font-bold tracking-tight", theme.textPrimary)}>
                  {totalKitsMontados} <span className={cn("text-xs sm:text-sm font-normal", theme.textSecondary)}>montados</span>
                </p>
              </div>
              <div className="space-y-0.5">
                <p className={cn("text-[10px] sm:text-[11px] uppercase tracking-wider font-medium", theme.textSecondary)}>Valor dos Kits/Conjuntos (Venda)</p>
                <p className={cn("text-lg sm:text-2xl font-bold tabular-nums tracking-tight", isDark ? "text-emerald-400" : "text-emerald-600")}>
                  {kitSaleValue.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}
                </p>
              </div>
            </>
          )}

          {activeTab === "emprestimos" && (() => {
            const loanMovs = movements?.filter(m => m.type === "emprestimo") || [];
            const returnMovs = movements?.filter(m => m.type === "devolucao_emprestimo") || [];
            const totalEmprestados = loanMovs.reduce((s, m) => s + Math.abs(Number(m.quantity)), 0);
            const totalDevolvidos = returnMovs.reduce((s, m) => s + Math.abs(Number(m.quantity)), 0);
            return (
              <>
                <div className="space-y-0.5">
                  <p className={cn("text-[10px] sm:text-[11px] uppercase tracking-wider font-medium", theme.textSecondary)}>Emprestados</p>
                  <p className={cn("text-lg sm:text-2xl font-bold tracking-tight", isDark ? "text-orange-400" : "text-orange-600")}>
                    {totalEmprestados} <span className={cn("text-xs sm:text-sm font-normal", theme.textSecondary)}>un</span>
                  </p>
                </div>
                <div className="space-y-0.5">
                  <p className={cn("text-[10px] sm:text-[11px] uppercase tracking-wider font-medium", theme.textSecondary)}>Devolvidos</p>
                  <p className={cn("text-lg sm:text-2xl font-bold tracking-tight", isDark ? "text-emerald-400" : "text-emerald-600")}>
                    {totalDevolvidos} <span className={cn("text-xs sm:text-sm font-normal", theme.textSecondary)}>un</span>
                  </p>
                </div>
                <div className="space-y-0.5">
                  <p className={cn("text-[10px] sm:text-[11px] uppercase tracking-wider font-medium", theme.textSecondary)}>Pendentes</p>
                  <p className={cn("text-lg sm:text-2xl font-bold tracking-tight", theme.textPrimary)}>
                    {totalEmprestados - totalDevolvidos} <span className={cn("text-xs sm:text-sm font-normal", theme.textSecondary)}>un</span>
                  </p>
                </div>
              </>
            );
          })()}

          {activeTab === "configuracoes" && (
            <div className="space-y-0.5">
              <p className={cn("text-[10px] sm:text-[11px] uppercase tracking-wider font-medium", theme.textSecondary)}>Configurações do Estoque</p>
              <p className={cn("text-sm", theme.textSecondary)}>Gerencie categorias, cores, modelos e locais de armazenamento</p>
            </div>
          )}
        </div>

        {activeTab === "produtos" && lowStockProducts && lowStockProducts.length > 0 && (
          <div 
            className="w-40 sm:w-64 shrink-0 p-2.5 sm:p-3 space-y-1.5 sm:space-y-2 self-start cursor-pointer hover:opacity-80 transition-opacity"
            onClick={() => setActiveTab("baixo_estoque")}
          >
            <div className="flex items-center gap-1.5">
              <AlertTriangle className={cn("h-3 w-3 sm:h-3.5 sm:w-3.5 shrink-0", isDark ? "text-orange-400" : "text-orange-600")} />
              <span className={cn("text-[10px] sm:text-xs font-semibold", isDark ? "text-orange-400" : "text-orange-700")}>
                {t.lowStockAlert}
              </span>
            </div>
            <div className="space-y-0.5 sm:space-y-1">
              {lowStockProducts.slice(0, 5).map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-1.5">
                  <span className={cn("text-[10px] sm:text-[11px] truncate", isDark ? "text-orange-300" : "text-orange-800")}>
                    {p.name.length > 18 ? p.name.slice(0, 18) + "…" : p.name}
                  </span>
                  <span className={cn(
                    "text-[10px] sm:text-[11px] font-bold tabular-nums shrink-0 px-1 sm:px-1.5 py-0.5 rounded",
                    isDark ? "bg-orange-500/20 text-orange-300" : "bg-orange-100 text-orange-700"
                  )}>
                    {Number(p.stock_quantity)}
                  </span>
                </div>
              ))}
              {lowStockProducts.length > 5 && (
                <p className={cn("text-[10px] mt-0.5", isDark ? "text-orange-400/70" : "text-orange-500")}>
                  +{lowStockProducts.length - 5} mais
                </p>
              )}
            </div>
          </div>
        )}
      </div>
      </div>

      <div className="px-4 sm:px-6">
        <Tabs value={activeTab} onValueChange={setActiveTab}>
        <div className="flex items-center justify-between overflow-x-auto">
          <ReorderableTabsList groupKey="PDVEstoque" className="bg-transparent h-auto p-0 gap-1 shrink-0">
            {allowedTabs.map((tab) => (
              <TabsTrigger
                key={tab.id}
                value={tab.id}
                className={cn(
                  "relative rounded-none py-2.5 px-3 data-[state=active]:shadow-none data-[state=active]:bg-transparent",
                  isDark ? "text-slate-400 data-[state=active]:text-white" : "text-slate-500 data-[state=active]:text-[#1e3a5f]"
                )}
              >
                {tab.id === "produtos" && <Package className="h-4 w-4 mr-1.5" />}
                {tab.id === "controle_sn" && <ScanBarcode className="h-4 w-4 mr-1.5" />}
                {tab.id === "movimentacoes" && <Activity className="h-4 w-4 mr-1.5" />}
                {tab.id === "kits" && <Layers className="h-4 w-4 mr-1.5" />}
                {tab.id === "emprestimos" && <ArrowRightLeft className="h-4 w-4 mr-1.5" />}
                {tab.id === "baixo_estoque" && <AlertTriangle className="h-4 w-4 mr-1.5" />}
                {tab.id === "configuracoes" && <Settings className="h-4 w-4 mr-1.5" />}
                {tab.id === "baixo_estoque"
                  ? "Baixo Estoque"
                  : tab.id === "controle_sn"
                  ? "Controle de SN"
                  : tab.id.charAt(0).toUpperCase() + tab.id.slice(1)}

                {activeTab === tab.id && <span className={cn("absolute bottom-0 left-1/2 -translate-x-1/2 h-0.5 w-3/4 rounded-full", isDark ? "bg-[#5b9bd5]" : "bg-[#1e3a5f]")} />}
              </TabsTrigger>
            ))}
          </ReorderableTabsList>
        </div>

        <TabsContent value="produtos" className="mt-4">
          <div className="flex items-center gap-2 flex-wrap mb-4">
            {canManageStock && (
              <>
                {selectedProductIds.length > 0 && (
                  <>
                    <Button variant="outline" size="sm" onClick={() => setBulkEditOpen(true)} className={cn("h-8 text-xs", isDark && "bg-white/5 border-white/15 text-white hover:bg-white/10")}>
                      <Layers className="h-3.5 w-3.5 mr-1.5" />
                      {t.bulkEdit} ({selectedProductIds.length})
                    </Button>
                    <AlertDialog open={bulkDeleteDialogOpen} onOpenChange={setBulkDeleteDialogOpen}>
                      <AlertDialogTrigger asChild>
                        <Button variant="destructive" size="sm" className="h-8 text-xs">
                          <Trash2 className="h-3.5 w-3.5 mr-1.5" />
                          Deletar Selecionados ({selectedProductIds.length})
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent className={cn(isDark && "bg-[#161b22] border-white/10")}>
                        <AlertDialogHeader>
                          <AlertDialogTitle className={theme.textPrimary}>Confirmar Exclusão em Lote</AlertDialogTitle>
                          <AlertDialogDescription className={theme.textSecondary}>
                            Tem certeza que deseja excluir permanentemente {selectedProductIds.length} produtos selecionados?
                            Esta ação removerá todos os registros vinculados (estoque, vendas, compras, etc.) e não pode ser desfeita.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel className={cn(isDark && "border-white/20 text-white hover:bg-white/10")}>Cancelar</AlertDialogCancel>
                          <AlertDialogAction 
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                            onClick={handleBulkDelete}
                            disabled={deletingBulk}
                          >
                            {deletingBulk ? "Excluindo..." : "Confirmar Exclusão"}
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </>
                )}

                <Button variant="outline" size="sm" onClick={handleDownloadTemplate} className={cn("h-8 text-xs hidden sm:inline-flex", isDark && "bg-white/5 border-white/15 text-white hover:bg-white/10")}>
                  <Download className="h-3.5 w-3.5 mr-1.5" />
                  {t.template}
                </Button>
                <Button variant="outline" size="sm" onClick={() => setImportDialogOpen(true)} className={cn("h-8 text-xs hidden sm:inline-flex", isDark && "bg-white/5 border-white/15 text-white hover:bg-white/10")}>
                  <Upload className="h-3.5 w-3.5 mr-1.5" />
                  {t.import}
                </Button>
                <Button size="sm" onClick={() => { setProductForm(initialForm); setProductDialogTab("geral"); setNewSerialInput(""); setSelectedModelIds([]); setKitComponents([]); setProductDialogOpen(true); }} className={cn("h-8 text-xs", theme.accentBg, "text-white hover:opacity-90")}>
                  <Plus className="h-3.5 w-3.5 mr-1.5" />
                  {t.newProduct}
                </Button>
              </>
            )}
            <div className="hidden sm:block">
              <StockReportDialog
                products={filteredProducts || []}
                movements={movements || []}
                productsInKits={productsInKits}
                productsWithSerials={productsWithSerials}
                serialAvailableCountByProduct={serialAvailableCountByProduct}
                companyName={selectedCompany?.razao_social}
              />

            </div>
            <Button
              variant="outline"
              size="sm"
              className={cn("h-8 text-xs gap-1.5 hidden sm:inline-flex", theme.inputBg, theme.border, theme.textPrimary)}
              onClick={() => refetchProducts()}
              disabled={productsFetching}
            >
              <RefreshCw className={cn("h-3.5 w-3.5", productsFetching && "animate-spin")} />
              Atualizar
            </Button>
            <div className="flex items-center gap-2 flex-1 min-w-[140px] max-w-[360px] ml-auto">
              <div className="relative flex-1">
                <Search className={cn("absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4", theme.textSecondary)} />
                <Input
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder={t.search + "..."}
                  className={cn("pl-9 h-8 text-xs", theme.inputBg, theme.border, theme.textPrimary)}
                />
              </div>
              <ProductStockFilters
                filters={stockFilters}
                onFiltersChange={setStockFilters}
                products={products || []}
                models={availableModels || []}
                categories={productCategories || []}
                isDark={isDark}
                theme={theme}
              />
            </div>
          </div>

          <Card className={cn("p-0 overflow-hidden", theme.cardBg, theme.border)}>
            {productsLoading ? (
              <p className={cn("text-center py-8", theme.textSecondary)}>Carregando...</p>
            ) : sortedProducts && sortedProducts.length > 0 ? (
              <>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className={cn(isDark && "border-white/10")}>
                      {canManageStock && (
                        <TableHead className="w-8 hidden sm:table-cell">
                          <Checkbox
                            checked={filteredProducts.length > 0 && selectedProductIds.length === filteredProducts.length}
                            onCheckedChange={toggleSelectAll}
                            className="h-3.5 w-3.5"
                          />
                        </TableHead>
                      )}
                      <TableHead className={cn("w-8 hidden sm:table-cell", theme.textSecondary)} />
                      <TableHead className={theme.textSecondary}>
                        <button type="button" className="flex items-center gap-1 hover:opacity-80" onClick={() => handleSortToggle("sku")}>
                          Código
                          <ArrowUpDown className={cn("h-3 w-3", sortField === "sku" ? "opacity-100" : "opacity-30")} />
                        </button>
                      </TableHead>
                      <TableHead className={theme.textSecondary}>
                        <button type="button" className="flex items-center gap-1 hover:opacity-80" onClick={() => handleSortToggle("name")}>
                          {t.products}
                          <ArrowUpDown className={cn("h-3 w-3", sortField === "name" ? "opacity-100" : "opacity-30")} />
                        </button>
                      </TableHead>
                      <TableHead className={cn("text-right hidden sm:table-cell", theme.textSecondary)}>
                        <button type="button" className="flex items-center gap-1 ml-auto hover:opacity-80" onClick={() => handleSortToggle("cost")}>
                          Custo Total
                          <ArrowUpDown className={cn("h-3 w-3", sortField === "cost" ? "opacity-100" : "opacity-30")} />
                        </button>
                      </TableHead>
                      <TableHead className={cn("text-right hidden sm:table-cell", theme.textSecondary)}>
                        <button type="button" className="flex items-center gap-1 ml-auto hover:opacity-80" onClick={() => handleSortToggle("price")}>
                          Venda Total
                          <ArrowUpDown className={cn("h-3 w-3", sortField === "price" ? "opacity-100" : "opacity-30")} />
                        </button>
                      </TableHead>
                      <TableHead className={cn("text-right min-w-[70px]", theme.textSecondary)}>
                        <button type="button" className="flex items-center gap-1 ml-auto hover:opacity-80" onClick={() => handleSortToggle("stock_quantity")}>
                          Qtd
                          <ArrowUpDown className={cn("h-3 w-3", sortField === "stock_quantity" ? "opacity-100" : "opacity-30")} />
                        </button>
                      </TableHead>
                      <TableHead className={cn("hidden md:table-cell min-w-[100px]", theme.textSecondary)}>Local</TableHead>
                      <TableHead className={cn("hidden sm:table-cell", theme.textSecondary)}>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paginatedProducts.map((product) => {
                      const isExpanded = expandedProductId === product.id;
                      const inKits = productsInKits[product.id] || 0;
                      const stockQty = Number(product.stock_quantity);
                      const snAvailableCount = serialAvailableCountByProduct[product.id] || 0;
                      const hasSerials = productsWithSerials.has(product.id);
                      // When product is controlled by SNs, use only disponivel + em_kit SNs.
                      // Avariado / uso_interno / indisponivel are excluded from available stock.
                      // We ensure inKits is added to total stock if not already counted in serialAvailableCount
                      const totalExistente = hasSerials ? (snAvailableCount) : (stockQty + inKits);
                      const reservedQty = Number((product as any).reserved_quantity) || 0;
                      const disponivelQty = Math.max(0, totalExistente - reservedQty);
                      const isLowStock = totalExistente <= Number(product.min_stock);


                      return (
                        <>
                          <TableRow
                            key={product.id}
                            className={cn(
                              isDark ? "border-white/10 hover:bg-white/[0.04]" : "hover:bg-slate-50",
                              "cursor-pointer transition-colors"
                            )}
                            onClick={() => setExpandedProductId(isExpanded ? null : product.id)}
                          >
                            {canManageStock && (
                              <TableCell className="hidden sm:table-cell" onClick={(e) => e.stopPropagation()}>
                                <Checkbox
                                  checked={selectedProductIds.includes(product.id)}
                                  onCheckedChange={() => toggleProductSelection(product.id)}
                                  className="h-3.5 w-3.5"
                                />
                              </TableCell>
                            )}
                            <TableCell className={cn("hidden sm:table-cell", theme.textPrimary)}>
                              {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                            </TableCell>
                            <TableCell className={cn("text-xs font-mono tabular-nums hidden sm:table-cell", theme.textSecondary)}>
                              {product.sku || "—"}
                            </TableCell>
                            <TableCell>
                              <div className="flex flex-col gap-0.5">
                                <div className="flex items-center gap-2">
                                  <Package className={cn("h-4 w-4 shrink-0", isLowStock ? "text-orange-500" : theme.textSecondary)} />
                                  <span className={cn("font-medium text-sm", theme.textPrimary)}>{product.name}</span>
                                  {!product.image_url && (
                                    <span title="Sem imagem" className={cn("inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9px] font-semibold", isDark ? "bg-yellow-500/15 text-yellow-400" : "bg-yellow-100 text-yellow-700")}>
                                      <ImagePlus className="h-3 w-3" />
                                    </span>
                                  )}
                                </div>
                                {matchedSerialsByProduct[product.id] && (
                                  <div className="flex flex-wrap gap-1 mt-0.5 ml-6">
                                    {matchedSerialsByProduct[product.id].map((sn) => (
                                      <Badge 
                                        key={sn} 
                                        variant="outline" 
                                        className={cn(
                                          "text-[9px] px-1 py-0 h-3.5 border-accent/30 text-accent",
                                          isDark ? "bg-accent/10" : "bg-accent/5"
                                        )}
                                      >
                                        SN: {sn}
                                      </Badge>
                                    ))}
                                  </div>
                                )}
                                {searchTerm && searchTerm.length >= 2 && !matchedSerialsByProduct[product.id] && (() => {
                                  // Find if this product belongs to any kit that matches the search
                                  const matchingKits = (assembledKitInstances || []).filter(inst => {
                                    const kitId = (inst as any).kit_id;
                                    const kitProduct = products?.find(p => p.id === kitId);
                                    if (!kitProduct) return false;
                                    const term = searchTerm.toLowerCase();
                                    return kitProduct.name.toLowerCase().includes(term) || 
                                           kitProduct.sku?.toLowerCase().includes(term) ||
                                           kitProduct.barcode?.includes(searchTerm);
                                  });

                                  if (matchingKits.length > 0) {
                                    const totalInMatchingKits = matchingKits.reduce((acc, inst) => {
                                      const items = (inst as any).product_kits?.product_kit_items;
                                      const item = items?.find((i: any) => i.product_id === product.id);
                                      return acc + (item ? Number(item.quantity) : 0);
                                    }, 0);

                                    if (totalInMatchingKits > 0) {
                                      return (
                                        <div className="mt-0.5 ml-6">
                                          <Badge 
                                            variant="outline" 
                                            className={cn(
                                              "text-[9px] px-1 py-0 h-3.5 border-amber-500/30 text-amber-500",
                                              isDark ? "bg-amber-500/10" : "bg-amber-500/5"
                                            )}
                                          >
                                            Em kit buscado: {totalInMatchingKits} un
                                          </Badge>
                                        </div>
                                      );
                                    }
                                  }
                                  return null;
                                })()}
                              </div>
                            </TableCell>
                            <TableCell className={cn("text-right tabular-nums hidden sm:table-cell", isDark ? "text-[#5b9bd5]" : "text-slate-500")}>
                              <div className="flex flex-col items-end leading-tight">
                                <span>{(totalExistente * Number(product.cost || 0)).toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}</span>
                                <span className={cn("text-[10px]", theme.textSecondary)}>un. R$ {Number(product.cost || 0).toFixed(2)}</span>
                              </div>
                            </TableCell>
                            <TableCell className={cn("text-right tabular-nums hidden sm:table-cell", isDark ? "text-emerald-400" : "text-emerald-600")}>
                              <div className="flex flex-col items-end leading-tight">
                                <span>{(totalExistente * Number(product.price || 0)).toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}</span>
                                <span className={cn("text-[10px]", theme.textSecondary)}>un. R$ {Number(product.price || 0).toFixed(2)}</span>
                              </div>
                            </TableCell>

                            <TableCell className="text-right whitespace-nowrap">
                              <div className="flex flex-col items-end gap-0.5 leading-tight">
                                <div className={cn(
                                  "text-sm font-bold tabular-nums",
                                  isLowStock ? "text-destructive" : (isDark ? "text-white" : "text-[#1e3a5f]")
                                )}>
                                  {hasSerials ? (snAvailableCount + (productsInKits[product.id] || 0)) : (stockQty + inKits)} {product.unit?.toUpperCase() || "UN"} total
                                </div>
                                <div className="flex items-center gap-1.5 text-[11px] font-medium tabular-nums flex-wrap justify-end">
                                  <span className={theme.textSecondary}>
                                    {hasSerials ? (snAvailableCount) : stockQty} un
                                  </span>
                                  {reservedQty > 0 && (
                                    <>
                                      <span className={cn("opacity-30", theme.textSecondary)}>·</span>
                                      <span className={isDark ? "text-orange-400" : "text-orange-600"} title="Reservado em separação">
                                        🔒 {reservedQty} reservado
                                      </span>
                                      <span className={cn("opacity-30", theme.textSecondary)}>·</span>
                                      <span className={isDark ? "text-sky-400" : "text-sky-600"}>
                                        {disponivelQty} disponível
                                      </span>
                                    </>
                                  )}

                                  {inKits > 0 && (
                                    <>
                                      <span className={cn("opacity-30", theme.textSecondary)}>·</span>
                                      <TooltipProvider>
                                        <Tooltip>
                                          <TooltipTrigger asChild>
                                            <div className={cn(
                                              "cursor-help",
                                              isDark ? "text-yellow-400" : "text-amber-600"
                                            )}>
                                              🟡 {inKits} em composições
                                            </div>
                                          </TooltipTrigger>
                                          <TooltipContent side="left" className="p-3">
                                            <div className="flex flex-col gap-1.5">
                                              <span className="font-bold border-b border-white/10 pb-1">Composição em kits, conjuntos, etc.</span>
                                              {(() => {
                                                const kitStats: Record<string, { count: number; qtyPerKit: number; kitName: string }> = {};
                                                
                                                // 1. Assembled instances
                                                (assembledKitInstances || []).filter(inst => {
                                                  const items = (inst as any).product_kits?.product_kit_items;
                                                  return items?.some((i: any) => i.product_id === product.id);
                                                }).forEach(inst => {
                                                  const kitId = (inst as any).kit_id;
                                                  const kitProduct = products?.find(p => p.id === kitId);
                                                  const items = (inst as any).product_kits?.product_kit_items;
                                                  const item = items?.find((i: any) => i.product_id === product.id);
                                                  const qty = item ? Number(item.quantity) : 0;
                                                  
                                                  if (!kitStats[kitId]) {
                                                    kitStats[kitId] = { 
                                                      count: 0, 
                                                      qtyPerKit: qty, 
                                                      kitName: kitProduct?.name || "Kit Desconhecido" 
                                                    };
                                                  }
                                                  kitStats[kitId].count += 1;
                                                });

                                                // 2. Virtual instances from unit='kit' or 'conjunto' products
                                                const kitProducts = products?.filter(p => (['kit', 'kt', 'conjunto', 'cj'].includes(p.unit?.toLowerCase() || '')) && Number(p.stock_quantity) > 0);
                                                if (kitProducts && kitProducts.length > 0 && kitTemplatesWithItems) {
                                                  for (const kp of kitProducts) {
                                                    const template = kitTemplatesWithItems.find(t => t.sku === kp.sku);
                                                    if (template && Array.isArray(template.product_kit_items)) {
                                                      const item = template.product_kit_items.find((i: any) => i.product_id === product.id);
                                                      if (item) {
                                                        const kitId = template.id;
                                                        if (!kitStats[kitId]) {
                                                          kitStats[kitId] = {
                                                            count: Number(kp.stock_quantity),
                                                            qtyPerKit: Number(item.quantity),
                                                            kitName: kp.name
                                                          };
                                                        } else {
                                                          kitStats[kitId].count += Number(kp.stock_quantity);
                                                        }
                                                      }
                                                    }
                                                  }
                                                }

                                                return (
                                                  <div className="flex flex-col gap-1">
                                                    {Object.values(kitStats).map(stat => (
                                                      <div key={stat.kitName} className="text-xs text-muted-foreground">
                                                        • {stat.count} un &times; {stat.qtyPerKit} = <span className="text-foreground font-medium">{stat.count * stat.qtyPerKit} {product.unit?.toUpperCase() || "UN"}</span>
                                                        <div className="text-[10px] ml-2 opacity-70">{stat.kitName}</div>
                                                      </div>
                                                    ))}
                                                    <div className="mt-1 pt-1 border-t border-white/10 font-bold flex justify-between">
                                                      <span>Total em composições:</span>
                                                      <span>{inKits} {product.unit?.toUpperCase() || "UN"}</span>
                                                    </div>
                                                  </div>
                                                );
                                              })()}
                                            </div>
                                          </TooltipContent>
                                        </Tooltip>
                                      </TooltipProvider>
                                    </>
                                  )}
                                </div>
                              </div>
                            </TableCell>
                            <TableCell className="hidden md:table-cell">
                              {(() => {
                                const parts = [
                                  product.corredor,
                                  product.lado,
                                  product.prateleira,
                                  product.nivel_prateleira,
                                  product.bloco_prateleira,
                                ].filter(Boolean);
                                return parts.length > 0 ? (
                                  <span className={cn("text-xs font-semibold", isDark ? "text-pink-400" : "text-pink-600")}>
                                    {parts.join(", ")}
                                  </span>
                                ) : (
                                  <span className={cn("text-xs", theme.textSecondary)}>—</span>
                                );
                              })()}
                            </TableCell>
                            <TableCell className="hidden sm:table-cell">
                              {product.active ? (
                                <span className={cn("text-xs font-medium", isDark ? "text-emerald-400" : "text-emerald-600")}>Ativo</span>
                              ) : (
                                <span className={cn("text-xs font-medium", theme.textSecondary)}>Inativo</span>
                              )}
                            </TableCell>
                          </TableRow>
                          {isExpanded && (
                            <TableRow key={`${product.id}-details`} className={cn(
                              isDark ? "bg-white/[0.02] border-white/10" : "bg-slate-50/80",
                              "hover:bg-transparent"
                            )}>
                              <TableCell colSpan={canManageStock ? 9 : 8} className="p-0 border-b-0">
                                <div className="px-6 py-3 space-y-2">
                                  <div className={cn("grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-1.5 text-xs")}>
                                    <div><span className={theme.textSecondary}>SKU/SN:</span> <span className={theme.textPrimary}>{product.sku || "—"}</span></div>
                                    <div><span className={theme.textSecondary}>Barras:</span> <span className={theme.textPrimary}>{product.barcode || "—"}</span></div>
                                    <div><span className={theme.textSecondary}>NCM:</span> <span className={cn("font-mono", theme.textPrimary)}>{product.ncm || "—"}</span></div>
                                    <div><span className={theme.textSecondary}>CFOP:</span> <span className={cn("font-mono", theme.textPrimary)}>{product.cfop || "—"}</span></div>
                                    <div><span className={theme.textSecondary}>Preço:</span> <span className={isDark ? "text-white" : "text-[#1e3a5f]"}>R$ {Number(product.price).toFixed(2)}</span></div>
                                    <div><span className={theme.textSecondary}>Custo:</span> <span className={theme.textPrimary}>R$ {Number(product.cost).toFixed(2)}</span></div>
                                    <div><span className={theme.textSecondary}>Desc. Fixo:</span> <span className={theme.textPrimary}>{Number(product.fixed_discount_percentage || 0)}%</span></div>
                                    <div><span className={theme.textSecondary}>{getTrustLevelDisplay("bronze", extractTrustConfig(selectedCompany?.configuracoes)).emoji} {getTrustLevelDisplay("bronze", extractTrustConfig(selectedCompany?.configuracoes)).label}:</span> <span className={cn(isDark ? "text-orange-400" : "text-orange-600")}>R$ {Number(product.price_bronze || 0).toFixed(2)}</span></div>
                                    <div><span className={theme.textSecondary}>{getTrustLevelDisplay("prata", extractTrustConfig(selectedCompany?.configuracoes)).emoji} {getTrustLevelDisplay("prata", extractTrustConfig(selectedCompany?.configuracoes)).label}:</span> <span className={cn(isDark ? "text-gray-300" : "text-gray-500")}>R$ {Number(product.price_prata || 0).toFixed(2)}</span></div>
                                    <div><span className={theme.textSecondary}>{getTrustLevelDisplay("ouro", extractTrustConfig(selectedCompany?.configuracoes)).emoji} {getTrustLevelDisplay("ouro", extractTrustConfig(selectedCompany?.configuracoes)).label}:</span> <span className={cn(isDark ? "text-yellow-400" : "text-yellow-600")}>R$ {Number(product.price_ouro || 0).toFixed(2)}</span></div>
                                    <div><span className={theme.textSecondary}>Mín:</span> <span className={theme.textPrimary}>{Number(product.min_stock)} {product.unit}</span></div>
                                    <div className="col-span-2 sm:col-span-4 mt-2 border-t border-white/5 pt-2">
                                      <div className="flex flex-col gap-2">
                                        <div className="flex items-center gap-4">
                                          <div className="flex flex-col">
                                            <span className={theme.textSecondary}>Estoque em un:</span>
                                            <span className={cn("font-bold text-sm", isDark ? "text-emerald-400" : "text-emerald-600")}>
                                              {stockQty} un
                                            </span>
                                          </div>
                                          <div className="flex flex-col">
                                            <span className={theme.textSecondary}>Representado em composições:</span>
                                            <span className={cn("font-bold text-sm", isDark ? "text-amber-400" : "text-amber-600")}>
                                              {inKits} un
                                            </span>
                                          </div>
                                        </div>
                                        
                                        {(() => {
                                          // 1. Assembled instances
                                          const kitsUsingThis = (assembledKitInstances || []).filter(inst => {
                                            const items = (inst as any).product_kits?.product_kit_items;
                                            return items?.some((i: any) => i.product_id === product.id);
                                          });
                                          
                                          // 2. Virtual instances from unit='kit' or 'conjunto' products
                                          const kitProducts = products?.filter(p => (['kit', 'kt', 'conjunto', 'cj'].includes(p.unit?.toLowerCase() || '')) && Number(p.stock_quantity) > 0);
                                          const virtualKitsUsingThis: any[] = [];
                                          
                                          if (kitProducts && kitProducts.length > 0 && kitTemplatesWithItems) {
                                            for (const kp of kitProducts) {
                                              const template = kitTemplatesWithItems.find(t => t.sku === kp.sku);
                                              if (template && Array.isArray(template.product_kit_items)) {
                                                const item = template.product_kit_items.find((i: any) => i.product_id === product.id);
                                                if (item) {
                                                  virtualKitsUsingThis.push({
                                                    kit_id: template.id,
                                                    kitName: kp.name,
                                                    count: Number(kp.stock_quantity),
                                                    qtyPerKit: Number(item.quantity)
                                                  });
                                                }
                                              }
                                            }
                                          }
                                          
                                          const kitStats: Record<string, { count: number; qtyPerKit: number; kitName: string }> = {};
                                          
                                          // Add assembled stats
                                          kitsUsingThis.forEach(inst => {
                                            const kitId = (inst as any).kit_id;
                                            const kitProduct = products?.find(p => p.id === kitId);
                                            const items = (inst as any).product_kits?.product_kit_items;
                                            const item = items?.find((i: any) => i.product_id === product.id);
                                            const qty = item ? Number(item.quantity) : 0;
                                            
                                            if (!kitStats[kitId]) {
                                              kitStats[kitId] = { 
                                                count: 0, 
                                                qtyPerKit: qty, 
                                                kitName: kitProduct?.name || "Kit Desconhecido" 
                                              };
                                            }
                                            kitStats[kitId].count += 1;
                                          });

                                          // Add virtual stats
                                          virtualKitsUsingThis.forEach(v => {
                                            if (!kitStats[v.kit_id]) {
                                              kitStats[v.kit_id] = {
                                                count: v.count,
                                                qtyPerKit: v.qtyPerKit,
                                                kitName: v.kitName
                                              };
                                            } else {
                                              kitStats[v.kit_id].count += v.count;
                                            }
                                          });
                                          
                                          if (Object.keys(kitStats).length > 0) {
                                            return (
                                              <div className="flex flex-col gap-1.5 ml-2">
                                                <span className={cn("text-[10px] font-medium uppercase tracking-wider", theme.textSecondary)}>
                                                  Composições Relacionadas (kits, conjuntos, caixas, etc.):
                                                </span>
                                                <div className="flex flex-wrap gap-2">
                                                  {Object.values(kitStats).map(stat => (
                                                    <Badge 
                                                      key={stat.kitName}
                                                      variant="outline" 
                                                      className={cn(
                                                        "text-[10px] px-2 py-0.5 h-auto border-amber-500/20 flex flex-col items-start gap-0.5",
                                                        isDark ? "bg-amber-500/5 text-amber-300" : "bg-amber-500/5 text-amber-700"
                                                      )}
                                                    >
                                                      <span className="font-bold">{stat.kitName}</span>
                                                      <span className="text-[9px] opacity-80">
                                                        {stat.count} un &times; {stat.qtyPerKit} = {stat.count * stat.qtyPerKit} {product.unit}
                                                      </span>
                                                    </Badge>
                                                  ))}
                                                </div>
                                              </div>
                                            );
                                          }
                                          return null;
                                        })()}
                                      </div>
                                    </div>
                                    <div><span className={theme.textSecondary}>Avaria:</span> <span className={cn(isDark ? "text-orange-400" : "text-orange-600")}>{serialDamagedCountByProduct[product.id] || 0}</span></div>
                                  </div>
                                  {canManageStock && (
                                    <div className="flex gap-1.5 pt-1 flex-wrap">
                                      <Button variant="outline" size="sm" onClick={() => handleEditProduct(product)} className={cn("h-8 text-[11px]", isDark && "bg-[#1e3050] border-white/15 text-white hover:bg-[#253d5e]")}>
                                        <Pencil className="h-3 w-3 mr-1" />Editar
                                      </Button>
                                      <Button variant="outline" size="sm" onClick={() => handleDuplicateProduct(product)} className={cn("h-8 text-[11px]", isDark && "bg-[#1e3050] border-white/15 text-white hover:bg-[#253d5e]")}>
                                        <Copy className="h-3 w-3 mr-1" />Copiar
                                      </Button>
                                      <Button variant="destructive" size="sm" onClick={(e) => { e.stopPropagation(); handleDeleteProduct(product); }} className="h-8 text-[11px]">
                                        <Trash2 className="h-3 w-3 mr-1" />Deletar Permanentemente
                                      </Button>
                                      <Button variant="outline" size="sm" onClick={(e) => { e.stopPropagation(); handleDeleteProduct(product, true); }} className={cn("h-8 text-[11px] border-amber-500/50 text-amber-600 hover:bg-amber-500/10", isDark && "bg-[#1e3050] text-amber-400")}>
                                        <Replace className="h-3 w-3 mr-1" />Deletar e Substituir
                                      </Button>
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
              {totalPages > 1 && (
                <div className={cn(
                  "flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 border-t",
                  isDark ? "border-white/10" : "border-border"
                )}>
                  <span className={cn("text-sm tabular-nums", isDark ? "text-white/50" : "text-muted-foreground")}>
                    {sortedProducts!.length} produto{sortedProducts!.length !== 1 ? "s" : ""} · Página <strong className={isDark ? "text-white" : "text-foreground"}>{currentPage}</strong> de {totalPages}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      className={cn(
                        "h-8 px-3 text-sm font-medium rounded-md border transition-colors disabled:opacity-40",
                        isDark
                          ? "bg-transparent border-white/20 text-white/80 hover:bg-white/10"
                          : "bg-transparent border-border text-foreground hover:bg-muted"
                      )}
                      disabled={currentPage <= 1}
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    >
                      ← Anterior
                    </button>
                    {Array.from({ length: totalPages }, (_, i) => i + 1)
                      .filter((p) => p === 1 || p === totalPages || Math.abs(p - currentPage) <= 2)
                      .reduce<(number | string)[]>((acc, p, idx, arr) => {
                        if (idx > 0 && p - (arr[idx - 1] as number) > 1) acc.push("...");
                        acc.push(p);
                        return acc;
                      }, [])
                      .map((p, idx) =>
                        p === "..." ? (
                          <span key={`e${idx}`} className={cn("text-sm px-1 select-none", isDark ? "text-white/40" : "text-muted-foreground")}>…</span>
                        ) : (
                          <button
                            key={p}
                            className={cn(
                              "h-8 w-8 text-sm font-semibold rounded-md border transition-colors",
                              p === currentPage
                                ? "bg-primary text-primary-foreground border-primary shadow-md"
                                : isDark
                                  ? "bg-transparent border-white/20 text-white/80 hover:bg-white/10"
                                  : "bg-transparent border-border text-foreground hover:bg-muted"
                            )}
                            onClick={() => setCurrentPage(p as number)}
                          >
                            {p}
                          </button>
                        )
                      )}
                    <button
                      className={cn(
                        "h-8 px-3 text-sm font-medium rounded-md border transition-colors disabled:opacity-40",
                        isDark
                          ? "bg-transparent border-white/20 text-white/80 hover:bg-white/10"
                          : "bg-transparent border-border text-foreground hover:bg-muted"
                      )}
                      disabled={currentPage >= totalPages}
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    >
                      Próxima →
                    </button>
                  </div>
                </div>
              )}
              </>
              ) : (
                <p className={cn("text-center py-8", theme.textSecondary)}>Nenhum produto encontrado</p>
              )}
            </Card>
        </TabsContent>

        <TabsContent value="controle_sn" className="mt-4">
          {selectedCompany?.id && <StandaloneSerialsTab companyId={selectedCompany.id} />}
        </TabsContent>



        <TabsContent value="movimentacoes" className="mt-4">
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2 items-end">
              <div className="flex-1 min-w-[150px] max-w-[250px]">
                <Label className={cn("text-xs mb-1 block", theme.textSecondary)}>Produto</Label>
                <div className="relative">
                  <Search className={cn("absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5", theme.textSecondary)} />
                  <Input
                    placeholder="Buscar produto..."
                    value={movFilterProduct}
                    onChange={(e) => setMovFilterProduct(e.target.value)}
                    className={cn("h-8 pl-7 text-xs", theme.inputBg, theme.border, theme.textPrimary)}
                  />
                </div>
              </div>
              <div className="min-w-[130px]">
                <Label className={cn("text-xs mb-1 block", theme.textSecondary)}>Tipo</Label>
                <Select value={movFilterType} onValueChange={setMovFilterType}>
                  <SelectTrigger className={cn("h-8 text-xs", theme.inputBg, theme.border, theme.textPrimary)}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                    <SelectItem value="all" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>Todos</SelectItem>
                    <SelectItem value="controle_sn" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>Controle de SN</SelectItem>

                    <SelectItem value="entrada" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>Entrada</SelectItem>
                    <SelectItem value="saida" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>Saída</SelectItem>
                    <SelectItem value="compra" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>Compra</SelectItem>
                    <SelectItem value="venda" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>Venda</SelectItem>
                    <SelectItem value="ajuste" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>Ajuste</SelectItem>
                    <SelectItem value="importacao" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>Importação</SelectItem>
                    <SelectItem value="mover" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>Mover</SelectItem>
                    <SelectItem value="copiar" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>Cópia</SelectItem>
                    <SelectItem value="emprestimo" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>Empréstimo</SelectItem>
                    <SelectItem value="devolucao_emprestimo" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>Dev. Empréstimo</SelectItem>
                    <SelectItem value="edicao" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>Edição de Produto</SelectItem>
                    <SelectItem value="criacao" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>Criação de Produto</SelectItem>
                    <SelectItem value="exclusao" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>Exclusão de Produto</SelectItem>
                    <SelectItem value="retorno" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>Retorno de Mercadoria</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {Object.keys(movementUsersMap).length > 0 && (
                <div className="min-w-[140px]">
                  <Label className={cn("text-xs mb-1 block", theme.textSecondary)}>Usuário</Label>
                  <Select value={movFilterUser} onValueChange={setMovFilterUser}>
                    <SelectTrigger className={cn("h-8 text-xs", theme.inputBg, theme.border, theme.textPrimary)}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                      <SelectItem value="all" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>Todos</SelectItem>
                      {Object.entries(movementUsersMap).map(([uid, name]) => (
                        <SelectItem key={uid} value={uid} className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>{name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              {(movFilterType !== "all" || movFilterProduct || movFilterUser !== "all") && (
                <Button
                  variant="ghost"
                  size="sm"
                  className={cn("h-8 text-xs text-destructive")}
                  onClick={() => { setMovFilterType("all"); setMovFilterProduct(""); setMovFilterUser("all"); }}
                >
                  <X className="h-3 w-3 mr-1" /> Limpar
                </Button>
              )}
              <div className="ml-auto flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className={cn("h-8 text-xs gap-1.5", theme.inputBg, theme.border, theme.textPrimary)}
                  onClick={() => refetchMovements()}
                  disabled={movementsFetching}
                >
                  <RefreshCw className={cn("h-3.5 w-3.5", movementsFetching && "animate-spin")} />
                  Atualizar
                </Button>
                <span className={cn("text-xs tabular-nums", theme.textSecondary)}>
                  {filteredMovements.length} registro{filteredMovements.length !== 1 ? "s" : ""}
                </span>
              </div>
            </div>

            {movementsLoading ? (
              <p className={cn("text-center py-8", theme.textSecondary)}>Carregando...</p>
            ) : filteredMovements.length > 0 ? (
              <>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className={cn(isDark && "border-white/10")}>
                        <TableHead className={theme.textSecondary}>{t.movDateCol}</TableHead>
                        <TableHead className={theme.textSecondary}>{t.movProductCol}</TableHead>
                        <TableHead className={cn("hidden sm:table-cell", theme.textSecondary)}>{t.movTypeCol}</TableHead>
                        <TableHead className={cn("text-right", theme.textSecondary)}>{t.movQtyCol}</TableHead>
                        <TableHead className={cn("hidden md:table-cell", theme.textSecondary)}>Usuário</TableHead>
                        <TableHead className={cn("hidden sm:table-cell", theme.textSecondary)}>{t.movNotesCol}</TableHead>
                        {canManageStock && <TableHead className={cn("text-right", theme.textSecondary)}>{t.movActionsCol}</TableHead>}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {paginatedMovements.map((mov) => (
                        <TableRow key={mov.id} className={cn(isDark && "border-white/10", theme.tableRowHover)}>
                          <TableCell className={cn("whitespace-nowrap text-xs", theme.textPrimary)}>
                            {format(new Date(mov.created_at), "dd/MM/yy HH:mm", { locale: ptBR })}
                          </TableCell>
                          <TableCell className={cn("text-sm", theme.textPrimary)}>{mov.products?.name}</TableCell>
                          <TableCell className="hidden sm:table-cell">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {getMovementIcon(mov.type)}
                              <span className={cn("text-xs", theme.textPrimary)}>{getMovementLabel(mov.type)}</span>
                              {String((mov as any).notes || "").startsWith("[Controle de SN]") && (
                                <Badge variant="outline" className="text-[10px] px-1 py-0 bg-sky-500/10 text-sky-500 border-sky-500/30">
                                  Controle de SN
                                </Badge>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="text-right">
                            {Number(mov.quantity) === 0 ? (
                              <span className={cn("text-sm tabular-nums", theme.textSecondary)}>—</span>
                            ) : (
                            <span className={cn("text-sm font-semibold tabular-nums", Number(mov.quantity) > 0 ? (isDark ? "text-green-400" : "text-green-600") : (isDark ? "text-red-400" : "text-red-600"))}>
                              {Number(mov.quantity) > 0 ? "+" : ""}{Number(mov.quantity)}
                            </span>
                            )}
                          </TableCell>

                          <TableCell className={cn("hidden md:table-cell text-xs", theme.textSecondary)}>
                            {mov.created_by ? (movementUsersMap[mov.created_by] || "-") : "-"}
                          </TableCell>
                          <TableCell className={cn("hidden sm:table-cell max-w-[360px] text-xs whitespace-pre-wrap break-words align-top", theme.textSecondary)} title={mov.notes || ""}>{mov.notes || "-"}</TableCell>
                          {canManageStock && (
                            <TableCell className="text-right">
                              <div className="flex justify-end gap-1">
                                <Button variant="ghost" size="icon" onClick={() => handleEditMovement(mov)} className={cn("h-7 w-7", isDark && "text-white hover:bg-white/10")}>
                                  <Pencil className="h-3.5 w-3.5" />
                                </Button>
                                <Button variant="ghost" size="icon" onClick={() => setDeleteMovement(mov)} className={cn("h-7 w-7", isDark && "hover:bg-white/10")}>
                                  <Trash2 className="h-3.5 w-3.5 text-destructive" />
                                </Button>
                              </div>
                            </TableCell>
                          )}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                {movTotalPages > 1 && (
                  <div className="flex items-center justify-center gap-1 pt-2">
                    <Button
                      variant="outline"
                      size="icon"
                      className={cn("h-8 w-8", theme.inputBg, theme.border, theme.textPrimary)}
                      disabled={movPage <= 1}
                      onClick={() => setMovPage((p) => Math.max(1, p - 1))}
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </Button>
                    {Array.from({ length: movTotalPages }, (_, i) => i + 1)
                      .filter((p) => p === 1 || p === movTotalPages || Math.abs(p - movPage) <= 2)
                      .reduce<(number | string)[]>((acc, p, idx, arr) => {
                        if (idx > 0 && p - (arr[idx - 1] as number) > 1) acc.push("...");
                        acc.push(p);
                        return acc;
                      }, [])
                      .map((p, idx) =>
                        p === "..." ? (
                          <span key={`e${idx}`} className={cn("px-1 text-xs", theme.textSecondary)}>...</span>
                        ) : (
                          <Button
                            key={p}
                            variant={movPage === p ? "default" : "outline"}
                            size="icon"
                            className={cn(
                              "h-8 w-8 text-xs",
                              movPage === p
                                ? ""
                                : cn(theme.inputBg, theme.border, theme.textPrimary)
                            )}
                            onClick={() => setMovPage(p as number)}
                          >
                            {p}
                          </Button>
                        )
                      )}
                    <Button
                      variant="outline"
                      size="icon"
                      className={cn("h-8 w-8", theme.inputBg, theme.border, theme.textPrimary)}
                      disabled={movPage >= movTotalPages}
                      onClick={() => setMovPage((p) => Math.min(movTotalPages, p + 1))}
                    >
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                )}
              </>
            ) : (
              <p className={cn("text-center py-8", theme.textSecondary)}>
                {movements && movements.length > 0 ? "Nenhuma movimentação encontrada com os filtros aplicados" : "Nenhuma movimentação registrada"}
              </p>
            )}
          </div>
        </TabsContent>

        <TabsContent value="kits" className="mt-4">
          <KitManagement />
        </TabsContent>

        <TabsContent value="emprestimos" className="mt-4">
          <MercadoriasEmprestadasTab />
        </TabsContent>

        <TabsContent value="baixo_estoque" className="mt-4 space-y-4">
          <div className="flex justify-between items-center">
            <h3 className={cn("text-lg font-semibold", theme.textPrimary)}>Produtos com Baixo Estoque</h3>
            <Button
              size="sm"
              onClick={() => {
                const rows = lowStockProducts.map(p => {
                  const currentStock = Number(p.stock_quantity || 0) + (productsInKits[p.id] || 0);
                  const unit = p.unit || "un";
                  return {
                    "Produto": p.name,
                    "SKU": p.sku || "-",
                    "Estoque Atual": `${currentStock} ${unit}`,
                    "Estoque Mínimo": `${p.min_stock || 0} ${unit}`,
                    "Status": currentStock === 0 ? "ESGOTADO" : "BAIXO",
                  };
                });
                const ws = XLSX.utils.json_to_sheet(rows);
                ws["!cols"] = [{ wch: 60 }, { wch: 22 }, { wch: 16 }, { wch: 16 }, { wch: 12 }];
                const wb = XLSX.utils.book_new();
                XLSX.utils.book_append_sheet(wb, ws, "Baixo Estoque");
                XLSX.writeFile(wb, `relatorio_baixo_estoque_${format(new Date(), "ddMMyyyy")}.xlsx`);
              }}
              className={cn(theme.accentBg, "text-white")}
            >
              <Download className="h-4 w-4 mr-2" />
              Gerar Relatório
            </Button>
          </div>

          <div className={cn("rounded-xl border", isDark ? "bg-[#111111]/50 border-white/10" : "bg-white border-slate-200")}>
            <Table>
              <TableHeader>
                <TableRow className={isDark ? "hover:bg-white/5 border-white/10" : ""}>
                  <TableHead className={theme.textSecondary}>Produto</TableHead>
                  <TableHead className={theme.textSecondary}>SKU/SN</TableHead>
                  <TableHead className={theme.textSecondary}>Estoque Atual</TableHead>
                  <TableHead className={theme.textSecondary}>Estoque Mínimo</TableHead>
                  <TableHead className={theme.textSecondary}>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {lowStockProducts.map((p) => {
                  const currentStock = Number(p.stock_quantity) + (productsInKits[p.id] || 0);
                  return (
                    <TableRow key={p.id} className={isDark ? "hover:bg-white/5 border-white/10" : ""}>
                      <TableCell className={cn("font-medium", theme.textPrimary)}>{p.name}</TableCell>
                      <TableCell className={theme.textSecondary}>{p.sku || "-"}</TableCell>
                      <TableCell className={cn("font-bold", currentStock === 0 ? "text-red-500" : "text-orange-500")}>
                        {currentStock} {p.unit}
                      </TableCell>
                      <TableCell className={theme.textSecondary}>{p.min_stock || 0} {p.unit}</TableCell>
                      <TableCell>
                        <Badge variant={currentStock === 0 ? "destructive" : "secondary"} className={cn("text-[10px] uppercase", currentStock > 0 && "bg-orange-500/20 text-orange-600 border-orange-500/30")}>
                          {currentStock === 0 ? "Esgotado" : "Baixo"}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  );
                })}
                {lowStockProducts.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                      Nenhum produto com baixo estoque no momento.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>


        <TabsContent value="configuracoes" className="mt-4 space-y-6">
          <ProductCategoriesManager />
          <ProductColorsManager />
          <ProductModelsManager />
          <StockLocationManager />
        </TabsContent>
        </Tabs>
      </div>

      {/* Product Edit Dialog */}
      <Dialog open={productDialogOpen} onOpenChange={(open) => {
        if (!open) {
          const hasChanges = JSON.stringify(productForm) !== JSON.stringify(initialForm);
          if (hasChanges) {
            if (!confirm("Deseja mesmo fechar o formulário? As alterações não salvas serão perdidas.")) {
              return;
            }
          }
          setProductDialogOpen(false);
          setSelectedTransferSerials([]);
          setTransferTargetId("");
        } else {
          setProductDialogOpen(true);
        }
      }}>
        <DialogContent 
          className={cn("w-[95vw] max-w-2xl max-h-[90vh] overflow-y-auto", isDark && "bg-[#161b22] border-white/10")}
          onPointerDownOutside={(e) => e.preventDefault()}
          onEscapeKeyDown={(e) => e.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle className={theme.textPrimary}>{productForm.id ? "Editar Produto" : "Novo Produto"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmitProduct}>
            <Tabs 
              value={productDialogTab} 
              onValueChange={(v) => {
                setProductDialogTab(v);
                if (v !== "transferir") setSelectedTransferSerials([]);
              }} 
              className="w-full"
            >
              <ReorderableTabsList groupKey="PDVEstoque_2" className={cn("grid w-full", productForm.id && transferTargets.length > 0 ? "grid-cols-5" : "grid-cols-4", isDark && "bg-[#111111]")}>
                <TabsTrigger value="geral" className={cn("text-[11px]", isDark && "data-[state=active]:bg-[#1e3a5f] data-[state=active]:text-white")}>Geral</TabsTrigger>
                <TabsTrigger value="localizacao" className={cn("text-[11px]", isDark && "data-[state=active]:bg-[#1e3a5f] data-[state=active]:text-white")}>Local</TabsTrigger>
                <TabsTrigger value="fiscal" className={cn("text-[11px]", isDark && "data-[state=active]:bg-[#1e3a5f] data-[state=active]:text-white")}>Fiscal</TabsTrigger>
                <TabsTrigger value="seriais" className={cn("text-[11px]", isDark && "data-[state=active]:bg-[#1e3a5f] data-[state=active]:text-white")}>
                  Séries {productSerials?.length ? `(${productSerials.length})` : ""}
                </TabsTrigger>
                {productForm.id && transferTargets.length > 0 && (
                  <TabsTrigger value="transferir" className={cn("text-[11px]", isDark && "data-[state=active]:bg-[#1e3a5f] data-[state=active]:text-white")}>
                    <ArrowRightLeft className="h-3 w-3 mr-1" />Transferir
                  </TabsTrigger>
                )}
              </ReorderableTabsList>

              <TabsContent value="geral" className="space-y-4 mt-4">
                <div className="space-y-2">
                  <Label className={theme.textSecondary}>Imagens do Produto</Label>
                  <div className="flex items-start gap-3 flex-wrap">
                    {productForm.image_url ? (
                      <div className="relative w-20 h-20 rounded-lg overflow-hidden border border-white/20">
                        <img src={productForm.image_url} alt="Principal" className="w-full h-full object-cover" loading="lazy" />
                        <span className="absolute bottom-0 left-0 right-0 bg-black/60 text-white text-[8px] text-center py-0.5 font-medium">Principal</span>
                        <button
                          type="button"
                          onClick={() => setProductForm({ ...productForm, image_url: "" })}
                          className="absolute top-1 right-1 bg-black/60 text-white rounded-full p-0.5 hover:bg-black/80"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ) : (
                      <label className={cn(
                        "w-20 h-20 rounded-lg border-2 border-dashed flex flex-col items-center justify-center cursor-pointer transition-opacity hover:opacity-80",
                        isDark ? "border-white/30 text-white/60" : "border-slate-300 text-slate-500"
                      )}>
                        <ImagePlus className="h-5 w-5" />
                        <span className="text-[10px] mt-1">{uploadingImage ? "Enviando..." : "Principal"}</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => handleProductImageUpload(e.target.files?.[0] || null)}
                          disabled={uploadingImage}
                        />
                      </label>
                    )}

                    {extraImages.map((img, idx) => (
                      <div key={idx} className="relative w-20 h-20 rounded-lg overflow-hidden border border-white/20">
                        <img src={img.image_url} alt={`Extra ${idx + 1}`} className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => setExtraImages((prev) => prev.filter((_, i) => i !== idx))}
                          className="absolute top-1 right-1 bg-black/60 text-white rounded-full p-0.5 hover:bg-black/80"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}

                    {extraImages.length < 5 && (
                      <label className={cn(
                        "w-20 h-20 rounded-lg border-2 border-dashed flex flex-col items-center justify-center cursor-pointer transition-opacity hover:opacity-80",
                        isDark ? "border-white/30 text-white/60" : "border-slate-300 text-slate-500"
                      )}>
                        <Plus className="h-5 w-5" />
                        <span className="text-[10px] mt-1">{uploadingExtraImage ? "Enviando..." : "Mais fotos"}</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => handleExtraImageUpload(e.target.files?.[0] || null)}
                          disabled={uploadingExtraImage}
                        />
                      </label>
                    )}
                  </div>
                  <div className="flex items-center gap-2 mt-2">
                    <Input
                      placeholder="Ou cole o link da imagem principal (URL)"
                      value={productForm.image_url}
                      onChange={(e) => setProductForm({ ...productForm, image_url: e.target.value })}
                      className={cn("text-xs h-8", isDark && "bg-[#0d1117] border-white/15 text-white placeholder:text-white/40")}
                    />
                  </div>
                  <p className={cn("text-[11px]", theme.textSecondary)}>
                    Até 6 imagens (1 principal + 5 extras). Envie arquivo ou cole um link direto.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <Switch checked={productForm.is_service} onCheckedChange={(checked) => setProductForm({ ...productForm, is_service: checked })} />
                  <Label className={theme.textPrimary}>É um serviço (sem estoque)</Label>
                </div>

                <div className="space-y-2">
                  <Label className={theme.textSecondary}>Nome interno *</Label>
                  <Input value={productForm.name} onChange={(e) => setProductForm({ ...productForm, name: e.target.value })} required className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className={theme.textSecondary}>SKU/SN</Label>
                    <Input value={productForm.sku} onChange={(e) => setProductForm({ ...productForm, sku: e.target.value })} className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                  </div>
                  <div className="space-y-2">
                    <Label className={theme.textSecondary}>Código de barras</Label>
                    <div className="flex gap-2">
                      <Input value={productForm.barcode} onChange={(e) => setProductForm({ ...productForm, barcode: e.target.value })} className={cn("flex-1", theme.inputBg, theme.border, theme.textPrimary)} />
                      <BarcodeScanner onScan={(barcode) => setProductForm({ ...productForm, barcode })} />
                    </div>
                  </div>
                </div>



                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className={theme.textSecondary}>Preço de Venda (R$)</Label>
                    <Input type="number" min="0" step="0.01" value={productForm.price} onChange={(e) => setProductForm({ ...productForm, price: Number(e.target.value) })} className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                  </div>
                  <div className="space-y-2">
                    <Label className={theme.textSecondary}>Desconto Fixo (%)</Label>
                    <Input type="number" min="0" max="100" step="0.1" value={productForm.fixed_discount_percentage} onChange={(e) => setProductForm({ ...productForm, fixed_discount_percentage: Number(e.target.value) })} placeholder="Ex: 30" className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                  </div>
                  <div className="space-y-2">
                    <Label className={theme.textSecondary}>Custo (R$)</Label>
                    <Input type="number" min="0" step="0.01" value={productForm.cost} onChange={(e) => setProductForm({ ...productForm, cost: Number(e.target.value) })} className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                  </div>
                </div>

                <div className={cn(
                  "p-4 rounded-xl border space-y-3",
                  isDark ? "bg-[#111111]/50 border-white/10" : "bg-slate-50 border-slate-200"
                )}>
                  <Label className={cn("text-sm font-semibold flex items-center gap-2", theme.textPrimary)}>
                    <DollarSign className="h-4 w-4" />
                    Preços por Nível de Cliente
                  </Label>
                  <p className={cn("text-xs", theme.textSecondary)}>
                    Defina preços diferenciados para cada nível de confiança do cliente.
                  </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {(["bronze", "prata", "ouro"] as const).map((key) => {
                        const lvl = getTrustLevelDisplay(key, extractTrustConfig(selectedCompany?.configuracoes));
                        const field = key === "bronze" ? "price_bronze" : key === "prata" ? "price_prata" : "price_ouro";
                        return (
                          <div key={key} className="space-y-1.5">
                            <Label className={cn("text-xs flex items-center gap-1", isDark ? lvl.textDark : lvl.textLight)}>{lvl.emoji} {lvl.label} (R$)</Label>
                            <Input type="number" min="0" step="0.01" value={productForm[field]} onChange={(e) => setProductForm({ ...productForm, [field]: Number(e.target.value) })} className={cn(theme.inputBg, theme.border, theme.textPrimary)} placeholder="0.00" />
                          </div>
                        );
                      })}
                    </div>
                </div>

                {!productForm.is_service && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label className={theme.textSecondary}>
                        Estoque Atual (total)
                        {hasSerials && <span className={cn("text-xs ml-1", isDark ? "text-yellow-300" : "text-amber-600")}>inclui kits + SN</span>}
                      </Label>
                      <Input
                        type="number" min="0" step="0.001"
                        value={productForm.stock_quantity}
                        onChange={(e) => setProductForm({ ...productForm, stock_quantity: Number(e.target.value) })}
                        disabled={hasSerials}
                        className={cn(theme.inputBg, theme.border, theme.textPrimary, hasSerials && "opacity-60")}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label className={theme.textSecondary}>Estoque Mínimo</Label>
                      <Input type="number" min="0" step="0.001" value={productForm.min_stock} onChange={(e) => setProductForm({ ...productForm, min_stock: Number(e.target.value) })} className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className={theme.textSecondary}>Unidade</Label>
                    <UnitCombobox
                      value={productForm.unit}
                      onChange={(v) => {
                        setProductForm({ ...productForm, unit: v });
                        if (!isBundleUnit(v)) setKitComponents([]);
                      }}
                      className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className={theme.textSecondary}>Categoria</Label>
                    <Select value={productForm.category_id || "none"} onValueChange={(v) => setProductForm({ ...productForm, category_id: v === "none" ? "" : v })}>
                      <SelectTrigger className={cn(theme.inputBg, theme.border, theme.textPrimary)}>
                        <SelectValue placeholder="Selecione" />
                      </SelectTrigger>
                      <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                        <SelectItem value="none" className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>Sem categoria</SelectItem>
                        {(productCategories || []).map((cat: any) => (
                          <SelectItem key={cat.id} value={cat.id} className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>
                            <span className="flex items-center gap-2">
                              {cat.color && <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: cat.color }} />}
                              {cat.name}
                            </span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {isBundleUnit(productForm.unit) && selectedCompany?.id && (
                  <KitComponentsEditor
                    companyId={selectedCompany.id}
                    value={kitComponents}
                    onChange={setKitComponents}
                    excludeProductId={productForm.id}
                    unitLabel={productForm.unit}
                  />
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {(productColors || []).length > 0 && (
                    <div className="space-y-2">
                      <Label className={theme.textSecondary}>Cor</Label>
                      <Select value={productForm.color_id || "none"} onValueChange={(v) => setProductForm({ ...productForm, color_id: v === "none" ? "" : v })}>
                        <SelectTrigger className={cn(theme.inputBg, theme.border, theme.textPrimary)}>
                          <SelectValue placeholder="Selecione a cor" />
                        </SelectTrigger>
                        <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                          <SelectItem value="none" className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>Sem cor</SelectItem>
                          {(productColors || []).map((color: any) => (
                            <SelectItem key={color.id} value={color.id} className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>
                              <span className="flex items-center gap-2">
                                <span className="w-3 h-3 rounded-full shrink-0 border border-slate-300" style={{ backgroundColor: color.hex_code }} />
                                {color.name}
                              </span>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <Switch checked={productForm.active} onCheckedChange={(checked) => setProductForm({ ...productForm, active: checked })} />
                  <Label className={theme.textPrimary}>Ativo</Label>
                </div>

                {availableModels && availableModels.length > 0 && (
                  <div className="space-y-2">
                    <Label className={theme.textSecondary}>Modelos Compatíveis {selectedModelIds.length > 0 ? `(${selectedModelIds.length})` : ""}</Label>
                    <div className="flex flex-wrap gap-3 max-h-[160px] overflow-y-auto py-1">
                      {availableModels.map((model: any) => {
                        const isSelected = selectedModelIds.includes(model.id);
                        return (
                          <button
                            key={model.id}
                            type="button"
                            onClick={() => {
                              setSelectedModelIds(prev =>
                                isSelected ? prev.filter(id => id !== model.id) : [...prev, model.id]
                              );
                            }}
                            className="flex items-center gap-2 text-left transition-colors"
                          >
                            <div className={cn(
                              "h-3.5 w-3.5 rounded-sm border-2 flex items-center justify-center shrink-0 transition-colors",
                              isSelected
                                ? (isDark ? "bg-blue-500 border-blue-500" : "bg-blue-600 border-blue-600")
                                : (isDark ? "border-white/30" : "border-slate-300")
                            )}>
                              {isSelected && <span className="text-white text-[9px]">✓</span>}
                            </div>
                            <div>
                              <p className={cn("text-xs font-medium", theme.textPrimary)}>{model.name}</p>
                              {model.category && (
                                <p className={cn("text-[10px] leading-tight", theme.textSecondary)}>{model.category}</p>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <Label className={theme.textSecondary}>Observações</Label>
                  <Textarea
                    value={productForm.observacoes ?? ""}
                    onChange={(e) => setProductForm({ ...productForm, observacoes: e.target.value })}
                    placeholder="Observações internas sobre o produto (visíveis na separação)"
                    rows={4}
                    className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                  />
                </div>
              </TabsContent>


              <TabsContent value="localizacao" className="space-y-4 mt-4">
                <p className={cn("text-sm", theme.textSecondary)}>Mapeamento físico do produto no estoque</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2 col-span-2">
                    <Label className={theme.textSecondary}>Armazém</Label>
                    <Select
                      value={productForm.warehouse_id || "none"}
                      onValueChange={(value) => setProductForm({ ...productForm, warehouse_id: value === "none" ? "" : value })}
                    >
                      <SelectTrigger className={cn(theme.inputBg, theme.border, theme.textPrimary)}>
                        <SelectValue placeholder={warehouses && warehouses.length > 0 ? "Selecione o armazém" : "Nenhum armazém cadastrado"} />
                      </SelectTrigger>
                      <SelectContent className={cn(theme.inputBg, theme.border)}>
                        <SelectItem value="none">Nenhum</SelectItem>
                        {(warehouses || []).map((warehouse: any) => (
                          <SelectItem key={warehouse.id} value={warehouse.id} className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>
                            {warehouse.nome}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {(!warehouses || warehouses.length === 0) && (
                      <p className={cn("text-[11px]", theme.textSecondary)}>
                        Cadastre um armazém na aba "Armazéns" para vincular este produto a um local.
                      </p>
                    )}
                  </div>
                  {[
                    { key: "zona" as const, label: "Zona / Setor", tipo: "zona", placeholder: "Selecione ou digite" },
                    { key: "corredor" as const, label: "Corredor", tipo: "corredor", placeholder: "Selecione ou digite" },
                    { key: "prateleira" as const, label: "Rack", tipo: "prateleira", placeholder: "Selecione ou digite" },
                    { key: "nivel_prateleira" as const, label: "Nível", tipo: "nivel", placeholder: "Selecione ou digite" },
                  ].map(({ key, label, tipo, placeholder }) => {
                    const opts = getLocationOpts(tipo);
                    return (
                      <div key={key} className="space-y-2">
                        <Label className={theme.textSecondary}>{label}</Label>
                        {opts.length > 0 ? (
                          <Select
                            value={productForm[key] || ""}
                            onValueChange={(v) => setProductForm({ ...productForm, [key]: v === "__clear__" ? "" : v })}
                          >
                            <SelectTrigger className={cn("h-9 text-sm", theme.inputBg, theme.border, theme.textPrimary)}>
                              <SelectValue placeholder={placeholder} />
                            </SelectTrigger>
                            <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                              <SelectItem value="__clear__" className={cn(isDark && "text-white/50 focus:bg-[#1e3a5f]")}>— Nenhum —</SelectItem>
                              {opts.map((o: any) => (
                                <SelectItem key={o.id} value={o.valor} className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>{o.valor}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        ) : (
                          <Input
                            value={productForm[key]}
                            onChange={(e) => setProductForm({ ...productForm, [key]: e.target.value })}
                            placeholder={placeholder}
                            className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                          />
                        )}
                      </div>
                    );
                  })}
                  <div className="space-y-2 col-span-2">
                    <Label className={theme.textSecondary}>Bloco / Posição</Label>
                    {getLocationOpts("bloco").length > 0 ? (
                      <Select
                        value={productForm.bloco_prateleira || ""}
                        onValueChange={(v) => setProductForm({ ...productForm, bloco_prateleira: v === "__clear__" ? "" : v })}
                      >
                        <SelectTrigger className={cn("h-9 text-sm", theme.inputBg, theme.border, theme.textPrimary)}>
                          <SelectValue placeholder="Selecione ou digite" />
                        </SelectTrigger>
                        <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                          <SelectItem value="__clear__" className={cn(isDark && "text-white/50 focus:bg-[#1e3a5f]")}>— Nenhum —</SelectItem>
                          {getLocationOpts("bloco").map((o: any) => (
                            <SelectItem key={o.id} value={o.valor} className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>{o.valor}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <Input
                        value={productForm.bloco_prateleira}
                        onChange={(e) => setProductForm({ ...productForm, bloco_prateleira: e.target.value })}
                        placeholder="Selecione ou digite"
                        className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                      />
                    )}
                  </div>
                  <div className="space-y-2 col-span-2">
                    <Label className={theme.textSecondary}>Lado</Label>
                    <Select
                      value={productForm.lado || ""}
                      onValueChange={(v) => setProductForm({ ...productForm, lado: v === "__clear__" ? "" : v })}
                    >
                      <SelectTrigger className={cn("h-9 text-sm", theme.inputBg, theme.border, theme.textPrimary)}>
                        <SelectValue placeholder="Selecione o lado" />
                      </SelectTrigger>
                      <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                        <SelectItem value="__clear__" className={cn(isDark && "text-white/50 focus:bg-[#1e3a5f]")}>— Nenhum —</SelectItem>
                        <SelectItem value="R" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>R (Right / Direito)</SelectItem>
                        <SelectItem value="L" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>L (Left / Esquerdo)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="border-t pt-4 mt-4">
                  <p className={cn("text-sm font-medium mb-3", theme.textPrimary)}>Dimensões e Peso</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label className={theme.textSecondary}>Peso (kg)</Label>
                      <Input type="number" step="0.01" value={productForm.peso_kg || ""} onChange={(e) => setProductForm({ ...productForm, peso_kg: parseFloat(e.target.value) || 0 })} placeholder="0.00" className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                    </div>
                    <div className="space-y-2">
                      <Label className={theme.textSecondary}>Largura (cm)</Label>
                      <Input type="number" step="0.1" value={productForm.largura_cm || ""} onChange={(e) => setProductForm({ ...productForm, largura_cm: parseFloat(e.target.value) || 0 })} placeholder="0.0" className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                    </div>
                    <div className="space-y-2">
                      <Label className={theme.textSecondary}>Altura (cm)</Label>
                      <Input type="number" step="0.1" value={productForm.altura_cm || ""} onChange={(e) => setProductForm({ ...productForm, altura_cm: parseFloat(e.target.value) || 0 })} placeholder="0.0" className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                    </div>
                    <div className="space-y-2">
                      <Label className={theme.textSecondary}>Profundidade (cm)</Label>
                      <Input type="number" step="0.1" value={productForm.profundidade_cm || ""} onChange={(e) => setProductForm({ ...productForm, profundidade_cm: parseFloat(e.target.value) || 0 })} placeholder="0.0" className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                    </div>
                  </div>
                </div>
              </TabsContent>

              <TabsContent value="fiscal" className="space-y-4 mt-4">
                <div className="space-y-2">
                  <Label className={theme.textSecondary}>Nome fiscal do produto (xProd da NF-e)</Label>
                  <Input
                    value={productForm.nome_fiscal ?? ""}
                    onChange={(e) => setProductForm({ ...productForm, nome_fiscal: e.target.value })}
                    placeholder="Descrição do item como vem na nota fiscal"
                    maxLength={120}
                    className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                  />
                  <p className={cn("text-[11px]", theme.textSecondary)}>
                    Se ficar em branco, será usado o nome interno do produto.
                  </p>
                </div>
                <div className="space-y-2">
                  <Label className={theme.textSecondary}>Código Fiscal do Produto (cProd da NF-e)</Label>
                  <Input
                    value={productForm.codigo_fiscal}
                    onChange={(e) => setProductForm({ ...productForm, codigo_fiscal: e.target.value })}
                    placeholder="Código utilizado na emissão/entrada da nota fiscal"
                    maxLength={60}
                    className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className={theme.textSecondary}>NCM</Label>
                    <Input value={productForm.ncm} onChange={(e) => setProductForm({ ...productForm, ncm: e.target.value })} placeholder="00000000" maxLength={8} className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                  </div>
                  <div className="space-y-2">
                    <Label className={theme.textSecondary}>CFOP</Label>
                    <Input value={productForm.cfop} onChange={(e) => setProductForm({ ...productForm, cfop: e.target.value })} placeholder="0000" maxLength={4} className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className={theme.textSecondary}>CEST</Label>
                    <Input value={productForm.cest} onChange={(e) => setProductForm({ ...productForm, cest: e.target.value })} placeholder="0000000" maxLength={7} className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                  </div>
                  <div className="space-y-2">
                    <Label className={theme.textSecondary}>Origem</Label>
                    <Select value={String(productForm.origem)} onValueChange={(v) => setProductForm({ ...productForm, origem: Number(v) })}>
                      <SelectTrigger className={cn(theme.inputBg, theme.border, theme.textPrimary)}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                        {ORIGEM_OPTIONS.map((opt) => (
                          <SelectItem key={opt.value} value={String(opt.value)} className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>{opt.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label className={theme.textSecondary}>CST ICMS</Label>
                  <Select value={productForm.cst_icms} onValueChange={(v) => setProductForm({ ...productForm, cst_icms: v })}>
                    <SelectTrigger className={cn(theme.inputBg, theme.border, theme.textPrimary)}>
                      <SelectValue placeholder="Selecione..." />
                    </SelectTrigger>
                    <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                      {CST_ICMS_OPTIONS.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value} className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>{opt.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className={theme.textSecondary}>CST PIS</Label>
                    <Select value={productForm.cst_pis} onValueChange={(v) => setProductForm({ ...productForm, cst_pis: v })}>
                      <SelectTrigger className={cn(theme.inputBg, theme.border, theme.textPrimary)}>
                        <SelectValue placeholder="Selecione..." />
                      </SelectTrigger>
                      <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                        {CST_PIS_COFINS_OPTIONS.map((opt) => (
                          <SelectItem key={opt.value} value={opt.value} className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>{opt.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label className={theme.textSecondary}>CST COFINS</Label>
                    <Select value={productForm.cst_cofins} onValueChange={(v) => setProductForm({ ...productForm, cst_cofins: v })}>
                      <SelectTrigger className={cn(theme.inputBg, theme.border, theme.textPrimary)}>
                        <SelectValue placeholder="Selecione..." />
                      </SelectTrigger>
                      <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                        {CST_PIS_COFINS_OPTIONS.map((opt) => (
                          <SelectItem key={opt.value} value={opt.value} className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>{opt.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <div className="space-y-2">
                    <Label className={theme.textSecondary}>Alíq. ICMS (%)</Label>
                    <Input type="number" step="0.01" value={productForm.aliquota_icms || 0} onChange={(e) => setProductForm({ ...productForm, aliquota_icms: parseFloat(e.target.value) || 0 })} className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                  </div>
                  <div className="space-y-2">
                    <Label className={theme.textSecondary}>Alíq. PIS (%)</Label>
                    <Input type="number" step="0.01" value={productForm.aliquota_pis || 0} onChange={(e) => setProductForm({ ...productForm, aliquota_pis: parseFloat(e.target.value) || 0 })} className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                  </div>
                  <div className="space-y-2">
                    <Label className={theme.textSecondary}>Alíq. COFINS (%)</Label>
                    <Input type="number" step="0.01" value={productForm.aliquota_cofins || 0} onChange={(e) => setProductForm({ ...productForm, aliquota_cofins: parseFloat(e.target.value) || 0 })} className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                  </div>
                  <div className="space-y-2">
                    <Label className={theme.textSecondary}>Alíq. IPI (%)</Label>
                    <Input type="number" step="0.01" value={productForm.aliquota_ipi || 0} onChange={(e) => setProductForm({ ...productForm, aliquota_ipi: parseFloat(e.target.value) || 0 })} className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                  </div>
                </div>

                <IBPTTributosSection
                  productId={productForm.id}
                  companyId={selectedCompany?.id || ""}
                  ncm={productForm.ncm}
                  origem={productForm.origem}
                  valorUnitario={Number(productForm.price) || 0}
                />
              </TabsContent>

              <TabsContent value="seriais" className="space-y-4 mt-4">
                {!productForm.id ? (
                  <p className={cn("text-center py-8 text-sm", theme.textSecondary)}>
                    Salve o produto primeiro para cadastrar números de série.
                  </p>
                ) : (
                  <>
                    <div className="flex gap-2 flex-wrap">
                      <input
                        ref={serialImportInputRef}
                        type="file"
                        accept=".xlsx,.xls,.csv"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0] || null;
                          handleSerialImportFile(f);
                          e.target.value = "";
                        }}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => serialImportInputRef.current?.click()}
                        disabled={importingSerials || !productForm.id}
                        className={cn("h-9 gap-1.5", theme.border)}
                        title="Importar SNs de uma planilha Excel"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        {importingSerials ? "Importando..." : "Importar Planilha"}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => downloadSerialImportTemplate(productForm.name)}
                        className={cn("h-9 gap-1.5", theme.border)}
                        title="Baixar planilha modelo"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Baixar Modelo
                      </Button>
                    </div>

                    <div className="flex gap-2">
                      <Input
                        value={newSerialInput}
                        onChange={(e) => setNewSerialInput(e.target.value)}
                        placeholder="Digite o número de série..."
                        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); handleAddSerial(); } }}
                        className={cn("flex-1", theme.inputBg, theme.border, theme.textPrimary)}
                      />
                      <BarcodeScanner onScan={(code) => handleAddSerial(code)} continuousMode={false} />
                      <Button
                        type="button"
                        onClick={() => handleAddSerial()}
                        disabled={addSerialMutation.isPending || !newSerialInput.trim()}
                        className={cn(theme.accentBg, "text-white hover:opacity-90")}
                      >
                        <Plus className="h-4 w-4 mr-1" /> Adicionar
                      </Button>
                    </div>

                    {hasSerials && (
                      <p className={cn("text-xs", isDark ? "text-yellow-300" : "text-amber-600")}>
                        A quantidade do produto é controlada pelos números de série cadastrados ({productSerials?.filter(s => s.status === "disponivel").length} disponíveis de {productSerials?.length} total).
                      </p>
                    )}

                    <div className="relative">
                      <Search className={cn("absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2", theme.textSecondary)} />
                      <Input
                        value={serialSearch}
                        onChange={(e) => setSerialSearch(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            // Impede que o Enter (inclusive do leitor de código de barras)
                            // envie o formulário e feche o modal de edição do produto.
                            e.preventDefault();
                            e.stopPropagation();
                          }
                        }}
                        placeholder="Pesquisar SN na lista..."
                        className={cn("pl-10", theme.inputBg, theme.border, theme.textPrimary)}
                      />
                    </div>

                    {productSerials && productSerials.length > 0 && (
                      <div className={cn(
                        "flex items-center justify-between gap-2 px-3 py-2 rounded-md",
                        isDark ? "bg-[#0d1a2d] border border-white/10" : "bg-muted border"
                      )}>
                        <div className="flex items-center gap-2">
                          <Checkbox
                            checked={
                              filteredProductSerials.length > 0 &&
                              filteredProductSerials.every((s) => selectedSerialIds.has(s.id))
                            }
                            onCheckedChange={(checked) => {
                              setSelectedSerialIds((prev) => {
                                const next = new Set(prev);
                                if (checked) filteredProductSerials.forEach((s) => next.add(s.id));
                                else filteredProductSerials.forEach((s) => next.delete(s.id));
                                return next;
                              });
                            }}
                          />
                          <span className={cn("text-xs", theme.textSecondary)}>
                            Marcar todos {serialSearch ? "(filtrados)" : ""} · {selectedSerialIds.size} selecionado(s)
                          </span>
                        </div>
                        {selectedSerialIds.size > 0 && (
                          <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            onClick={() => setConfirmBulkDeleteSerials(true)}
                            disabled={bulkDeleteSerialsMutation.isPending}
                            className="h-7 px-2 text-xs gap-1"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Excluir {selectedSerialIds.size}
                          </Button>
                        )}
                      </div>
                    )}

                    {productSerials && productSerials.length > 0 ? (
                      <div className="max-h-60 overflow-y-auto space-y-1">
                        {filteredProductSerials.map((sn) => {
                          const isEditing = editSerialState?.id === sn.id;
                          return (
                            <div
                              key={sn.id}
                              className={cn(
                                "flex items-center justify-between gap-2 px-3 py-2 rounded-md text-sm",
                                isDark ? "bg-[#111111] border border-white/10" : "bg-muted border"
                              )}
                            >
                              <Checkbox
                                checked={selectedSerialIds.has(sn.id)}
                                onCheckedChange={() => toggleSerialSelected(sn.id)}
                                className="shrink-0"
                              />
                              <div className="flex items-center gap-2 min-w-0 flex-1">
                                {isEditing ? (
                                  <Input
                                    autoFocus
                                    value={editSerialState!.value}
                                    onChange={(e) => setEditSerialState({ ...editSerialState!, value: e.target.value })}
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter") {
                                        e.preventDefault();
                                        if (editSerialState!.value.trim() && editSerialState!.value !== editSerialState!.original) {
                                          updateSerialMutation.mutate({ serialId: sn.id, newValue: editSerialState!.value });
                                        } else { setEditSerialState(null); }
                                      } else if (e.key === "Escape") { setEditSerialState(null); }
                                    }}
                                    className={cn("h-7 text-sm font-mono", theme.inputBg, theme.border, theme.textPrimary)}
                                  />
                                ) : (
                                  <span className={cn("font-mono truncate", theme.textPrimary)}>{sn.serial_number}</span>
                                )}
                                <span className={cn(
                                  "text-xs px-1.5 py-0.5 rounded shrink-0",
                                  sn.status === "disponivel"
                                    ? (isDark ? "bg-emerald-500/20 text-emerald-300" : "bg-emerald-100 text-emerald-700")
                                    : sn.status === "em_kit"
                                      ? (isDark ? "bg-yellow-500/20 text-yellow-300" : "bg-yellow-100 text-yellow-700")
                                      : sn.status === "avariado"
                                        ? (isDark ? "bg-orange-500/20 text-orange-300" : "bg-orange-100 text-orange-700")
                                        : sn.status === "uso_interno"
                                          ? (isDark ? "bg-blue-500/20 text-blue-300" : "bg-blue-100 text-blue-700")
                                          : sn.status === "indisponivel"
                                            ? "bg-muted text-muted-foreground"
                                          : (isDark ? "bg-red-500/20 text-red-300" : "bg-red-100 text-red-700")
                                )}>
                                  {sn.status === "disponivel" ? "Disponível" : sn.status === "em_kit" ? "Em Kit" : sn.status === "vendido" ? "Vendido" : sn.status === "avariado" ? "Avaria" : sn.status === "uso_interno" ? "Para uso interno" : sn.status === "indisponivel" ? "Indisponível" : sn.status}
                                </span>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                {isEditing ? (
                                  <>
                                    <Button type="button" variant="ghost" size="sm"
                                      onClick={() => {
                                        if (editSerialState!.value.trim() && editSerialState!.value !== editSerialState!.original) {
                                          updateSerialMutation.mutate({ serialId: sn.id, newValue: editSerialState!.value });
                                        } else { setEditSerialState(null); }
                                      }}
                                      disabled={updateSerialMutation.isPending}
                                      className="h-7 px-2 text-xs">Salvar</Button>
                                    <Button type="button" variant="ghost" size="sm"
                                      onClick={() => setEditSerialState(null)}
                                      className="h-7 px-2 text-xs">Cancelar</Button>
                                  </>
                                ) : (
                                  <>
                                    <Button type="button" variant="ghost" size="sm"
                                      onClick={() => setEditSnDialog({ id: sn.id, serial_number: sn.serial_number, status: sn.status, warehouse_id: (sn as any).warehouse_id ?? null })}
                                      className={cn("h-7 px-2 text-xs gap-1", isDark ? "text-sky-300 hover:bg-sky-500/20" : "text-sky-700 hover:bg-sky-100")}>
                                      <Pencil className="h-3 w-3" />
                                      Editar
                                    </Button>
                                    <Button type="button" variant="ghost" size="icon"
                                      onClick={() => setConfirmDeleteSerial({ id: sn.id, serial_number: sn.serial_number, status: sn.status })}
                                      disabled={deleteSerialMutation.isPending}
                                      className={cn("h-7 w-7", isDark && "hover:bg-white/10")} title="Excluir">
                                      <Trash2 className="h-3.5 w-3.5 text-destructive" />
                                    </Button>
                                  </>
                                )}
                              </div>
                            </div>
                          );
                        })}
                        {filteredProductSerials.length === 0 && (
                          <p className={cn("text-center py-6 text-sm", theme.textSecondary)}>
                            Nenhum SN encontrado para a pesquisa.
                          </p>
                        )}
                      </div>
                    ) : (
                      <p className={cn("text-center py-6 text-sm", theme.textSecondary)}>
                        Nenhum número de série cadastrado. A quantidade será controlada manualmente.
                      </p>
                    )}
                  </>
                )}
              </TabsContent>
              {productForm.id && transferTargets.length > 0 && (
                <TabsContent value="transferir" className="space-y-4 mt-4">
                  <div className={cn("p-4 rounded-xl border space-y-4", isDark ? "bg-[#111111]/50 border-white/10" : "bg-slate-50 border-slate-200")}>
                    <div className="flex items-center gap-2">
                      <ArrowRightLeft className="h-5 w-5 text-primary" />
                      <h3 className={cn("font-semibold", theme.textPrimary)}>Transferir Produto</h3>
                    </div>
                    <p className={cn("text-xs", theme.textSecondary)}>
                      Mova ou copie este produto para outra unidade (matriz ou filial).
                    </p>

                    <div className="space-y-2">
                      <Label className={theme.textSecondary}>Modo</Label>
                      <Select value={transferMode} onValueChange={(v) => {
                        setTransferMode(v as "mover" | "copiar");
                        setSelectedTransferSerials([]);
                      }}>
                        <SelectTrigger className={cn(theme.inputBg, theme.border, theme.textPrimary)}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                          <SelectItem value="copiar">Copiar (manter original)</SelectItem>
                          <SelectItem value="mover">Mover (remover do estoque atual)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-2">
                      <Label className={theme.textSecondary}>Destino</Label>
                      <Select value={transferTargetId} onValueChange={setTransferTargetId}>
                        <SelectTrigger className={cn(theme.inputBg, theme.border, theme.textPrimary)}>
                          <SelectValue placeholder="Selecione a unidade destino" />
                        </SelectTrigger>
                        <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                          {transferTargets.map((t) => (
                            <SelectItem key={t.id} value={t.id}>
                              <div className="flex items-center gap-2">
                                <Building2 className="h-3.5 w-3.5" />
                                {t.label}
                              </div>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    {productSerials && productSerials.length > 0 && transferMode === "mover" && (
                      <div className="space-y-3 pt-2">
                        <div className="flex items-center justify-between">
                          <Label className={cn("text-xs font-semibold", theme.textSecondary)}>
                            Selecionar SNs para transferir
                          </Label>
                          <span className={cn("text-[10px]", theme.textSecondary)}>
                            {selectedTransferSerials.length} de {productSerials.length} selecionados
                          </span>
                        </div>

                        <div className="relative">
                          <Search className="absolute left-2 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                          <Input
                            placeholder="Pesquisar SN..."
                            value={transferSnSearch}
                            onChange={(e) => setTransferSnSearch(e.target.value)}
                            className={cn("pl-8 h-8 text-xs", theme.inputBg, theme.border, theme.textPrimary)}
                          />
                        </div>

                        <div className={cn("max-h-[150px] overflow-y-auto space-y-2 p-2 rounded-lg border", isDark ? "bg-[#111111]/30 border-white/10" : "bg-white border-slate-200")}>
                          {productSerials
                            .filter(sn => sn.serial_number?.toLowerCase().includes(transferSnSearch.toLowerCase()))
                            .map((sn) => (
                            <div key={sn.id} className="flex items-center space-x-2">
                              <Checkbox 
                                id={`transfer-sn-${sn.id}`}
                                checked={selectedTransferSerials.includes(sn.id)}
                                onCheckedChange={(checked) => {
                                  if (checked) {
                                    setSelectedTransferSerials([...selectedTransferSerials, sn.id]);
                                  } else {
                                    setSelectedTransferSerials(selectedTransferSerials.filter(id => id !== sn.id));
                                  }
                                }}
                              />
                              <label 
                                htmlFor={`transfer-sn-${sn.id}`}
                                className={cn("text-xs font-mono cursor-pointer", theme.textPrimary)}
                              >
                                {sn.serial_number}
                              </label>
                            </div>
                          ))}
                          {productSerials.filter(sn => sn.serial_number?.toLowerCase().includes(transferSnSearch.toLowerCase())).length === 0 && (
                            <p className={cn("text-center py-4 text-xs", theme.textSecondary)}>Nenhum SN encontrado</p>
                          )}
                        </div>
                        <p className={cn("text-[10px]", theme.textSecondary)}>
                          * Se nenhum SN for selecionado, o produto inteiro será movido.
                        </p>
                      </div>
                    )}

                    {transferMode === "mover" && (
                      <div className={cn("p-3 rounded-lg text-xs", isDark ? "bg-yellow-500/10 text-yellow-300 border border-yellow-500/20" : "bg-yellow-50 text-yellow-800 border border-yellow-200")}>
                        <strong>Atenção:</strong> {selectedTransferSerials.length > 0 
                          ? `Apenas os ${selectedTransferSerials.length} SNs selecionados serão transferidos para a unidade destino.`
                          : "Ao mover, o produto será removido desta unidade junto com todos os seus números de série."}
                      </div>
                    )}

                    {transferMode === "copiar" && (
                      <div className={cn("p-3 rounded-lg text-xs", isDark ? "bg-blue-500/10 text-blue-300 border border-blue-500/20" : "bg-blue-50 text-blue-800 border border-blue-200")}>
                        Uma cópia do produto será criada na unidade destino com estoque zerado. As imagens serão copiadas.
                      </div>
                    )}

                    <Button
                      type="button"
                      onClick={handleTransferProduct}
                      disabled={!transferTargetId || transferring}
                      className={cn("w-full", theme.accentBg, "text-white hover:opacity-90")}
                    >
                      {transferring ? "Transferindo..." : transferMode === "mover" ? "Mover Produto" : "Copiar Produto"}
                    </Button>
                  </div>
                </TabsContent>
              )}
            </Tabs>

            <Button type="submit" className={cn("w-full mt-6", theme.accentBg, "text-white hover:opacity-90")} disabled={saveProductMutation.isPending}>
              {saveProductMutation.isPending ? "Salvando..." : "Salvar"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <SerialEditDialog
        open={!!editSnDialog}
        onClose={() => { setEditSnDialog(null); refetchSerials(); }}
        serial={editSnDialog}
        productId={productForm.id || ""}
        companyId={selectedCompany?.id || ""}
      />

      {/* Damage Confirmation Dialog (legacy quick mark — kept for safety) */}
      <AlertDialog open={!!damageSerialId} onOpenChange={(open) => { if (!open) { setDamageSerialId(null); setDamageMotivo(""); } }}>
        <AlertDialogContent className={cn(isDark && "bg-[#161b22] border-white/10")}>
          <AlertDialogHeader>
            <AlertDialogTitle className={cn("flex items-center gap-2", theme.textPrimary)}>
              <AlertTriangle className="h-5 w-5 text-orange-500" />
              Registrar Avaria
            </AlertDialogTitle>
            <AlertDialogDescription className={theme.textSecondary}>
              Este número de série será marcado como avariado e removido do estoque disponível. Informe o motivo da avaria.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-2">
            <Label className={theme.textPrimary}>Motivo da avaria *</Label>
            <Textarea
              value={damageMotivo}
              onChange={(e) => setDamageMotivo(e.target.value)}
              placeholder="Descreva o motivo da avaria..."
              className={cn(theme.inputBg, theme.border, theme.textPrimary)}
              rows={3}
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel className={cn(isDark && "bg-white/10 border-white/20 text-white hover:bg-white/20")}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (damageSerialId && damageMotivo.trim()) {
                  markDamageMutation.mutate({ serialId: damageSerialId, motivo: damageMotivo.trim() });
                }
              }}
              disabled={!damageMotivo.trim() || markDamageMutation.isPending}
              className="bg-orange-600 hover:bg-orange-700 text-white"
            >
              {markDamageMutation.isPending ? "Registrando..." : "Confirmar Avaria"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Serial Confirmation Dialog */}
      <AlertDialog open={!!confirmDeleteSerial} onOpenChange={(open) => { if (!open) setConfirmDeleteSerial(null); }}>
        <AlertDialogContent className={cn(isDark && "bg-[#161b22] border-white/10")}>
          <AlertDialogHeader>
            <AlertDialogTitle className={cn("flex items-center gap-2", theme.textPrimary)}>
              <Trash2 className="h-5 w-5 text-destructive" />
              Excluir número de série
            </AlertDialogTitle>
            <AlertDialogDescription className={theme.textSecondary}>
              Tem certeza que deseja excluir o SN <span className="font-mono font-semibold">{confirmDeleteSerial?.serial_number}</span>?
              <br /><br />
              <strong>Esta ação removerá também todos os vínculos relacionados:</strong>
              <ul className="list-disc list-inside mt-2 space-y-1 text-xs">
                <li>Vínculos com kits montados (kits afetados serão desmontados)</li>
                <li>Registros de avaria deste número de série</li>
              </ul>
              {confirmDeleteSerial?.status === "vendido" && (
                <span className="block mt-3 text-orange-500 font-medium">
                  ⚠️ Atenção: este SN está marcado como vendido. A exclusão não removerá o histórico de venda.
                </span>
              )}
              {confirmDeleteSerial?.status === "em_kit" && (
                <span className="block mt-3 text-yellow-500 font-medium">
                  ⚠️ Este SN está em um kit montado. O kit será desmontado.
                </span>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className={cn(isDark && "bg-white/10 border-white/20 text-white hover:bg-white/20")}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => { if (confirmDeleteSerial) deleteSerialMutation.mutate(confirmDeleteSerial.id); }}
              disabled={deleteSerialMutation.isPending}
              className="bg-destructive hover:bg-destructive/90 text-destructive-foreground"
            >
              {deleteSerialMutation.isPending ? "Excluindo..." : "Excluir definitivamente"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmBulkDeleteSerials} onOpenChange={setConfirmBulkDeleteSerials}>
        <AlertDialogContent className={cn(isDark && "bg-[#161b22] border-white/10")}>
          <AlertDialogHeader>
            <AlertDialogTitle className={theme.textPrimary}>Excluir SNs selecionados?</AlertDialogTitle>
            <AlertDialogDescription className={theme.textSecondary}>
              Tem certeza que deseja excluir <span className="font-semibold">{selectedSerialIds.size}</span> número(s) de série?
              Esta ação não pode ser desfeita e removerá os vínculos com kits e avarias.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => bulkDeleteSerialsMutation.mutate(Array.from(selectedSerialIds))}
              disabled={bulkDeleteSerialsMutation.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {bulkDeleteSerialsMutation.isPending ? "Excluindo..." : "Excluir selecionados"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>


      {/* Bulk Edit Dialog */}
      <Dialog open={bulkEditOpen} onOpenChange={setBulkEditOpen}>
        <DialogContent className={cn("max-w-2xl max-h-[90vh] overflow-hidden flex flex-col", isDark && "bg-[#161b22] border-white/10")}>
          <DialogHeader>
            <DialogTitle className={cn("flex items-center gap-2", theme.textPrimary)}>
              <CheckSquare className="h-5 w-5" />
              Alteração em Lote ({selectedProductIds.length} produtos)
            </DialogTitle>
            <p className={cn("text-xs", theme.textSecondary)}>
              Habilite os campos que deseja alterar. Apenas os campos marcados serão atualizados.
            </p>
          </DialogHeader>

          <Tabs value={bulkEditTab} onValueChange={setBulkEditTab} className="flex-1 flex flex-col overflow-hidden">
            <ReorderableTabsList groupKey="PDVEstoque_3" className={cn("grid w-full grid-cols-4", isDark && "bg-[#111111]")}>
              <TabsTrigger value="geral" className={cn("text-[11px]", isDark && "data-[state=active]:bg-[#1e3a5f] data-[state=active]:text-white")}>Geral</TabsTrigger>
              <TabsTrigger value="localizacao" className={cn("text-[11px]", isDark && "data-[state=active]:bg-[#1e3a5f] data-[state=active]:text-white")}>Local</TabsTrigger>
              <TabsTrigger value="modelos" className={cn("text-[11px]", isDark && "data-[state=active]:bg-[#1e3a5f] data-[state=active]:text-white")}>Modelos</TabsTrigger>
              <TabsTrigger value="fiscal" className={cn("text-[11px]", isDark && "data-[state=active]:bg-[#1e3a5f] data-[state=active]:text-white")}>Fiscal</TabsTrigger>
            </ReorderableTabsList>

            <div className="flex-1 overflow-y-auto mt-4">
              {/* Geral Tab */}
              <TabsContent value="geral" className="space-y-4 mt-0">
                <div className="grid grid-cols-2 gap-4">
                  {/* Preço */}
                  <div className="flex items-center gap-2">
                    <Checkbox checked={bulkFieldsEnabled.price || false} onCheckedChange={(checked) => setBulkFieldsEnabled({ ...bulkFieldsEnabled, price: !!checked })} />
                    <div className="flex-1 space-y-1">
                      <Label className={cn("text-xs", !bulkFieldsEnabled.price ? theme.textSecondary : theme.textPrimary)}>Preço de Venda (R$)</Label>
                      <Input disabled={!bulkFieldsEnabled.price} type="number" min="0" step="0.01" value={bulkForm.price ?? ""} onChange={(e) => setBulkForm({ ...bulkForm, price: Number(e.target.value) })} className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                    </div>
                  </div>
                  {/* Preços por Nível */}
                  {(["bronze", "prata", "ouro"] as const).map((key) => {
                    const lvl = getTrustLevelDisplay(key, extractTrustConfig(selectedCompany?.configuracoes));
                    const field = `price_${key}` as "price_bronze" | "price_prata" | "price_ouro";
                    return (
                      <div key={key} className="flex items-center gap-2">
                        <Checkbox checked={bulkFieldsEnabled[field] || false} onCheckedChange={(checked) => setBulkFieldsEnabled({ ...bulkFieldsEnabled, [field]: !!checked })} />
                        <div className="flex-1 space-y-1">
                          <Label className={cn("text-xs", !bulkFieldsEnabled[field] ? theme.textSecondary : theme.textPrimary)}>{lvl.emoji} {lvl.label} (R$)</Label>
                          <Input disabled={!bulkFieldsEnabled[field]} type="number" min="0" step="0.01" value={bulkForm[field] ?? ""} onChange={(e) => setBulkForm({ ...bulkForm, [field]: Number(e.target.value) })} className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                        </div>
                      </div>
                    );
                  })}
                  <div className="flex items-center gap-2">
                    <Checkbox checked={bulkFieldsEnabled.fixed_discount_percentage || false} onCheckedChange={(checked) => setBulkFieldsEnabled({ ...bulkFieldsEnabled, fixed_discount_percentage: !!checked })} />
                    <div className="flex-1 space-y-1">
                      <Label className={cn("text-xs", !bulkFieldsEnabled.fixed_discount_percentage ? theme.textSecondary : theme.textPrimary)}>Desconto Fixo (%)</Label>
                      <Input disabled={!bulkFieldsEnabled.fixed_discount_percentage} type="number" min="0" max="100" step="0.1" value={bulkForm.fixed_discount_percentage ?? ""} onChange={(e) => setBulkForm({ ...bulkForm, fixed_discount_percentage: Number(e.target.value) })} className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                    </div>
                  </div>
                  {/* Custo */}
                  <div className="flex items-center gap-2">
                    <Checkbox checked={bulkFieldsEnabled.cost || false} onCheckedChange={(checked) => setBulkFieldsEnabled({ ...bulkFieldsEnabled, cost: !!checked })} />
                    <div className="flex-1 space-y-1">
                      <Label className={cn("text-xs", !bulkFieldsEnabled.cost ? theme.textSecondary : theme.textPrimary)}>Custo (R$)</Label>
                      <Input disabled={!bulkFieldsEnabled.cost} type="number" min="0" step="0.01" value={bulkForm.cost ?? ""} onChange={(e) => setBulkForm({ ...bulkForm, cost: Number(e.target.value) })} className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                    </div>
                  </div>
                  {/* Unidade */}
                  <div className="flex items-center gap-2">
                    <Checkbox checked={bulkFieldsEnabled.unit || false} onCheckedChange={(checked) => setBulkFieldsEnabled({ ...bulkFieldsEnabled, unit: !!checked })} />
                    <div className="flex-1 space-y-1">
                      <Label className={cn("text-xs", !bulkFieldsEnabled.unit ? theme.textSecondary : theme.textPrimary)}>Unidade</Label>
                      <Input disabled={!bulkFieldsEnabled.unit} value={bulkForm.unit || ""} onChange={(e) => setBulkForm({ ...bulkForm, unit: e.target.value })} placeholder="un, kg, etc." className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                    </div>
                  </div>
                  {/* Quantidade em Estoque */}
                  <div className="flex items-center gap-2">
                    <Checkbox checked={bulkFieldsEnabled.stock_quantity || false} onCheckedChange={(checked) => setBulkFieldsEnabled({ ...bulkFieldsEnabled, stock_quantity: !!checked })} />
                    <div className="flex-1 space-y-1">
                      <Label className={cn("text-xs", !bulkFieldsEnabled.stock_quantity ? theme.textSecondary : theme.textPrimary)}>Quantidade em Estoque</Label>
                      <Input disabled={!bulkFieldsEnabled.stock_quantity} type="number" min="0" step="0.001" value={bulkForm.stock_quantity ?? ""} onChange={(e) => setBulkForm({ ...bulkForm, stock_quantity: Number(e.target.value) })} className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                    </div>
                  </div>
                  {/* Estoque Mínimo */}
                  <div className="flex items-center gap-2">
                    <Checkbox checked={bulkFieldsEnabled.min_stock || false} onCheckedChange={(checked) => setBulkFieldsEnabled({ ...bulkFieldsEnabled, min_stock: !!checked })} />
                    <div className="flex-1 space-y-1">
                      <Label className={cn("text-xs", !bulkFieldsEnabled.min_stock ? theme.textSecondary : theme.textPrimary)}>Estoque Mínimo</Label>
                      <Input disabled={!bulkFieldsEnabled.min_stock} type="number" min="0" step="0.001" value={bulkForm.min_stock ?? ""} onChange={(e) => setBulkForm({ ...bulkForm, min_stock: Number(e.target.value) })} className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                    </div>
                  </div>
                </div>

                {/* Armazém */}
                {warehouses && warehouses.length > 0 && (
                  <div className="flex items-center gap-2">
                    <Checkbox checked={bulkFieldsEnabled.warehouse_id || false} onCheckedChange={(checked) => setBulkFieldsEnabled({ ...bulkFieldsEnabled, warehouse_id: !!checked })} />
                    <div className="flex-1 space-y-1">
                      <Label className={cn("text-xs", !bulkFieldsEnabled.warehouse_id ? theme.textSecondary : theme.textPrimary)}>Armazém</Label>
                      <Select disabled={!bulkFieldsEnabled.warehouse_id} value={bulkForm.warehouse_id || "none"} onValueChange={(value) => setBulkForm({ ...bulkForm, warehouse_id: value })}>
                        <SelectTrigger className={cn(theme.inputBg, theme.border, theme.textPrimary)}><SelectValue placeholder="Selecione" /></SelectTrigger>
                        <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                          <SelectItem value="none" className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>Nenhum</SelectItem>
                          {warehouses.map((w: any) => (
                            <SelectItem key={w.id} value={w.id} className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>{w.nome}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                )}

                {/* Categoria */}
                {productCategories && productCategories.length > 0 && (
                  <div className="flex items-center gap-2">
                    <Checkbox checked={bulkFieldsEnabled.category_id || false} onCheckedChange={(checked) => setBulkFieldsEnabled({ ...bulkFieldsEnabled, category_id: !!checked })} />
                    <div className="flex-1 space-y-1">
                      <Label className={cn("text-xs", !bulkFieldsEnabled.category_id ? theme.textSecondary : theme.textPrimary)}>Categoria</Label>
                      <Select disabled={!bulkFieldsEnabled.category_id} value={bulkForm.category_id || "none"} onValueChange={(value) => setBulkForm({ ...bulkForm, category_id: value })}>
                        <SelectTrigger className={cn(theme.inputBg, theme.border, theme.textPrimary)}><SelectValue placeholder="Selecione" /></SelectTrigger>
                        <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                          <SelectItem value="none" className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>Sem categoria</SelectItem>
                          {productCategories.map((cat: any) => (
                            <SelectItem key={cat.id} value={cat.id} className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>
                              <span className="flex items-center gap-2">
                                {cat.color && <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: cat.color }} />}
                                {cat.name}
                              </span>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                )}

                {/* Status */}
                <div className="flex items-center gap-2">
                  <Checkbox checked={bulkFieldsEnabled.active || false} onCheckedChange={(checked) => setBulkFieldsEnabled({ ...bulkFieldsEnabled, active: !!checked })} />
                  <div className="flex items-center gap-2">
                    <Switch disabled={!bulkFieldsEnabled.active} checked={bulkForm.active || false} onCheckedChange={(checked) => setBulkForm({ ...bulkForm, active: checked })} />
                    <Label className={cn("text-xs", !bulkFieldsEnabled.active ? theme.textSecondary : theme.textPrimary)}>
                      {bulkForm.active ? "Ativar produtos" : "Inativar produtos"}
                    </Label>
                  </div>
                </div>
              </TabsContent>

              {/* Localização Tab */}
              <TabsContent value="localizacao" className="space-y-4 mt-0">
                <div className="flex items-start gap-2 mb-2">
                  <Checkbox
                    className="mt-2"
                    checked={bulkFieldsEnabled.warehouse_id || false}
                    onCheckedChange={(checked) => setBulkFieldsEnabled({ ...bulkFieldsEnabled, warehouse_id: !!checked })}
                  />
                  <div className="flex-1 space-y-1">
                    <Label className={cn("text-xs", !bulkFieldsEnabled.warehouse_id ? theme.textSecondary : theme.textPrimary)}>Armazém</Label>
                    <Select
                      disabled={!bulkFieldsEnabled.warehouse_id}
                      value={bulkForm.warehouse_id || "none"}
                      onValueChange={(value) => setBulkForm({ ...bulkForm, warehouse_id: value })}
                    >
                      <SelectTrigger className={cn(theme.inputBg, theme.border, theme.textPrimary)}>
                        <SelectValue placeholder={warehouses && warehouses.length > 0 ? "Selecione o armazém" : "Nenhum armazém cadastrado"} />
                      </SelectTrigger>
                      <SelectContent className={cn(theme.inputBg, theme.border)}>
                        <SelectItem value="none">Nenhum</SelectItem>
                        {(warehouses || []).map((warehouse: any) => (
                          <SelectItem key={warehouse.id} value={warehouse.id} className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>
                            {warehouse.nome}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="flex items-center gap-2">
                    <Checkbox checked={bulkFieldsEnabled.zona || false} onCheckedChange={(checked) => setBulkFieldsEnabled({ ...bulkFieldsEnabled, zona: !!checked })} />
                    <div className="flex-1 space-y-1">
                      <Label className={cn("text-xs", !bulkFieldsEnabled.zona ? theme.textSecondary : theme.textPrimary)}>Zona/Setor</Label>
                      <Input disabled={!bulkFieldsEnabled.zona} value={bulkForm.zona || ""} onChange={(e) => setBulkForm({ ...bulkForm, zona: e.target.value })} placeholder="Ex: A, B" className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Checkbox checked={bulkFieldsEnabled.corredor || false} onCheckedChange={(checked) => setBulkFieldsEnabled({ ...bulkFieldsEnabled, corredor: !!checked })} />
                    <div className="flex-1 space-y-1">
                      <Label className={cn("text-xs", !bulkFieldsEnabled.corredor ? theme.textSecondary : theme.textPrimary)}>Corredor</Label>
                      <Input disabled={!bulkFieldsEnabled.corredor} value={bulkForm.corredor || ""} onChange={(e) => setBulkForm({ ...bulkForm, corredor: e.target.value })} placeholder="Ex: C3" className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Checkbox checked={bulkFieldsEnabled.prateleira || false} onCheckedChange={(checked) => setBulkFieldsEnabled({ ...bulkFieldsEnabled, prateleira: !!checked })} />
                    <div className="flex-1 space-y-1">
                      <Label className={cn("text-xs", !bulkFieldsEnabled.prateleira ? theme.textSecondary : theme.textPrimary)}>Rack</Label>
                      <Input disabled={!bulkFieldsEnabled.prateleira} value={bulkForm.prateleira || ""} onChange={(e) => setBulkForm({ ...bulkForm, prateleira: e.target.value })} placeholder="R2" className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Checkbox checked={bulkFieldsEnabled.nivel_prateleira || false} onCheckedChange={(checked) => setBulkFieldsEnabled({ ...bulkFieldsEnabled, nivel_prateleira: !!checked })} />
                    <div className="flex-1 space-y-1">
                      <Label className={cn("text-xs", !bulkFieldsEnabled.nivel_prateleira ? theme.textSecondary : theme.textPrimary)}>Nível</Label>
                      <Input disabled={!bulkFieldsEnabled.nivel_prateleira} value={bulkForm.nivel_prateleira || ""} onChange={(e) => setBulkForm({ ...bulkForm, nivel_prateleira: e.target.value })} placeholder="N1" className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Checkbox checked={bulkFieldsEnabled.bloco_prateleira || false} onCheckedChange={(checked) => setBulkFieldsEnabled({ ...bulkFieldsEnabled, bloco_prateleira: !!checked })} />
                    <div className="flex-1 space-y-1">
                      <Label className={cn("text-xs", !bulkFieldsEnabled.bloco_prateleira ? theme.textSecondary : theme.textPrimary)}>Bloco/Posição</Label>
                      <Input disabled={!bulkFieldsEnabled.bloco_prateleira} value={bulkForm.bloco_prateleira || ""} onChange={(e) => setBulkForm({ ...bulkForm, bloco_prateleira: e.target.value })} placeholder="B1" className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Checkbox checked={bulkFieldsEnabled.lado || false} onCheckedChange={(checked) => setBulkFieldsEnabled({ ...bulkFieldsEnabled, lado: !!checked })} />
                    <div className="flex-1 space-y-1">
                      <Label className={cn("text-xs", !bulkFieldsEnabled.lado ? theme.textSecondary : theme.textPrimary)}>Lado</Label>
                      <Select disabled={!bulkFieldsEnabled.lado} value={bulkForm.lado || ""} onValueChange={(v) => setBulkForm({ ...bulkForm, lado: v === "__clear__" ? "" : v })}>
                        <SelectTrigger className={cn("h-9 text-sm", theme.inputBg, theme.border, theme.textPrimary)}>
                          <SelectValue placeholder="Selecione o lado" />
                        </SelectTrigger>
                        <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                          <SelectItem value="__clear__" className={cn(isDark && "text-white/50 focus:bg-[#1e3a5f]")}>— Nenhum —</SelectItem>
                          <SelectItem value="R" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>R (Right / Direito)</SelectItem>
                          <SelectItem value="L" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>L (Left / Esquerdo)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>

                <div className={cn("border-t pt-4 mt-4", theme.border)}>
                  <p className={cn("text-xs font-medium mb-3 uppercase tracking-wider", theme.textSecondary)}>Dimensões e Peso</p>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="flex items-center gap-2">
                    <Checkbox checked={bulkFieldsEnabled.peso_kg || false} onCheckedChange={(checked) => setBulkFieldsEnabled({ ...bulkFieldsEnabled, peso_kg: !!checked })} />
                    <div className="flex-1 space-y-1">
                      <Label className={cn("text-xs", !bulkFieldsEnabled.peso_kg ? theme.textSecondary : theme.textPrimary)}>Peso (kg)</Label>
                      <Input disabled={!bulkFieldsEnabled.peso_kg} type="number" step="0.01" value={bulkForm.peso_kg ?? ""} onChange={(e) => setBulkForm({ ...bulkForm, peso_kg: Number(e.target.value) })} className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Checkbox checked={bulkFieldsEnabled.largura_cm || false} onCheckedChange={(checked) => setBulkFieldsEnabled({ ...bulkFieldsEnabled, largura_cm: !!checked })} />
                    <div className="flex-1 space-y-1">
                      <Label className={cn("text-xs", !bulkFieldsEnabled.largura_cm ? theme.textSecondary : theme.textPrimary)}>Largura (cm)</Label>
                      <Input disabled={!bulkFieldsEnabled.largura_cm} type="number" step="0.1" value={bulkForm.largura_cm ?? ""} onChange={(e) => setBulkForm({ ...bulkForm, largura_cm: Number(e.target.value) })} className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Checkbox checked={bulkFieldsEnabled.altura_cm || false} onCheckedChange={(checked) => setBulkFieldsEnabled({ ...bulkFieldsEnabled, altura_cm: !!checked })} />
                    <div className="flex-1 space-y-1">
                      <Label className={cn("text-xs", !bulkFieldsEnabled.altura_cm ? theme.textSecondary : theme.textPrimary)}>Altura (cm)</Label>
                      <Input disabled={!bulkFieldsEnabled.altura_cm} type="number" step="0.1" value={bulkForm.altura_cm ?? ""} onChange={(e) => setBulkForm({ ...bulkForm, altura_cm: Number(e.target.value) })} className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Checkbox checked={bulkFieldsEnabled.profundidade_cm || false} onCheckedChange={(checked) => setBulkFieldsEnabled({ ...bulkFieldsEnabled, profundidade_cm: !!checked })} />
                    <div className="flex-1 space-y-1">
                      <Label className={cn("text-xs", !bulkFieldsEnabled.profundidade_cm ? theme.textSecondary : theme.textPrimary)}>Profundidade (cm)</Label>
                      <Input disabled={!bulkFieldsEnabled.profundidade_cm} type="number" step="0.1" value={bulkForm.profundidade_cm ?? ""} onChange={(e) => setBulkForm({ ...bulkForm, profundidade_cm: Number(e.target.value) })} className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                    </div>
                  </div>
                </div>
              </TabsContent>

              {/* Modelos Tab */}
              <TabsContent value="modelos" className="space-y-4 mt-0">
                {availableModels && availableModels.length > 0 ? (
                  <div className="flex items-start gap-3">
                    <Checkbox checked={bulkFieldsEnabled.model_ids || false} onCheckedChange={(checked) => setBulkFieldsEnabled({ ...bulkFieldsEnabled, model_ids: !!checked })} className="mt-1" />
                    <div className="flex-1 space-y-1">
                      <Label className={cn("text-xs", !bulkFieldsEnabled.model_ids ? theme.textSecondary : theme.textPrimary)}>
                        Definir modelos compatíveis {bulkForm.model_ids?.length ? `(${bulkForm.model_ids.length} selecionados)` : ""}
                      </Label>
                      <p className={cn("text-[10px] mb-2", theme.textSecondary)}>
                        Os modelos selecionados substituirão os atuais em todos os produtos marcados.
                      </p>
                      <div className={cn("grid grid-cols-2 gap-1 max-h-[300px] overflow-y-auto rounded-lg border p-2", isDark ? "border-white/10 bg-white/[0.02]" : "border-border bg-muted/30", !bulkFieldsEnabled.model_ids && "opacity-50 pointer-events-none")}>
                        {availableModels.map((model: any) => {
                          const isSelected = (bulkForm.model_ids || []).includes(model.id);
                          return (
                            <button
                              key={model.id}
                              type="button"
                              onClick={() => {
                                const current = bulkForm.model_ids || [];
                                setBulkForm({
                                  ...bulkForm,
                                  model_ids: isSelected ? current.filter((id: string) => id !== model.id) : [...current, model.id],
                                });
                              }}
                              className={cn(
                                "flex items-center gap-2.5 px-2.5 py-2 rounded-md text-left transition-colors",
                                isSelected ? (isDark ? "bg-blue-500/20" : "bg-blue-50") : (isDark ? "hover:bg-white/5" : "hover:bg-slate-50")
                              )}
                            >
                              <div className={cn(
                                "h-4 w-4 rounded border-2 flex items-center justify-center shrink-0 transition-colors",
                                isSelected ? (isDark ? "bg-blue-500 border-blue-500" : "bg-blue-600 border-blue-600") : (isDark ? "border-white/30" : "border-slate-300")
                              )}>
                                {isSelected && <span className="text-white text-[10px]">✓</span>}
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className={cn("text-xs font-medium", theme.textPrimary)}>{model.name}</p>
                                {model.category && (
                                  <p className={cn("text-[10px] leading-tight", theme.textSecondary)}>{model.category}</p>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className={cn("text-center py-8", theme.textSecondary)}>
                    <Package className="h-8 w-8 mx-auto mb-2 opacity-30" />
                    <p className="text-sm">Nenhum modelo cadastrado</p>
                    <p className="text-xs mt-1">Vá em Configurações para criar modelos</p>
                  </div>
                )}
              </TabsContent>

              {/* Fiscal Tab */}
              <TabsContent value="fiscal" className="space-y-4 mt-0">
                <div className="grid grid-cols-3 gap-4">
                  <div className="flex items-center gap-2">
                    <Checkbox checked={bulkFieldsEnabled.ncm || false} onCheckedChange={(checked) => setBulkFieldsEnabled({ ...bulkFieldsEnabled, ncm: !!checked })} />
                    <div className="flex-1 space-y-1">
                      <Label className={cn("text-xs", !bulkFieldsEnabled.ncm ? theme.textSecondary : theme.textPrimary)}>NCM</Label>
                      <Input disabled={!bulkFieldsEnabled.ncm} value={bulkForm.ncm || ""} onChange={(e) => setBulkForm({ ...bulkForm, ncm: e.target.value })} placeholder="00000000" maxLength={8} className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Checkbox checked={bulkFieldsEnabled.cfop || false} onCheckedChange={(checked) => setBulkFieldsEnabled({ ...bulkFieldsEnabled, cfop: !!checked })} />
                    <div className="flex-1 space-y-1">
                      <Label className={cn("text-xs", !bulkFieldsEnabled.cfop ? theme.textSecondary : theme.textPrimary)}>CFOP</Label>
                      <Input disabled={!bulkFieldsEnabled.cfop} value={bulkForm.cfop || ""} onChange={(e) => setBulkForm({ ...bulkForm, cfop: e.target.value })} placeholder="0000" maxLength={4} className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Checkbox checked={bulkFieldsEnabled.cest || false} onCheckedChange={(checked) => setBulkFieldsEnabled({ ...bulkFieldsEnabled, cest: !!checked })} />
                    <div className="flex-1 space-y-1">
                      <Label className={cn("text-xs", !bulkFieldsEnabled.cest ? theme.textSecondary : theme.textPrimary)}>CEST</Label>
                      <Input disabled={!bulkFieldsEnabled.cest} value={bulkForm.cest || ""} onChange={(e) => setBulkForm({ ...bulkForm, cest: e.target.value })} placeholder="0000000" maxLength={7} className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                    </div>
                  </div>
                </div>

                {/* Origem */}
                <div className="flex items-center gap-2">
                  <Checkbox checked={bulkFieldsEnabled.origem || false} onCheckedChange={(checked) => setBulkFieldsEnabled({ ...bulkFieldsEnabled, origem: !!checked })} />
                  <div className="flex-1 space-y-1">
                    <Label className={cn("text-xs", !bulkFieldsEnabled.origem ? theme.textSecondary : theme.textPrimary)}>Origem</Label>
                    <Select disabled={!bulkFieldsEnabled.origem} value={bulkForm.origem !== undefined ? String(bulkForm.origem) : ""} onValueChange={(value) => setBulkForm({ ...bulkForm, origem: Number(value) })}>
                      <SelectTrigger className={cn(theme.inputBg, theme.border, theme.textPrimary)}><SelectValue placeholder="Selecione" /></SelectTrigger>
                      <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                        {ORIGEM_OPTIONS.map((opt) => (
                          <SelectItem key={opt.value} value={String(opt.value)} className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>{opt.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* CSTs */}
                <div className="grid grid-cols-3 gap-4">
                  <div className="flex items-center gap-2">
                    <Checkbox checked={bulkFieldsEnabled.cst_icms || false} onCheckedChange={(checked) => setBulkFieldsEnabled({ ...bulkFieldsEnabled, cst_icms: !!checked })} />
                    <div className="flex-1 space-y-1">
                      <Label className={cn("text-xs", !bulkFieldsEnabled.cst_icms ? theme.textSecondary : theme.textPrimary)}>CST ICMS</Label>
                      <Select disabled={!bulkFieldsEnabled.cst_icms} value={bulkForm.cst_icms || ""} onValueChange={(value) => setBulkForm({ ...bulkForm, cst_icms: value })}>
                        <SelectTrigger className={cn(theme.inputBg, theme.border, theme.textPrimary)}><SelectValue placeholder="Selecione" /></SelectTrigger>
                        <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                          {CST_ICMS_OPTIONS.map((opt) => (
                            <SelectItem key={opt.value} value={opt.value} className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>{opt.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Checkbox checked={bulkFieldsEnabled.cst_pis || false} onCheckedChange={(checked) => setBulkFieldsEnabled({ ...bulkFieldsEnabled, cst_pis: !!checked })} />
                    <div className="flex-1 space-y-1">
                      <Label className={cn("text-xs", !bulkFieldsEnabled.cst_pis ? theme.textSecondary : theme.textPrimary)}>CST PIS</Label>
                      <Select disabled={!bulkFieldsEnabled.cst_pis} value={bulkForm.cst_pis || ""} onValueChange={(value) => setBulkForm({ ...bulkForm, cst_pis: value })}>
                        <SelectTrigger className={cn(theme.inputBg, theme.border, theme.textPrimary)}><SelectValue placeholder="Selecione" /></SelectTrigger>
                        <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                          {CST_PIS_COFINS_OPTIONS.map((opt) => (
                            <SelectItem key={opt.value} value={opt.value} className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>{opt.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Checkbox checked={bulkFieldsEnabled.cst_cofins || false} onCheckedChange={(checked) => setBulkFieldsEnabled({ ...bulkFieldsEnabled, cst_cofins: !!checked })} />
                    <div className="flex-1 space-y-1">
                      <Label className={cn("text-xs", !bulkFieldsEnabled.cst_cofins ? theme.textSecondary : theme.textPrimary)}>CST COFINS</Label>
                      <Select disabled={!bulkFieldsEnabled.cst_cofins} value={bulkForm.cst_cofins || ""} onValueChange={(value) => setBulkForm({ ...bulkForm, cst_cofins: value })}>
                        <SelectTrigger className={cn(theme.inputBg, theme.border, theme.textPrimary)}><SelectValue placeholder="Selecione" /></SelectTrigger>
                        <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                          {CST_PIS_COFINS_OPTIONS.map((opt) => (
                            <SelectItem key={opt.value} value={opt.value} className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>{opt.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>

                {/* Alíquotas */}
                <div className="grid grid-cols-4 gap-3">
                  <div className="flex items-center gap-2">
                    <Checkbox checked={bulkFieldsEnabled.aliquota_icms || false} onCheckedChange={(checked) => setBulkFieldsEnabled({ ...bulkFieldsEnabled, aliquota_icms: !!checked })} />
                    <div className="flex-1 space-y-1">
                      <Label className={cn("text-xs", !bulkFieldsEnabled.aliquota_icms ? theme.textSecondary : theme.textPrimary)}>ICMS %</Label>
                      <Input disabled={!bulkFieldsEnabled.aliquota_icms} type="number" min="0" max="100" step="0.01" value={bulkForm.aliquota_icms || ""} onChange={(e) => setBulkForm({ ...bulkForm, aliquota_icms: Number(e.target.value) })} className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Checkbox checked={bulkFieldsEnabled.aliquota_ipi || false} onCheckedChange={(checked) => setBulkFieldsEnabled({ ...bulkFieldsEnabled, aliquota_ipi: !!checked })} />
                    <div className="flex-1 space-y-1">
                      <Label className={cn("text-xs", !bulkFieldsEnabled.aliquota_ipi ? theme.textSecondary : theme.textPrimary)}>IPI %</Label>
                      <Input disabled={!bulkFieldsEnabled.aliquota_ipi} type="number" min="0" max="100" step="0.01" value={bulkForm.aliquota_ipi || ""} onChange={(e) => setBulkForm({ ...bulkForm, aliquota_ipi: Number(e.target.value) })} className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Checkbox checked={bulkFieldsEnabled.aliquota_pis || false} onCheckedChange={(checked) => setBulkFieldsEnabled({ ...bulkFieldsEnabled, aliquota_pis: !!checked })} />
                    <div className="flex-1 space-y-1">
                      <Label className={cn("text-xs", !bulkFieldsEnabled.aliquota_pis ? theme.textSecondary : theme.textPrimary)}>PIS %</Label>
                      <Input disabled={!bulkFieldsEnabled.aliquota_pis} type="number" min="0" max="100" step="0.01" value={bulkForm.aliquota_pis || ""} onChange={(e) => setBulkForm({ ...bulkForm, aliquota_pis: Number(e.target.value) })} className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Checkbox checked={bulkFieldsEnabled.aliquota_cofins || false} onCheckedChange={(checked) => setBulkFieldsEnabled({ ...bulkFieldsEnabled, aliquota_cofins: !!checked })} />
                    <div className="flex-1 space-y-1">
                      <Label className={cn("text-xs", !bulkFieldsEnabled.aliquota_cofins ? theme.textSecondary : theme.textPrimary)}>COFINS %</Label>
                      <Input disabled={!bulkFieldsEnabled.aliquota_cofins} type="number" min="0" max="100" step="0.01" value={bulkForm.aliquota_cofins || ""} onChange={(e) => setBulkForm({ ...bulkForm, aliquota_cofins: Number(e.target.value) })} className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                    </div>
                  </div>
                </div>
              </TabsContent>
            </div>
          </Tabs>

          <Button
            className={cn("w-full mt-2", theme.accentBg, "text-white hover:opacity-90")}
            onClick={() => bulkUpdateMutation.mutate()}
            disabled={bulkUpdateMutation.isPending || Object.values(bulkFieldsEnabled).every((v) => !v)}
          >
            {bulkUpdateMutation.isPending ? "Atualizando..." : `Atualizar ${selectedProductIds.length} produtos`}
          </Button>
        </DialogContent>
      </Dialog>

      {/* Delete Movement Confirmation */}
      <AlertDialog open={!!deleteMovement} onOpenChange={() => setDeleteMovement(null)}>
        <AlertDialogContent className={cn(isDark && "bg-[#161b22] border-white/10")}>
          <AlertDialogHeader>
            <AlertDialogTitle className={theme.textPrimary}>Confirmar Exclusão</AlertDialogTitle>
            <AlertDialogDescription className={theme.textSecondary}>
              Tem certeza que deseja excluir esta movimentação de estoque? Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className={cn(isDark && "border-white/20 text-white hover:bg-white/10")}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteMovement && deleteMovementMutation.mutate(deleteMovement.id)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteMovementMutation.isPending ? "Excluindo..." : "Excluir"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Product Confirmation */}
      <AlertDialog open={!!deleteProduct} onOpenChange={(open) => { if (!open) { setDeleteProduct(null); setDeleteProductDeps(null); setDeleteReplacementId(""); setReplacementSearch(""); setForceSubstitute(false); } }}>
        <AlertDialogContent className={cn(
          "max-h-[94vh] overflow-hidden gap-0 p-0 shadow-2xl",
          isDark && "bg-[#161b22] border-white/10",
        )} style={{ width: "min(820px, calc(100vw - 1rem))", maxWidth: "calc(100vw - 1rem)", display: "flex", flexDirection: "column" }}>
          <AlertDialogHeader className={cn(
            "w-full max-w-full shrink-0 space-y-2 px-5 pt-5 pb-4 border-b min-w-0",
            isDark ? "border-white/10" : "border-slate-200",
          )}>
            <AlertDialogTitle className={cn("leading-tight", theme.textPrimary)}>
              Deletar Produto Permanentemente
            </AlertDialogTitle>
            <AlertDialogDescription className={cn(theme.textSecondary, "text-sm min-w-0")}>
              {checkingProductDeps ? (
                "Verificando dependências..."
              ) : (
                <>
                  <span className="block">
                    {(deleteProductDeps || forceSubstitute)
                      ? (deleteProductDeps
                          ? "Este produto possui registros vinculados que serão migrados antes da exclusão."
                          : "Este produto será deletado e substituído por outro produto.")
                      : "Tem certeza que deseja deletar permanentemente este produto? Todos os dados relacionados serão perdidos. Esta ação é irreversível."}
                  </span>
                  {deleteProduct?.name && (
                    <span className={cn(
                      "mt-2 block rounded-md border px-3 py-2 text-xs font-medium leading-snug line-clamp-2 break-words [overflow-wrap:anywhere]",
                      isDark ? "border-white/10 bg-white/5 text-white" : "border-slate-200 bg-slate-50 text-slate-800",
                    )}>
                      {deleteProduct.name}
                    </span>
                  )}
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>

          <div className="w-full max-w-full min-w-0 flex-1 overflow-y-auto overflow-x-hidden px-5 py-4">
          {!checkingProductDeps && (deleteProductDeps || forceSubstitute) && (
            <div className="space-y-4 min-w-0">
              {deleteProductDeps && (
                <div className={cn(
                  "w-full max-w-full rounded-lg border p-3 min-w-0 overflow-hidden",
                  isDark ? "border-white/10 bg-white/5" : "border-slate-200 bg-slate-50",
                )}>
                  <div className="text-[10px] font-bold uppercase tracking-wider opacity-60 mb-2">
                    Registros vinculados
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
                    {([
                      ["Movimentações", deleteProductDeps?.stock_movements],
                      ["Itens de venda", deleteProductDeps?.sale_items],
                      ["Itens de compra", deleteProductDeps?.purchase_items],
                      ["Pedidos da loja", deleteProductDeps?.store_orders],
                      ["Números de série", deleteProductDeps?.serial_numbers],
                      ["Avarias", deleteProductDeps?.damages],
                      ["Itens de kit", deleteProductDeps?.kit_items],
                      ["Empréstimos", deleteProductDeps?.loan_items],
                    ] as [string, number | undefined][])
                      .filter(([, v]) => (v ?? 0) > 0)
                      .map(([label, v]) => (
                        <div key={label} className={cn(
                          "min-w-0 rounded-md border px-2.5 py-2",
                          isDark ? "border-white/10 bg-black/10" : "border-slate-200 bg-white",
                        )}>
                          <span className={cn("block truncate text-[10px] leading-tight", theme.textSecondary)}>{label}</span>
                          <span className={cn("mt-1 block text-sm font-bold tabular-nums", theme.textPrimary)}>{v}</span>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              <div className={cn(
                "w-full max-w-full space-y-3 rounded-lg border p-3 min-w-0 overflow-hidden",
                isDark ? "border-white/10 bg-white/[0.03]" : "border-slate-200 bg-white",
              )}>
                <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <div className={cn("text-sm font-semibold", theme.textPrimary)}>
                      Produto substituto
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Pesquise e selecione o produto que receberá os registros antes da exclusão.
                    </p>
                  </div>
                </div>
                <div className="relative">
                  <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Pesquisar por nome, SKU ou código..."
                    value={replacementSearch}
                    onChange={(e) => setReplacementSearch(e.target.value)}
                    className={cn("w-full pl-8 min-w-0", theme.inputBg, theme.border, theme.textPrimary)}
                  />
                </div>

                <div className={cn(
                  "w-full max-w-full rounded-lg border max-h-[38vh] overflow-y-auto overflow-x-hidden divide-y min-w-0",
                  isDark ? "border-white/10 divide-white/5" : "border-slate-200 divide-slate-100",
                )}>
                  {(() => {
                    const term = replacementSearch.trim().toLowerCase();
                    const all = (products || []).filter((p: any) =>
                      p.id !== deleteProduct?.id && (
                        !term ||
                        p.name?.toLowerCase().includes(term) ||
                        p.sku?.toLowerCase().includes(term) ||
                        p.barcode?.toLowerCase().includes(term)
                      )
                    );
                    const list = all.slice(0, 50);

                    if (list.length === 0) {
                      return (
                        <div className="p-4 text-center text-xs text-muted-foreground">
                          Nenhum produto encontrado
                        </div>
                      );
                    }

                    return (
                      <>
                        {list.map((p: any) => {
                          const selected = deleteReplacementId === p.id;
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => setDeleteReplacementId(p.id)}
                              className={cn(
                                "w-full max-w-full min-w-0 text-left px-3 py-2.5 grid grid-cols-[auto_minmax(0,1fr)] items-start gap-2 overflow-hidden transition-colors",
                                selected
                                  ? "bg-primary/10"
                                  : isDark ? "hover:bg-white/5" : "hover:bg-slate-50",
                              )}
                            >
                              <span className={cn(
                                "mt-1 h-3 w-3 rounded-full border shrink-0",
                                selected ? "border-primary bg-primary" : isDark ? "border-white/30" : "border-slate-300",
                              )} />
                              <span className="min-w-0 block w-full max-w-full overflow-hidden">
                                <span className={cn("block max-w-full text-[13px] font-medium leading-snug line-clamp-2 break-words [overflow-wrap:anywhere] [word-break:break-word]", theme.textPrimary)} title={p.name}>
                                  {p.name}
                                </span>
                                <span className="mt-1 grid max-w-full min-w-0 grid-cols-1 gap-1 text-[10px] font-mono leading-tight opacity-60 sm:grid-cols-2">
                                  <span className={cn(
                                    "block max-w-full min-w-0 truncate rounded px-1.5 py-0.5",
                                    isDark ? "bg-white/5" : "bg-slate-100",
                                  )}>
                                    SKU: {p.sku || "sem SKU"}
                                  </span>
                                  {p.barcode && (
                                    <span className={cn(
                                      "block max-w-full min-w-0 truncate rounded px-1.5 py-0.5",
                                      isDark ? "bg-white/5" : "bg-slate-100",
                                    )}>
                                      Cód: {p.barcode}
                                    </span>
                                  )}
                                </span>
                              </span>
                            </button>
                          );
                        })}
                        {all.length > list.length && (
                          <div className="px-3 py-2 text-[11px] text-center text-muted-foreground">
                            Mostrando {list.length} de {all.length} — refine a busca
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Os registros vinculados serão migrados para o produto selecionado antes da exclusão.
                </p>
              </div>
            </div>
          )}
          </div>
          <AlertDialogFooter className={cn(
            "w-full max-w-full shrink-0 px-5 py-4 border-t flex-col-reverse sm:flex-row gap-2 sm:space-x-0",
            isDark ? "border-white/10" : "border-slate-200",
          )}>
            <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <AlertDialogCancel
                className={cn(
                  "w-full sm:w-auto h-10 px-4 gap-2 font-medium border-border text-foreground hover:bg-muted",
                  isDark && "border-white/30 bg-white/5 text-white hover:bg-white/15 hover:text-white"
                )}
              >
                <X className="h-4 w-4 shrink-0" />
                Cancelar
              </AlertDialogCancel>

              {(deleteProductDeps || forceSubstitute) && (
                <Button
                  variant="outline"
                  disabled={deleteProductMutation.isPending}
                  onClick={() => {
                    if (deleteProduct) {
                      deleteProductMutation.mutate({ productId: deleteProduct.id, replacementId: undefined });
                    }
                  }}
                  className={cn(
                    "w-full sm:w-auto h-10 px-4 gap-2 font-medium border-destructive text-destructive hover:bg-destructive/10 hover:text-destructive",
                    isDark && "border-red-400/60 bg-red-500/10 text-red-300 hover:bg-red-500/20 hover:text-red-200"
                  )}
                >
                  <Trash2 className="h-4 w-4 shrink-0" />
                  Deletar sem substituir
                </Button>
              )}

              <AlertDialogAction
                disabled={checkingProductDeps || ((!!deleteProductDeps || forceSubstitute) && !deleteReplacementId) || deleteProductMutation.isPending}
                onClick={() => {
                  if (!deleteProduct) return;
                  if ((deleteProductDeps || forceSubstitute) && deleteReplacementId) {
                    setMergeState({ sourceId: deleteProduct.id, targetId: deleteReplacementId });
                    return;
                  }
                  deleteProductMutation.mutate({ productId: deleteProduct.id, replacementId: undefined });
                }}
                className={cn(
                  "w-full sm:w-auto h-10 px-4 gap-2 font-semibold",
                  (deleteProductDeps || forceSubstitute)
                    ? "bg-primary text-primary-foreground hover:bg-primary/90"
                    : "bg-destructive text-destructive-foreground hover:bg-destructive/90"
                )}
              >
                {deleteProductMutation.isPending ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                    Deletando...
                  </>
                ) : (deleteProductDeps || forceSubstitute) ? (
                  <>
                    <ArrowRightLeft className="h-4 w-4 shrink-0" />
                    Configurar substituição
                  </>
                ) : (
                  <>
                    <Trash2 className="h-4 w-4 shrink-0" />
                    Deletar Permanentemente
                  </>
                )}
              </AlertDialogAction>
            </div>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <ProductMergeDialog
        open={!!mergeState}
        onOpenChange={(o) => { if (!o) setMergeState(null); }}
        isDark={isDark}
        sourceProductId={mergeState?.sourceId}
        targetProductId={mergeState?.targetId}
        loading={deleteProductMutation.isPending}
        onConfirm={async () => {
          if (!mergeState) return;
          await deleteProductMutation.mutateAsync({
            productId: mergeState.sourceId,
            replacementId: mergeState.targetId,
          });
          setMergeState(null);
        }}
      />



      {/* Product Import Dialog */}
      <ProductImportDialog
        open={importDialogOpen}
        onOpenChange={setImportDialogOpen}
        onSuccess={() => {
          queryClient.invalidateQueries({ queryKey: ["pdv-products-stock"] });
          queryClient.invalidateQueries({ queryKey: ["pdv-products"] });
          queryClient.invalidateQueries({ queryKey: ["pdv-all-products"] });
        }}
      />
      <AlertDialog 
        open={showLocationConflictDialog.show} 
        onOpenChange={(open) => {
          if (!open) {
            setShowLocationConflictDialog(prev => ({ ...prev, show: false }));
            setConflictPage(0);
          }
        }}
      >
        <AlertDialogContent className={cn("max-w-md", isDark && "bg-[#0B1221] border-white/10")}>
          <AlertDialogHeader>
            <AlertDialogTitle className={cn("flex items-center gap-2", theme.textPrimary)}>
              <AlertTriangle className="h-5 w-5 text-amber-500" />
              Localização já ocupada
            </AlertDialogTitle>
            <AlertDialogDescription className={theme.textSecondary}>
              <div id="ts-visual-edit-probe-aedceadefe2d4b0d">
                Esta localização exata já possui {(showLocationConflictDialog.conflictingProducts || []).length > 1 ? "os produtos" : "o produto"}:
              </div>
              
              <div className="mt-2 min-h-[120px]">
                <ul className="space-y-1 list-disc list-inside font-medium text-amber-600 dark:text-amber-400">
                  {(showLocationConflictDialog.conflictingProducts || [])
                    .slice(conflictPage * CONFLICT_ITEMS_PER_PAGE, (conflictPage + 1) * CONFLICT_ITEMS_PER_PAGE)
                    .map(p => (
                      <li key={p.id} className="truncate">{p.name}</li>
                    ))}
                </ul>
              </div>

              {(showLocationConflictDialog.conflictingProducts || []).length > CONFLICT_ITEMS_PER_PAGE && (
                <div className="flex items-center justify-center gap-2 mt-4">
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-7 w-7"
                    disabled={conflictPage === 0}
                    onClick={() => setConflictPage(prev => Math.max(0, prev - 1))}
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <span className="text-[10px] font-mono">
                    {conflictPage + 1} / {Math.ceil((showLocationConflictDialog.conflictingProducts?.length || 0) / CONFLICT_ITEMS_PER_PAGE)}
                  </span>
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-7 w-7"
                    disabled={(conflictPage + 1) * CONFLICT_ITEMS_PER_PAGE >= (showLocationConflictDialog.conflictingProducts?.length || 0)}
                    onClick={() => setConflictPage(prev => prev + 1)}
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              )}

              <p className="mt-4 text-sm font-semibold">
                Deseja salvar o produto nesta mesma localização mesmo assim?
              </p>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className={cn(isDark && "bg-white/5 border-white/10 text-white hover:bg-white/10")}>
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              className={cn(theme.accentBg, "text-white")}
              onClick={() => {
                const data = showLocationConflictDialog.data;
                setShowLocationConflictDialog(prev => ({ ...prev, show: false }));
                bypassLocationCheckRef.current = true;
                saveProductMutation.mutate(data);
              }}

            >
              Sim, salvar mesmo assim
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default PDVEstoque;
