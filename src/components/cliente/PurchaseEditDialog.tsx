import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState, useEffect, Fragment } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useClient } from "@/contexts/ClientContext";
import { cn } from "@/lib/utils";
import { FINALIDADES } from "@/lib/purchase-classification";
import {
  Loader2, Plus, Trash2, Package, ChevronsUpDown, Check, FileText,
  Ship, Calculator, StickyNote, ChevronDown, ChevronRight, Link2, ExternalLink,
} from "lucide-react";

interface Purchase {
  id: string;
  company_id?: string;
  supplier_name: string | null;
  invoice_number: string | null;
  notes: string | null;
  total: number;
  tipo: string;
  status?: string | null;
  data_pedido: string | null;
  previsao_chegada: string | null;
  bl_number: string | null;
  packing_list_number: string | null;
  fornecedor_pais: string | null;
  transportadora: string | null;
  valor_frete: number | null;
  desconto: number | null;
  forma_pagamento: string | null;
  nota_url: string | null;
  observacao_financeira: string | null;
}

interface PurchaseItem {
  id?: string;
  product_id: string | null;
  product_name: string;
  sku: string;
  quantity: number;
  received_quantity: number;
  unit: string;
  unit_cost: number;
  total: number;
  icms_aliquota: number;
  icms_valor: number;
  ncm: string;
  cfop: string;
  cest: string;
  finalidade: string;
  destino: string;
  cost_center_id: string | null;
  financial_category_id: string | null;
  observacoes: string;
}

interface PurchaseEditDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  purchase: Purchase | null;
}

interface ProductOption {
  id: string;
  name: string;
  sku: string | null;
  stock_quantity: number | null;
}

const NONE = "__none__";
const brl = (v: number) => `R$ ${Number(v || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const ProductSearchCombobox = ({
  companyId,
  selectedProductId,
  selectedProductName,
  isDark,
  onSelect,
}: {
  companyId: string | undefined;
  selectedProductId: string | null;
  selectedProductName: string;
  isDark: boolean;
  onSelect: (product: ProductOption | null) => void;
}) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = usePersistentFilter("PurchaseEditDialog:search", "");

  const { data: searchResults, isFetching } = useQuery({
    queryKey: ["purchase-product-search", companyId, search],
    queryFn: async () => {
      if (!companyId) return [];

      let query = supabase
        .from("products")
        .select("id, name, sku, stock_quantity")
        .eq("company_id", companyId)
        .eq("active", true)
        .eq("is_service", false)
        .order("name")
        .limit(50);

      const term = search.trim();
      if (term) {
        const escaped = term.replace(/[%_]/g, "");
        query = query.or(`name.ilike.%${escaped}%,sku.ilike.%${escaped}%`);
      }

      const { data, error } = await query;
      if (error) throw error;
      return data || [];
    },
    enabled: open && !!companyId,
  });

  const selectedProduct = searchResults?.find((p) => p.id === selectedProductId);
  const displayText = selectedProduct
    ? `${selectedProduct.name}${selectedProduct.sku ? ` (${selectedProduct.sku})` : ""}`
    : selectedProductName || "";

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className={cn(
            "w-full h-9 justify-between text-xs font-normal truncate",
            isDark ? "bg-white/10 border-white/20 text-white hover:bg-white/15" : "",
            !selectedProductId && !selectedProductName && (isDark ? "text-slate-400" : "text-muted-foreground")
          )}
        >
          <span className="truncate">{displayText || "Pesquisar produto no estoque..."}</span>
          <ChevronsUpDown className="ml-1 h-3 w-3 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className={cn("w-[380px] p-0", isDark && "bg-[#0d1b2a] border-white/15")} align="start">
        <Command className={cn(isDark && "bg-transparent")}> 
          <CommandInput
            value={search}
            onValueChange={setSearch}
            placeholder="Digite nome ou SKU..."
            className={cn("h-9 text-xs", isDark && "text-white placeholder:text-slate-400")}
          />
          <CommandList className="max-h-60">
            <CommandEmpty className={cn("py-4 text-center text-xs", isDark && "text-slate-400")}>
              {isFetching ? "Buscando produtos..." : "Nenhum produto encontrado."}
            </CommandEmpty>
            <CommandGroup>
              <CommandItem
                value="__manual__"
                onSelect={() => {
                  onSelect(null);
                  setOpen(false);
                  setSearch("");
                }}
                className={cn("text-xs cursor-pointer", isDark && "text-white aria-selected:bg-blue-600/40")}
              >
                <Check className={cn("mr-2 h-3 w-3", !selectedProductId ? "opacity-100" : "opacity-0")} />
                Informar manualmente
              </CommandItem>
              {(searchResults || []).map((p) => (
                <CommandItem
                  key={p.id}
                  value={`${p.name} ${p.sku || ""}`}
                  onSelect={() => {
                    onSelect(p);
                    setOpen(false);
                    setSearch("");
                  }}
                  className={cn("text-xs cursor-pointer", isDark && "text-white aria-selected:bg-blue-600/40")}
                >
                  <Check className={cn("mr-2 h-3 w-3", selectedProductId === p.id ? "opacity-100" : "opacity-0")} />
                  <div className="flex flex-col">
                    <span className="font-medium">{p.name}</span>
                    <span className={cn("text-[10px]", isDark ? "text-slate-400" : "text-muted-foreground")}>
                      {p.sku ? `SKU: ${p.sku}` : "Sem SKU"} · Estoque: {p.stock_quantity ?? 0}
                    </span>
                  </div>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
};

const PurchaseEditDialog = ({ open, onOpenChange, purchase }: PurchaseEditDialogProps) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { isDark } = useClientThemeClasses();
  const { selectedCompany } = useClient();

  const [tab, setTab] = useState("geral");
  const [expandedItem, setExpandedItem] = useState<number | null>(null);

  const [supplierName, setSupplierName] = useState("");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [status, setStatus] = useState("");
  const [tipo, setTipo] = useState("");
  const [notes, setNotes] = useState("");
  const [dataPedido, setDataPedido] = useState("");
  const [dataRecebimento, setDataRecebimento] = useState("");
  const [previsaoChegada, setPrevisaoChegada] = useState("");
  const [blNumber, setBlNumber] = useState("");
  const [blDate, setBlDate] = useState("");
  const [packingListNumber, setPackingListNumber] = useState("");
  const [packingListVolumes, setPackingListVolumes] = useState("");
  const [packingListPesoBruto, setPackingListPesoBruto] = useState("");
  const [observacaoImportacao, setObservacaoImportacao] = useState("");
  const [fornecedorPais, setFornecedorPais] = useState("");
  const [transportadora, setTransportadora] = useState("");
  const [valorFrete, setValorFrete] = useState("");
  const [desconto, setDesconto] = useState("");
  const [formaPagamento, setFormaPagamento] = useState("");
  const [numeroParcelas, setNumeroParcelas] = useState("");
  const [notaUrl, setNotaUrl] = useState("");
  const [notaXmlUrl, setNotaXmlUrl] = useState("");
  const [observacaoFinanceira, setObservacaoFinanceira] = useState("");
  const [icmsValor, setIcmsValor] = useState("");
  const [icmsAliquota, setIcmsAliquota] = useState("");
  const [custoReal, setCustoReal] = useState("");
  const [informacoesComplementares, setInformacoesComplementares] = useState("");
  const [items, setItems] = useState<PurchaseItem[]>([]);

  const isImport = tipo === "importacao";
  const companyId = purchase?.company_id || selectedCompany?.id;

  const { data: serialNumbers } = useQuery({
    queryKey: ["edit-purchase-serials", companyId],
    queryFn: async () => {
      if (!companyId) return [];
      const { data, error } = await supabase
        .from("product_serial_numbers")
        .select("id, product_id, serial_number, status")
        .eq("company_id", companyId)
        .in("status", ["disponivel", "em_kit"]);
      if (error) throw error;
      return data || [];
    },
    enabled: !!companyId && open,
  });

  const { data: costCenters } = useQuery({
    queryKey: ["purchase-edit-cost-centers", companyId],
    queryFn: async () => {
      if (!companyId) return [];
      const { data, error } = await supabase
        .from("cost_centers")
        .select("id, nome, codigo")
        .eq("company_id", companyId)
        .order("nome");
      if (error) throw error;
      return data || [];
    },
    enabled: !!companyId && open,
  });

  const { data: financialCategories } = useQuery({
    queryKey: ["purchase-edit-fin-categories", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("financial_categories")
        .select("id, nome, tipo, company_id")
        .order("nome");
      if (error) throw error;
      return (data || []).filter((c: any) => !c.company_id || c.company_id === companyId);
    },
    enabled: !!companyId && open,
  });

  const { data: existingItems } = useQuery({
    queryKey: ["purchase-items-edit", purchase?.id],
    queryFn: async () => {
      if (!purchase?.id) return [];
      const { data, error } = await supabase
        .from("purchase_items")
        .select("*")
        .eq("purchase_id", purchase.id);
      if (error) throw error;
      return data || [];
    },
    enabled: !!purchase?.id && open,
  });

  useEffect(() => {
    if (purchase) {
      const p = purchase as any;
      setSupplierName(purchase.supplier_name || "");
      setInvoiceNumber(purchase.invoice_number || "");
      setStatus(purchase.status || "");
      setTipo(purchase.tipo || "nacional");
      setNotes(purchase.notes || "");
      setDataPedido(purchase.data_pedido || "");
      setDataRecebimento(p.data_recebimento || "");
      setPrevisaoChegada(purchase.previsao_chegada || "");
      setBlNumber(purchase.bl_number || "");
      setBlDate(p.bl_date || "");
      setPackingListNumber(purchase.packing_list_number || "");
      setPackingListVolumes(p.packing_list_volumes || "");
      setPackingListPesoBruto(p.packing_list_peso_bruto || "");
      setObservacaoImportacao(p.observacao_importacao || "");
      setFornecedorPais(purchase.fornecedor_pais || "");
      setTransportadora(purchase.transportadora || "");
      setValorFrete(purchase.valor_frete?.toString() || "");
      setDesconto(purchase.desconto?.toString() || "");
      setFormaPagamento(purchase.forma_pagamento || "");
      setNumeroParcelas(p.numero_parcelas?.toString() || "");
      setNotaUrl(purchase.nota_url || "");
      setNotaXmlUrl(p.nota_xml_url || "");
      setObservacaoFinanceira(purchase.observacao_financeira || "");
      setIcmsValor(p.icms_valor?.toString() || "");
      setIcmsAliquota(p.icms_aliquota?.toString() || "");
      setCustoReal(p.custo_real?.toString() || "");
      setInformacoesComplementares(p.informacoes_complementares || "");
      setTab("geral");
      setExpandedItem(null);
    }
  }, [purchase]);

  useEffect(() => {
    if (existingItems) {
      setItems(existingItems.map((i: any) => ({
        id: i.id,
        product_id: i.product_id,
        product_name: i.product_name,
        sku: i.sku || "",
        quantity: Number(i.quantity) || 0,
        received_quantity: Number(i.received_quantity) || 0,
        unit: i.unit || "un",
        unit_cost: Number(i.unit_cost) || 0,
        total: Number(i.total) || 0,
        icms_aliquota: Number(i.icms_aliquota) || 0,
        icms_valor: Number(i.icms_valor) || 0,
        ncm: i.ncm || "",
        cfop: i.cfop || "",
        cest: i.cest || "",
        finalidade: i.finalidade || "",
        destino: i.destino || "",
        cost_center_id: i.cost_center_id || null,
        financial_category_id: i.financial_category_id || null,
        observacoes: i.observacoes || "",
      })));
    }
  }, [existingItems]);

  const addItem = () => {
    setItems(prev => [...prev, {
      product_id: null, product_name: "", sku: "", quantity: 1, received_quantity: 0, unit: "un",
      unit_cost: 0, total: 0, icms_aliquota: 0, icms_valor: 0, ncm: "", cfop: "", cest: "",
      finalidade: "", destino: "", cost_center_id: null, financial_category_id: null, observacoes: "",
    }]);
    setExpandedItem(items.length);
  };

  const removeItem = (index: number) => {
    setItems(prev => prev.filter((_, i) => i !== index));
    setExpandedItem(null);
  };

  const updateItem = (index: number, field: keyof PurchaseItem, value: any) => {
    setItems(prev => {
      const updated = [...prev];
      (updated[index] as any)[field] = value;

      if (field === "quantity" || field === "unit_cost") {
        updated[index].total = updated[index].quantity * updated[index].unit_cost;
        if (updated[index].icms_aliquota) {
          updated[index].icms_valor = Number((updated[index].total * (updated[index].icms_aliquota / 100)).toFixed(2));
        }
      }

      if (field === "icms_aliquota") {
        updated[index].icms_valor = Number((updated[index].total * (value / 100)).toFixed(2));
      }

      if (field === "finalidade") {
        const def = FINALIDADES.find(f => f.value === value);
        if (def) updated[index].destino = def.destino;
      }

      return updated;
    });
  };

  const selectProduct = async (index: number, productId: string) => {
    const { data: product, error } = await supabase
      .from("products")
      .select("id, name, cost, unit, sku, ncm")
      .eq("id", productId)
      .maybeSingle();

    if (error || !product) return;

    setItems(prev => {
      const updated = [...prev];
      updated[index].product_id = productId;
      updated[index].product_name = product.name;
      updated[index].sku = (product as any).sku || updated[index].sku;
      updated[index].ncm = updated[index].ncm || (product as any).ncm || "";
      updated[index].unit = product.unit || "un";
      updated[index].unit_cost = Number(product.cost) || 0;
      updated[index].total = updated[index].quantity * updated[index].unit_cost;
      return updated;
    });
  };

  const getProductSerials = (productId: string | null) => {
    if (!productId) return [];
    return serialNumbers?.filter(s => s.product_id === productId) || [];
  };

  const itemsTotal = items.reduce((sum, i) => sum + i.total, 0);
  const icmsTotalItens = items.reduce((sum, i) => sum + (Number(i.icms_valor) || 0), 0);
  const totalGeral = itemsTotal + (parseFloat(valorFrete) || 0) - (parseFloat(desconto) || 0);

  const updateMutation = useMutation({
    mutationFn: async () => {
      if (!purchase) return;

      const updateData: Record<string, any> = {
        supplier_name: supplierName || null,
        invoice_number: invoiceNumber || null,
        status: status || null,
        tipo: tipo || purchase.tipo,
        notes: notes || null,
        data_pedido: dataPedido || null,
        data_recebimento: dataRecebimento || null,
        transportadora: transportadora || null,
        valor_frete: valorFrete ? parseFloat(valorFrete) : null,
        desconto: desconto ? parseFloat(desconto) : null,
        forma_pagamento: formaPagamento || null,
        numero_parcelas: numeroParcelas ? parseInt(numeroParcelas, 10) : null,
        nota_url: notaUrl || null,
        nota_xml_url: notaXmlUrl || null,
        observacao_financeira: observacaoFinanceira || null,
        total: itemsTotal > 0 ? itemsTotal : purchase.total,
        icms_valor: icmsValor ? parseFloat(icmsValor) : 0,
        icms_aliquota: icmsAliquota ? parseFloat(icmsAliquota) : 0,
        custo_real: custoReal ? parseFloat(custoReal) : null,
        informacoes_complementares: informacoesComplementares || null,
      };

      if (isImport) {
        updateData.previsao_chegada = previsaoChegada || null;
        updateData.bl_number = blNumber || null;
        updateData.bl_date = blDate || null;
        updateData.packing_list_number = packingListNumber || null;
        updateData.packing_list_volumes = packingListVolumes || null;
        updateData.packing_list_peso_bruto = packingListPesoBruto || null;
        updateData.fornecedor_pais = fornecedorPais || null;
        updateData.observacao_importacao = observacaoImportacao || null;
      }

      const { error } = await supabase
        .from("purchases")
        .update(updateData as any)
        .eq("id", purchase.id);
      if (error) throw error;

      await supabase.from("purchase_items").delete().eq("purchase_id", purchase.id);
      if (items.length > 0) {
        const newItems = items.map(item => ({
          purchase_id: purchase.id,
          product_id: item.product_id || null,
          product_name: item.product_name,
          sku: item.sku || null,
          quantity: item.quantity,
          received_quantity: item.received_quantity || 0,
          unit: item.unit || "un",
          unit_cost: item.unit_cost,
          total: item.total,
          icms_aliquota: item.icms_aliquota || 0,
          icms_valor: item.icms_valor || 0,
          ncm: item.ncm || null,
          cfop: item.cfop || null,
          cest: item.cest || null,
          finalidade: item.finalidade || null,
          destino: item.destino || null,
          cost_center_id: item.cost_center_id || null,
          financial_category_id: item.financial_category_id || null,
          observacoes: item.observacoes || null,
        }));
        const { error: itemsErr } = await supabase.from("purchase_items").insert(newItems as any);
        if (itemsErr) throw itemsErr;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["purchases"] });
      queryClient.invalidateQueries({ queryKey: ["client-financial-purchases"] });
      queryClient.invalidateQueries({ queryKey: ["purchase-items-edit"] });
      toast({ title: "Compra atualizada com sucesso!" });
      onOpenChange(false);
    },
    onError: (error: any) => {
      toast({ title: "Erro ao atualizar", description: error.message, variant: "destructive" });
    },
  });

  const inputCls = cn("h-9", isDark ? "bg-white/10 border-white/20 text-white placeholder:text-slate-400" : "");
  const labelCls = cn("text-xs font-medium uppercase tracking-wide", isDark ? "text-slate-400" : "text-muted-foreground");
  const selectItemCls = cn(isDark && "text-white focus:bg-blue-600/40 focus:text-white");
  const cardCls = cn("rounded-xl border p-4 space-y-4", isDark ? "border-white/10 bg-white/[0.03]" : "border-border bg-muted/30");
  const sectionTitle = cn("flex items-center gap-2 text-sm font-semibold", isDark ? "text-white" : "text-foreground");
  const popContent = cn(isDark && "bg-[#0d1b2a] border-white/15");

  const field = (label: string, node: React.ReactNode, hint?: string) => (
    <div className="space-y-1.5">
      <Label className={labelCls}>{label}</Label>
      {node}
      {hint && <p className={cn("text-[10px]", isDark ? "text-slate-500" : "text-muted-foreground")}>{hint}</p>}
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn(
        "max-w-5xl w-[96vw] max-h-[92vh] overflow-hidden flex flex-col p-0 gap-0",
        isDark ? "bg-[#0d1b2a] border-white/15 text-white" : "bg-background"
      )}>
        <DialogHeader className={cn("px-6 pt-5 pb-4 border-b", isDark ? "border-white/10" : "border-border")}>
          <div className="flex flex-wrap items-center gap-3">
            <DialogTitle className={cn("text-lg font-bold", isDark ? "text-white" : "text-foreground")}>
              Editar Compra
            </DialogTitle>
            {invoiceNumber && <Badge variant="secondary" className="font-mono">NF {invoiceNumber}</Badge>}
            <Badge variant="outline" className={cn(isDark && "border-white/20 text-slate-200")}>
              {isImport ? "Importação" : "Nacional"}
            </Badge>
            <span className={cn("ml-auto text-sm font-semibold", isDark ? "text-emerald-300" : "text-emerald-700")}>
              {brl(totalGeral)}
            </span>
          </div>
        </DialogHeader>

        <Tabs value={tab} onValueChange={setTab} className="flex-1 flex flex-col overflow-hidden">
          <div className={cn("px-6 pt-4", isDark ? "" : "")}>
            <TabsList className={cn("grid w-full grid-cols-4", isDark && "bg-white/5")}>
              <TabsTrigger value="geral" className="text-xs sm:text-sm"><FileText className="h-3.5 w-3.5 mr-1.5" />Geral</TabsTrigger>
              <TabsTrigger value="financeiro" className="text-xs sm:text-sm"><Calculator className="h-3.5 w-3.5 mr-1.5" />Financeiro</TabsTrigger>
              <TabsTrigger value="itens" className="text-xs sm:text-sm"><Package className="h-3.5 w-3.5 mr-1.5" />Itens ({items.length})</TabsTrigger>
              <TabsTrigger value="obs" className="text-xs sm:text-sm"><StickyNote className="h-3.5 w-3.5 mr-1.5" />Observações</TabsTrigger>
            </TabsList>
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-5">
            {/* GERAL */}
            <TabsContent value="geral" className="mt-0 space-y-4">
              <div className={cardCls}>
                <div className={sectionTitle}><FileText className="h-4 w-4" /> Dados da compra</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {field("Fornecedor", <Input value={supplierName} onChange={(e) => setSupplierName(e.target.value)} placeholder="Nome do fornecedor" className={inputCls} />)}
                  {field("Nota Fiscal", <Input value={invoiceNumber} onChange={(e) => setInvoiceNumber(e.target.value)} placeholder="Número da NF" className={inputCls} />)}
                  {field("Tipo", (
                    <Select value={tipo} onValueChange={setTipo}>
                      <SelectTrigger className={inputCls}><SelectValue placeholder="Selecionar..." /></SelectTrigger>
                      <SelectContent className={popContent}>
                        <SelectItem value="nacional" className={selectItemCls}>Nacional</SelectItem>
                        <SelectItem value="importacao" className={selectItemCls}>Importação</SelectItem>
                      </SelectContent>
                    </Select>
                  ))}
                  {field("Status", (
                    <Select value={status} onValueChange={setStatus}>
                      <SelectTrigger className={inputCls}><SelectValue placeholder="Selecionar..." /></SelectTrigger>
                      <SelectContent className={popContent}>
                        {[["pendente", "Pendente"], ["aprovada", "Aprovada"], ["em_transito", "Em trânsito"], ["recebida", "Recebida"], ["cancelada", "Cancelada"]].map(([v, l]) => (
                          <SelectItem key={v} value={v} className={selectItemCls}>{l}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ))}
                  {field("Data do Pedido", <Input type="date" value={dataPedido} onChange={(e) => setDataPedido(e.target.value)} className={inputCls} />)}
                  {field("Data de Recebimento", <Input type="date" value={dataRecebimento} onChange={(e) => setDataRecebimento(e.target.value)} className={inputCls} />)}
                  {field("Transportadora", <Input value={transportadora} onChange={(e) => setTransportadora(e.target.value)} placeholder="Nome da transportadora" className={inputCls} />)}
                </div>
              </div>

              <div className={cardCls}>
                <div className={sectionTitle}><Link2 className="h-4 w-4" /> Documentos</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {field("Link do PDF da NF", (
                    <div className="flex gap-2">
                      <Input value={notaUrl} onChange={(e) => setNotaUrl(e.target.value)} placeholder="URL do PDF" className={inputCls} />
                      {notaUrl && (
                        <Button type="button" variant="outline" size="icon" className={cn("h-9 w-9 shrink-0", isDark && "border-white/20 text-slate-200 hover:bg-white/10")} onClick={() => window.open(notaUrl, "_blank")}>
                          <ExternalLink className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  ))}
                  {field("Link do XML da NF", (
                    <div className="flex gap-2">
                      <Input value={notaXmlUrl} onChange={(e) => setNotaXmlUrl(e.target.value)} placeholder="URL do XML" className={inputCls} />
                      {notaXmlUrl && (
                        <Button type="button" variant="outline" size="icon" className={cn("h-9 w-9 shrink-0", isDark && "border-white/20 text-slate-200 hover:bg-white/10")} onClick={() => window.open(notaXmlUrl, "_blank")}>
                          <ExternalLink className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {isImport && (
                <div className={cardCls}>
                  <div className={sectionTitle}><Ship className="h-4 w-4" /> Importação</div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    {field("País do Fornecedor", <Input value={fornecedorPais} onChange={(e) => setFornecedorPais(e.target.value)} placeholder="Ex: China" className={inputCls} />)}
                    {field("Previsão de Chegada", <Input type="date" value={previsaoChegada} onChange={(e) => setPrevisaoChegada(e.target.value)} className={inputCls} />)}
                    {field("Nº BL", <Input value={blNumber} onChange={(e) => setBlNumber(e.target.value)} placeholder="Bill of Lading" className={inputCls} />)}
                    {field("Data do BL", <Input type="date" value={blDate} onChange={(e) => setBlDate(e.target.value)} className={inputCls} />)}
                    {field("Nº Packing List", <Input value={packingListNumber} onChange={(e) => setPackingListNumber(e.target.value)} placeholder="Packing List" className={inputCls} />)}
                    {field("Volumes", <Input value={packingListVolumes} onChange={(e) => setPackingListVolumes(e.target.value)} placeholder="Ex: 12 caixas" className={inputCls} />)}
                    {field("Peso Bruto", <Input value={packingListPesoBruto} onChange={(e) => setPackingListPesoBruto(e.target.value)} placeholder="Ex: 320 kg" className={inputCls} />)}
                  </div>
                  {field("Observação da Importação", <Textarea value={observacaoImportacao} onChange={(e) => setObservacaoImportacao(e.target.value)} placeholder="Detalhes do desembaraço, câmbio, etc." className={cn("min-h-[80px]", isDark && "bg-white/10 border-white/20 text-white placeholder:text-slate-400")} />)}
                </div>
              )}
            </TabsContent>

            {/* FINANCEIRO */}
            <TabsContent value="financeiro" className="mt-0 space-y-4">
              <div className={cardCls}>
                <div className={sectionTitle}><Calculator className="h-4 w-4" /> Pagamento</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {field("Forma de Pagamento", (
                    <Select value={formaPagamento} onValueChange={setFormaPagamento}>
                      <SelectTrigger className={inputCls}><SelectValue placeholder="Selecionar..." /></SelectTrigger>
                      <SelectContent className={popContent}>
                        {["pix", "boleto", "cartao", "transferencia", "dinheiro", "outro"].map(v => (
                          <SelectItem key={v} value={v} className={selectItemCls}>
                            {v === "pix" ? "PIX" : v === "cartao" ? "Cartão" : v === "transferencia" ? "Transferência" : v.charAt(0).toUpperCase() + v.slice(1)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ))}
                  {field("Nº de Parcelas", <Input type="number" min={1} value={numeroParcelas} onChange={(e) => setNumeroParcelas(e.target.value)} placeholder="1" className={inputCls} />)}
                  {field("Custo Real (R$)", <Input type="number" step="0.01" value={custoReal} onChange={(e) => setCustoReal(e.target.value)} placeholder="Valor com descontos" className={inputCls} />, "Valor efetivo pago (com descontos)")}
                  {field("Valor do Frete (R$)", <Input type="number" step="0.01" value={valorFrete} onChange={(e) => setValorFrete(e.target.value)} placeholder="0,00" className={inputCls} />)}
                  {field("Desconto (R$)", <Input type="number" step="0.01" value={desconto} onChange={(e) => setDesconto(e.target.value)} placeholder="0,00" className={inputCls} />)}
                </div>
              </div>

              <div className={cardCls}>
                <div className={sectionTitle}><Calculator className="h-4 w-4" /> Impostos</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {field("ICMS Alíquota (%)", <Input type="number" step="0.01" value={icmsAliquota} onChange={(e) => setIcmsAliquota(e.target.value)} placeholder="Ex: 18" className={inputCls} />)}
                  {field("ICMS Valor (R$)", <Input type="number" step="0.01" value={icmsValor} onChange={(e) => setIcmsValor(e.target.value)} placeholder="0,00" className={inputCls} />, `ICMS somado dos itens: ${brl(icmsTotalItens)}`)}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[["Itens", itemsTotal], ["Frete", parseFloat(valorFrete) || 0], ["Desconto", -(parseFloat(desconto) || 0)]].map(([l, v]) => (
                  <div key={l as string} className={cn("rounded-xl border px-4 py-3", isDark ? "border-white/10 bg-white/[0.03]" : "border-border bg-muted/30")}>
                    <p className={labelCls}>{l as string}</p>
                    <p className={cn("text-base font-bold", isDark ? "text-white" : "text-foreground")}>{brl(v as number)}</p>
                  </div>
                ))}
              </div>
              <div className={cn("rounded-xl px-4 py-3 flex items-center justify-between", isDark ? "bg-emerald-500/10 border border-emerald-400/30" : "bg-emerald-50 border border-emerald-200")}>
                <span className={cn("text-sm font-semibold", isDark ? "text-emerald-200" : "text-emerald-800")}>Total geral</span>
                <span className={cn("text-lg font-bold", isDark ? "text-emerald-300" : "text-emerald-700")}>{brl(totalGeral)}</span>
              </div>
            </TabsContent>

            {/* ITENS */}
            <TabsContent value="itens" className="mt-0 space-y-3">
              <div className="flex items-center justify-between">
                <div className={sectionTitle}><Package className="h-4 w-4" /> Produtos da Compra</div>
                <Button type="button" variant="outline" size="sm" onClick={addItem}
                  className={cn(isDark && "border-white/20 text-slate-200 hover:bg-white/10")}>
                  <Plus className="h-3.5 w-3.5 mr-1" /> Adicionar Item
                </Button>
              </div>

              {items.length > 0 ? (
                <div className={cn("rounded-xl border overflow-hidden", isDark ? "border-white/10" : "border-border")}>
                  <Table>
                    <TableHeader>
                      <TableRow className={cn(isDark && "border-white/10 hover:bg-transparent")}>
                        <TableHead className="w-8" />
                        <TableHead className={cn("w-[26%]", isDark && "text-slate-300")}>Produto (SKU)</TableHead>
                        <TableHead className={cn("w-[9%]", isDark && "text-slate-300")}>Qtd</TableHead>
                        <TableHead className={cn("w-[12%]", isDark && "text-slate-300")}>Unidade</TableHead>
                        <TableHead className={cn("w-[12%]", isDark && "text-slate-300")}>Custo Unit.</TableHead>
                        <TableHead className={cn("w-[11%]", isDark && "text-slate-300")}>Total</TableHead>
                        <TableHead className={cn("w-[9%]", isDark && "text-slate-300")}>ICMS %</TableHead>
                        <TableHead className={cn("w-[10%]", isDark && "text-slate-300")}>ICMS R$</TableHead>
                        <TableHead className="w-10" />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {items.map((item, idx) => {
                        const serials = getProductSerials(item.product_id);
                        const isOpen = expandedItem === idx;
                        return (
                          <Fragment key={idx}>
                            <TableRow className={cn(isDark && "border-white/10 hover:bg-white/5")}>
                              <TableCell className="p-1">
                                <Button variant="ghost" size="icon" className={cn("h-7 w-7", isDark && "text-slate-300 hover:bg-white/10")}
                                  onClick={() => setExpandedItem(isOpen ? null : idx)}>
                                  {isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                                </Button>
                              </TableCell>
                              <TableCell className="p-2">
                                <ProductSearchCombobox
                                  companyId={companyId}
                                  selectedProductId={item.product_id}
                                  selectedProductName={item.product_name}
                                  isDark={isDark}
                                  onSelect={(product) => {
                                    if (product?.id) {
                                      selectProduct(idx, product.id);
                                    } else {
                                      updateItem(idx, "product_id", null);
                                      updateItem(idx, "product_name", "");
                                    }
                                  }}
                                />
                                {!item.product_id && (
                                  <Input
                                    value={item.product_name}
                                    onChange={(e) => updateItem(idx, "product_name", e.target.value)}
                                    placeholder="Nome do produto"
                                    className={cn("mt-1 h-8 text-xs", inputCls)}
                                  />
                                )}
                                {serials.length > 0 && (
                                  <div className={cn("mt-1 text-[10px] leading-tight", isDark ? "text-blue-300" : "text-blue-600")}>
                                    SN: {serials.slice(0, 5).map(s => s.serial_number).join(", ")}
                                    {serials.length > 5 && ` +${serials.length - 5}`}
                                  </div>
                                )}
                              </TableCell>
                              <TableCell className="p-2">
                                <Input type="number" min={0} value={item.quantity}
                                  onChange={(e) => updateItem(idx, "quantity", Number(e.target.value) || 0)}
                                  className={cn("h-9 text-xs", inputCls)} />
                              </TableCell>
                              <TableCell className="p-2">
                                <Select value={item.unit} onValueChange={(value) => updateItem(idx, "unit", value)}>
                                  <SelectTrigger className={cn("h-9 text-xs", inputCls)}><SelectValue /></SelectTrigger>
                                  <SelectContent className={popContent}>
                                    <SelectItem value="un" className={selectItemCls}>Unidade (un)</SelectItem>
                                    <SelectItem value="kg" className={selectItemCls}>Quilograma (kg)</SelectItem>
                                    <SelectItem value="lt" className={selectItemCls}>Litro (lt)</SelectItem>
                                    <SelectItem value="cx" className={selectItemCls}>Caixa (cx)</SelectItem>
                                    <SelectItem value="pc" className={selectItemCls}>Peça (pc)</SelectItem>
                                    <SelectItem value="mt" className={selectItemCls}>Metro (mt)</SelectItem>
                                    <SelectItem value="kit" className={selectItemCls}>Kit (kit)</SelectItem>
                                    <SelectItem value="pct" className={selectItemCls}>Pacote (pct)</SelectItem>
                                  </SelectContent>
                                </Select>
                              </TableCell>
                              <TableCell className="p-2">
                                <Input type="number" step="0.01" value={item.unit_cost}
                                  onChange={(e) => updateItem(idx, "unit_cost", Number(e.target.value) || 0)}
                                  className={cn("h-9 text-xs", inputCls)} />
                              </TableCell>
                              <TableCell className={cn("p-2 text-sm font-medium", isDark ? "text-emerald-300" : "text-emerald-700")}>
                                {brl(item.total)}
                              </TableCell>
                              <TableCell className="p-2">
                                <Input type="number" step="0.01" value={item.icms_aliquota}
                                  onChange={(e) => updateItem(idx, "icms_aliquota", Number(e.target.value) || 0)}
                                  className={cn("h-9 text-xs", inputCls)} />
                              </TableCell>
                              <TableCell className="p-2">
                                <Input type="number" step="0.01" value={item.icms_valor}
                                  onChange={(e) => updateItem(idx, "icms_valor", Number(e.target.value) || 0)}
                                  className={cn("h-9 text-xs", inputCls)} />
                              </TableCell>
                              <TableCell className="p-2">
                                <Button variant="ghost" size="icon" onClick={() => removeItem(idx)}
                                  className={cn("h-8 w-8", isDark ? "text-red-400 hover:bg-red-500/20" : "text-red-600 hover:bg-red-50")}>
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </TableCell>
                            </TableRow>
                            {isOpen && (
                              <TableRow className={cn(isDark ? "border-white/10 bg-white/[0.03]" : "bg-muted/40")}>
                                <TableCell colSpan={9} className="p-4">
                                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                    {field("SKU", <Input value={item.sku} onChange={(e) => updateItem(idx, "sku", e.target.value)} placeholder="SKU" className={cn("h-9 text-xs", inputCls)} />)}
                                    {field("NCM", <Input value={item.ncm} onChange={(e) => updateItem(idx, "ncm", e.target.value)} placeholder="0000.00.00" className={cn("h-9 text-xs", inputCls)} />)}
                                    {field("CFOP", <Input value={item.cfop} onChange={(e) => updateItem(idx, "cfop", e.target.value)} placeholder="Ex: 1102" className={cn("h-9 text-xs", inputCls)} />)}
                                    {field("CEST", <Input value={item.cest} onChange={(e) => updateItem(idx, "cest", e.target.value)} placeholder="00.000.00" className={cn("h-9 text-xs", inputCls)} />)}
                                    {field("Qtd. Recebida", <Input type="number" step="0.01" value={item.received_quantity} onChange={(e) => updateItem(idx, "received_quantity", Number(e.target.value) || 0)} className={cn("h-9 text-xs", inputCls)} />)}
                                    {field("Finalidade da Compra", (
                                      <Select value={item.finalidade || NONE} onValueChange={(v) => updateItem(idx, "finalidade", v === NONE ? "" : v)}>
                                        <SelectTrigger className={cn("h-9 text-xs", inputCls)}><SelectValue placeholder="Selecionar..." /></SelectTrigger>
                                        <SelectContent className={cn("max-h-72 min-w-[300px] max-w-[420px]", popContent)}>
                                          <SelectItem value={NONE} className={selectItemCls}>Não definida</SelectItem>
                                          {FINALIDADES.map(f => (
                                            <SelectItem key={f.value} value={f.value} className={cn("whitespace-normal", selectItemCls)}>{f.label}</SelectItem>
                                          ))}
                                        </SelectContent>
                                      </Select>
                                    ), item.destino || undefined)}
                                    {field("Centro de Custo", (
                                      <Select value={item.cost_center_id || NONE} onValueChange={(v) => updateItem(idx, "cost_center_id", v === NONE ? null : v)}>
                                        <SelectTrigger className={cn("h-9 text-xs", inputCls)}><SelectValue placeholder="Selecionar..." /></SelectTrigger>
                                        <SelectContent className={cn("max-h-72", popContent)}>
                                          <SelectItem value={NONE} className={selectItemCls}>Nenhum</SelectItem>
                                          {(costCenters || []).map((c: any) => (
                                            <SelectItem key={c.id} value={c.id} className={selectItemCls}>{c.codigo ? `${c.codigo} · ` : ""}{c.nome}</SelectItem>
                                          ))}
                                        </SelectContent>
                                      </Select>
                                    ))}
                                    {field("Categoria Financeira", (
                                      <Select value={item.financial_category_id || NONE} onValueChange={(v) => updateItem(idx, "financial_category_id", v === NONE ? null : v)}>
                                        <SelectTrigger className={cn("h-9 text-xs", inputCls)}><SelectValue placeholder="Selecionar..." /></SelectTrigger>
                                        <SelectContent className={cn("max-h-72 min-w-[280px]", popContent)}>
                                          <SelectItem value={NONE} className={selectItemCls}>Nenhuma</SelectItem>
                                          {(financialCategories || []).map((c: any) => (
                                            <SelectItem key={c.id} value={c.id} className={cn("whitespace-normal", selectItemCls)}>{c.nome}</SelectItem>
                                          ))}
                                        </SelectContent>
                                      </Select>
                                    ))}
                                  </div>
                                  <div className="mt-3">
                                    {field("Observações do item", <Textarea value={item.observacoes} onChange={(e) => updateItem(idx, "observacoes", e.target.value)} placeholder="Detalhes deste item" className={cn("min-h-[60px] text-xs", isDark && "bg-white/10 border-white/20 text-white placeholder:text-slate-400")} />)}
                                  </div>
                                </TableCell>
                              </TableRow>
                            )}
                          </Fragment>
                        );
                      })}
                    </TableBody>
                  </Table>
                  <div className={cn("flex justify-end gap-6 px-4 py-2.5 border-t text-sm font-bold", isDark ? "border-white/10 text-emerald-300" : "border-border text-emerald-700")}>
                    <span className={cn("font-medium", isDark ? "text-slate-400" : "text-muted-foreground")}>ICMS: {brl(icmsTotalItens)}</span>
                    <span>Total: {brl(itemsTotal)}</span>
                  </div>
                </div>
              ) : (
                <div className={cn("text-center py-10 rounded-xl border border-dashed", isDark ? "border-white/15 text-slate-400" : "border-border text-muted-foreground")}>
                  Nenhum item adicionado. Clique em "Adicionar Item" acima.
                </div>
              )}
            </TabsContent>

            {/* OBSERVAÇÕES */}
            <TabsContent value="obs" className="mt-0 space-y-4">
              <div className={cardCls}>
                <div className={sectionTitle}><StickyNote className="h-4 w-4" /> Anotações</div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {field("Observações", <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Observações sobre a compra" className={cn("min-h-[120px]", isDark && "bg-white/10 border-white/20 text-white placeholder:text-slate-400")} />)}
                  {field("Informações Complementares", <Textarea value={informacoesComplementares} onChange={(e) => setInformacoesComplementares(e.target.value)} placeholder="CFOP, natureza, condições de pagamento, etc." className={cn("min-h-[120px]", isDark && "bg-white/10 border-white/20 text-white placeholder:text-slate-400")} />)}
                  {field("Observação Financeira", <Textarea value={observacaoFinanceira} onChange={(e) => setObservacaoFinanceira(e.target.value)} placeholder="Notas financeiras internas" className={cn("min-h-[100px]", isDark && "bg-white/10 border-white/20 text-white placeholder:text-slate-400")} />)}
                </div>
              </div>
            </TabsContent>
          </div>
        </Tabs>

        <DialogFooter className={cn("px-6 py-4 border-t", isDark ? "border-white/10" : "border-border")}>
          <Button variant="outline" onClick={() => onOpenChange(false)} className={cn(isDark && "border-white/20 text-slate-200 hover:bg-white/10")}>
            Cancelar
          </Button>
          <Button
            onClick={() => updateMutation.mutate()}
            disabled={updateMutation.isPending}
            className="bg-blue-600 hover:bg-blue-700 text-white"
          >
            {updateMutation.isPending ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Salvando...</> : "Salvar Alterações"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default PurchaseEditDialog;
