import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useModuleWriteAccess } from "@/hooks/useModuleWriteAccess";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Plus, Pencil, Search, Package, AlertCircle, Trash2, Upload, Download, Copy, ChevronDown, ChevronUp, ImagePlus, X, ArrowRightLeft, Building2, CheckSquare } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import BarcodeScanner from "@/components/cliente/BarcodeScanner";
import { ProductImportDialog } from "@/components/cliente/ProductImportDialog";
import ProductMergeDialog from "@/components/cliente/ProductMergeDialog";
import { generateProductTemplateXLSX } from "@/lib/product-import-template";
import { cn } from "@/lib/utils";
import { ReorderableTabsList } from "@/components/ui/reorderable-tabs-list";

interface ProductForm {
  id?: string;
  name: string;
  sku: string;
  barcode: string;
  description: string;
  unit: string;
  price: number;
  cost: number;
  stock_quantity: number;
  min_stock: number;
  is_service: boolean;
  active: boolean;
  warehouse_id: string;
  image_url: string;
  fixed_discount_percentage: number;
  // Location fields
  zona: string;
  corredor: string;
  prateleira: string;
  nivel_prateleira: string;
  bloco_prateleira: string;
  // Dimensions
  peso_kg: number;
  largura_cm: number;
  altura_cm: number;
  profundidade_cm: number;
  // Fiscal fields
  codigo_fiscal: string;
  ncm: string;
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
  // Reforma Tributária / adicionais
  cst_ibs: string;
  aliquota_ibs: number;
  cst_cbs: string;
  aliquota_cbs: number;
  codigo_beneficio_fiscal: string;
  gtin: string;
  peso_liquido: number;
  peso_bruto: number;
  // Tipo de base ICMS (simplificado)
  tipo_base_icms: "integral" | "reduzida" | "isenta" | "nao_tributada" | "st";
  // Bases de cálculo ICMS
  modalidade_bc_icms: number;
  reducao_bc_icms: number;
  // ICMS ST
  cst_icms_st: string;
  modalidade_bc_icms_st: number;
  mva_icms_st: number;
  reducao_bc_icms_st: number;
  aliquota_icms_st: number;
  // FCP
  percentual_fcp: number;
  percentual_fcp_st: number;
  // Modalidades PIS/COFINS
  pis_bc_modalidade: number;
  cofins_bc_modalidade: number;
}

const initialForm: ProductForm = {
  name: "",
  sku: "",
  barcode: "",
  description: "",
  unit: "un",
  price: 0,
  cost: 0,
  stock_quantity: 0,
  min_stock: 0,
  is_service: false,
  active: true,
  warehouse_id: "",
  image_url: "",
  fixed_discount_percentage: 0,
  // Location defaults
  zona: "",
  corredor: "",
  prateleira: "",
  nivel_prateleira: "",
  bloco_prateleira: "",
  // Dimensions defaults
  peso_kg: 0,
  largura_cm: 0,
  altura_cm: 0,
  profundidade_cm: 0,
  // Fiscal defaults
  codigo_fiscal: "",
  ncm: "",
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
  cst_ibs: "",
  aliquota_ibs: 0,
  cst_cbs: "",
  aliquota_cbs: 0,
  codigo_beneficio_fiscal: "",
  gtin: "",
  peso_liquido: 0,
  peso_bruto: 0,
  tipo_base_icms: "integral",
  modalidade_bc_icms: 3,
  reducao_bc_icms: 0,
  cst_icms_st: "",
  modalidade_bc_icms_st: 4,
  mva_icms_st: 0,
  reducao_bc_icms_st: 0,
  aliquota_icms_st: 0,
  percentual_fcp: 0,
  percentual_fcp_st: 0,
  pis_bc_modalidade: 0,
  cofins_bc_modalidade: 0,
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
  { value: "01", label: "01 - Operação Tributável - BC = valor da operação alíquota normal" },
  { value: "02", label: "02 - Operação Tributável - BC = valor da operação alíquota diferenciada" },
  { value: "03", label: "03 - Operação Tributável - BC = quantidade vendida x alíquota por unidade" },
  { value: "04", label: "04 - Operação Tributável - Tributação Monofásica - Alíquota Zero" },
  { value: "05", label: "05 - Operação Tributável por ST" },
  { value: "06", label: "06 - Operação Tributável - Alíquota Zero" },
  { value: "07", label: "07 - Operação Isenta da Contribuição" },
  { value: "08", label: "08 - Operação sem Incidência da Contribuição" },
  { value: "09", label: "09 - Operação com Suspensão da Contribuição" },
  { value: "49", label: "49 - Outras Operações de Saída" },
  { value: "99", label: "99 - Outras Operações" },
];

const PDVProdutos = () => {
  const { selectedCompany, loading: clientLoading } = useClient();
  const { roles } = useAuth();
  const { toast } = useToast();
  const { isDark, theme } = useClientThemeClasses();
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [importDialogOpen, setImportDialogOpen] = useState(false);
  const [productToDelete, setProductToDelete] = useState<any>(null);
  const [deleteDependencies, setDeleteDependencies] = useState<any>(null);
  const [replacementProductId, setReplacementProductId] = useState<string>("");
  const [mergeState, setMergeState] = useState<{ sourceId: string; targetId: string } | null>(null);
  const [checkingDeps, setCheckingDeps] = useState(false);
  const [searchTerm, setSearchTerm] = usePersistentFilter("PDVProdutos:searchTerm", "");
  const [form, setForm] = useState<ProductForm>(initialForm);
  const [expandedProductId, setExpandedProductId] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [extraImages, setExtraImages] = useState<{ id?: string; image_url: string }[]>([]);
  const [uploadingExtraImage, setUploadingExtraImage] = useState(false);
  const [transferMode, setTransferMode] = useState<"mover" | "copiar">("copiar");
  const [transferDestination, setTransferDestination] = useState<string>("");
  const [transferring, setTransferring] = useState(false);
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [bulkDeleteDialogOpen, setBulkDeleteDialogOpen] = useState(false);
  const [deletingBulk, setDeletingBulk] = useState(false);

  const { canWrite } = useModuleWriteAccess();
  const canManageProducts = canWrite("armazem_estoque") || canWrite("pdv") || canWrite("gestao_armazem");

  // Fetch transfer destinations (matriz + branches)
  const { data: transferDestinations = [] } = useQuery({
    queryKey: ["transfer-destinations", selectedCompany?.id],
    queryFn: async () => {
      if (!selectedCompany?.id) return [];
      const destinations: { id: string; name: string; cnpj: string; type: string }[] = [];

      // Fetch the REAL company record to get actual matriz_id (BranchCompanyProvider may override context)
      const { data: realCompany } = await supabase
        .from("companies")
        .select("id, matriz_id")
        .eq("id", selectedCompany.id)
        .single();

      const actualMatrizId = realCompany?.matriz_id ?? null;

      // If current company is a branch, add the matriz as destination
      if (actualMatrizId) {
        const { data: parent } = await supabase
          .from("companies")
          .select("id, nome_fantasia, razao_social, cnpj")
          .eq("id", actualMatrizId)
          .single();
        if (parent) {
          destinations.push({
            id: parent.id,
            name: parent.nome_fantasia || parent.razao_social,
            cnpj: parent.cnpj,
            type: "Matriz",
          });
        }
      }

      // Get sibling branches (or child branches if current is matriz)
      const rootId = actualMatrizId || selectedCompany.id;
      const { data: branches } = await supabase
        .from("companies")
        .select("id, nome_fantasia, razao_social, cnpj")
        .eq("matriz_id", rootId)
        .neq("id", selectedCompany.id);

      branches?.forEach((b) => {
        destinations.push({
          id: b.id,
          name: b.nome_fantasia || b.razao_social,
          cnpj: b.cnpj,
          type: "Filial",
        });
      });

      return destinations;
    },
    enabled: !!selectedCompany?.id,
  });

  const { data: products, isLoading } = useQuery({
    queryKey: ["pdv-all-products", selectedCompany?.id],
    queryFn: async () => {
      if (!selectedCompany?.id) return [];
      const { data, error } = await supabase
        .from("products")
        .select("*")
        .eq("company_id", selectedCompany.id)
        .order("name");
      if (error) throw error;
      return data;
    },
    enabled: !!selectedCompany?.id,
  });

  // Query all serial numbers for search
  const { data: allSerials } = useQuery({
    queryKey: ["all-product-serials", selectedCompany?.id],
    queryFn: async () => {
      if (!selectedCompany?.id) return [];
      const { data, error } = await supabase
        .from("product_serial_numbers")
        .select("id, serial_number, product_id, status")
        .eq("company_id", selectedCompany.id)
        .not("status", "in", "(vendido,desativado)");
      if (error) throw error;
      return data;
    },
    enabled: !!selectedCompany?.id,
  });

  const { data: warehouses } = useQuery({
    queryKey: ["pdv-warehouses", selectedCompany?.id],
    queryFn: async () => {
      // Fetch warehouses for this company
      const { data: directWarehouses, error } = await supabase
        .from("warehouses")
        .select("id, nome")
        .eq("company_id", selectedCompany!.id)
        .eq("ativo", true)
        .order("nome");
      if (error) throw error;

      // Also fetch parent (matriz) warehouses if this is a branch
      const { data: companyInfo } = await supabase
        .from("companies")
        .select("matriz_id")
        .eq("id", selectedCompany!.id)
        .maybeSingle();

      if (companyInfo?.matriz_id) {
        const { data: parentWarehouses } = await supabase
          .from("warehouses")
          .select("id, nome")
          .eq("company_id", companyInfo.matriz_id)
          .eq("ativo", true)
          .order("nome");

        const combined = [...(directWarehouses || []), ...(parentWarehouses || [])];
        // Deduplicate by id
        const seen = new Set<string>();
        return combined.filter((w) => {
          if (seen.has(w.id)) return false;
          seen.add(w.id);
          return true;
        });
      }

      return directWarehouses;
    },
    enabled: !!selectedCompany?.id,
  });

  const saveMutation = useMutation({
    mutationFn: async (data: ProductForm) => {
      if (!selectedCompany?.id) throw new Error("Empresa não selecionada");

      const productData = {
        company_id: selectedCompany.id,
        name: data.name,
        sku: data.sku || null,
        codigo_fiscal: data.codigo_fiscal || null,
        barcode: data.barcode || null,
        description: data.description || null,
        unit: data.unit,
        price: data.price,
        cost: data.cost,
        stock_quantity: data.is_service ? 0 : data.stock_quantity,
        min_stock: data.min_stock,
        is_service: data.is_service,
        active: data.active,
        fixed_discount_percentage: data.fixed_discount_percentage || 0,
        ncm: data.ncm || null,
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
        warehouse_id: data.warehouse_id || null,
        image_url: data.image_url || null,
        zona: data.zona || null,
        corredor: data.corredor || null,
        prateleira: data.prateleira || null,
        nivel_prateleira: data.nivel_prateleira || null,
        bloco_prateleira: data.bloco_prateleira || null,
        peso_kg: data.peso_kg || null,
        largura_cm: data.largura_cm || null,
        altura_cm: data.altura_cm || null,
        profundidade_cm: data.profundidade_cm || null,
        cst_ibs: data.cst_ibs || null,
        aliquota_ibs: data.aliquota_ibs || null,
        cst_cbs: data.cst_cbs || null,
        aliquota_cbs: data.aliquota_cbs || null,
        codigo_beneficio_fiscal: data.codigo_beneficio_fiscal || null,
        gtin: data.gtin || null,
        peso_liquido: data.peso_liquido || null,
        peso_bruto: data.peso_bruto || null,
        tipo_base_icms: data.tipo_base_icms || "integral",
        modalidade_bc_icms: data.modalidade_bc_icms,
        reducao_bc_icms: data.reducao_bc_icms || 0,
        cst_icms_st: data.cst_icms_st || null,
        modalidade_bc_icms_st: data.modalidade_bc_icms_st,
        mva_icms_st: data.mva_icms_st || 0,
        reducao_bc_icms_st: data.reducao_bc_icms_st || 0,
        aliquota_icms_st: data.aliquota_icms_st || 0,
        percentual_fcp: data.percentual_fcp || 0,
        percentual_fcp_st: data.percentual_fcp_st || 0,
        pis_bc_modalidade: data.pis_bc_modalidade,
        cofins_bc_modalidade: data.cofins_bc_modalidade,
      };

      if (data.id) {
        const { error } = await supabase
          .from("products")
          .update(productData)
          .eq("id", data.id);
        if (error) throw error;
        return data; // return to use in onSuccess
      } else {
        const { data: inserted, error } = await supabase.from("products").insert(productData).select("id").single();
        if (error) throw error;
        // Save extra images for new product
        if (inserted && extraImages.length > 0) {
          await supabase.from("product_images").insert(
            extraImages.map((img, i) => ({
              product_id: inserted.id,
              company_id: selectedCompany.id,
              image_url: img.image_url,
              sort_order: i,
            }))
          );
        }
        return { ...data, id: inserted.id };
      }
    },
    onSuccess: async (_, variables) => {
      // Save extra images if we have a product id
      if (variables.id && selectedCompany?.id) {
        // Delete existing extra images, then re-insert
        await supabase.from("product_images").delete().eq("product_id", variables.id);
        if (extraImages.length > 0) {
          await supabase.from("product_images").insert(
            extraImages.map((img, i) => ({
              product_id: variables.id!,
              company_id: selectedCompany.id,
              image_url: img.image_url,
              sort_order: i,
            }))
          );
        }
      }
      toast({ title: `Produto ${form.id ? "atualizado" : "criado"} com sucesso!` });
      setDialogOpen(false);
      setForm(initialForm);
      setExtraImages([]);
      queryClient.invalidateQueries({ queryKey: ["pdv-all-products"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-products"] });
    },
    onError: (error) => {
      toast({
        title: "Erro ao salvar produto",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async ({ productId, replacementId, forceDelete }: { productId: string; replacementId?: string; forceDelete?: boolean }) => {
      if (replacementId) {
        const { error } = await supabase.rpc("reassign_and_delete_product", {
          p_product_id: productId,
          p_replacement_id: replacementId,
        });
        if (error) throw error;
      } else if (forceDelete) {
        const { error } = await (supabase.rpc as any)("force_delete_product", {
          p_product_id: productId,
        });
        if (error) throw error;
      } else {
        const { error } = await (supabase.rpc as any)("force_delete_product", {
          p_product_id: productId,
        });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["pdv-all-products"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-products"] });
      setDeleteDialogOpen(false);
      setProductToDelete(null);
      setDeleteDependencies(null);
      setReplacementProductId("");
      toast({ title: "Produto deletado com sucesso!" });
    },
    onError: (error: any) => {
      toast({
        title: "Erro ao deletar produto",
        description: error.message,
        variant: "destructive",
      });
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
        
        // Optimistic update
        queryClient.setQueryData(["pdv-all-products", selectedCompany?.id], (old: any) => {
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
        queryClient.invalidateQueries({ queryKey: ["pdv-all-products"] }),
        queryClient.invalidateQueries({ queryKey: ["pdv-products"] }),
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

  const toggleSelectProduct = (productId: string) => {
    setSelectedProductIds(prev => 
      prev.includes(productId) 
        ? prev.filter(id => id !== productId) 
        : [...prev, productId]
    );
  };

  const toggleSelectAll = () => {
    if (selectedProductIds.length === filteredProducts?.length) {
      setSelectedProductIds([]);
    } else {
      setSelectedProductIds(filteredProducts?.map(p => p.id) || []);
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

  const handleTransferProduct = async () => {
    if (!form.id || !transferDestination || !selectedCompany?.id) return;
    setTransferring(true);
    try {
      if (transferMode === "mover") {
        // Move: update company_id + related records
        const { error } = await supabase
          .from("products")
          .update({ company_id: transferDestination })
          .eq("id", form.id);
        if (error) throw error;

        // Move serial numbers
        await supabase
          .from("product_serial_numbers")
          .update({ company_id: transferDestination })
          .eq("product_id", form.id)
          .eq("company_id", selectedCompany.id);

        // Move stock movements
        await supabase
          .from("stock_movements")
          .update({ company_id: transferDestination })
          .eq("product_id", form.id)
          .eq("company_id", selectedCompany.id);

        toast({ title: "Produto movido com sucesso!" });
      } else {
        // Copy: create new product at destination with zero stock
        const { data: original } = await supabase
          .from("products")
          .select("*")
          .eq("id", form.id)
          .single();
        if (!original) throw new Error("Produto não encontrado");

        const { id, created_at, updated_at, stock_quantity, ...rest } = original;
        const { error } = await supabase.from("products").insert({
          ...rest,
          company_id: transferDestination,
          stock_quantity: 0,
        });
        if (error) throw error;
        toast({ title: "Produto copiado com sucesso!" });
      }

      queryClient.invalidateQueries({ queryKey: ["pdv-all-products"] });
      setDialogOpen(false);
      setTransferDestination("");
    } catch (err: any) {
      toast({ title: "Erro na transferência", description: err.message, variant: "destructive" });
    } finally {
      setTransferring(false);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedCompany?.id) return;
    
    setUploadingImage(true);
    try {
      const fileExt = file.name.split(".").pop();
      const filePath = `${selectedCompany.id}/${crypto.randomUUID()}.${fileExt}`;
      
      const { error: uploadError } = await supabase.storage
        .from("product-images")
        .upload(filePath, file);
      
      if (uploadError) throw uploadError;
      
      const { data: { publicUrl } } = supabase.storage
        .from("product-images")
        .getPublicUrl(filePath);
      
      setForm((prev) => ({ ...prev, image_url: publicUrl }));
      toast({ title: "Imagem enviada com sucesso!" });
    } catch (error: any) {
      toast({ title: "Erro ao enviar imagem", description: error.message, variant: "destructive" });
    } finally {
      setUploadingImage(false);
    }
  };

  const handleExtraImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedCompany?.id) return;
    
    setUploadingExtraImage(true);
    try {
      const fileExt = file.name.split(".").pop();
      const filePath = `${selectedCompany.id}/${crypto.randomUUID()}.${fileExt}`;
      
      const { error: uploadError } = await supabase.storage
        .from("product-images")
        .upload(filePath, file);
      
      if (uploadError) throw uploadError;
      
      const { data: { publicUrl } } = supabase.storage
        .from("product-images")
        .getPublicUrl(filePath);
      
      setExtraImages((prev) => [...prev, { image_url: publicUrl }]);
      toast({ title: "Imagem adicional enviada!" });
    } catch (error: any) {
      toast({ title: "Erro ao enviar imagem", description: error.message, variant: "destructive" });
    } finally {
      setUploadingExtraImage(false);
    }
  };

  const handleEditProduct = async (product: any) => {
    setForm({
      id: product.id,
      name: product.name,
      sku: product.sku || "",
      barcode: product.barcode || "",
      description: product.description || "",
      unit: product.unit || "un",
      price: Number(product.price),
      cost: Number(product.cost),
      stock_quantity: Number(product.stock_quantity),
      min_stock: Number(product.min_stock),
      is_service: product.is_service,
      active: product.active,
      warehouse_id: product.warehouse_id || "",
      image_url: product.image_url || "",
      fixed_discount_percentage: Number(product.fixed_discount_percentage) || 0,
      zona: product.zona || "",
      corredor: product.corredor || "",
      prateleira: product.prateleira || "",
      nivel_prateleira: product.nivel_prateleira || "",
      bloco_prateleira: product.bloco_prateleira || "",
      peso_kg: Number(product.peso_kg) || 0,
      largura_cm: Number(product.largura_cm) || 0,
      altura_cm: Number(product.altura_cm) || 0,
      profundidade_cm: Number(product.profundidade_cm) || 0,
      ncm: product.ncm || "",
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
      cst_ibs: product.cst_ibs || "",
      aliquota_ibs: Number(product.aliquota_ibs) || 0,
      cst_cbs: product.cst_cbs || "",
      aliquota_cbs: Number(product.aliquota_cbs) || 0,
      codigo_beneficio_fiscal: product.codigo_beneficio_fiscal || "",
      gtin: product.gtin || "",
      peso_liquido: Number(product.peso_liquido) || 0,
      peso_bruto: Number(product.peso_bruto) || 0,
      tipo_base_icms: (product.tipo_base_icms as any) || "integral",
      modalidade_bc_icms: product.modalidade_bc_icms ?? 3,
      reducao_bc_icms: Number(product.reducao_bc_icms) || 0,
      cst_icms_st: product.cst_icms_st || "",
      modalidade_bc_icms_st: product.modalidade_bc_icms_st ?? 4,
      mva_icms_st: Number(product.mva_icms_st) || 0,
      reducao_bc_icms_st: Number(product.reducao_bc_icms_st) || 0,
      aliquota_icms_st: Number(product.aliquota_icms_st) || 0,
      percentual_fcp: Number(product.percentual_fcp) || 0,
      percentual_fcp_st: Number(product.percentual_fcp_st) || 0,
      pis_bc_modalidade: product.pis_bc_modalidade ?? 0,
      cofins_bc_modalidade: product.cofins_bc_modalidade ?? 0,
    });
    // Load extra images
    const { data: imgs } = await supabase
      .from("product_images")
      .select("id, image_url")
      .eq("product_id", product.id)
      .order("sort_order");
    setExtraImages(imgs || []);
    setDialogOpen(true);
  };

  const handleDeleteProduct = async (product: any) => {
    setProductToDelete(product);
    setReplacementProductId("");
    setCheckingDeps(true);
    setDeleteDialogOpen(true);
    try {
      const { data, error } = await supabase.rpc("check_product_dependencies", { p_product_id: product.id });
      if (error) throw error;
      setDeleteDependencies((data as any)?.total > 0 ? data : null);
    } catch {
      setDeleteDependencies(null);
    } finally {
      setCheckingDeps(false);
    }
  };

  const handleDuplicateProduct = (product: any) => {
    setForm({
      name: `${product.name} (Cópia)`,
      sku: "",
      codigo_fiscal: "",
      barcode: "",
      description: product.description || "",
      unit: product.unit || "un",
      price: Number(product.price),
      cost: Number(product.cost),
      stock_quantity: 0,
      min_stock: Number(product.min_stock),
      is_service: product.is_service,
      active: true,
      warehouse_id: product.warehouse_id || "",
      image_url: product.image_url || "",
      fixed_discount_percentage: Number(product.fixed_discount_percentage) || 0,
      zona: product.zona || "",
      corredor: product.corredor || "",
      prateleira: product.prateleira || "",
      nivel_prateleira: product.nivel_prateleira || "",
      bloco_prateleira: product.bloco_prateleira || "",
      peso_kg: Number(product.peso_kg) || 0,
      largura_cm: Number(product.largura_cm) || 0,
      altura_cm: Number(product.altura_cm) || 0,
      profundidade_cm: Number(product.profundidade_cm) || 0,
      ncm: product.ncm || "",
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
      cst_ibs: product.cst_ibs || "",
      aliquota_ibs: Number(product.aliquota_ibs) || 0,
      cst_cbs: product.cst_cbs || "",
      aliquota_cbs: Number(product.aliquota_cbs) || 0,
      codigo_beneficio_fiscal: product.codigo_beneficio_fiscal || "",
      gtin: product.gtin || "",
      peso_liquido: Number(product.peso_liquido) || 0,
      peso_bruto: Number(product.peso_bruto) || 0,
      tipo_base_icms: (product.tipo_base_icms as any) || "integral",
      modalidade_bc_icms: product.modalidade_bc_icms ?? 3,
      reducao_bc_icms: Number(product.reducao_bc_icms) || 0,
      cst_icms_st: product.cst_icms_st || "",
      modalidade_bc_icms_st: product.modalidade_bc_icms_st ?? 4,
      mva_icms_st: Number(product.mva_icms_st) || 0,
      reducao_bc_icms_st: Number(product.reducao_bc_icms_st) || 0,
      aliquota_icms_st: Number(product.aliquota_icms_st) || 0,
      percentual_fcp: Number(product.percentual_fcp) || 0,
      percentual_fcp_st: Number(product.percentual_fcp_st) || 0,
      pis_bc_modalidade: product.pis_bc_modalidade ?? 0,
      cofins_bc_modalidade: product.cofins_bc_modalidade ?? 0,
    });
    setDialogOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast({
        title: "Nome é obrigatório",
        variant: "destructive",
      });
      return;
    }
    saveMutation.mutate(form);
  };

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

  const filteredProducts = products?.filter((p) => {
    const term = searchTerm.toLowerCase();
    return (
      p.name.toLowerCase().includes(term) ||
      p.sku?.toLowerCase().includes(term) ||
      p.barcode?.includes(searchTerm) ||
      !!matchedSerialsByProduct[p.id]
    );
  });

  if (clientLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <span className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  if (!selectedCompany?.id) {
    return (
      <div className="flex flex-col items-center justify-center py-12 gap-4">
        <AlertCircle className="h-12 w-12 text-destructive" />
        <p className={cn("text-destructive text-center font-medium", theme.textPrimary)}>
          Seu usuário não está vinculado a nenhuma empresa.
        </p>
        <p className={cn("text-sm text-center", theme.textSecondary)}>
          Contate a contabilidade para resolver este problema.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-4 justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search className={cn("absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4", theme.textSecondary)} />
          <Input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar produtos..."
            className={cn("pl-10", theme.inputBg, theme.border, theme.textPrimary)}
          />
        </div>

        {canManageProducts && (
          <div className="flex gap-2 flex-wrap items-center">
            {selectedProductIds.length > 0 && (
              <AlertDialog open={bulkDeleteDialogOpen} onOpenChange={setBulkDeleteDialogOpen}>
                <AlertDialogTrigger asChild>
                  <Button variant="destructive" size="sm" className="h-9">
                    <Trash2 className="h-4 w-4 mr-2" />
                    Excluir em Lote ({selectedProductIds.length})
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent className={cn(isDark && "bg-[#161b22] border-white/10")}>
                  <AlertDialogHeader>
                    <AlertDialogTitle className={theme.textPrimary}>Confirmar Exclusão em Lote</AlertDialogTitle>
                    <AlertDialogDescription className={theme.textSecondary}>
                      Tem certeza que deseja excluir permanentemente {selectedProductIds.length} produtos selecionados?
                      Esta ação removerá todos os registros vinculados e não pode ser desfeita.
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
            )}
            <Button variant="outline" onClick={handleDownloadTemplate} className={cn("h-9", isDark && "bg-[#111111] border-white/15 text-white hover:bg-[#1e3050]")}>
              <Download className="h-4 w-4 mr-2" />
              Template
            </Button>
            <Button variant="outline" onClick={() => setImportDialogOpen(true)} className={cn(isDark && "bg-[#111111] border-white/15 text-white hover:bg-[#1e3050]")}>
              <Upload className="h-4 w-4 mr-2" />
              Importar
            </Button>
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
              <DialogTrigger asChild>
                <Button onClick={() => { setForm(initialForm); setExtraImages([]); }} className={cn(theme.accentBg, "text-white hover:opacity-90")}>
                  <Plus className="h-4 w-4 mr-2" />
                  Novo Produto
                </Button>
              </DialogTrigger>
            <DialogContent className={cn("max-w-2xl max-h-[90vh] overflow-y-auto", isDark && "bg-[#161b22] border-white/10")}>
              <DialogHeader className="flex flex-row items-center justify-between gap-2">
                <DialogTitle className={theme.textPrimary}>
                  {form.id ? "Editar Produto" : "Novo Produto"}
                </DialogTitle>
                <Button
                  type="submit"
                  form="product-form"
                  className={cn(theme.accentBg, "text-white hover:opacity-90 shrink-0")}
                  size="sm"
                  disabled={saveMutation.isPending}
                >
                  {saveMutation.isPending ? "Salvando..." : "Salvar"}
                </Button>
              </DialogHeader>
              <form id="product-form" onSubmit={handleSubmit}>
                <Tabs defaultValue="geral" className="w-full">
                  <ReorderableTabsList groupKey="PDVProdutos" className={cn("grid w-full", form.id && transferDestinations.length > 0 ? "grid-cols-4" : "grid-cols-3", isDark && "bg-[#111111]")}>
                    <TabsTrigger value="geral" className={cn(isDark && "data-[state=active]:bg-[#1e3a5f] data-[state=active]:text-white")}>Dados Gerais</TabsTrigger>
                    <TabsTrigger value="localizacao" className={cn(isDark && "data-[state=active]:bg-[#1e3a5f] data-[state=active]:text-white")}>Localização</TabsTrigger>
                    <TabsTrigger value="fiscal" className={cn(isDark && "data-[state=active]:bg-[#1e3a5f] data-[state=active]:text-white")}>Dados Fiscais</TabsTrigger>
                    {form.id && transferDestinations.length > 0 && (
                      <TabsTrigger value="transferir" className={cn(isDark && "data-[state=active]:bg-[#1e3a5f] data-[state=active]:text-white")}>
                        <ArrowRightLeft className="h-3 w-3 mr-1" />Transferir
                      </TabsTrigger>
                    )}
                  </ReorderableTabsList>

                  <TabsContent value="geral" className="space-y-4 mt-4">
                    {/* Image Upload */}
                    <div className="space-y-2">
                      <Label className={theme.textSecondary}>Imagens do Produto</Label>
                      <div className="flex items-start gap-3 flex-wrap">
                        {/* Main image */}
                        {form.image_url ? (
                          <div className="relative w-24 h-24 rounded-lg overflow-hidden border border-white/20">
                            <img src={form.image_url} alt="Principal" className="w-full h-full object-cover" />
                            <span className="absolute bottom-0 left-0 right-0 bg-black/60 text-white text-[9px] text-center py-0.5 font-medium">Principal</span>
                            <button
                              type="button"
                              onClick={() => setForm({ ...form, image_url: "" })}
                              className="absolute top-1 right-1 bg-black/60 text-white rounded-full p-0.5 hover:bg-black/80"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        ) : (
                          <label className={cn(
                            "w-24 h-24 rounded-lg border-2 border-dashed flex flex-col items-center justify-center cursor-pointer hover:opacity-80 transition-opacity",
                            isDark ? "border-white/30 text-white/50 hover:border-white/50" : "border-slate-300 text-slate-400 hover:border-slate-400"
                          )}>
                            <ImagePlus className="h-6 w-6 mb-1" />
                            <span className="text-[10px] font-medium">{uploadingImage ? "Enviando..." : "Principal"}</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={handleImageUpload}
                              disabled={uploadingImage}
                            />
                          </label>
                        )}

                        {/* Extra images */}
                        {extraImages.map((img, idx) => (
                          <div key={idx} className="relative w-24 h-24 rounded-lg overflow-hidden border border-white/20">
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

                        {/* Add more button */}
                        {extraImages.length < 5 && (
                          <label className={cn(
                            "w-24 h-24 rounded-lg border-2 border-dashed flex flex-col items-center justify-center cursor-pointer hover:opacity-80 transition-opacity",
                            isDark ? "border-white/30 text-white/50 hover:border-white/50" : "border-slate-300 text-slate-400 hover:border-slate-400"
                          )}>
                            <Plus className="h-5 w-5 mb-0.5" />
                            <span className="text-[10px] font-medium">{uploadingExtraImage ? "Enviando..." : "Mais fotos"}</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={handleExtraImageUpload}
                              disabled={uploadingExtraImage}
                            />
                          </label>
                        )}
                      </div>
                      <p className={cn("text-[11px]", theme.textSecondary)}>
                        Adicione até 6 imagens (1 principal + 5 extras). A primeira será exibida nos cards.
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <Switch
                        checked={form.is_service}
                        onCheckedChange={(checked) =>
                          setForm({ ...form, is_service: checked })
                        }
                      />
                      <Label className={theme.textSecondary}>É um serviço (sem estoque)</Label>
                    </div>

                    <div className="space-y-2">
                      <Label className={theme.textSecondary}>Nome *</Label>
                      <Input
                        value={form.name}
                        onChange={(e) => setForm({ ...form, name: e.target.value })}
                        placeholder="Nome do produto"
                        required
                        className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label className={theme.textSecondary}>SKU</Label>
                        <Input
                          value={form.sku}
                          onChange={(e) => setForm({ ...form, sku: e.target.value })}
                          placeholder="SKU"
                          className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label className={theme.textSecondary}>Código de Barras / SN</Label>
                        <div className="flex gap-2">
                          <Input
                            value={form.barcode}
                            onChange={(e) =>
                              setForm({ ...form, barcode: e.target.value })
                            }
                            placeholder="Código de barras"
                            className={cn("flex-1", theme.inputBg, theme.border, theme.textPrimary)}
                          />
                          <BarcodeScanner
                            onScan={(barcode) => setForm({ ...form, barcode })}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label className={theme.textSecondary}>Preço de Venda (R$)</Label>
                        <Input
                          type="number"
                          min="0"
                          step="0.01"
                          value={form.price}
                          onChange={(e) =>
                            setForm({ ...form, price: Number(e.target.value) })
                          }
                          className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label className={theme.textSecondary}>Custo (R$)</Label>
                        <Input
                          type="number"
                          min="0"
                          step="0.01"
                          value={form.cost}
                          onChange={(e) =>
                            setForm({ ...form, cost: Number(e.target.value) })
                          }
                          className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                        />
                    </div>
 
                    <div className="space-y-2">
                      <Label className={theme.textSecondary}>Desconto Fixo (%) - Ex: Demostração</Label>
                      <Input
                        type="number"
                        min="0"
                        max="100"
                        step="0.1"
                        value={form.fixed_discount_percentage}
                        onChange={(e) =>
                          setForm({ ...form, fixed_discount_percentage: Number(e.target.value) })
                        }
                        placeholder="Ex: 30"
                        className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                      />
                    </div>
                    </div>

                    {!form.is_service && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label className={theme.textSecondary}>Estoque Inicial</Label>
                          <Input
                            type="number"
                            min="0"
                            step="0.001"
                            value={form.stock_quantity}
                            onChange={(e) =>
                              setForm({
                                ...form,
                                stock_quantity: Number(e.target.value),
                              })
                            }
                            className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                          />
                        </div>
                        <div className="space-y-2">
                          <Label className={theme.textSecondary}>Estoque Mínimo</Label>
                          <Input
                            type="number"
                            min="0"
                            step="0.001"
                            value={form.min_stock}
                            onChange={(e) =>
                              setForm({ ...form, min_stock: Number(e.target.value) })
                            }
                            className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                          />
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label className={theme.textSecondary}>Unidade</Label>
                        <Input
                          value={form.unit}
                          onChange={(e) => setForm({ ...form, unit: e.target.value })}
                          placeholder="un, kg, etc."
                          className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                        />
                      </div>
                      <div className="flex items-center gap-2 pt-6">
                        <Switch
                          checked={form.active}
                          onCheckedChange={(checked) =>
                            setForm({ ...form, active: checked })
                          }
                        />
                        <Label className={theme.textPrimary}>Ativo</Label>
                      </div>
                    </div>
                  </TabsContent>

                  <TabsContent value="localizacao" className="space-y-4 mt-4">
                    <p className={cn("text-sm", theme.textSecondary)}>Mapeamento físico do produto no estoque</p>

                    {!form.is_service && (
                      <div className="space-y-2">
                        <Label className={theme.textSecondary}>Armazém</Label>
                        <Select
                          value={form.warehouse_id || "none"}
                          onValueChange={(value) => setForm({ ...form, warehouse_id: value === "none" ? "" : value })}
                        >
                          <SelectTrigger className={cn(theme.inputBg, theme.border, theme.textPrimary)}>
                            <SelectValue placeholder="Selecione o armazém" />
                          </SelectTrigger>
                          <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                            <SelectItem value="none" className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>
                              Nenhum
                            </SelectItem>
                            {warehouses?.map((w: any) => (
                              <SelectItem key={w.id} value={w.id} className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>
                                {w.nome}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}
                    
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label className={theme.textSecondary}>Zona / Setor</Label>
                        <Input
                          value={form.zona}
                          onChange={(e) => setForm({ ...form, zona: e.target.value })}
                          placeholder="Ex: A, Zona 1, Seco"
                          className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label className={theme.textSecondary}>Corredor</Label>
                        <Input
                          value={form.corredor}
                          onChange={(e) => setForm({ ...form, corredor: e.target.value })}
                          placeholder="Ex: C3, Corredor 5"
                          className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label className={theme.textSecondary}>Prateleira</Label>
                        <Input
                          value={form.prateleira}
                          onChange={(e) => setForm({ ...form, prateleira: e.target.value })}
                          placeholder="Ex: P2, Prateleira B"
                          className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label className={theme.textSecondary}>Nível</Label>
                        <Input
                          value={form.nivel_prateleira}
                          onChange={(e) => setForm({ ...form, nivel_prateleira: e.target.value })}
                          placeholder="Ex: N1, Nível 3"
                          className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                        />
                      </div>
                      <div className="space-y-2 col-span-2">
                        <Label className={theme.textSecondary}>Bloco / Posição</Label>
                        <Input
                          value={form.bloco_prateleira}
                          onChange={(e) => setForm({ ...form, bloco_prateleira: e.target.value })}
                          placeholder="Ex: B1, Posição 4"
                          className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                        />
                      </div>
                    </div>

                    <div className="border-t pt-4 mt-4">
                      <p className={cn("text-sm font-medium mb-3", theme.textPrimary)}>Dimensões e Peso</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label className={theme.textSecondary}>Peso (kg)</Label>
                          <Input
                            type="number"
                            step="0.01"
                            value={form.peso_kg || ""}
                            onChange={(e) => setForm({ ...form, peso_kg: parseFloat(e.target.value) || 0 })}
                            placeholder="0.00"
                            className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                          />
                        </div>
                        <div className="space-y-2">
                          <Label className={theme.textSecondary}>Largura (cm)</Label>
                          <Input
                            type="number"
                            step="0.1"
                            value={form.largura_cm || ""}
                            onChange={(e) => setForm({ ...form, largura_cm: parseFloat(e.target.value) || 0 })}
                            placeholder="0.0"
                            className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                          />
                        </div>
                        <div className="space-y-2">
                          <Label className={theme.textSecondary}>Altura (cm)</Label>
                          <Input
                            type="number"
                            step="0.1"
                            value={form.altura_cm || ""}
                            onChange={(e) => setForm({ ...form, altura_cm: parseFloat(e.target.value) || 0 })}
                            placeholder="0.0"
                            className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                          />
                        </div>
                        <div className="space-y-2">
                          <Label className={theme.textSecondary}>Profundidade (cm)</Label>
                          <Input
                            type="number"
                            step="0.1"
                            value={form.profundidade_cm || ""}
                            onChange={(e) => setForm({ ...form, profundidade_cm: parseFloat(e.target.value) || 0 })}
                            placeholder="0.0"
                            className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                          />
                        </div>
                      </div>
                    </div>
                  </TabsContent>

                    <TabsContent value="fiscal" className="space-y-4 mt-4">
                    <div className="space-y-2">
                      <Label className={theme.textSecondary}>Código do Item (Nota Fiscal)</Label>
                      <Input
                        value={form.codigo_fiscal}
                        onChange={(e) => setForm({ ...form, codigo_fiscal: e.target.value })}
                        placeholder="Código do item conforme NF"
                        className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label className={theme.textSecondary}>NCM</Label>
                        <Input
                          value={form.ncm}
                          onChange={(e) => setForm({ ...form, ncm: e.target.value })}
                          placeholder="00000000"
                          maxLength={8}
                          className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label className={theme.textSecondary}>CFOP</Label>
                        <Input
                          value={form.cfop}
                          onChange={(e) => setForm({ ...form, cfop: e.target.value })}
                          placeholder="0000"
                          maxLength={4}
                          className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label className={theme.textSecondary}>CEST</Label>
                        <Input
                          value={form.cest}
                          onChange={(e) => setForm({ ...form, cest: e.target.value })}
                          placeholder="0000000"
                          maxLength={7}
                          className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label className={theme.textSecondary}>Origem</Label>
                        <Select
                          value={String(form.origem)}
                          onValueChange={(value) => setForm({ ...form, origem: Number(value) })}
                        >
                          <SelectTrigger className={cn(theme.inputBg, theme.border, theme.textPrimary)}>
                            <SelectValue placeholder="Selecione" />
                          </SelectTrigger>
                          <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                            {ORIGEM_OPTIONS.map((opt) => (
                              <SelectItem key={opt.value} value={String(opt.value)} className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>
                                {opt.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label className={theme.textSecondary}>CST ICMS</Label>
                      <Select
                        value={form.cst_icms}
                        onValueChange={(value) => setForm({ ...form, cst_icms: value })}
                      >
                        <SelectTrigger className={cn(theme.inputBg, theme.border, theme.textPrimary)}>
                          <SelectValue placeholder="Selecione" />
                        </SelectTrigger>
                        <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                          {CST_ICMS_OPTIONS.map((opt) => (
                            <SelectItem key={opt.value} value={opt.value} className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>
                              {opt.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label className={theme.textSecondary}>CST PIS</Label>
                        <Select
                          value={form.cst_pis}
                          onValueChange={(value) => setForm({ ...form, cst_pis: value })}
                        >
                          <SelectTrigger className={cn(theme.inputBg, theme.border, theme.textPrimary)}>
                            <SelectValue placeholder="Selecione" />
                          </SelectTrigger>
                          <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                            {CST_PIS_COFINS_OPTIONS.map((opt) => (
                              <SelectItem key={opt.value} value={opt.value} className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>
                                {opt.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label className={theme.textSecondary}>CST COFINS</Label>
                        <Select
                          value={form.cst_cofins}
                          onValueChange={(value) => setForm({ ...form, cst_cofins: value })}
                        >
                          <SelectTrigger className={cn(theme.inputBg, theme.border, theme.textPrimary)}>
                            <SelectValue placeholder="Selecione" />
                          </SelectTrigger>
                          <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                            {CST_PIS_COFINS_OPTIONS.map((opt) => (
                              <SelectItem key={opt.value} value={opt.value} className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>
                                {opt.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label className={theme.textSecondary}>Alíquota ICMS (%)</Label>
                        <Input
                          type="number"
                          min="0"
                          max="100"
                          step="0.01"
                          value={form.aliquota_icms}
                          onChange={(e) =>
                            setForm({ ...form, aliquota_icms: Number(e.target.value) })
                          }
                          className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label className={theme.textSecondary}>Alíquota IPI (%)</Label>
                        <Input
                          type="number"
                          min="0"
                          max="100"
                          step="0.01"
                          value={form.aliquota_ipi}
                          onChange={(e) =>
                            setForm({ ...form, aliquota_ipi: Number(e.target.value) })
                          }
                          className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label className={theme.textSecondary}>Alíquota PIS (%)</Label>
                        <Input
                          type="number"
                          min="0"
                          max="100"
                          step="0.01"
                          value={form.aliquota_pis}
                          onChange={(e) =>
                            setForm({ ...form, aliquota_pis: Number(e.target.value) })
                          }
                          className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label className={theme.textSecondary}>Alíquota COFINS (%)</Label>
                        <Input
                          type="number"
                          min="0"
                          max="100"
                          step="0.01"
                          value={form.aliquota_cofins}
                          onChange={(e) =>
                            setForm({ ...form, aliquota_cofins: Number(e.target.value) })
                          }
                          className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                        />
                      </div>
                    </div>

                    {/* Bases de Cálculo ICMS */}
                    <div className="pt-2">
                      <div className={cn("text-xs font-semibold uppercase tracking-wide mb-2", theme.textSecondary)}>
                        Bases de Cálculo ICMS
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                        <div className="space-y-2">
                          <Label className={theme.textSecondary}>Tipo de Base ICMS *</Label>
                          <Select
                            value={form.tipo_base_icms}
                            onValueChange={(v: any) => {
                              const next: any = { ...form, tipo_base_icms: v };
                              if (v === "integral") { next.reducao_bc_icms = 0; next.modalidade_bc_icms = 3; }
                              if (v === "isenta" || v === "nao_tributada") { next.reducao_bc_icms = 100; next.aliquota_icms = 0; }
                              if (v === "reduzida") { next.modalidade_bc_icms = 3; }
                              setForm(next);
                            }}
                          >
                            <SelectTrigger className={cn(theme.inputBg, theme.border, theme.textPrimary)}><SelectValue /></SelectTrigger>
                            <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                              <SelectItem value="integral" className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>Integral (100% do valor da operação)</SelectItem>
                              <SelectItem value="reduzida" className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>Reduzida (informar % de redução)</SelectItem>
                              <SelectItem value="isenta" className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>Isenta</SelectItem>
                              <SelectItem value="nao_tributada" className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>Não Tributada</SelectItem>
                              <SelectItem value="st" className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>Substituição Tributária (ST)</SelectItem>
                            </SelectContent>
                          </Select>
                          <p className="text-[11px] text-muted-foreground">Define como a Base de Cálculo do ICMS será enviada na NF-e. Evita rejeição "Total da BC ICMS difere do somatório dos itens".</p>
                        </div>
                        {form.tipo_base_icms === "reduzida" && (
                          <div className="space-y-2">
                            <Label className={theme.textSecondary}>% de Redução da Base *</Label>
                            <Input type="number" min="0" max="100" step="0.01" value={form.reducao_bc_icms} onChange={(e) => setForm({ ...form, reducao_bc_icms: Number(e.target.value) })} className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                          </div>
                        )}
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                        <div className="space-y-2">
                          <Label className={theme.textSecondary}>Modalidade BC ICMS</Label>
                          <Select value={String(form.modalidade_bc_icms)} onValueChange={(v) => setForm({ ...form, modalidade_bc_icms: Number(v) })}>
                            <SelectTrigger className={cn(theme.inputBg, theme.border, theme.textPrimary)}><SelectValue /></SelectTrigger>
                            <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                              <SelectItem value="0" className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>0 - Margem Valor Agregado (%)</SelectItem>
                              <SelectItem value="1" className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>1 - Pauta (Valor)</SelectItem>
                              <SelectItem value="2" className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>2 - Preço Tabelado Máx (Valor)</SelectItem>
                              <SelectItem value="3" className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>3 - Valor da Operação</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-2">
                          <Label className={theme.textSecondary}>Redução BC ICMS (%)</Label>
                          <Input type="number" min="0" max="100" step="0.01" value={form.reducao_bc_icms} onChange={(e) => setForm({ ...form, reducao_bc_icms: Number(e.target.value) })} className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                        </div>
                        <div className="space-y-2">
                          <Label className={theme.textSecondary}>% FCP</Label>
                          <Input type="number" min="0" max="100" step="0.01" value={form.percentual_fcp} onChange={(e) => setForm({ ...form, percentual_fcp: Number(e.target.value) })} className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                        </div>
                        <div className="space-y-2">
                          <Label className={theme.textSecondary}>% FCP-ST</Label>
                          <Input type="number" min="0" max="100" step="0.01" value={form.percentual_fcp_st} onChange={(e) => setForm({ ...form, percentual_fcp_st: Number(e.target.value) })} className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                        </div>
                      </div>
                    </div>


                    {/* ICMS ST */}
                    <div className="pt-2">
                      <div className={cn("text-xs font-semibold uppercase tracking-wide mb-2", theme.textSecondary)}>
                        ICMS Substituição Tributária (ST)
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                        <div className="space-y-2">
                          <Label className={theme.textSecondary}>CST ICMS-ST</Label>
                          <Input value={form.cst_icms_st} onChange={(e) => setForm({ ...form, cst_icms_st: e.target.value })} placeholder="ex: 60" className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                        </div>
                        <div className="space-y-2">
                          <Label className={theme.textSecondary}>Modalidade BC ST</Label>
                          <Select value={String(form.modalidade_bc_icms_st)} onValueChange={(v) => setForm({ ...form, modalidade_bc_icms_st: Number(v) })}>
                            <SelectTrigger className={cn(theme.inputBg, theme.border, theme.textPrimary)}><SelectValue /></SelectTrigger>
                            <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                              <SelectItem value="0" className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>0 - Preço Tabelado/Máx. Sugerido</SelectItem>
                              <SelectItem value="1" className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>1 - Lista Negativa</SelectItem>
                              <SelectItem value="2" className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>2 - Lista Positiva</SelectItem>
                              <SelectItem value="3" className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>3 - Lista Neutra</SelectItem>
                              <SelectItem value="4" className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>4 - Margem Valor Agregado (%)</SelectItem>
                              <SelectItem value="5" className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>5 - Pauta (Valor)</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-2">
                          <Label className={theme.textSecondary}>MVA ST (%)</Label>
                          <Input type="number" min="0" step="0.01" value={form.mva_icms_st} onChange={(e) => setForm({ ...form, mva_icms_st: Number(e.target.value) })} className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                        </div>
                        <div className="space-y-2">
                          <Label className={theme.textSecondary}>Redução BC ST (%)</Label>
                          <Input type="number" min="0" max="100" step="0.01" value={form.reducao_bc_icms_st} onChange={(e) => setForm({ ...form, reducao_bc_icms_st: Number(e.target.value) })} className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                        </div>
                        <div className="space-y-2">
                          <Label className={theme.textSecondary}>Alíquota ICMS-ST (%)</Label>
                          <Input type="number" min="0" max="100" step="0.01" value={form.aliquota_icms_st} onChange={(e) => setForm({ ...form, aliquota_icms_st: Number(e.target.value) })} className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                        </div>
                      </div>
                    </div>

                    {/* Modalidades PIS / COFINS */}
                    <div className="pt-2">
                      <div className={cn("text-xs font-semibold uppercase tracking-wide mb-2", theme.textSecondary)}>
                        Modalidades PIS / COFINS
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label className={theme.textSecondary}>Modalidade BC PIS</Label>
                          <Select value={String(form.pis_bc_modalidade)} onValueChange={(v) => setForm({ ...form, pis_bc_modalidade: Number(v) })}>
                            <SelectTrigger className={cn(theme.inputBg, theme.border, theme.textPrimary)}><SelectValue /></SelectTrigger>
                            <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                              <SelectItem value="0" className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>0 - Percentual (%)</SelectItem>
                              <SelectItem value="1" className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>1 - Valor por Unidade</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-2">
                          <Label className={theme.textSecondary}>Modalidade BC COFINS</Label>
                          <Select value={String(form.cofins_bc_modalidade)} onValueChange={(v) => setForm({ ...form, cofins_bc_modalidade: Number(v) })}>
                            <SelectTrigger className={cn(theme.inputBg, theme.border, theme.textPrimary)}><SelectValue /></SelectTrigger>
                            <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                              <SelectItem value="0" className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>0 - Percentual (%)</SelectItem>
                              <SelectItem value="1" className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>1 - Valor por Unidade</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                    </div>

                    {/* Reforma Tributária: IBS / CBS */}
                    <div className="pt-2">
                      <div className={cn("text-xs font-semibold uppercase tracking-wide mb-2", theme.textSecondary)}>
                        Reforma Tributária (IBS / CBS)
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                        <div className="space-y-2">
                          <Label className={theme.textSecondary}>CST IBS</Label>
                          <Input value={form.cst_ibs} onChange={(e) => setForm({ ...form, cst_ibs: e.target.value })} className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                        </div>
                        <div className="space-y-2">
                          <Label className={theme.textSecondary}>Alíquota IBS (%)</Label>
                          <Input type="number" min="0" max="100" step="0.01" value={form.aliquota_ibs} onChange={(e) => setForm({ ...form, aliquota_ibs: Number(e.target.value) })} className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                        </div>
                        <div className="space-y-2">
                          <Label className={theme.textSecondary}>CST CBS</Label>
                          <Input value={form.cst_cbs} onChange={(e) => setForm({ ...form, cst_cbs: e.target.value })} className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                        </div>
                        <div className="space-y-2">
                          <Label className={theme.textSecondary}>Alíquota CBS (%)</Label>
                          <Input type="number" min="0" max="100" step="0.01" value={form.aliquota_cbs} onChange={(e) => setForm({ ...form, aliquota_cbs: Number(e.target.value) })} className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                        </div>
                      </div>
                    </div>

                    {/* Complementos fiscais */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="space-y-2">
                        <Label className={theme.textSecondary}>Código de Benefício Fiscal</Label>
                        <Input value={form.codigo_beneficio_fiscal} onChange={(e) => setForm({ ...form, codigo_beneficio_fiscal: e.target.value })} className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                      </div>
                      <div className="space-y-2">
                        <Label className={theme.textSecondary}>GTIN / EAN</Label>
                        <Input value={form.gtin} onChange={(e) => setForm({ ...form, gtin: e.target.value })} placeholder="Cód. barras" className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="space-y-2">
                          <Label className={theme.textSecondary}>Peso Líq. (kg)</Label>
                          <Input type="number" min="0" step="0.001" value={form.peso_liquido} onChange={(e) => setForm({ ...form, peso_liquido: Number(e.target.value) })} className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                        </div>
                        <div className="space-y-2">
                          <Label className={theme.textSecondary}>Peso Bruto (kg)</Label>
                          <Input type="number" min="0" step="0.001" value={form.peso_bruto} onChange={(e) => setForm({ ...form, peso_bruto: Number(e.target.value) })} className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                        </div>
                      </div>
                    </div>
                  </TabsContent>

                  {form.id && transferDestinations.length > 0 && (
                    <TabsContent value="transferir" className="space-y-4 mt-4">
                      <p className={cn("text-sm", theme.textSecondary)}>
                        Transferir este produto para outra unidade (matriz ou filial).
                      </p>

                      <div className="space-y-2">
                        <Label className={theme.textSecondary}>Modo de Transferência</Label>
                        <div className="flex gap-3">
                          <Button
                            type="button"
                            variant={transferMode === "copiar" ? "default" : "outline"}
                            size="sm"
                            onClick={() => setTransferMode("copiar")}
                            className={cn(
                              transferMode === "copiar" 
                                ? cn(theme.accentBg, "text-white") 
                                : cn(isDark ? "bg-[#1e3050] border-white/15 text-white" : "border-slate-200")
                            )}
                          >
                            <Copy className="h-3 w-3 mr-1" />Copiar
                          </Button>
                          <Button
                            type="button"
                            variant={transferMode === "mover" ? "default" : "outline"}
                            size="sm"
                            onClick={() => setTransferMode("mover")}
                            className={cn(
                              transferMode === "mover" 
                                ? cn(theme.accentBg, "text-white") 
                                : cn(isDark ? "bg-[#1e3050] border-white/15 text-white" : "border-slate-200")
                            )}
                          >
                            <ArrowRightLeft className="h-3 w-3 mr-1" />Mover
                          </Button>
                        </div>
                        <p className={cn("text-[11px]", theme.textSecondary)}>
                          {transferMode === "copiar"
                            ? "Cria uma cópia do produto na unidade de destino com estoque zerado."
                            : "Move o produto e todo o histórico (números de série e movimentações) para a unidade de destino."}
                        </p>
                      </div>

                      <div className="space-y-2">
                        <Label className={theme.textSecondary}>Destino</Label>
                        <Select value={transferDestination} onValueChange={setTransferDestination}>
                          <SelectTrigger className={cn(theme.inputBg, theme.border, theme.textPrimary)}>
                            <SelectValue placeholder="Selecione a unidade de destino" />
                          </SelectTrigger>
                          <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                            {transferDestinations.map((dest) => (
                              <SelectItem key={dest.id} value={dest.id} className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>
                                <div className="flex items-center gap-2">
                                  <Building2 className="h-3 w-3 shrink-0" />
                                  <span>{dest.name}</span>
                                  <span className={cn("text-[10px] px-1.5 py-0.5 rounded", isDark ? "bg-white/10 text-white/50" : "bg-slate-100 text-slate-500")}>{dest.type}</span>
                                </div>
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <Button
                        type="button"
                        onClick={handleTransferProduct}
                        disabled={!transferDestination || transferring}
                        className={cn(theme.accentBg, "text-white hover:opacity-90 w-full")}
                      >
                        {transferring ? "Transferindo..." : transferMode === "copiar" ? "Copiar Produto" : "Mover Produto"}
                      </Button>
                    </TabsContent>
                  )}
                </Tabs>

              </form>
            </DialogContent>
          </Dialog>
          <ProductImportDialog
            open={importDialogOpen}
            onOpenChange={setImportDialogOpen}
            onSuccess={() => {
              queryClient.invalidateQueries({ queryKey: ["pdv-all-products"] });
            }}
          />
          </div>
        )}
      </div>

      {/* Delete confirmation dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={(open) => { setDeleteDialogOpen(open); if (!open) { setDeleteDependencies(null); setReplacementProductId(""); } }}>
        <AlertDialogContent className={cn("max-w-lg", isDark && "bg-[#161b22] border-white/10")}>
          <AlertDialogHeader>
            <AlertDialogTitle className={theme.textPrimary}>Deletar Produto Permanentemente</AlertDialogTitle>
            <AlertDialogDescription className={cn(theme.textSecondary, "break-words") }>
              {checkingDeps ? (
                "Verificando dependências..."
              ) : deleteDependencies ? (
                <div className="min-w-0 space-y-3">
                  <p className="min-w-0">O produto <strong className="break-words font-bold">"{productToDelete?.name}"</strong> possui registros vinculados:</p>
                  <ul className="text-xs space-y-1 list-disc pl-4">
                    {deleteDependencies.stock_movements > 0 && <li>Movimentações de estoque: {deleteDependencies.stock_movements}</li>}
                    {deleteDependencies.sale_items > 0 && <li>Itens de venda: {deleteDependencies.sale_items}</li>}
                    {deleteDependencies.purchase_items > 0 && <li>Itens de compra: {deleteDependencies.purchase_items}</li>}
                    {deleteDependencies.store_orders > 0 && <li>Pedidos da loja: {deleteDependencies.store_orders}</li>}
                    {deleteDependencies.serial_numbers > 0 && <li>Números de série: {deleteDependencies.serial_numbers}</li>}
                    {deleteDependencies.damages > 0 && <li>Avarias: {deleteDependencies.damages}</li>}
                    {deleteDependencies.kit_items > 0 && <li>Itens de kit: {deleteDependencies.kit_items}</li>}
                    {deleteDependencies.loan_items > 0 && <li>Empréstimos: {deleteDependencies.loan_items}</li>}
                  </ul>
                  <p className="font-medium">Selecione um produto para receber esses registros antes da exclusão:</p>
                  <div className="space-y-3">
                    <div className={cn("rounded-lg border p-3", isDark ? "border-white/10 bg-white/5" : "border-slate-200 bg-slate-50")}>
                      <p className={cn("text-[11px] font-semibold uppercase tracking-wider mb-2", theme.textSecondary)}>Opção 1: Transferir registros</p>
                      <Select value={replacementProductId} onValueChange={setReplacementProductId}>
                        <SelectTrigger className={cn(theme.inputBg, theme.border, theme.textPrimary, "w-full min-w-0")}>
                          <SelectValue placeholder="Selecione o produto substituto..." />
                        </SelectTrigger>
                        <SelectContent className="max-w-[calc(100vw-2rem)]">
                          {products?.filter((p: any) => p.id !== productToDelete?.id).map((p: any) => {
                            const optionLabel = `${p.name}${p.sku ? ` (${p.sku})` : ""}`;
                            return (
                              <SelectItem key={p.id} value={p.id} className="max-w-full">
                                <span className="block truncate" title={optionLabel}>{optionLabel}</span>
                              </SelectItem>
                            );
                          })}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className={cn("rounded-lg border p-3", isDark ? "border-red-500/20 bg-red-500/5" : "border-red-200 bg-red-50")}>
                      <p className={cn("text-[11px] font-semibold uppercase tracking-wider", isDark ? "text-red-400" : "text-red-600")}>Opção 2: Deletar sem substituir</p>
                      <p className={cn("text-[11px] mt-1", theme.textSecondary)}>Remove o produto e todos os registros vinculados permanentemente.</p>
                    </div>
                  </div>
                </div>
              ) : (
                `Tem certeza que deseja excluir o produto "${productToDelete?.name}"? Esta ação não pode ser desfeita.`
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-col sm:flex-row gap-2">
            <AlertDialogCancel className={cn(isDark && "border-white/20 text-white hover:bg-white/10")}>Cancelar</AlertDialogCancel>
            {!!deleteDependencies && (
              <AlertDialogAction
                className={cn("bg-white text-slate-900 hover:bg-slate-100 border border-slate-200", isDark && "bg-white text-black hover:bg-slate-200 border-none")}
                disabled={checkingDeps || deleteMutation.isPending}
                onClick={() => {
                  if (productToDelete) {
                    deleteMutation.mutate({
                      productId: productToDelete.id,
                      forceDelete: true,
                    });
                  }
                }}
              >
                {deleteMutation.isPending ? "Excluindo..." : "Deletar sem substituir"}
              </AlertDialogAction>
            )}
            <AlertDialogAction
              className={cn(deleteDependencies ? "bg-[#8B3B3B] text-white hover:bg-[#A34545]" : "bg-destructive text-destructive-foreground hover:bg-destructive/90")}
              disabled={checkingDeps || (!!deleteDependencies && !replacementProductId) || deleteMutation.isPending}
              onClick={() => {
                if (!productToDelete) return;
                if (deleteDependencies && replacementProductId) {
                  setMergeState({ sourceId: productToDelete.id, targetId: replacementProductId });
                  return;
                }
                deleteMutation.mutate({ productId: productToDelete.id, replacementId: undefined });
              }}
            >
              {deleteMutation.isPending ? "Excluindo..." : deleteDependencies ? "Configurar substituição" : "Excluir"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <ProductMergeDialog
        open={!!mergeState}
        onOpenChange={(o) => { if (!o) setMergeState(null); }}
        isDark={isDark}
        sourceProductId={mergeState?.sourceId}
        targetProductId={mergeState?.targetId}
        loading={deleteMutation.isPending}
        onConfirm={async () => {
          if (!mergeState) return;
          await deleteMutation.mutateAsync({
            productId: mergeState.sourceId,
            replacementId: mergeState.targetId,
          });
          setMergeState(null);
        }}
      />


      <Card className={theme.cardClass}>
        <CardContent className="p-0">
          {isLoading ? (
            <p className={cn("text-center py-8", theme.textSecondary)}>Carregando...</p>
          ) : filteredProducts && filteredProducts.length > 0 ? (
            <div className="divide-y divide-border">
              {canManageProducts && (
                <div className={cn(
                  "flex items-center gap-3 px-4 py-2 border-b transition-colors",
                  isDark ? "bg-white/[0.02] border-white/10" : "bg-slate-50 border-slate-200"
                )}>
                  <Checkbox 
                    checked={selectedProductIds.length === filteredProducts.length && filteredProducts.length > 0}
                    onCheckedChange={toggleSelectAll}
                    className={cn(isDark && "border-white/20 data-[state=checked]:bg-emerald-500 data-[state=checked]:border-emerald-500")}
                  />
                  <span className={cn("text-xs font-medium", theme.textSecondary)}>
                    {selectedProductIds.length === filteredProducts.length ? "Desmarcar todos" : "Selecionar todos"} ({filteredProducts.length})
                  </span>
                </div>
              )}
              {filteredProducts.map((product) => {
                const isExpanded = expandedProductId === product.id;
                const isLowStock = !product.is_service && Number(product.stock_quantity) <= Number(product.min_stock);
                return (
                  <div key={product.id} className="flex items-center group relative">
                    {canManageProducts && (
                      <div className="pl-4 shrink-0">
                        <Checkbox 
                          checked={selectedProductIds.includes(product.id)}
                          onCheckedChange={() => toggleSelectProduct(product.id)}
                          className={cn(isDark && "border-white/20 data-[state=checked]:bg-emerald-500 data-[state=checked]:border-emerald-500")}
                        />
                      </div>
                    )}
                    <button
                      onClick={() => setExpandedProductId(isExpanded ? null : product.id)}
                      className={cn(
                        "flex-1 flex items-center gap-3 px-4 py-3 text-left transition-colors",
                        isDark ? "hover:bg-white/5" : "hover:bg-slate-50",
                        isExpanded && (isDark ? "bg-white/[0.03]" : "bg-slate-50/80")
                      )}
                    >
                      <div className={cn(
                        "flex h-8 w-8 items-center justify-center rounded-lg shrink-0",
                        isLowStock 
                          ? "bg-orange-500/15" 
                          : (isDark ? "bg-white/8" : "bg-slate-100")
                      )}>
                        <Package className={cn("h-4 w-4", isLowStock ? "text-orange-500" : (isDark ? "text-white/50" : "text-slate-400"))} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className={cn("font-semibold text-sm leading-tight truncate", isDark ? "text-white" : "text-slate-900")}>{product.name}</p>
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[10px] px-1.5 py-0 h-4 font-mono shrink-0",
                              isDark ? "border-white/15 text-white/70 bg-white/5" : "border-slate-300 text-slate-600 bg-slate-50"
                            )}
                            title="Código do item na Nota Fiscal"
                          >
                            Cod: {product.codigo_fiscal || "—"}
                          </Badge>
                        </div>
                        {matchedSerialsByProduct[product.id] && (
                          <div className="flex flex-wrap gap-1 mt-1">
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
                        <p className={cn("text-xs mt-0.5", isDark ? "text-white/50" : "text-slate-500")}>
                          {product.is_service ? "Serviço" : `${Number(product.stock_quantity)} ${product.unit}`}
                          {isLowStock && <span className="text-orange-400 ml-1">• Baixo</span>}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className={cn(
                          "text-sm font-bold tabular-nums",
                          isDark ? "text-emerald-400" : "text-emerald-600"
                        )}>
                          R$ {Number(product.price).toFixed(2)}
                        </span>
                        <ChevronDown className={cn(
                          "h-4 w-4 transition-transform duration-200",
                          isDark ? "text-white/40" : "text-slate-400",
                          isExpanded && "rotate-180"
                        )} />
                      </div>
                    </button>

                    {isExpanded && (
                      <div className={cn(
                        "px-3 pb-2 pt-1 space-y-2",
                        isDark ? "bg-[#0d1a2d]" : "bg-slate-50/80"
                      )}>
                        <div className={cn("rounded-lg p-2.5 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs", isDark ? "bg-[#111111] border border-white/10" : "bg-white border border-slate-200")}>
                          <div><span className={theme.textSecondary}>SKU:</span> <span className={theme.textPrimary}>{product.sku || "—"}</span></div>
                          <div><span className={theme.textSecondary}>Cód. NF:</span> <span className={cn("font-mono", theme.textPrimary)}>{product.codigo_fiscal || "—"}</span></div>
                          <div><span className={theme.textSecondary}>Barras:</span> <span className={theme.textPrimary}>{product.barcode || "—"}</span></div>
                          <div><span className={theme.textSecondary}>NCM:</span> <span className={cn("font-mono", theme.textPrimary)}>{product.ncm || "—"}</span></div>
                          <div><span className={theme.textSecondary}>CFOP:</span> <span className={cn("font-mono", theme.textPrimary)}>{product.cfop || "—"}</span></div>
                          <div><span className={theme.textSecondary}>Preço:</span> <span className={theme.accent}>R$ {Number(product.price).toFixed(2)}</span></div>
                          <div><span className={theme.textSecondary}>Desc. Fixo:</span> <span className={theme.textPrimary}>{Number(product.fixed_discount_percentage)}%</span></div>
                          <div><span className={theme.textSecondary}>Custo:</span> <span className={theme.textPrimary}>R$ {Number(product.cost).toFixed(2)}</span></div>
                          <div><span className={theme.textSecondary}>Mín:</span> <span className={theme.textPrimary}>{Number(product.min_stock)} {product.unit}</span></div>
                          <div><span className={theme.textSecondary}>Status:</span> <span className={product.active ? (isDark ? "text-emerald-400" : "text-emerald-600") : theme.textSecondary}>{product.active ? "Ativo" : "Inativo"}</span></div>
                          <div><span className={theme.textSecondary}>Armazém:</span> <span className={theme.textPrimary}>{warehouses?.find((w: any) => w.id === product.warehouse_id)?.nome || "—"}</span></div>
                          {(product.corredor || product.prateleira || product.zona) && (
                            <div className="col-span-2 pt-1 border-t border-border/30 mt-1">
                              <span className={cn("text-[10px] uppercase tracking-wider font-medium", theme.textSecondary)}>Localização:</span>
                              <span className={cn("ml-1", theme.textPrimary)}>
                                {[product.zona && `Zona ${product.zona}`, product.corredor && `Cor. ${product.corredor}`, product.prateleira && `Prat. ${product.prateleira}`, product.nivel_prateleira && `Nív. ${product.nivel_prateleira}`, product.bloco_prateleira && `Bloco ${product.bloco_prateleira}`].filter(Boolean).join(" · ")}
                              </span>
                            </div>
                          )}
                        </div>

                        {/* Action buttons */}
                        {canManageProducts && (
                          <div className="grid grid-cols-3 gap-1.5">
                            <Button variant="outline" size="sm" onClick={() => handleEditProduct(product)} className={cn("h-8 text-[11px]", isDark ? "bg-[#1e3050] border-white/15 text-white hover:bg-[#253d5e]" : "border-slate-200")}>
                              <Pencil className="h-3 w-3 mr-1" />Editar
                            </Button>
                            <Button variant="outline" size="sm" onClick={() => handleDuplicateProduct(product)} className={cn("h-8 text-[11px]", isDark ? "bg-[#1e3050] border-white/15 text-white hover:bg-[#253d5e]" : "border-slate-200")}>
                              <Copy className="h-3 w-3 mr-1" />Copiar
                            </Button>
                            <Button variant="outline" size="sm" onClick={() => handleDeleteProduct(product)} className={cn("h-8 text-[11px] text-destructive", isDark ? "bg-red-500/10 border-white/15 hover:bg-red-500/20" : "border-slate-200 hover:bg-red-50")}>
                              <Trash2 className="h-3 w-3 mr-1" />Excluir
                            </Button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <p className={cn("text-center py-8", theme.textSecondary)}>
              Nenhum produto cadastrado
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default PDVProdutos;
