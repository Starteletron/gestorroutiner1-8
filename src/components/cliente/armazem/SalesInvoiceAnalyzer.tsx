import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState, useRef, useEffect, useMemo } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Upload, FileText, Plus, X, Loader2, Save, Link2, PackagePlus, Search, Check, ChevronsUpDown, FileSpreadsheet, Maximize2, Minimize2, Trash2, Warehouse } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useClient } from "@/contexts/ClientContext";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import { cn } from "@/lib/utils";
import { 
  NFeData, 
  parseNFe, 
  ProductOption, 
  LinkState, 
  CompanyOption, 
  WarehouseOption,
  formatChave,
  nfeDupKey,
  formatCNPJ,
  formatCurrency
} from "../NFeAnalyzerDialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { buildProductIndex, matchItems, fetchAllProducts } from "@/lib/product-matching";

const MATCH_LABEL: Record<string, string> = {
  codigo_fiscal: "Vinculado pelo código fiscal do produto (cProd da NF-e)",
  sku: "Vinculado pelo SKU do produto",
  barcode: "Vinculado pelo código de barras (EAN)",
  nome: "Vinculado pelo nome do produto (nome fiscal ou interno)",
  nome_palavras: "Vinculado pelas palavras da descrição (mesma combinação de palavras)",

  manual: "Vinculado manualmente pelo usuário",
};

interface SalesInvoiceAnalyzerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  companyId?: string;
  onLaunchSuccess?: (data: { 
    expeditionId: string; 
    numeroNota: string; 
    valorNota: number; 
    observacao: string;
    items: any[];
    dataEmissao?: string;
    destinatario?: any;
    emitente?: any;
    totais?: any;
    transporte?: any;
    naturezaOperacao?: string;
    serie?: string;
    infoAdicional?: string;
    chave?: string;
    notaFiscalUrl?: string;
    protocolo?: string;
    targetCompanyId?: string;
  }) => void;
}

// Reusing some helper components from NFeAnalyzerDialog if they were exported, 
// but since they weren't, I'll redefine or adapt them here.

function ProductPicker({
  products,
  value,
  onChange,
}: {
  products: ProductOption[];
  value?: string;
  onChange: (p: ProductOption | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const { theme, isDark } = useClientThemeClasses();
  const selected = products.find((p) => p.id === value);
  return (
    <div className="flex items-start gap-1 w-full">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            role="combobox"
            className={cn(
              "min-h-8 h-auto w-full items-start justify-between text-xs font-normal py-1.5",
              theme.border,
              isDark && "bg-transparent hover:bg-white/10",
              selected ? theme.textPrimary : theme.textMuted
            )}
          >
            <span className="min-w-0 flex-1 text-left whitespace-normal break-words leading-snug">
              {selected ? selected.name : "Selecionar produto…"}
            </span>
            <ChevronsUpDown className="h-3 w-3 opacity-50 shrink-0 ml-1 mt-0.5" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className={cn("w-[360px] p-0", theme.cardBg, theme.border, theme.textPrimary)} align="start">
          <Command filter={(v, s) => (v.includes(s.toLowerCase()) ? 1 : 0)}>
            <CommandInput placeholder="Buscar por nome, código fiscal, SKU, EAN ou empresa…" className="h-9" />
            <CommandList>
              <CommandEmpty>Nenhum produto encontrado.</CommandEmpty>
              <CommandGroup>
                {products.map((p) => {
                  const hay = `${p.name} ${p.nome_fiscal ?? ""} ${p.codigo_fiscal ?? ""} ${p.sku ?? ""} ${p.barcode ?? ""} ${p.ncm ?? ""} ${p.company_name ?? ""}`.toLowerCase();
                  return (
                    <CommandItem
                      key={p.id}
                      value={`${hay} ${p.id}`}
                      onSelect={() => { onChange(p); setOpen(false); }}
                      className="items-start"
                    >
                      <Check className={cn("mr-2 h-3 w-3 mt-1 shrink-0", value === p.id ? "opacity-100" : "opacity-0")} />
                      <div className="flex flex-col text-xs min-w-0 flex-1">
                        <span className="font-medium whitespace-normal break-words">{p.name}</span>
                        <span className="text-muted-foreground whitespace-normal break-words">
                          {p.codigo_fiscal ? `Cód. fiscal ${p.codigo_fiscal}` : ""}{p.sku ? `${p.codigo_fiscal ? " · " : ""}SKU ${p.sku}` : ""}{p.barcode ? ` · EAN ${p.barcode}` : ""}{p.company_name ? ` · ${p.company_name}` : ""}
                        </span>
                      </div>
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      {selected && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7 shrink-0 text-muted-foreground hover:text-destructive"
          onClick={() => onChange(null)}
        >
          <X className="h-3.5 w-3.5" />
        </Button>
      )}
    </div>
  );
}

const subTabCls =
  "rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent text-xs h-9";
const subTabDark =
  "text-white/55 hover:text-white data-[state=active]:text-white data-[state=active]:border-white";

function InfoCard({ 
  title, 
  lines, 
  accent, 
  isCollapsible = true 
}: { 
  title: string; 
  lines: [string, string][]; 
  accent?: string;
  isCollapsible?: boolean;
}) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const { theme } = useClientThemeClasses();

  return (
    <div className={cn(
      "p-4 rounded-xl border relative overflow-hidden transition-all duration-200",
      theme.cardBgAlt, theme.border,
      accent && "border-l-4",
      isCollapsed ? "h-[54px]" : "space-y-3"
    )}>
      {accent && <div className={cn("absolute left-0 top-0 bottom-0 w-1", accent)} />}
      <div className="flex items-center justify-between">
        <p className="text-[10px] uppercase font-bold tracking-widest text-muted-foreground/80">{title}</p>
        {isCollapsible && (
          <Button 
            variant="ghost" 
            size="icon" 
            className="h-5 w-5 rounded-full" 
            onClick={() => setIsCollapsed(!isCollapsed)}
          >
            <ChevronsUpDown className="h-3 w-3" />
          </Button>
        )}
      </div>
      {!isCollapsed && (
        <div className="space-y-2">
          {lines.map(([label, value], i) => (
            <div key={i} className="flex items-start justify-between gap-4 text-xs">
              {label ? <span className="text-muted-foreground shrink-0">{label}:</span> : null}
              <span className={cn("font-medium text-right break-words leading-tight", !label && "text-sm font-semibold text-left w-full")}>
                {value || "-"}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function SalesInvoiceAnalyzer({ open, onOpenChange, companyId, onLaunchSuccess }: SalesInvoiceAnalyzerProps) {
  const { user } = useAuth();
  const { selectedCompany } = useClient();
  const { theme, isDark } = useClientThemeClasses();
  const queryClient = useQueryClient();
  const [notas, setNotas] = useState<NFeData[]>([]);
  const [activeId, setActiveId] = useState<string>("");
  const [savingId, setSavingId] = useState<string>("");
  const [baixaEstoque, setBaixaEstoque] = useState(false); // Mantido false por padrão
  const [productLinks, setProductLinks] = useState<Record<string, Record<number, LinkState>>>({});
  const [search, setSearch] = usePersistentFilter("SalesInvoiceAnalyzer:search", "");
  const inputRef = useRef<HTMLInputElement>(null);
  const [isMaximized, setIsMaximized] = useState(false);
  const [selectedItems, setSelectedItems] = useState<Record<string, Set<number>>>({});
  const [targetCompanyId, setTargetCompanyId] = useState<string>("");
  const [manualSelection, setManualSelection] = useState(false);
  // Nota fiscal (PDF/DANFE) obrigatória por padrão — igual ao fluxo de Compras
  const [notaNaoObrigatoria, setNotaNaoObrigatoria] = useState(false);
  const [pendingSaveNota, setPendingSaveNota] = useState<NFeData | null>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);

  // Fetch branches if is matrix
  const { data: branches = [] } = useQuery({
    queryKey: ["company-branches-analyzer", companyId],
    queryFn: async () => {
      if (!companyId) return [];
      const { data, error } = await (supabase as any).rpc("get_company_branches", { p_company_id: companyId });
      if (error) return [];
      return data || [];
    },
    enabled: !!companyId && open,
  });

  // Reset target company when opening
  useEffect(() => {
    if (open) {
      if (branches.length === 0 && companyId) {
        setTargetCompanyId(companyId);
      } else {
        // Se tem filiais ou abriu agora, limpa para forçar a escolha manual
        setTargetCompanyId("");
        setManualSelection(false);
      }
    }
  }, [open, branches.length, companyId]);

  // Fetch products for linking based on target company
  const { data: products = [] } = useQuery({
    queryKey: ["sales-analyzer-products", targetCompanyId],
    queryFn: async () => {
      if (!targetCompanyId) return [];
      const rows = await fetchAllProducts(supabase, [targetCompanyId]);
      return rows as unknown as ProductOption[];
    },
    enabled: !!targetCompanyId && open,
  });

  const activeNota = notas.find((n) => n.id === activeId);

  const handleFiles = async (files: FileList | File[]) => {
    const arr = Array.from(files);
    const novas: NFeData[] = [];
    for (const file of arr) {
      if (file.name.toLowerCase().endsWith(".xml")) {
        try {
          const content = await file.text();
          const parsed = parseNFe(content, file.name);
          
          // Tenta identificar a empresa pelo CNPJ do emitente
          if (!targetCompanyId && parsed.emitente.cnpj) {
            const cleanCnpj = parsed.emitente.cnpj.replace(/\D/g, "");
            const found = branches.find((b: any) => (b.cnpj || "").replace(/\D/g, "") === cleanCnpj);
            if (found) {
              setTargetCompanyId(found.id);
            } else if ((selectedCompany?.cnpj || "").replace(/\D/g, "") === cleanCnpj) {
              setTargetCompanyId(companyId!);
            }
          }
          
          const key = nfeDupKey(parsed);
          if ([...notas, ...novas].some((n) => nfeDupKey(n) === key)) {
            toast.warning(`${file.name}: nota duplicada (Nº ${parsed.numero}) — já está carregada no analisador`);
            continue;
          }
          novas.push(parsed);
        } catch (e: any) {
          toast.error(`${file.name}: ${e.message}`);
        }
      }
    }
    if (novas.length > 0) {
      setNotas((prev) => [...prev, ...novas]);
      setActiveId(novas[0].id);
      toast.success(`${novas.length} nota(s) importada(s)`);
    }
    if (inputRef.current) inputRef.current.value = "";
  };

  const handleRemove = (id: string) => {
    setNotas((prev) => {
      const next = prev.filter((n) => n.id !== id);
      if (activeId === id) setActiveId(next[0]?.id || "");
      return next;
    });
  };

  // Auto-match: 1) código fiscal, 2) SKU, 3) EAN, 4) descrição — sempre EXATO,
  // ignorando chaves vazias/placeholder, descartando chaves ambíguas e sem
  // repetir o mesmo produto em itens diferentes da mesma nota.
  const productIndex = useMemo(() => buildProductIndex(products as any[]), [products]);

  useEffect(() => {
    if (!open || products.length === 0 || notas.length === 0) return;

    setProductLinks((prev) => {
      const next = { ...prev };
      let changed = false;
      for (const nota of notas) {
        if (next[nota.id]) continue;
        changed = true;
        const results = matchItems(nota.itens as any[], productIndex);
        const links: Record<number, LinkState> = {};
        results.forEach((res, i) => {
          links[i] = res.product
            ? {
                status: "linked",
                productId: res.product.id,
                productName: res.product.name,
                matchBy: res.matchBy as LinkState["matchBy"],
              }
            : { status: "new" };
        });
        next[nota.id] = links;
      }
      return changed ? next : prev;
    });
  }, [notas, products, productIndex, open]);


  const handleLaunchSale = async (nota: NFeData, pdfFile?: File | null) => {
    if (!targetCompanyId) {
      toast.error("Selecione a unidade (Estoque) antes de lançar a venda.");
      return;
    }
    if (!notaNaoObrigatoria && !pdfFile) {
      toast.error("Anexe o PDF/DANFE da nota fiscal ou marque 'Nota fiscal não obrigatória'.");
      return;
    }
    setSavingId(nota.id);
    try {
      // 1. Create expedition
      const { data: exp, error: expErr } = await supabase
        .from("warehouse_expeditions")
        .insert({
          company_id: companyId || targetCompanyId,
          source_branch_id: targetCompanyId !== companyId ? targetCompanyId : null,
          source_scope: targetCompanyId !== companyId ? "filial" : "matriz",
          numero_nota: nota.numero,
          cliente_nome: nota.destinatario.nome,
          data_venda: nota.dataEmissao,
          valor_nota: nota.totais.valorNF,
          status: "concluido", // Registered as finished
          baixa_estoque: false, // Force false during import as per user request
          xml_venda: nota.xmlContent,
          observacao: `Importado via Analisador de Venda (${nota.fileName})`,
          nfe_details: {
            destinatario: nota.destinatario,
            emitente: nota.emitente,
            totais: nota.totais,
            transporte: (nota as any).transporte || null,
            naturezaOperacao: (nota as any).naturezaOperacao || "",
            serie: (nota as any).serie || "",
            infoAdicional: (nota as any).infoAdicional || "",
            protocolo: (nota as any).protocolo || "",
            chave: nota.chave,
            dataEmissao: nota.dataEmissao
          }
        })
        .select()
        .single();
      
      if (expErr) throw expErr;

      // 1.1 Anexa o PDF/DANFE da nota fiscal (obrigatório, salvo se marcado como não obrigatório)
      if (pdfFile) {
        const pdfPath = `${targetCompanyId}/expedicoes/${exp.id}/nota.pdf`;
        const { error: upErr } = await supabase.storage
          .from("company-documents")
          .upload(pdfPath, pdfFile, { upsert: true, contentType: pdfFile.type || "application/pdf" });
        if (upErr) throw upErr;
        const { data: signed } = await supabase.storage
          .from("company-documents")
          .createSignedUrl(pdfPath, 60 * 60 * 24 * 365);
        await supabase
          .from("warehouse_expeditions")
          .update({ nota_fiscal_url: signed?.signedUrl ?? "" } as any)
          .eq("id", exp.id);
      }



      const links = productLinks[nota.id] || {};
      const linkedItems = [];
      const unlinkedItems = [];

      nota.itens.forEach((it, i) => {
        const link = links[i];
        if (link?.status === "linked" && link.productId) {
          linkedItems.push({
            expedition_id: exp.id,
            product_id: link.productId,
            product_name: it.descricao,
            quantity: it.quantidade,
            valor_unitario: it.valorUnitario,
            sku: it.codigo,
            ncm: it.ncm,
            cfop: it.cfop
          });
        } else {
          unlinkedItems.push({
            expedition_id: exp.id,
            product_code: it.codigo,
            product_description: it.descricao,
            quantity: it.quantidade,
            unit_price: it.valorUnitario,
            total_price: it.valorTotal,
            ncm: it.ncm,
            cfop: it.cfop
          });
        }
      });

      // 2. Save linked items
      if (linkedItems.length > 0) {
        const { error: itErr } = await supabase
          .from("warehouse_expedition_items")
          .insert(linkedItems as any);
        if (itErr) throw itErr;
      }

      // 3. Save unlinked items
      if (unlinkedItems.length > 0) {
        const { error: unErr } = await supabase
          .from("warehouse_expedition_unlinked_items")
          .insert(unlinkedItems);
        if (unErr) throw unErr;
      }
      
      // 4. Update stock if requested (only if trigger doesn't handle it or for extra safety)
      // Note: The database trigger 'warehouse_movement_stock_trigger' now handles this 
      // based on the 'baixa_estoque' column value saved in step 1.
      console.log("Stock movement will NOT be handled during import anymore.");

      toast.success(`Venda da nota ${nota.numero} lançada com sucesso!`);
      
      if (onLaunchSuccess) {
        onLaunchSuccess({
          expeditionId: exp.id,
          numeroNota: nota.numero,
          valorNota: nota.totais.valorNF,
          observacao: `Importado via Analisador de Venda (${nota.fileName})`,
          items: linkedItems.map(li => ({
            product_id: li.product_id,
            product_name: li.product_name,
            quantity: li.quantity,
            unit_price: li.valor_unitario,
            sku: li.sku
          })),
          dataEmissao: nota.dataEmissao,
          notaFiscalUrl: nota.xmlContent,
          destinatario: nota.destinatario,
          emitente: nota.emitente,
          totais: {
            ...nota.totais,
            valorProdutos: nota.totais.valorProdutos || nota.totais.valorNF,
            valorICMS: nota.totais.valorICMS,
            valorIPI: nota.totais.valorIPI,
            valorST: nota.totais.valorST
          },
          transporte: (nota as any).transporte || null,
          naturezaOperacao: (nota as any).naturezaOperacao || "",
          serie: (nota as any).serie || "",
          infoAdicional: (nota as any).infoAdicional || "",
          chave: nota.chave,
          protocolo: (nota as any).protocolo || "",
          targetCompanyId: targetCompanyId
        });
      }



      handleRemove(nota.id);
      queryClient.invalidateQueries({ queryKey: ["warehouse-expeditions"] });
      queryClient.invalidateQueries({ queryKey: ["warehouse-expedition-items"] });
      queryClient.invalidateQueries({ queryKey: ["warehouse-expedition-unlinked-items"] });
    } catch (e: any) {
      console.error(e);
      toast.error(`Erro ao lançar venda: ${e.message}`);
    } finally {
      setSavingId("");
    }
  };

  const handleBulkUnlink = (notaId: string) => {
    const selected = selectedItems[notaId];
    if (!selected || selected.size === 0) {
      toast.error("Nenhum item selecionado para desvincular");
      return;
    }

    setProductLinks(prev => {
      const next = { ...prev };
      if (next[notaId]) {
        const newLinks = { ...next[notaId] };
        selected.forEach(index => {
          newLinks[index] = { status: "new" };
        });
        next[notaId] = newLinks;
      }
      return next;
    });

    setSelectedItems(prev => ({
      ...prev,
      [notaId]: new Set()
    }));

    toast.success(`${selected.size} item(ns) desvinculado(s) com sucesso`);
  };

  const handleToggleSelectAll = (notaId: string, items: any[]) => {
    setSelectedItems(prev => {
      const current = prev[notaId] || new Set();
      const next = new Set<number>();
      
      if (current.size < items.length) {
        // Select all
        items.forEach((_, i) => next.add(i));
      }
      // Otherwise empty set (already handled by default empty set)

      return { ...prev, [notaId]: next };
    });
  };

  const handleToggleSelectItem = (notaId: string, index: number) => {
    setSelectedItems(prev => {
      const next = new Set(prev[notaId] || []);
      if (next.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
      }
      return { ...prev, [notaId]: next };
    });
  };

  const handleClose = (o: boolean) => {
    if (!o) {
      setNotas([]);
      setActiveId("");
      setProductLinks({});
      setIsMaximized(false);
      setSelectedItems({});
    }
    onOpenChange(o);
  };

  return (
    <TooltipProvider delayDuration={150}>
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className={cn(
        "max-w-6xl w-[95vw] h-[98vh] flex flex-col p-0 transition-all duration-300",
        theme.cardBg, theme.border, theme.textPrimary,
        isMaximized && "max-w-none w-screen h-[100vh] rounded-none border-none"
      )}>
        <DialogHeader className="px-6 pt-3 pb-2 space-y-0">
          <DialogTitle className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex flex-col gap-1">
              <span className={cn("flex items-center gap-2 text-base", theme.textPrimary)}>
                <FileText className="h-4 w-4" />
                Analisador de Nota Fiscal de Venda
              </span>
              <div id="ts-visual-edit-probe-c9476dcfdf5e4d86" className="hidden">
                Essa informação tem que vir atuomática quando importar a nota fiscal, agora está sendo bloqueada mas sem informação, impedido a expedição da nota
              </div>
              <div id="ts-visual-edit-probe-0d9a031de36f4348" className="hidden">
                Essa informação tem que vir atuomática quando importar a nota fiscal, agora está sendo bloqueada mas sem informação, impedido a expedição da nota
              </div>
              <div id="ts-visual-edit-probe-dc56021401914579" className="flex items-center gap-2 mt-1">
                <Warehouse className={cn("h-4 w-4", theme.textSecondary)} />
                <Select 
                  value={targetCompanyId} 
                  onValueChange={(v) => {
                    setTargetCompanyId(v);
                    setManualSelection(true);
                  }}
                >
                  <SelectTrigger className={cn("h-8 w-[250px] text-xs", theme.selectClass, !targetCompanyId && "border-destructive")}>
                    <SelectValue placeholder="Selecione a unidade responsável" />
                  </SelectTrigger>
                  <SelectContent className={cn(theme.cardBg, theme.border, theme.textPrimary)}>
                    <SelectItem value={companyId || ""}>{branches.length > 0 ? "Matriz (Estoque Principal)" : "Matriz"}</SelectItem>
                    {branches.map((b: any) => (
                      <SelectItem key={b.id} value={b.id}>
                        Filial: {b.nome_fantasia || b.razao_social}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Badge variant="outline" className={cn("text-[10px] font-normal py-0", theme.border, theme.textSecondary)}>
                  Produtos carregados: {products.length}
                </Badge>
              </div>
            </div>
            {notas.length > 0 && (
              <div className="flex items-center gap-2">
                <Button 
                  size="sm" 
                  variant="ghost" 
                  className={cn(theme.textSecondary, "hover:bg-white/10 hover:text-white dark:hover:text-white")}
                  onClick={() => setIsMaximized(!isMaximized)}
                  title={isMaximized ? "Minimizar" : "Maximizar"}
                >
                  {isMaximized ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className={cn(theme.border, theme.textPrimary, isDark && "bg-transparent hover:bg-white/10")}
                  onClick={() => inputRef.current?.click()}
                >
                  <Plus className="h-4 w-4 mr-1" /> Adicionar NFe
                </Button>
                {activeNota && (
                  <>
                    <Button 
                      size="sm" 
                      variant="outline" 
                      className={cn(
                        isDark
                          ? "bg-transparent text-emerald-400 border-emerald-500/40 hover:bg-emerald-500/15 hover:text-emerald-300"
                          : "text-emerald-600 border-emerald-600 hover:bg-emerald-50"
                      )}
                      onClick={() => {
                        // TODO: Implement Excel export for sales analyzer
                        toast.info("Exportação para Excel em desenvolvimento");
                      }}
                    >
                      <FileSpreadsheet className="h-4 w-4 mr-1" /> Exportar para Excel
                    </Button>
                    <label className={cn("flex items-center gap-2 text-xs font-normal cursor-pointer px-2", theme.textSecondary)}>
                      <Checkbox
                        checked={notaNaoObrigatoria}
                        onCheckedChange={(v) => setNotaNaoObrigatoria(!!v)}
                      />
                      Nota fiscal (PDF) não obrigatória
                    </label>
                    <Button
                      size="sm"
                      className={cn(isDark && "bg-white text-black hover:bg-white/90")}
                      onClick={() => {
                        if (notaNaoObrigatoria) {
                          handleLaunchSale(activeNota, null);
                        } else {
                          setPendingSaveNota(activeNota);
                          pdfInputRef.current?.click();
                        }
                      }}
                      disabled={savingId === activeNota.id}
                    >
                      {savingId === activeNota.id ? (
                        <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                      ) : (
                        <Save className="h-4 w-4 mr-1" />
                      )}
                      Lançar Venda
                    </Button>

                  </>
                )}
              </div>
            )}
          </DialogTitle>
          <DialogDescription className="sr-only">
            Importe XMLs de venda, vincule os itens da nota aos produtos do estoque e lance a venda.
          </DialogDescription>
        </DialogHeader>

        <input ref={inputRef} type="file" accept=".xml" multiple className="hidden" onChange={(e) => e.target.files && handleFiles(e.target.files)} />
        <input
          ref={pdfInputRef}
          type="file"
          accept="application/pdf,.pdf"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (pdfInputRef.current) pdfInputRef.current.value = "";
            const nota = pendingSaveNota;
            setPendingSaveNota(null);
            if (!file || !nota) return;
            handleLaunchSale(nota, file);
          }}
        />

        <div className="flex-1 min-h-0 px-6 pb-4 pt-0 flex flex-col">
          {notas.length === 0 ? (
            <div className="flex-1 flex items-center justify-center">
              <div
                className={cn(
                  "w-full border-2 border-dashed rounded-lg p-12 text-center hover:border-primary/50 transition-colors cursor-pointer",
                  theme.border
                )}
                onClick={() => {
                  if (!targetCompanyId && branches.length > 0) {
                    toast.error("Selecione a unidade responsável antes de importar o XML.");
                    return;
                  }
                  inputRef.current?.click();
                }}
              >
                <Upload className={cn("h-12 w-12 mx-auto mb-4", theme.textMuted)} />
                <p className={cn("text-base font-medium mb-2", theme.textPrimary)}>
                  {(!targetCompanyId && branches.length > 0) ? "Selecione a unidade acima para começar" : "Arraste XMLs de venda aqui ou clique para selecionar"}
                </p>
                <Button type="button" variant="outline" className={cn(theme.border, theme.textPrimary, isDark && "bg-transparent hover:bg-white/10")}>
                  Importar XML
                </Button>
              </div>
            </div>
          ) : (
            <Tabs value={activeId} onValueChange={setActiveId} className="flex-1 flex flex-col min-h-0">
              <ScrollArea className="w-full shrink-0">
                <TabsList className={cn("h-auto p-1 flex-wrap justify-start", isDark && "bg-white/5")}>
                  {notas.map((n) => (
                    <TabsTrigger
                      key={n.id}
                      value={n.id}
                      className={cn("gap-2", isDark && "text-white/60 data-[state=active]:bg-white/15 data-[state=active]:text-white")}
                    >
                      <span>NFe {n.numero}</span>
                      <X className="h-3 w-3 cursor-pointer" onClick={(e) => { e.stopPropagation(); handleRemove(n.id); }} />
                    </TabsTrigger>
                  ))}
                </TabsList>
              </ScrollArea>

              {activeNota && (
                <TabsContent value={activeNota.id} className="mt-2 flex-1 min-h-0 flex flex-col space-y-2 data-[state=inactive]:hidden">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className={cn("text-[10px]", isDark ? "text-sky-300 border-sky-400/40" : "text-blue-600 border-blue-600")}>NFe nº {activeNota.numero}</Badge>
                    <Badge variant="outline" className={cn("text-[10px]", theme.border, theme.textSecondary)}>Série {activeNota.serie}</Badge>
                    <Badge variant="outline" className={cn("text-[10px]", theme.border, theme.textSecondary)}>{activeNota.naturezaOperacao}</Badge>
                    <span className={cn("text-[10px] ml-auto", theme.textMuted)}>
                      Emissão: {activeNota.dataEmissao ? new Date(activeNota.dataEmissao).toLocaleString("pt-BR") : "-"}
                      {" · "}
                      <span className="font-mono">Chave: {formatChave(activeNota.chave)}</span>
                    </span>
                  </div>


                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <InfoCard 
                      title="Emitente"
                      accent="bg-blue-600 dark:bg-blue-400"
                      lines={[
                        ["", activeNota.emitente.nome],
                        ["Fantasia", activeNota.emitente.fantasia],
                        ["CNPJ", formatCNPJ(activeNota.emitente.cnpj)],
                        ["IE", activeNota.emitente.ie],
                        ["Endereço", activeNota.emitente.endereco],
                        ["Município", `${activeNota.emitente.municipio}/${activeNota.emitente.uf}`],
                        ["CEP", activeNota.emitente.cep],
                        ["Telefone", activeNota.emitente.fone],
                      ]}
                    />
                    <InfoCard 
                      title="Destinatário"
                      accent="bg-emerald-600 dark:bg-emerald-400"
                      lines={[
                        ["", activeNota.destinatario.nome],
                        ["CNPJ/CPF", formatCNPJ(activeNota.destinatario.cnpj)],
                        ["IE", activeNota.destinatario.ie],
                        ["Endereço", activeNota.destinatario.endereco],
                        ["Município", `${activeNota.destinatario.municipio}/${activeNota.destinatario.uf}`],
                        ["CEP", activeNota.destinatario.cep],
                        ["Telefone", activeNota.destinatario.fone],
                        ["Email", activeNota.destinatario.email],
                      ]}
                    />
                  </div>

                  <div className={cn("flex items-center justify-between p-3 border rounded-xl", theme.cardBgAlt, theme.border)}>
                    <div className="flex items-center gap-4">
                      <p className={cn("text-[10px] italic uppercase tracking-wider", theme.textMuted)}>
                        A baixa de estoque deve ser realizada manualmente após o lançamento da venda.
                      </p>
                    </div>
                    <div className="text-right">
                      <p className={cn("text-[9px] uppercase font-bold tracking-widest leading-none mb-1", theme.textMuted)}>Valor Total</p>
                      <p className={cn("text-xl font-bold leading-none", isDark ? "text-white" : "text-primary")}>{formatCurrency(activeNota.totais.valorNF)}</p>
                    </div>
                  </div>

                  <div className="relative">
                    <Search className={cn("absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4", theme.textMuted)} />
                    <Input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Pesquisar itens (descrição, código, NCM, CFOP, CEST, valores...)"
                      className={cn("pl-8 h-9", theme.inputBg, theme.border, theme.textPrimary)}
                    />
                  </div>

                  <Tabs defaultValue="produtos" className="w-full flex-1 flex flex-col min-h-0 mt-1">
                    <TabsList className={cn("w-full justify-start shrink-0 h-9 p-0 bg-transparent border-b rounded-none", theme.border)}>
                      <TabsTrigger value="produtos" className={cn(subTabCls, isDark && subTabDark)}>Produtos ({activeNota.itens.length})</TabsTrigger>
                      <TabsTrigger value="linkagem" className={cn(subTabCls, isDark && subTabDark)}>
                        Linkagem 
                        <Badge variant="secondary" className={cn("ml-2 h-4 px-1 text-[9px] font-normal", isDark && "bg-white/15 text-white")}>
                          {Object.values(productLinks[activeNota.id] || {}).filter(l => l.status === "linked").length} vinc.
                        </Badge>
                      </TabsTrigger>
                      <TabsTrigger value="impostos" className={cn(subTabCls, isDark && subTabDark)}>Impostos</TabsTrigger>
                      <TabsTrigger value="totais" className={cn(subTabCls, isDark && subTabDark)}>Totais</TabsTrigger>
                      <TabsTrigger value="pagamentos" className={cn(subTabCls, isDark && subTabDark)}>Pagamentos</TabsTrigger>
                      {activeNota.infoAdicional && <TabsTrigger value="info" className={cn(subTabCls, isDark && subTabDark)}>Info Adicional</TabsTrigger>}
                      <div className="flex-1" />
                      {selectedItems[activeNota.id]?.size > 0 && (
                        <Button 
                          variant="ghost" 
                          size="sm" 
                          className="h-8 text-destructive hover:text-destructive hover:bg-destructive/10 mr-2"
                          onClick={() => handleBulkUnlink(activeNota.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5 mr-1.5" />
                          Desvincular Selecionados ({selectedItems[activeNota.id].size})
                        </Button>
                      )}
                    </TabsList>

                    <div className={cn("mt-2 flex-1 min-h-0 border rounded-lg overflow-hidden flex flex-col", theme.border, theme.tableBg)}>
                      <TabsContent value="produtos" className="m-0 flex-1 flex flex-col min-h-0 focus-visible:outline-none data-[state=inactive]:hidden">
                        <div id="ts-visual-edit-probe-86cba1b176614b29" className="hidden">
                          Eu quero que se o produto nao for vinculado, mesmo assim ele aprece como um produto nesse área de produtos, porque essa infomação vai ser ultio no dashboard e relat´roios de proditos só que ele tem que ter um stasu de produto novo
                        </div>
                        <div id="ts-visual-edit-probe-4468a7ed9f584941" className="flex-1 overflow-auto">
                          <Table>
                            <TableHeader className={cn("sticky top-0 z-20", theme.tableHeaderBg)}>
                              <TableRow className={theme.border}>
                                <TableHead className={cn("w-[100px] text-[11px] uppercase tracking-wide", theme.textSecondary)}>Código</TableHead>
                                <TableHead className={cn("min-w-[200px] text-[11px] uppercase tracking-wide", theme.textSecondary)}>Descrição</TableHead>
                                <TableHead className={cn("w-[80px] text-[11px] uppercase tracking-wide", theme.textSecondary)}>NCM</TableHead>
                                <TableHead className={cn("w-[80px] text-[11px] uppercase tracking-wide", theme.textSecondary)}>CFOP</TableHead>
                                <TableHead className={cn("w-[60px] text-[11px] uppercase tracking-wide", theme.textSecondary)}>UN</TableHead>
                                <TableHead className={cn("text-right w-[80px] text-[11px] uppercase tracking-wide", theme.textSecondary)}>Qtd</TableHead>
                                <TableHead className={cn("text-right w-[110px] text-[11px] uppercase tracking-wide", theme.textSecondary)}>Vl. Unit</TableHead>
                                <TableHead className={cn("text-right w-[110px] text-[11px] uppercase tracking-wide", theme.textSecondary)}>Vl. Total</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {activeNota.itens
                                .filter(it => !search || it.descricao.toLowerCase().includes(search.toLowerCase()) || it.codigo.includes(search))
                                .map((it, i) => (
                                <TableRow key={i} className={theme.border}>
                                  <TableCell className={cn("font-mono text-[10px] w-[100px]", theme.textSecondary)}>{it.codigo}</TableCell>
                                  <TableCell className={cn("text-xs min-w-[200px] break-words", theme.textPrimary)}>{it.descricao}</TableCell>
                                  <TableCell className={cn("font-mono text-[10px] w-[80px]", theme.textSecondary)}>{it.ncm}</TableCell>
                                  <TableCell className={cn("font-mono text-[10px] w-[80px]", theme.textSecondary)}>{it.cfop}</TableCell>
                                  <TableCell className={cn("text-xs w-[60px]", theme.textSecondary)}>{it.unidade}</TableCell>
                                  <TableCell className={cn("text-right text-xs w-[80px]", theme.textPrimary)}>{it.quantidade.toLocaleString("pt-BR")}</TableCell>
                                  <TableCell className={cn("text-right text-xs w-[110px]", theme.textSecondary)}>{formatCurrency(it.valorUnitario)}</TableCell>
                                  <TableCell className={cn("text-right text-xs font-medium w-[110px]", theme.textPrimary)}>{formatCurrency(it.valorTotal)}</TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </div>
                      </TabsContent>

                      <TabsContent value="linkagem" className="m-0 p-0 flex-1 flex flex-col min-h-0 focus-visible:outline-none data-[state=inactive]:hidden">
                        <div className="flex-1 overflow-auto">
                          <Table>
                            <TableHeader className={cn("sticky top-0 z-20", theme.tableHeaderBg)}>
                              <TableRow className={cn(theme.border)}>
                                <TableHead className="w-[50px]">
                                  <Checkbox 
                                    checked={selectedItems[activeNota.id]?.size === activeNota.itens.length && activeNota.itens.length > 0}
                                    onCheckedChange={() => handleToggleSelectAll(activeNota.id, activeNota.itens)}
                                  />
                                </TableHead>
                                <TableHead className={cn("w-[100px] text-[11px] uppercase tracking-wide", theme.textSecondary)}>Cód. NF</TableHead>
                                <TableHead className={cn("min-w-[200px] text-[11px] uppercase tracking-wide", theme.textSecondary)}>Descrição (NF)</TableHead>
                                <TableHead className={cn("w-[100px] text-[11px] uppercase tracking-wide", theme.textSecondary)}>Status</TableHead>
                                <TableHead className={cn("w-[300px] text-[11px] uppercase tracking-wide", theme.textSecondary)}>Produto Vinculado</TableHead>
                                <TableHead className={cn("text-right w-[80px] text-[11px] uppercase tracking-wide", theme.textSecondary)}>Qtd</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {activeNota.itens
                                .filter(it => !search || it.descricao.toLowerCase().includes(search.toLowerCase()) || it.codigo.includes(search))
                                .map((it, i) => {
                                const link = (productLinks[activeNota.id] || {})[i] || { status: "new" };
                                const isLinked = link.status === "linked";
                                return (
                                  <TableRow
                                    key={i}
                                    className={cn(
                                      theme.border,
                                      isLinked && (isDark ? "bg-emerald-500/10" : "bg-emerald-50/70"),
                                      selectedItems[activeNota.id]?.has(i) && (isDark ? "bg-white/10" : "bg-muted/60")
                                    )}
                                  >
                                    <TableCell className="w-[50px]">
                                      <Checkbox 
                                        checked={selectedItems[activeNota.id]?.has(i)}
                                        onCheckedChange={() => handleToggleSelectItem(activeNota.id, i)}
                                      />
                                    </TableCell>
                                    <TableCell className={cn("font-mono text-[10px] w-[100px]", theme.textSecondary)}>{it.codigo}</TableCell>
                                    <TableCell className={cn("text-xs min-w-[200px] break-words", theme.textPrimary)}>{it.descricao}</TableCell>
                                    <TableCell className="w-[100px]">
                                      {isLinked ? (
                                        <Tooltip>
                                          <TooltipTrigger asChild>
                                            <Badge className={cn(
                                              "text-[10px] h-5 cursor-help border",
                                              isDark
                                                ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500/25"
                                                : "bg-emerald-600 hover:bg-emerald-600 text-white border-transparent"
                                            )}>Vinculado</Badge>
                                          </TooltipTrigger>
                                          <TooltipContent side="top" className="max-w-[260px] text-xs">
                                            <p className="font-semibold mb-0.5">{MATCH_LABEL[link.matchBy || "manual"]}</p>
                                            <p className="opacity-80">Produto: {link.productName || "—"}</p>
                                            {link.matchBy === "codigo_fiscal" && <p className="opacity-80">Código fiscal da NF: {it.codigo}</p>}
                                            {link.matchBy === "sku" && <p className="opacity-80">SKU igual a: {it.codigo}</p>}
                                            {link.matchBy === "barcode" && <p className="opacity-80">Código de barras igual a: {it.codigo}</p>}
                                            {link.matchBy === "nome" && <p className="opacity-80">Descrição da NF: {it.descricao}</p>}
                                          </TooltipContent>
                                        </Tooltip>
                                      ) : (
                                        <Badge variant="outline" className={cn("text-[10px] h-5", theme.warningText, theme.warningBorder)}>Pendente</Badge>
                                      )}
                                    </TableCell>

                                    <TableCell className="w-[300px]">
                                      <ProductPicker
                                        products={products}
                                        value={link.productId}
                                        onChange={(p) => {
                                          setProductLinks(prev => ({
                                            ...prev,
                                            [activeNota.id]: {
                                              ...prev[activeNota.id],
                                              [i]: p ? { status: "linked", productId: p.id, productName: p.name, matchBy: "manual" as const } : { status: "new" }
                                            }
                                          }));
                                        }}
                                      />
                                    </TableCell>
                                    <TableCell className="text-right text-xs font-medium w-[80px]">{it.quantidade}</TableCell>
                                  </TableRow>
                                );
                              })}
                            </TableBody>
                          </Table>
                        </div>
                      </TabsContent>

                      <TabsContent value="impostos" className="m-0 p-4 space-y-4">
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                          {[
                            { label: "ICMS", value: activeNota.totais.valorICMS, color: "text-blue-600 dark:text-blue-400" },
                            { label: "IPI", value: activeNota.totais.valorIPI, color: "text-purple-600 dark:text-purple-400" },
                            { label: "PIS", value: activeNota.totais.valorPIS, color: "text-amber-600 dark:text-amber-400" },
                            { label: "COFINS", value: activeNota.totais.valorCOFINS, color: "text-rose-600 dark:text-rose-400" },
                          ].map((t) => (
                            <div key={t.label} className="p-3 border rounded-lg bg-card">
                              <p className="text-[10px] text-muted-foreground uppercase tracking-wider font-bold">{t.label}</p>
                              <p className={`text-lg font-semibold mt-1 ${t.color}`}>{formatCurrency(t.value)}</p>
                            </div>
                          ))}
                        </div>
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Descrição</TableHead>
                              <TableHead className="text-right">ICMS</TableHead>
                              <TableHead className="text-right">IPI</TableHead>
                              <TableHead className="text-right">PIS</TableHead>
                              <TableHead className="text-right">COFINS</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {activeNota.itens.map((item, i) => (
                              <TableRow key={i}>
                                <TableCell className="text-xs min-w-[220px] whitespace-normal break-words leading-snug">{item.descricao}</TableCell>
                                <TableCell className="text-right text-xs">{formatCurrency(item.vICMS)}</TableCell>
                                <TableCell className="text-right text-xs">{formatCurrency(item.vIPI)}</TableCell>
                                <TableCell className="text-right text-xs">{formatCurrency(item.vPIS)}</TableCell>
                                <TableCell className="text-right text-xs">{formatCurrency(item.vCOFINS)}</TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </TabsContent>

                      <TabsContent value="totais" className="m-0 p-4">
                        <div className="max-w-md mx-auto space-y-2 text-sm">
                          {[
                            ["Valor dos Produtos", activeNota.totais.valorProdutos],
                            ["Frete", activeNota.totais.valorFrete],
                            ["Seguro", activeNota.totais.valorSeguro],
                            ["Desconto", activeNota.totais.valorDesconto],
                            ["Outras Despesas", activeNota.totais.valorOutros],
                            ["Base ICMS", activeNota.totais.baseICMS],
                            ["Valor ICMS", activeNota.totais.valorICMS],
                            ["Valor IPI", activeNota.totais.valorIPI],
                            ["PIS", activeNota.totais.valorPIS],
                            ["COFINS", activeNota.totais.valorCOFINS],
                          ].map(([label, value]) => (
                            <div key={label as string} className="flex justify-between border-b border-muted py-1">
                              <span className="text-muted-foreground">{label}</span>
                              <span className="font-medium">{formatCurrency(value as number)}</span>
                            </div>
                          ))}
                          <div className="flex justify-between pt-4 font-bold text-lg text-primary">
                            <span>Valor Total da NF</span>
                            <span>{formatCurrency(activeNota.totais.valorNF)}</span>
                          </div>
                        </div>
                      </TabsContent>

                      <TabsContent value="pagamentos" className="m-0 p-4">
                        <div className="max-w-md mx-auto space-y-3">
                          {activeNota.pagamentos.length === 0 ? (
                            <p className="text-center text-muted-foreground py-8">Nenhuma forma de pagamento informada</p>
                          ) : (
                            activeNota.pagamentos.map((p, i) => (
                              <div key={i} className="flex justify-between p-3 border rounded-lg bg-muted/20">
                                <span className="font-medium">{p.forma}</span>
                                <span className="text-primary font-bold">{formatCurrency(p.valor)}</span>
                              </div>
                            ))
                          )}
                        </div>
                      </TabsContent>

                      {activeNota.infoAdicional && (
                        <TabsContent value="info" className="m-0 p-4">
                          <ScrollArea className="h-[200px] w-full border rounded p-4 bg-muted/10">
                            <p className="text-xs text-muted-foreground whitespace-pre-wrap leading-relaxed">{activeNota.infoAdicional}</p>
                          </ScrollArea>
                        </TabsContent>
                      )}
                    </div>
                  </Tabs>
                </TabsContent>

              )}
            </Tabs>
          )}
        </div>
      </DialogContent>
    </Dialog>
    </TooltipProvider>
  );
}
