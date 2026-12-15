import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useRef, useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useLanguage } from "@/contexts/LanguageContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Plus, Trash2, Upload, Download, Package, ChevronsUpDown, Check, FileText, X, Warehouse } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import * as XLSX from "xlsx";

interface PurchaseItem {
  product_id: string;
  product_name: string;
  part_number: string;
  quantity: number;
  unit: string;
  unit_cost: number;
  total: number;
  icms_aliquota?: number;
  icms_valor?: number;
  unmatched?: boolean;
}

interface PurchaseOrderFormProps {
  onSubmit: (data: {
    tipo: string;
    supplierName: string;
    fornecedorPais: string;
    invoiceNumber: string;
    blNumber: string;
    blDate: string;
    packingListNumber: string;
    packingListVolumes: string;
    packingListPesoBruto: string;
    notes: string;
    dataPedido: string;
    previsaoChegada: string;
    transportadora: string;
    notaFile: File | null;
    items: PurchaseItem[];
    icmsValor: string;
    icmsAliquota: string;
    custoReal: string;
    informacoesComplementares: string;
    destinationCompanyId: string;
  }) => void;
  isPending: boolean;
  companyId?: string;
  variant?: "client" | "internal";
}

interface ProductOption {
  id: string;
  name: string;
  sku: string | null;
  stock_quantity: number | null;
}

const ProductSearchComboboxCreate = ({
  companyId,
  selectedProductId,
  selectedProductName,
  isDark,
  isInternal,
  onSelect,
}: {
  companyId: string | undefined;
  selectedProductId: string | null;
  selectedProductName: string;
  isDark: boolean;
  isInternal: boolean;
  onSelect: (product: ProductOption | null) => void;
}) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = usePersistentFilter("PurchaseOrderForm:search", "");

  const { data: searchResults, isFetching } = useQuery({
    queryKey: ["create-purchase-product-search", companyId, search],
    queryFn: async () => {
      if (!companyId) return [];
      let query = supabase
        .from("products")
        .select("id, name, sku, stock_quantity")
        .eq("company_id", companyId)
        .or("active.is.null,active.eq.true")
        .or("is_service.is.null,is_service.eq.false")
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

  const btnCls = isInternal
    ? "bg-muted/50 border-border text-foreground hover:bg-muted"
    : isDark
    ? "bg-white/10 border-white/20 text-white hover:bg-white/15"
    : "";

  const popoverCls = isInternal
    ? "bg-popover border-border"
    : isDark
    ? "bg-[#0d1b2a] border-white/15"
    : "";

  const itemCls = isInternal
    ? ""
    : isDark
    ? "text-white aria-selected:bg-blue-600/40"
    : "";

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className={cn(
            "w-full h-9 justify-between text-xs font-normal overflow-hidden",
            btnCls,
            !selectedProductId && !selectedProductName && (isDark || isInternal ? "text-muted-foreground" : "text-muted-foreground")
          )}
        >
          <span className="truncate min-w-0 flex-1 text-left">{displayText || "Pesquisar produto no estoque..."}</span>
          <ChevronsUpDown className="ml-1 h-3 w-3 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className={cn("w-[min(380px,calc(100vw-2rem))] max-w-[calc(100vw-2rem)] p-0", popoverCls)} align="start">
        <Command className={cn(isDark && !isInternal && "bg-transparent")}>
          <CommandInput
            value={search}
            onValueChange={setSearch}
            placeholder="Digite nome ou SKU..."
            className={cn("h-9 text-xs", isDark && !isInternal && "text-white placeholder:text-slate-400")}
          />
          <CommandList className="max-h-60">
            <CommandEmpty className={cn("py-4 text-center text-xs", isDark && !isInternal && "text-slate-400")}>
              {isFetching ? "Buscando produtos..." : "Nenhum produto encontrado."}
            </CommandEmpty>
            <CommandGroup>
              <CommandItem
                value="__manual__"
                onSelect={() => { onSelect(null); setOpen(false); setSearch(""); }}
                className={cn("text-xs cursor-pointer", itemCls)}
              >
                <Check className={cn("mr-2 h-3 w-3", !selectedProductId ? "opacity-100" : "opacity-0")} />
                <span className="truncate">Informar manualmente</span>
              </CommandItem>
              {(searchResults || []).map((p) => (
                <CommandItem
                  key={p.id}
                  value={`${p.name} ${p.sku || ""}`}
                  onSelect={() => { onSelect(p); setOpen(false); setSearch(""); }}
                  className={cn("text-xs cursor-pointer min-w-0", itemCls)}
                >
                  <Check className={cn("mr-2 h-3 w-3 shrink-0", selectedProductId === p.id ? "opacity-100" : "opacity-0")} />
                  <div className="flex min-w-0 flex-col">
                    <span className="font-medium truncate">{p.name}</span>
                    <span className={cn("text-[10px] truncate", isDark && !isInternal ? "text-slate-400" : "text-muted-foreground")}>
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

const BranchListItems = ({ companyId, selectItemCls }: { companyId: string, selectItemCls: string }) => {
  const { data: branches = [] } = useQuery({
    queryKey: ["purchase-form-branches", companyId],
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc("get_company_branches", { p_company_id: companyId });
      if (error) return [];
      return data || [];
    },
    enabled: !!companyId,
  });

  return (
    <>
      {branches.map((b: any) => (
        <SelectItem key={b.id} value={b.id} className={selectItemCls}>
          Filial: {b.nome_fantasia || b.razao_social}
        </SelectItem>
      ))}
    </>
  );
};

const PurchaseOrderForm = ({ onSubmit, isPending, companyId: propCompanyId, variant = "client" }: PurchaseOrderFormProps) => {
  const { selectedCompany } = useClient();
  const effectiveCompanyId = propCompanyId || selectedCompany?.id;
  const { isDark: clientIsDark, theme: clientTheme } = useClientThemeClasses();
  const { t } = useLanguage();

  const isInternal = variant === "internal";
  const isDark = isInternal ? true : clientIsDark;
  const theme = isInternal ? {
    textSecondary: "text-muted-foreground",
    textPrimary: "text-foreground",
    inputBg: "bg-muted/50",
    border: "border-border",
    accent: "text-primary",
    accentBg: "bg-primary",
    accentBorder: "border-primary",
  } : clientTheme;

  const [tipo, setTipo] = useState("nacional");
  const [supplierName, setSupplierName] = useState("");
  const [fornecedorPais, setFornecedorPais] = useState("");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [blNumber, setBlNumber] = useState("");
  const [blDate, setBlDate] = useState("");
  const [packingListNumber, setPackingListNumber] = useState("");
  const [packingListVolumes, setPackingListVolumes] = useState("");
  const [packingListPesoBruto, setPackingListPesoBruto] = useState("");
  const [notes, setNotes] = useState("");
  const [dataPedido, setDataPedido] = useState(new Date().toISOString().split("T")[0]);
  const [previsaoChegada, setPrevisaoChegada] = useState("");
  const [transportadora, setTransportadora] = useState("");
  const [items, setItems] = useState<PurchaseItem[]>([]);
  const [notaFile, setNotaFile] = useState<File | null>(null);
  const [icmsValor, setIcmsValor] = useState("");
  const [icmsAliquota, setIcmsAliquota] = useState("");
  const [custoReal, setCustoReal] = useState("");
  const [informacoesComplementares, setInformacoesComplementares] = useState("");
  const [destinationCompanyId, setDestinationCompanyId] = useState("");
  const notaFileInputRef = useRef<HTMLInputElement>(null);

  // Auto-calculate total ICMS from items
  useEffect(() => {
    const totalIcms = items.reduce((sum, item) => sum + (item.icms_valor || 0), 0);
    if (totalIcms > 0) {
      setIcmsValor(totalIcms.toFixed(2));
    }
  }, [items]);

  const inputCls = cn(
    isInternal ? "bg-muted/50 border-border text-foreground placeholder:text-muted-foreground" :
    isDark ? "bg-white/10 border-white/20 text-white placeholder:text-slate-400" : ""
  );
  const labelCls = cn("text-sm font-semibold", isDark ? "text-slate-200" : "text-foreground");
  const selectItemCls = cn(
    isInternal ? "" : isDark && "text-white focus:bg-blue-600/40 focus:text-white"
  );

  // Serial numbers for display
  const { data: serialNumbers } = useQuery({
    queryKey: ["create-purchase-serials", effectiveCompanyId],
    queryFn: async () => {
      if (!effectiveCompanyId) return [];
      const { data, error } = await supabase
        .from("product_serial_numbers")
        .select("id, product_id, serial_number, status")
        .eq("company_id", effectiveCompanyId)
        .in("status", ["disponivel", "em_kit"]);
      if (error) throw error;
      return data || [];
    },
    enabled: !!effectiveCompanyId,
  });

  const getProductSerials = (productId: string | null) => {
    if (!productId) return [];
    return serialNumbers?.filter(s => s.product_id === productId) || [];
  };

  const addItem = () => {
    setItems(prev => [...prev, { product_id: "", product_name: "", part_number: "", quantity: 1, unit: "un", unit_cost: 0, total: 0, icms_aliquota: 0, icms_valor: 0 }]);
  };

  const removeItem = (index: number) => setItems(items.filter((_, i) => i !== index));

  const updateItem = (index: number, field: keyof PurchaseItem, value: any) => {
    setItems(prev => {
      const updated = [...prev];
      (updated[index] as any)[field] = value;
      
      if (field === "quantity" || field === "unit_cost") {
        updated[index].total = updated[index].quantity * updated[index].unit_cost;
        // Recalculate ICMS value based on new total and current rate
        if (updated[index].icms_aliquota) {
          updated[index].icms_valor = Number((updated[index].total * (updated[index].icms_aliquota / 100)).toFixed(2));
        }
      }
      
      if (field === "icms_aliquota") {
        updated[index].icms_valor = Number((updated[index].total * (value / 100)).toFixed(2));
      }
      
      return updated;
    });
  };

  const selectProduct = async (index: number, productId: string) => {
    const { data: product, error } = await supabase
      .from("products")
      .select("id, name, cost, sku, unit")
      .eq("id", productId)
      .maybeSingle();
    if (error || !product) return;
    setItems(prev => {
      const updated = [...prev];
      updated[index].product_id = productId;
      updated[index].product_name = product.name;
      updated[index].unit = product.unit || "un";
      updated[index].unit_cost = Number(product.cost) || 0;
      updated[index].total = updated[index].quantity * updated[index].unit_cost;
      return updated;
    });
  };

  const itemsTotal = items.reduce((sum, item) => sum + item.total, 0);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const data = evt.target?.result;
        const workbook = XLSX.read(data, { type: "array" });
        const sheet = workbook.Sheets[workbook.SheetNames[0]];
        const rows: any[] = XLSX.utils.sheet_to_json(sheet);
        if (rows.length === 0) { toast.error("Planilha vazia"); return; }
        const importedItems: PurchaseItem[] = [];
        const notFound: string[] = [];
        for (const row of rows) {
          const name = (row["Produto"] || row["produto"] || row["Nome"] || row["nome"] || row["Product"] || row["product"] || "").toString().trim();
          const qty = Number(row["Quantidade"] || row["quantidade"] || row["Qty"] || row["qty"] || 0);
          const cost = Number(row["Custo"] || row["custo"] || row["Custo Unitário"] || row["custo_unitario"] || row["Cost"] || row["cost"] || row["Valor"] || row["valor"] || 0);
          if (!name || qty <= 0) continue;
          const partNum = (row["Part Number"] || row["part_number"] || row["PartNumber"] || row["Código"] || row["codigo"] || "").toString().trim();
          importedItems.push({ product_id: "", product_name: name, part_number: partNum, quantity: qty, unit: (row["Unidade"] || row["unidade"] || row["Unit"] || row["unit"] || "un").toString().trim() || "un", unit_cost: cost, total: qty * cost, unmatched: true });
          notFound.push(name);
        }
        if (importedItems.length > 0) { setItems(prev => [...prev, ...importedItems]); toast.success(`${importedItems.length} item(ns) importado(s)`); }
        if (notFound.length > 0) toast.warning(`${notFound.length} produto(s) importados — vincule ao estoque manualmente`);
        if (importedItems.length === 0) toast.error("Nenhum item válido. Colunas esperadas: Produto, Quantidade, Unidade, Custo");
      } catch { toast.error("Erro ao ler o arquivo."); }
    };
    reader.readAsArrayBuffer(file);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const downloadTemplate = () => {
    const ws = XLSX.utils.aoa_to_sheet([["Produto", "Part Number", "Quantidade", "Unidade", "Custo"], ["Nome do produto cadastrado", "ABC-123", 10, "un", 25.5]]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Itens");
    XLSX.writeFile(wb, "modelo-itens-compra.xlsx");
  };

  const handleSubmit = () => {
    onSubmit({ tipo, supplierName, fornecedorPais, invoiceNumber, blNumber, blDate, packingListNumber, packingListVolumes, packingListPesoBruto, notes, dataPedido, previsaoChegada, transportadora, notaFile, items, icmsValor, icmsAliquota, custoReal, informacoesComplementares, destinationCompanyId });
  };

  return (
    <div className="space-y-5">
      {/* Unidade de Destino - Obrigatória se houver filiais */}
      <div className={cn(
        "p-4 rounded-xl border-2 transition-all duration-300",
        !destinationCompanyId 
          ? "border-amber-500/50 bg-amber-50/50 dark:bg-amber-950/20" 
          : "border-emerald-500/20 bg-emerald-50/10 dark:bg-emerald-950/10"
      )}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Warehouse className={cn("h-5 w-5", !destinationCompanyId ? "text-amber-600 dark:text-amber-400" : "text-emerald-600 dark:text-emerald-400")} />
              <h3 className={labelCls}>Unidade Compradora (Destino)</h3>
            </div>
            <p className="text-[10px] text-muted-foreground uppercase tracking-wider">
              OBRIGATÓRIO: SELECIONE QUEM ESTÁ COMPRANDO
            </p>
          </div>
          
          <Select 
            value={destinationCompanyId} 
            onValueChange={setDestinationCompanyId}
          >
            <SelectTrigger className={cn(
              "h-10 w-full md:w-[300px] transition-all duration-300",
              inputCls,
              !destinationCompanyId && "border-amber-500 ring-amber-500/20 ring-2"
            )}>
              <SelectValue placeholder="Selecione a unidade..." />
            </SelectTrigger>
            <SelectContent className={cn(isInternal ? "bg-popover border-border" : isDark && "bg-[#0d1b2a] border-white/15")}>
              <SelectItem value={effectiveCompanyId || ""} className={selectItemCls}>
                Matriz (Unidade Principal)
              </SelectItem>
              {/* Note: Branches are not passed directly, but we can assume they exist if it's matrix. 
                  However, for simplicity in this form which is used in PDVCompras, 
                  we'll use the branches fetched in the parent or implement similar logic.
                  Actually, the user said 'if has branch', so let's fetch them here or use prop.
              */}
              {(effectiveCompanyId) && (
                <BranchListItems companyId={effectiveCompanyId} selectItemCls={selectItemCls} />
              )}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Tipo de compra */}
      <div className="space-y-1.5">
        <Label className={labelCls}>Tipo de Compra</Label>
        <Select value={tipo} onValueChange={setTipo}>
          <SelectTrigger className={inputCls}><SelectValue /></SelectTrigger>
          <SelectContent className={cn(isInternal ? "bg-popover border-border" : isDark && "bg-[#0d1b2a] border-white/15")}>
            <SelectItem value="nacional" className={selectItemCls}>Nacional</SelectItem>
            <SelectItem value="importacao" className={selectItemCls}>Importação</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Row 1: Fornecedor, Data, NF */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="space-y-1.5">
          <Label className={labelCls}>{t.supplier}</Label>
          <Input value={supplierName} onChange={(e) => setSupplierName(e.target.value)} placeholder="Nome do fornecedor" className={inputCls} />
        </div>
        <div className="space-y-1.5">
          <Label className={labelCls}>Data do Pedido</Label>
          <Input type="date" value={dataPedido} onChange={(e) => setDataPedido(e.target.value)} className={inputCls} />
        </div>
        <div className="space-y-1.5">
          <Label className={labelCls}>{t.invoiceNumber}</Label>
          <Input value={invoiceNumber} onChange={(e) => setInvoiceNumber(e.target.value)} placeholder="Nº da nota/invoice" className={inputCls} />
        </div>
      </div>

      {/* Row 2: Transportadora */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <Label className={labelCls}>Transportadora</Label>
          <Input value={transportadora} onChange={(e) => setTransportadora(e.target.value)} placeholder="Nome da transportadora" className={inputCls} />
        </div>
        {tipo === "importacao" && (
          <div className="space-y-1.5">
            <Label className={labelCls}>País do Fornecedor</Label>
            <Input value={fornecedorPais} onChange={(e) => setFornecedorPais(e.target.value)} placeholder="Ex: China, EUA" className={inputCls} />
          </div>
        )}
      </div>

      {/* Import-specific fields */}
      {tipo === "importacao" && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className={labelCls}>Previsão de Chegada</Label>
              <Input type="date" value={previsaoChegada} onChange={(e) => setPrevisaoChegada(e.target.value)} className={inputCls} />
            </div>
            <div className="space-y-1.5">
              <Label className={labelCls}>Nº BL</Label>
              <Input value={blNumber} onChange={(e) => setBlNumber(e.target.value)} placeholder="Bill of Lading" className={inputCls} />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <Label className={labelCls}>Data BL</Label>
              <Input type="date" value={blDate} onChange={(e) => setBlDate(e.target.value)} className={inputCls} />
            </div>
            <div className="space-y-1.5">
              <Label className={labelCls}>Nº Packing List</Label>
              <Input value={packingListNumber} onChange={(e) => setPackingListNumber(e.target.value)} placeholder="Número do documento" className={inputCls} />
            </div>
            <div className="space-y-1.5">
              <Label className={labelCls}>Volumes</Label>
              <Input value={packingListVolumes} onChange={(e) => setPackingListVolumes(e.target.value)} placeholder="Ex: 3 pallets" className={inputCls} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label className={labelCls}>Peso Bruto (kg)</Label>
            <Input value={packingListPesoBruto} onChange={(e) => setPackingListPesoBruto(e.target.value)} placeholder="Ex: 1500" className={inputCls} />
          </div>
        </>
      )}

      {/* Products / Items Section - same as edit dialog */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <Label className={cn("text-base font-bold flex items-center gap-2", isDark ? "text-white" : "text-foreground")}>
            <Package className="h-4 w-4" /> Produtos da Compra
          </Label>
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" onClick={addItem}
              className={cn(isDark && !isInternal && "border-white/20 text-slate-200 hover:bg-white/10")}>
              <Plus className="h-3.5 w-3.5 mr-1" /> Adicionar Item
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}
              className={cn(isDark && !isInternal && "border-white/20 text-slate-200 hover:bg-white/10")}>
              <Upload className="h-3.5 w-3.5 mr-1" /> Importar
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={downloadTemplate} className="text-xs">
              <Download className="h-3 w-3 mr-1" /> Modelo
            </Button>
          </div>
        </div>
        <input ref={fileInputRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={handleImportFile} />

        {items.length > 0 ? (
          <div className={cn("rounded-lg border overflow-hidden", isDark ? "border-white/15" : "border-border")}>
            <Table className="table-fixed min-w-[1100px]">
              <TableHeader>
                <TableRow className={cn(isDark && "border-white/10 hover:bg-transparent")}>
                  <TableHead className={cn("w-[30%]", isDark ? "text-slate-300" : "")}>Produto (SKU)</TableHead>
                  <TableHead className={cn("w-[80px]", isDark ? "text-slate-300" : "")}>Qtd</TableHead>
                  <TableHead className={cn("w-[100px]", isDark ? "text-slate-300" : "")}>Unidade</TableHead>
                  <TableHead className={cn("w-[110px]", isDark ? "text-slate-300" : "")}>Custo Unit.</TableHead>
                  <TableHead className={cn("w-[100px]", isDark ? "text-slate-300" : "")}>Total</TableHead>
                  <TableHead className={cn("w-[90px]", isDark ? "text-slate-300" : "")}>ICMS (%)</TableHead>
                  <TableHead className={cn("w-[100px]", isDark ? "text-slate-300" : "")}>ICMS (R$)</TableHead>
                  <TableHead className={cn("w-[56px]", isDark ? "text-slate-300" : "")}></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item, idx) => {
                  const serials = getProductSerials(item.product_id || null);
                  return (
                    <TableRow key={idx} className={cn(isDark && "border-white/10 hover:bg-white/5")}>
                      <TableCell className="p-2 min-w-0">
                        <ProductSearchComboboxCreate
                          companyId={effectiveCompanyId}
                          selectedProductId={item.product_id || null}
                          selectedProductName={item.product_name}
                          isDark={isDark}
                          isInternal={isInternal}
                          onSelect={(product) => {
                            if (product?.id) {
                              selectProduct(idx, product.id);
                            } else {
                              updateItem(idx, "product_id", "");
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
                        <Input
                          type="number" min={1} value={item.quantity}
                          onChange={(e) => updateItem(idx, "quantity", Number(e.target.value) || 0)}
                          className={cn("h-9 w-full min-w-[72px] text-xs", inputCls)}
                        />
                      </TableCell>
                      <TableCell className="p-2">
                        <Select value={item.unit} onValueChange={(value) => updateItem(idx, "unit", value)}>
                          <SelectTrigger className={cn("h-9 w-full min-w-[104px] text-xs", inputCls)}><SelectValue /></SelectTrigger>
                          <SelectContent className={cn(isInternal ? "bg-popover border-border" : isDark && "bg-[#0d1b2a] border-white/15")}>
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
                        <Input
                          type="number" step="0.01" value={item.unit_cost}
                          onChange={(e) => updateItem(idx, "unit_cost", Number(e.target.value) || 0)}
                          className={cn("h-9 w-full min-w-[114px] text-xs", inputCls)}
                        />
                      </TableCell>
                      <TableCell className={cn("p-2 text-sm font-medium", isDark ? "text-emerald-300" : "text-emerald-700")}>
                        R$ {item.total.toFixed(2)}
                      </TableCell>
                      <TableCell className="p-2">
                        <Input
                          type="number" step="0.01" value={item.icms_aliquota}
                          onChange={(e) => updateItem(idx, "icms_aliquota", Number(e.target.value) || 0)}
                          className={cn("h-9 w-full min-w-[70px] text-xs", inputCls)}
                        />
                      </TableCell>
                      <TableCell className="p-2">
                        <Input
                          type="number" step="0.01" value={item.icms_valor}
                          onChange={(e) => updateItem(idx, "icms_valor", Number(e.target.value) || 0)}
                          className={cn("h-9 w-full min-w-[80px] text-xs", inputCls)}
                        />
                      </TableCell>
                      <TableCell className="p-2">
                        <Button variant="ghost" size="icon" onClick={() => removeItem(idx)}
                          className={cn("h-8 w-8", isDark ? "text-red-400 hover:bg-red-500/20" : "text-red-600 hover:bg-red-50")}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
    <div className={cn("flex justify-end gap-6 px-4 py-2 border-t text-sm font-bold", isDark ? "border-white/10" : "border-border")}>
      <div className={isDark ? "text-blue-300" : "text-blue-700"}>
        ICMS Total: R$ {items.reduce((sum, item) => sum + (item.icms_valor || 0), 0).toFixed(2)}
      </div>
      <div className={isDark ? "text-emerald-300" : "text-emerald-700"}>
        Total: R$ {itemsTotal.toFixed(2)}
      </div>
    </div>
          </div>
        ) : (
          <div className={cn("text-center py-6 rounded-lg border border-dashed", isDark ? "border-white/15 text-slate-400" : "border-border text-muted-foreground")}>
            Nenhum item adicionado. Clique em "Adicionar Item" acima.
          </div>
        )}
      </div>

      {/* Custo Real + ICMS */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="space-y-1.5">
          <Label className={labelCls}>Custo Real (R$)</Label>
          <Input type="number" step="0.01" value={custoReal} onChange={(e) => setCustoReal(e.target.value)} placeholder="Valor com descontos" className={inputCls} />
          <p className={cn("text-[10px]", isDark ? "text-slate-400" : "text-muted-foreground")}>Valor efetivo pago (com descontos aplicados)</p>
        </div>
        <div className="space-y-1.5">
          <Label className={labelCls}>ICMS Alíquota (%)</Label>
          <Input type="number" step="0.01" value={icmsAliquota} onChange={(e) => setIcmsAliquota(e.target.value)} placeholder="Ex: 18" className={inputCls} />
        </div>
        <div className="space-y-1.5">
          <Label className={labelCls}>ICMS Valor (R$)</Label>
          <Input type="number" step="0.01" value={icmsValor} onChange={(e) => setIcmsValor(e.target.value)} placeholder="0,00" className={inputCls} />
        </div>
      </div>

      {/* Nota Fiscal */}
      <div className="space-y-1.5">
        <Label className={labelCls}>Nota Fiscal (Anexar)</Label>
        <input
          ref={notaFileInputRef}
          type="file"
          accept=".pdf,.png,.jpg,.jpeg,.xml"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0] || null;
            setNotaFile(file);
            if (notaFileInputRef.current) notaFileInputRef.current.value = "";
          }}
        />
        {notaFile ? (
          <div className={cn(
            "flex items-center gap-2 p-2.5 rounded-lg border",
            isDark ? "border-emerald-500/30 bg-emerald-500/10" : "border-emerald-300 bg-emerald-50"
          )}>
            <FileText className={cn("h-4 w-4 shrink-0", isDark ? "text-emerald-400" : "text-emerald-600")} />
            <span className={cn("text-xs font-medium truncate flex-1", isDark ? "text-emerald-300" : "text-emerald-700")}>
              {notaFile.name}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className={cn("h-6 w-6 shrink-0", isDark ? "text-red-400 hover:bg-red-500/20" : "text-red-500 hover:bg-red-50")}
              onClick={() => setNotaFile(null)}
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          </div>
        ) : (
          <Button
            type="button"
            variant="outline"
            className={cn("w-full justify-start gap-2 text-xs", inputCls)}
            onClick={() => notaFileInputRef.current?.click()}
          >
            <Upload className="h-3.5 w-3.5" />
            Selecionar arquivo da Nota Fiscal (PDF, imagem ou XML)
          </Button>
        )}
      </div>

      {/* Notes */}
      <div className="space-y-1.5">
        <Label className={labelCls}>{t.notes}</Label>
        <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Observações do pedido" className={inputCls} />
      </div>

      {/* Informações Complementares */}
      <div className="space-y-1.5">
        <Label className={labelCls}>Informações Complementares da Nota</Label>
        <Textarea value={informacoesComplementares} onChange={(e) => setInformacoesComplementares(e.target.value)} placeholder="CFOP, natureza da operação, condições de pagamento, etc." className={inputCls} rows={3} />
      </div>

      <Button className={cn("w-full", theme.accentBg, "text-white hover:opacity-90")} onClick={handleSubmit} disabled={isPending || items.length === 0 || !destinationCompanyId}>
        {isPending ? t.saving : t.finalizePurchase}
      </Button>
    </div>
  );
};

export default PurchaseOrderForm;
