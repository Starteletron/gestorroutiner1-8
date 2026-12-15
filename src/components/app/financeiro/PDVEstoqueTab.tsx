import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { 
  Search, 
  Package, 
  Edit, 
  Trash2, 
  AlertTriangle,
  TrendingUp,
  TrendingDown,
  ArrowUpDown,
  Plus,
  History,
  Layers
} from "lucide-react";

interface PDVEstoqueTabProps {
  companyId: string;
}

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

interface BulkEditForm {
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
  fixed_discount_percentage?: number;
}

const PDVEstoqueTab = ({ companyId }: PDVEstoqueTabProps) => {
  const queryClient = useQueryClient();
  const [search, setSearch] = usePersistentFilter("PDVEstoqueTab:search", "");
  const [selectedProduct, setSelectedProduct] = useState<any | null>(null);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [movementDialogOpen, setMovementDialogOpen] = useState(false);
  const [editMovementDialogOpen, setEditMovementDialogOpen] = useState(false);
  const [selectedMovement, setSelectedMovement] = useState<any | null>(null);
  const [newMovement, setNewMovement] = useState({ type: "entrada", quantity: 0, notes: "" });
  const [activeTab, setActiveTab] = useState("produtos");
  const [activeEditTab, setActiveEditTab] = useState("geral");

  // Bulk edit state
  const [bulkEditOpen, setBulkEditOpen] = useState(false);
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [bulkForm, setBulkForm] = useState<BulkEditForm>({});
  const [bulkFieldsEnabled, setBulkFieldsEnabled] = useState<Record<string, boolean>>({});

  // Fetch products
  const { data: products = [], isLoading: loadingProducts } = useQuery({
    queryKey: ["admin-pdv-products", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("products")
        .select("*")
        .eq("company_id", companyId)
        .order("name");

      if (error) throw error;
      return data || [];
    },
    enabled: !!companyId,
  });

  // Fetch stock movements
  const { data: movements = [], isLoading: loadingMovements } = useQuery({
    queryKey: ["admin-pdv-movements", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("stock_movements")
        .select("*, products(name, sku)")
        .eq("company_id", companyId)
        .order("created_at", { ascending: false })
        .limit(100);

      if (error) throw error;
      return data || [];
    },
    enabled: !!companyId,
  });

  // Calculate summary
  const totalProdutos = products.length;
  const produtosAtivos = products.filter(p => p.active).length;
  const valorEstoque = products.reduce((sum, p) => sum + (Number(p.stock_quantity) * Number(p.cost || 0)), 0);
  const estoquesBaixos = products.filter(p => 
    p.min_stock && Number(p.stock_quantity) <= Number(p.min_stock)
  ).length;

  // Filter products
  const filteredProducts = products.filter(product => {
    const searchLower = search.toLowerCase();
    return (
      product.name?.toLowerCase().includes(searchLower) ||
      product.sku?.toLowerCase().includes(searchLower) ||
      product.barcode?.includes(search)
    );
  });

  // Update product mutation
  const updateProductMutation = useMutation({
    mutationFn: async (data: any) => {
      const { error } = await supabase
        .from("products")
        .update({ 
          name: data.name,
          sku: data.sku || null,
          barcode: data.barcode || null,
          description: data.description || null,
          unit: data.unit,
          stock_quantity: data.stock_quantity,
          min_stock: data.min_stock,
          cost: data.cost,
          price: data.price,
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
          updated_at: new Date().toISOString()
        })
        .eq("id", data.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-pdv-products"] });
      toast.success("Produto atualizado com sucesso!");
      setEditDialogOpen(false);
    },
    onError: () => {
      toast.error("Erro ao atualizar produto");
    },
  });

  // Bulk update mutation
  const bulkUpdateMutation = useMutation({
    mutationFn: async () => {
      if (selectedProductIds.length === 0) throw new Error("Nenhum produto selecionado");

      const updateData: Record<string, any> = {};
      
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
      if (bulkFieldsEnabled.fixed_discount_percentage && bulkForm.fixed_discount_percentage !== undefined) updateData.fixed_discount_percentage = bulkForm.fixed_discount_percentage;

      if (Object.keys(updateData).length === 0) throw new Error("Nenhum campo habilitado para alteração");

      const { error } = await supabase
        .from("products")
        .update(updateData as any)
        .in("id", selectedProductIds);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(`${selectedProductIds.length} produtos atualizados com sucesso!`);
      setBulkEditOpen(false);
      setSelectedProductIds([]);
      setBulkForm({});
      setBulkFieldsEnabled({});
      queryClient.invalidateQueries({ queryKey: ["admin-pdv-products"] });
    },
    onError: (error) => {
      toast.error("Erro na alteração em lote: " + error.message);
    },
  });

  // Add movement mutation
  const addMovementMutation = useMutation({
    mutationFn: async () => {
      if (!selectedProduct) return;
      
      const quantity = newMovement.type === "entrada" 
        ? newMovement.quantity 
        : -newMovement.quantity;

      const { error: movError } = await supabase
        .from("stock_movements")
        .insert({
          company_id: companyId,
          product_id: selectedProduct.id,
          type: newMovement.type,
          quantity: newMovement.quantity,
          unit_cost: selectedProduct.cost,
          notes: newMovement.notes,
        });
      if (movError) throw movError;

      const newStock = Number(selectedProduct.stock_quantity) + quantity;
      const { error: prodError } = await supabase
        .from("products")
        .update({ 
          stock_quantity: Math.max(0, newStock),
          updated_at: new Date().toISOString()
        })
        .eq("id", selectedProduct.id);
      if (prodError) throw prodError;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-pdv-products"] });
      queryClient.invalidateQueries({ queryKey: ["admin-pdv-movements"] });
      toast.success("Movimentação registrada com sucesso!");
      setMovementDialogOpen(false);
      setNewMovement({ type: "entrada", quantity: 0, notes: "" });
    },
    onError: () => {
      toast.error("Erro ao registrar movimentação");
    },
  });

  // Update movement mutation
  const updateMovementMutation = useMutation({
    mutationFn: async (data: any) => {
      const oldMovement = movements.find(m => m.id === data.id);
      if (!oldMovement) throw new Error("Movimentação não encontrada");

      // Reverter estoque antigo
      const oldQuantity = oldMovement.type === "entrada" 
        ? -Number(oldMovement.quantity) 
        : Number(oldMovement.quantity);
      
      // Aplicar novo estoque
      const newQuantity = data.type === "entrada" 
        ? Number(data.quantity) 
        : -Number(data.quantity);

      const product = products.find(p => p.id === data.product_id);
      if (product) {
        const newStock = Number(product.stock_quantity) + oldQuantity + newQuantity;
        await supabase
          .from("products")
          .update({ stock_quantity: Math.max(0, newStock) })
          .eq("id", data.product_id);
      }

      const { error } = await supabase
        .from("stock_movements")
        .update({
          type: data.type,
          quantity: data.quantity,
          notes: data.notes,
        } as any)
        .eq("id", data.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-pdv-products"] });
      queryClient.invalidateQueries({ queryKey: ["admin-pdv-movements"] });
      toast.success("Movimentação atualizada!");
      setEditMovementDialogOpen(false);
    },
    onError: () => {
      toast.error("Erro ao atualizar movimentação");
    },
  });

  // Delete movement mutation
  const deleteMovementMutation = useMutation({
    mutationFn: async (movement: any) => {
      const quantity = movement.type === "entrada" 
        ? -Number(movement.quantity) 
        : Number(movement.quantity);

      const product = products.find(p => p.id === movement.product_id);
      if (product) {
        const newStock = Number(product.stock_quantity) + quantity;
        await supabase
          .from("products")
          .update({ stock_quantity: Math.max(0, newStock) })
          .eq("id", movement.product_id);
      }

      const { error } = await supabase
        .from("stock_movements")
        .delete()
        .eq("id", movement.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-pdv-products"] });
      queryClient.invalidateQueries({ queryKey: ["admin-pdv-movements"] });
      toast.success("Movimentação excluída!");
    },
    onError: () => {
      toast.error("Erro ao excluir movimentação");
    },
  });

  const handleEdit = (product: any) => {
    setSelectedProduct({ ...product });
    setActiveEditTab("geral");
    setEditDialogOpen(true);
  };

  const handleAddMovement = (product: any) => {
    setSelectedProduct(product);
    setNewMovement({ type: "entrada", quantity: 0, notes: "" });
    setMovementDialogOpen(true);
  };

  const handleEditMovement = (movement: any) => {
    setSelectedMovement({ ...movement });
    setEditMovementDialogOpen(true);
  };

  const toggleSelectProduct = (productId: string) => {
    setSelectedProductIds(prev =>
      prev.includes(productId)
        ? prev.filter(id => id !== productId)
        : [...prev, productId]
    );
  };

  const toggleSelectAll = () => {
    if (selectedProductIds.length === filteredProducts.length) {
      setSelectedProductIds([]);
    } else {
      setSelectedProductIds(filteredProducts.map(p => p.id));
    }
  };

  return (
    <div className="space-y-6">
      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Total Produtos</CardTitle>
            <Package className="h-4 w-4 text-blue-600" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{totalProdutos}</p>
            <p className="text-xs text-muted-foreground">{produtosAtivos} ativos</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Valor em Estoque</CardTitle>
            <TrendingUp className="h-4 w-4 text-green-600" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-green-600">
              R$ {valorEstoque.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Estoque Baixo</CardTitle>
            <AlertTriangle className="h-4 w-4 text-orange-600" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-orange-600">{estoquesBaixos}</p>
            <p className="text-xs text-muted-foreground">produtos</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Movimentações</CardTitle>
            <ArrowUpDown className="h-4 w-4 text-purple-600" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{movements.length}</p>
            <p className="text-xs text-muted-foreground">últimas 100</p>
          </CardContent>
        </Card>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="produtos" className="gap-1">
            <Package className="h-4 w-4" />
            Produtos
          </TabsTrigger>
          <TabsTrigger value="movimentacoes" className="gap-1">
            <History className="h-4 w-4" />
            Movimentações
          </TabsTrigger>
        </TabsList>

        <TabsContent value="produtos" className="space-y-4">
          {/* Search and Bulk Actions */}
          <div className="flex items-center gap-4 flex-wrap">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Buscar por nome, SKU, código de barras..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <Badge variant="secondary" className="gap-1.5 px-3 py-1.5 text-xs font-medium">
              <Package className="h-3.5 w-3.5" />
              {filteredProducts.length} de {totalProdutos} produtos
            </Badge>
            {selectedProductIds.length > 0 && (
              <Button
                variant="outline"
                className="gap-2"
                onClick={() => setBulkEditOpen(true)}
              >
                <Layers className="h-4 w-4" />
                Editar {selectedProductIds.length} selecionados
              </Button>
            )}
          </div>

          {/* Products Table */}
          <Card>
            <CardContent className="p-0">
              {loadingProducts ? (
                <div className="flex items-center justify-center py-12">
                  <p className="text-muted-foreground">Carregando produtos...</p>
                </div>
              ) : filteredProducts.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <Package className="h-12 w-12 text-muted-foreground/30 mb-4" />
                  <p className="text-muted-foreground">Nenhum produto encontrado</p>
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[40px]">
                        <Checkbox
                          checked={selectedProductIds.length === filteredProducts.length && filteredProducts.length > 0}
                          onCheckedChange={toggleSelectAll}
                        />
                      </TableHead>
                      <TableHead>Produto</TableHead>
                      <TableHead>SKU</TableHead>
                      <TableHead className="text-right">Estoque</TableHead>
                      <TableHead className="text-right">Mín.</TableHead>
                      <TableHead className="text-right">Custo</TableHead>
                      <TableHead className="text-right">Preço</TableHead>
                      <TableHead>NCM</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredProducts.map((product) => {
                      const lowStock = product.min_stock && Number(product.stock_quantity) <= Number(product.min_stock);
                      return (
                        <TableRow key={product.id}>
                          <TableCell>
                            <Checkbox
                              checked={selectedProductIds.includes(product.id)}
                              onCheckedChange={() => toggleSelectProduct(product.id)}
                            />
                          </TableCell>
                          <TableCell className="font-medium">{product.name}</TableCell>
                          <TableCell className="text-muted-foreground">{product.sku || "—"}</TableCell>
                          <TableCell className={`text-right font-medium ${lowStock ? "text-orange-600" : ""}`}>
                            {Number(product.stock_quantity).toLocaleString("pt-BR")}
                            {lowStock && <AlertTriangle className="inline h-3 w-3 ml-1" />}
                          </TableCell>
                          <TableCell className="text-right text-muted-foreground">
                            {product.min_stock || "—"}
                          </TableCell>
                          <TableCell className="text-right">
                            R$ {Number(product.cost || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                          </TableCell>
                          <TableCell className="text-right font-medium">
                            R$ {Number(product.price).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                          </TableCell>
                          <TableCell className="text-muted-foreground text-sm">
                            {product.ncm || "—"}
                          </TableCell>
                          <TableCell>
                            <Badge variant={product.active ? "default" : "secondary"}>
                              {product.active ? "Ativo" : "Inativo"}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-1">
                              <Button 
                                variant="ghost" 
                                size="icon" 
                                onClick={() => handleAddMovement(product)}
                                title="Adicionar movimentação"
                              >
                                <Plus className="h-4 w-4" />
                              </Button>
                              <Button variant="ghost" size="icon" onClick={() => handleEdit(product)}>
                                <Edit className="h-4 w-4" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="movimentacoes" className="space-y-4">
          <Card>
            <CardContent className="p-0">
              {loadingMovements ? (
                <div className="flex items-center justify-center py-12">
                  <p className="text-muted-foreground">Carregando movimentações...</p>
                </div>
              ) : movements.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <History className="h-12 w-12 text-muted-foreground/30 mb-4" />
                  <p className="text-muted-foreground">Nenhuma movimentação encontrada</p>
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Data</TableHead>
                      <TableHead>Produto</TableHead>
                      <TableHead>Tipo</TableHead>
                      <TableHead className="text-right">Quantidade</TableHead>
                      <TableHead className="text-right">Custo Unit.</TableHead>
                      <TableHead>Observação</TableHead>
                      <TableHead className="text-right">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {movements.map((mov) => (
                      <TableRow key={mov.id}>
                        <TableCell>
                          {format(new Date(mov.created_at), "dd/MM/yyyy HH:mm", { locale: ptBR })}
                        </TableCell>
                        <TableCell className="font-medium">{mov.products?.name}</TableCell>
                        <TableCell>
                          <Badge variant={mov.type === "entrada" ? "default" : "destructive"} className="gap-1">
                            {mov.type === "entrada" ? (
                              <TrendingUp className="h-3 w-3" />
                            ) : (
                              <TrendingDown className="h-3 w-3" />
                            )}
                            {mov.type === "entrada" ? "Entrada" : "Saída"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right font-medium">
                          {Number(mov.quantity).toLocaleString("pt-BR")}
                        </TableCell>
                        <TableCell className="text-right">
                          R$ {Number(mov.unit_cost || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                        </TableCell>
                        <TableCell className="text-muted-foreground max-w-[200px] truncate">
                          {mov.notes || "—"}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            <Button 
                              variant="ghost" 
                              size="icon" 
                              onClick={() => handleEditMovement(mov)}
                            >
                              <Edit className="h-4 w-4" />
                            </Button>
                            <Button 
                              variant="ghost" 
                              size="icon" 
                              onClick={() => deleteMovementMutation.mutate(mov)}
                            >
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Edit Product Dialog */}
      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent 
          className="max-w-2xl max-h-[90vh] overflow-y-auto"
          onPointerDownOutside={(e) => e.preventDefault()}
          onEscapeKeyDown={(e) => e.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle>Editar Produto: {selectedProduct?.name}</DialogTitle>
          </DialogHeader>
          {selectedProduct && (
            <Tabs value={activeEditTab} onValueChange={setActiveEditTab}>
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="geral">Geral</TabsTrigger>
                <TabsTrigger value="fiscal">Dados Fiscais</TabsTrigger>
              </TabsList>

              <TabsContent value="geral" className="space-y-4 mt-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Nome do Produto</Label>
                    <Input
                      value={selectedProduct.name || ""}
                      onChange={(e) => setSelectedProduct({ 
                        ...selectedProduct, 
                        name: e.target.value 
                      })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>SKU</Label>
                    <Input
                      value={selectedProduct.sku || ""}
                      onChange={(e) => setSelectedProduct({ 
                        ...selectedProduct, 
                        sku: e.target.value 
                      })}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Código de Barras / SN</Label>
                    <Input
                      value={selectedProduct.barcode || ""}
                      onChange={(e) => setSelectedProduct({ 
                        ...selectedProduct, 
                        barcode: e.target.value 
                      })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Unidade</Label>
                    <Select
                      value={selectedProduct.unit || "un"}
                      onValueChange={(v) => setSelectedProduct({ ...selectedProduct, unit: v })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="un">Unidade (un)</SelectItem>
                        <SelectItem value="kg">Quilograma (kg)</SelectItem>
                        <SelectItem value="lt">Litro (lt)</SelectItem>
                        <SelectItem value="cx">Caixa (cx)</SelectItem>
                        <SelectItem value="pc">Peça (pc)</SelectItem>
                        <SelectItem value="mt">Metro (mt)</SelectItem>
                        <SelectItem value="kit">Kit (kit)</SelectItem>
                        <SelectItem value="pct">Pacote (pct)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Estoque Atual</Label>
                    <Input
                      type="number"
                      value={selectedProduct.stock_quantity || 0}
                      onChange={(e) => setSelectedProduct({ 
                        ...selectedProduct, 
                        stock_quantity: parseFloat(e.target.value) || 0 
                      })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Estoque Mínimo</Label>
                    <Input
                      type="number"
                      value={selectedProduct.min_stock || 0}
                      onChange={(e) => setSelectedProduct({ 
                        ...selectedProduct, 
                        min_stock: parseFloat(e.target.value) || 0 
                      })}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Custo (R$)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={selectedProduct.cost || 0}
                      onChange={(e) => setSelectedProduct({ 
                        ...selectedProduct, 
                        cost: parseFloat(e.target.value) || 0 
                      })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Preço de Venda (R$)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={selectedProduct.price || 0}
                      onChange={(e) => setSelectedProduct({ 
                        ...selectedProduct, 
                        price: parseFloat(e.target.value) || 0 
                      })}
                    />
                  </div>
                </div>
                
                <div className="space-y-2">
                  <Label>Desconto Fixo (%)</Label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    max="100"
                    placeholder="Ex: 30"
                    value={selectedProduct.fixed_discount_percentage || 0}
                    onChange={(e) => setSelectedProduct({ 
                      ...selectedProduct, 
                      fixed_discount_percentage: parseFloat(e.target.value) || 0 
                    })}
                  />
                </div>

                <div className="space-y-2">
                  <Label>Descrição</Label>
                  <Textarea
                    value={selectedProduct.description || ""}
                    onChange={(e) => setSelectedProduct({ 
                      ...selectedProduct, 
                      description: e.target.value 
                    })}
                    rows={2}
                  />
                </div>

                <div className="space-y-2">
                  <Label>Status</Label>
                  <Select
                    value={selectedProduct.active ? "ativo" : "inativo"}
                    onValueChange={(v) => setSelectedProduct({ ...selectedProduct, active: v === "ativo" })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ativo">Ativo</SelectItem>
                      <SelectItem value="inativo">Inativo</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </TabsContent>

              <TabsContent value="fiscal" className="space-y-4 mt-4">
                <div className="grid grid-cols-3 gap-4">
                  <div className="space-y-2">
                    <Label>NCM</Label>
                    <Input
                      value={selectedProduct.ncm || ""}
                      onChange={(e) => setSelectedProduct({ 
                        ...selectedProduct, 
                        ncm: e.target.value 
                      })}
                      placeholder="00000000"
                      maxLength={8}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>CFOP</Label>
                    <Input
                      value={selectedProduct.cfop || ""}
                      onChange={(e) => setSelectedProduct({ 
                        ...selectedProduct, 
                        cfop: e.target.value 
                      })}
                      placeholder="0000"
                      maxLength={4}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>CEST</Label>
                    <Input
                      value={selectedProduct.cest || ""}
                      onChange={(e) => setSelectedProduct({ 
                        ...selectedProduct, 
                        cest: e.target.value 
                      })}
                      placeholder="0000000"
                      maxLength={7}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Origem da Mercadoria</Label>
                  <Select
                    value={String(selectedProduct.origem || 0)}
                    onValueChange={(v) => setSelectedProduct({ ...selectedProduct, origem: Number(v) })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ORIGEM_OPTIONS.map((opt) => (
                        <SelectItem key={opt.value} value={String(opt.value)}>
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label>CST ICMS</Label>
                  <Select
                    value={selectedProduct.cst_icms || ""}
                    onValueChange={(v) => setSelectedProduct({ ...selectedProduct, cst_icms: v })}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione..." />
                    </SelectTrigger>
                    <SelectContent>
                      {CST_ICMS_OPTIONS.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value}>
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>CST PIS</Label>
                    <Select
                      value={selectedProduct.cst_pis || ""}
                      onValueChange={(v) => setSelectedProduct({ ...selectedProduct, cst_pis: v })}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Selecione..." />
                      </SelectTrigger>
                      <SelectContent>
                        {CST_PIS_COFINS_OPTIONS.map((opt) => (
                          <SelectItem key={opt.value} value={opt.value}>
                            {opt.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>CST COFINS</Label>
                    <Select
                      value={selectedProduct.cst_cofins || ""}
                      onValueChange={(v) => setSelectedProduct({ ...selectedProduct, cst_cofins: v })}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Selecione..." />
                      </SelectTrigger>
                      <SelectContent>
                        {CST_PIS_COFINS_OPTIONS.map((opt) => (
                          <SelectItem key={opt.value} value={opt.value}>
                            {opt.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-4">
                  <div className="space-y-2">
                    <Label>Alíq. ICMS (%)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={selectedProduct.aliquota_icms || 0}
                      onChange={(e) => setSelectedProduct({ 
                        ...selectedProduct, 
                        aliquota_icms: parseFloat(e.target.value) || 0 
                      })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Alíq. PIS (%)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={selectedProduct.aliquota_pis || 0}
                      onChange={(e) => setSelectedProduct({ 
                        ...selectedProduct, 
                        aliquota_pis: parseFloat(e.target.value) || 0 
                      })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Alíq. COFINS (%)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={selectedProduct.aliquota_cofins || 0}
                      onChange={(e) => setSelectedProduct({ 
                        ...selectedProduct, 
                        aliquota_cofins: parseFloat(e.target.value) || 0 
                      })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Alíq. IPI (%)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={selectedProduct.aliquota_ipi || 0}
                      onChange={(e) => setSelectedProduct({ 
                        ...selectedProduct, 
                        aliquota_ipi: parseFloat(e.target.value) || 0 
                      })}
                    />
                  </div>
                </div>
              </TabsContent>
            </Tabs>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditDialogOpen(false)}>
              Cancelar
            </Button>
            <Button
              onClick={() => updateProductMutation.mutate(selectedProduct)}
              disabled={updateProductMutation.isPending}
            >
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bulk Edit Dialog */}
      <Dialog open={bulkEditOpen} onOpenChange={setBulkEditOpen}>
        <DialogContent 
          className="max-w-2xl max-h-[90vh] overflow-y-auto"
          onPointerDownOutside={(e) => e.preventDefault()}
          onEscapeKeyDown={(e) => e.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle>
              Alteração em Lote - {selectedProductIds.length} produtos selecionados
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Habilite os campos que deseja alterar. Apenas os campos habilitados serão atualizados.
            </p>

            <div className="grid gap-4">
              {/* NCM */}
              <div className="flex items-center gap-4">
                <Switch
                  checked={bulkFieldsEnabled.ncm || false}
                  onCheckedChange={(c) => setBulkFieldsEnabled(prev => ({ ...prev, ncm: c }))}
                />
                <div className="flex-1 space-y-2">
                  <Label>NCM</Label>
                  <Input
                    disabled={!bulkFieldsEnabled.ncm}
                    value={bulkForm.ncm || ""}
                    onChange={(e) => setBulkForm(prev => ({ ...prev, ncm: e.target.value }))}
                    placeholder="00000000"
                    maxLength={8}
                  />
                </div>
              </div>

              {/* CFOP */}
              <div className="flex items-center gap-4">
                <Switch
                  checked={bulkFieldsEnabled.cfop || false}
                  onCheckedChange={(c) => setBulkFieldsEnabled(prev => ({ ...prev, cfop: c }))}
                />
                <div className="flex-1 space-y-2">
                  <Label>CFOP</Label>
                  <Input
                    disabled={!bulkFieldsEnabled.cfop}
                    value={bulkForm.cfop || ""}
                    onChange={(e) => setBulkForm(prev => ({ ...prev, cfop: e.target.value }))}
                    placeholder="0000"
                    maxLength={4}
                  />
                </div>
              </div>

              {/* CEST */}
              <div className="flex items-center gap-4">
                <Switch
                  checked={bulkFieldsEnabled.cest || false}
                  onCheckedChange={(c) => setBulkFieldsEnabled(prev => ({ ...prev, cest: c }))}
                />
                <div className="flex-1 space-y-2">
                  <Label>CEST</Label>
                  <Input
                    disabled={!bulkFieldsEnabled.cest}
                    value={bulkForm.cest || ""}
                    onChange={(e) => setBulkForm(prev => ({ ...prev, cest: e.target.value }))}
                    placeholder="0000000"
                    maxLength={7}
                  />
                </div>
              </div>

              {/* Origem */}
              <div className="flex items-center gap-4">
                <Switch
                  checked={bulkFieldsEnabled.origem || false}
                  onCheckedChange={(c) => setBulkFieldsEnabled(prev => ({ ...prev, origem: c }))}
                />
                <div className="flex-1 space-y-2">
                  <Label>Origem</Label>
                  <Select
                    disabled={!bulkFieldsEnabled.origem}
                    value={String(bulkForm.origem ?? "")}
                    onValueChange={(v) => setBulkForm(prev => ({ ...prev, origem: Number(v) }))}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione..." />
                    </SelectTrigger>
                    <SelectContent>
                      {ORIGEM_OPTIONS.map((opt) => (
                        <SelectItem key={opt.value} value={String(opt.value)}>
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* CST ICMS */}
              <div className="flex items-center gap-4">
                <Switch
                  checked={bulkFieldsEnabled.cst_icms || false}
                  onCheckedChange={(c) => setBulkFieldsEnabled(prev => ({ ...prev, cst_icms: c }))}
                />
                <div className="flex-1 space-y-2">
                  <Label>CST ICMS</Label>
                  <Select
                    disabled={!bulkFieldsEnabled.cst_icms}
                    value={bulkForm.cst_icms || ""}
                    onValueChange={(v) => setBulkForm(prev => ({ ...prev, cst_icms: v }))}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione..." />
                    </SelectTrigger>
                    <SelectContent>
                      {CST_ICMS_OPTIONS.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value}>
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* CST PIS */}
              <div className="flex items-center gap-4">
                <Switch
                  checked={bulkFieldsEnabled.cst_pis || false}
                  onCheckedChange={(c) => setBulkFieldsEnabled(prev => ({ ...prev, cst_pis: c }))}
                />
                <div className="flex-1 space-y-2">
                  <Label>CST PIS</Label>
                  <Select
                    disabled={!bulkFieldsEnabled.cst_pis}
                    value={bulkForm.cst_pis || ""}
                    onValueChange={(v) => setBulkForm(prev => ({ ...prev, cst_pis: v }))}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione..." />
                    </SelectTrigger>
                    <SelectContent>
                      {CST_PIS_COFINS_OPTIONS.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value}>
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* CST COFINS */}
              <div className="flex items-center gap-4">
                <Switch
                  checked={bulkFieldsEnabled.cst_cofins || false}
                  onCheckedChange={(c) => setBulkFieldsEnabled(prev => ({ ...prev, cst_cofins: c }))}
                />
                <div className="flex-1 space-y-2">
                  <Label>CST COFINS</Label>
                  <Select
                    disabled={!bulkFieldsEnabled.cst_cofins}
                    value={bulkForm.cst_cofins || ""}
                    onValueChange={(v) => setBulkForm(prev => ({ ...prev, cst_cofins: v }))}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione..." />
                    </SelectTrigger>
                    <SelectContent>
                      {CST_PIS_COFINS_OPTIONS.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value}>
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Alíquotas */}
              <div className="grid grid-cols-2 gap-4">
                <div className="flex items-center gap-4">
                  <Switch
                    checked={bulkFieldsEnabled.aliquota_icms || false}
                    onCheckedChange={(c) => setBulkFieldsEnabled(prev => ({ ...prev, aliquota_icms: c }))}
                  />
                  <div className="flex-1 space-y-2">
                    <Label>Alíq. ICMS (%)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      disabled={!bulkFieldsEnabled.aliquota_icms}
                      value={bulkForm.aliquota_icms || ""}
                      onChange={(e) => setBulkForm(prev => ({ ...prev, aliquota_icms: parseFloat(e.target.value) || 0 }))}
                    />
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <Switch
                    checked={bulkFieldsEnabled.aliquota_pis || false}
                    onCheckedChange={(c) => setBulkFieldsEnabled(prev => ({ ...prev, aliquota_pis: c }))}
                  />
                  <div className="flex-1 space-y-2">
                    <Label>Alíq. PIS (%)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      disabled={!bulkFieldsEnabled.aliquota_pis}
                      value={bulkForm.aliquota_pis || ""}
                      onChange={(e) => setBulkForm(prev => ({ ...prev, aliquota_pis: parseFloat(e.target.value) || 0 }))}
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="flex items-center gap-4">
                  <Switch
                    checked={bulkFieldsEnabled.aliquota_cofins || false}
                    onCheckedChange={(c) => setBulkFieldsEnabled(prev => ({ ...prev, aliquota_cofins: c }))}
                  />
                  <div className="flex-1 space-y-2">
                    <Label>Alíq. COFINS (%)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      disabled={!bulkFieldsEnabled.aliquota_cofins}
                      value={bulkForm.aliquota_cofins || ""}
                      onChange={(e) => setBulkForm(prev => ({ ...prev, aliquota_cofins: parseFloat(e.target.value) || 0 }))}
                    />
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <Switch
                    checked={bulkFieldsEnabled.aliquota_ipi || false}
                    onCheckedChange={(c) => setBulkFieldsEnabled(prev => ({ ...prev, aliquota_ipi: c }))}
                  />
                  <div className="flex-1 space-y-2">
                    <Label>Alíq. IPI (%)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      disabled={!bulkFieldsEnabled.aliquota_ipi}
                      value={bulkForm.aliquota_ipi || ""}
                      onChange={(e) => setBulkForm(prev => ({ ...prev, aliquota_ipi: parseFloat(e.target.value) || 0 }))}
                    />
                  </div>
                </div>
              </div>

              {/* Status */}
              <div className="flex items-center gap-4">
                <Switch
                  checked={bulkFieldsEnabled.active || false}
                  onCheckedChange={(c) => setBulkFieldsEnabled(prev => ({ ...prev, active: c }))}
                />
                <div className="flex-1 space-y-2">
                  <Label>Status</Label>
                  <Select
                    disabled={!bulkFieldsEnabled.active}
                    value={bulkForm.active === undefined ? "" : bulkForm.active ? "ativo" : "inativo"}
                    onValueChange={(v) => setBulkForm(prev => ({ ...prev, active: v === "ativo" }))}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione..." />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ativo">Ativo</SelectItem>
                      <SelectItem value="inativo">Inativo</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Desconto Fixo */}
              <div className="flex items-center gap-4">
                <Switch
                  checked={bulkFieldsEnabled.fixed_discount_percentage || false}
                  onCheckedChange={(c) => setBulkFieldsEnabled(prev => ({ ...prev, fixed_discount_percentage: c }))}
                />
                <div className="flex-1 space-y-2">
                  <Label>Desconto Fixo (%)</Label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    max="100"
                    disabled={!bulkFieldsEnabled.fixed_discount_percentage}
                    value={bulkForm.fixed_discount_percentage ?? ""}
                    onChange={(e) => setBulkForm(prev => ({ ...prev, fixed_discount_percentage: parseFloat(e.target.value) || 0 }))}
                    placeholder="Ex: 30"
                  />
                </div>
              </div>
              </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBulkEditOpen(false)}>
              Cancelar
            </Button>
            <Button
              onClick={() => bulkUpdateMutation.mutate()}
              disabled={bulkUpdateMutation.isPending || !Object.values(bulkFieldsEnabled).some(v => v)}
            >
              Aplicar Alterações
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add Movement Dialog */}
      <Dialog open={movementDialogOpen} onOpenChange={setMovementDialogOpen}>
        <DialogContent
          onPointerDownOutside={(e) => e.preventDefault()}
          onEscapeKeyDown={(e) => e.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle>Nova Movimentação: {selectedProduct?.name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="p-3 bg-muted rounded-lg">
              <p className="text-sm text-muted-foreground">Estoque Atual</p>
              <p className="text-xl font-bold">
                {Number(selectedProduct?.stock_quantity || 0).toLocaleString("pt-BR")} unidades
              </p>
            </div>

            <div className="space-y-2">
              <Label>Tipo de Movimentação</Label>
              <Select
                value={newMovement.type}
                onValueChange={(v) => setNewMovement({ ...newMovement, type: v })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="entrada">Entrada</SelectItem>
                  <SelectItem value="saida">Saída</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Quantidade</Label>
              <Input
                type="number"
                min="0"
                value={newMovement.quantity || ""}
                onChange={(e) => setNewMovement({ 
                  ...newMovement, 
                  quantity: parseFloat(e.target.value) || 0 
                })}
              />
            </div>

            <div className="space-y-2">
              <Label>Observação</Label>
              <Textarea
                value={newMovement.notes}
                onChange={(e) => setNewMovement({ ...newMovement, notes: e.target.value })}
                placeholder="Ex: Compra de fornecedor, ajuste de inventário..."
                rows={2}
              />
            </div>

            {newMovement.quantity > 0 && (
              <div className="p-3 bg-primary/10 rounded-lg">
                <p className="text-sm text-muted-foreground">Novo Estoque</p>
                <p className="text-xl font-bold text-primary">
                  {(Number(selectedProduct?.stock_quantity || 0) + 
                    (newMovement.type === "entrada" ? newMovement.quantity : -newMovement.quantity)
                  ).toLocaleString("pt-BR")} unidades
                </p>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setMovementDialogOpen(false)}>
              Cancelar
            </Button>
            <Button
              onClick={() => addMovementMutation.mutate()}
              disabled={addMovementMutation.isPending || newMovement.quantity <= 0}
            >
              Registrar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {/* Edit Movement Dialog */}
      <Dialog open={editMovementDialogOpen} onOpenChange={setEditMovementDialogOpen}>
        <DialogContent
          onPointerDownOutside={(e) => e.preventDefault()}
          onEscapeKeyDown={(e) => e.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle>Editar Movimentação</DialogTitle>
          </DialogHeader>
          {selectedMovement && (
            <div className="space-y-4">
              <div className="p-3 bg-muted rounded-lg">
                <p className="text-sm text-muted-foreground">Produto</p>
                <p className="font-medium">{selectedMovement.products?.name}</p>
              </div>

              <div className="space-y-2">
                <Label>Tipo de Movimentação</Label>
                <Select
                  value={selectedMovement.type}
                  onValueChange={(v) => setSelectedMovement({ ...selectedMovement, type: v })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="entrada">Entrada</SelectItem>
                    <SelectItem value="saida">Saída</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Quantidade</Label>
                <Input
                  type="number"
                  min="0"
                  value={selectedMovement.quantity || ""}
                  onChange={(e) => setSelectedMovement({ 
                    ...selectedMovement, 
                    quantity: parseFloat(e.target.value) || 0 
                  })}
                />
              </div>

              <div className="space-y-2">
                <Label>Observação</Label>
                <Textarea
                  value={selectedMovement.notes || ""}
                  onChange={(e) => setSelectedMovement({ ...selectedMovement, notes: e.target.value })}
                  rows={2}
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditMovementDialogOpen(false)}>
              Cancelar
            </Button>
            <Button
              onClick={() => updateMovementMutation.mutate(selectedMovement)}
              disabled={updateMovementMutation.isPending}
            >
              Salvar Alterações
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default PDVEstoqueTab;
