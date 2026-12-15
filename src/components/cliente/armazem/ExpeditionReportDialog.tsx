import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { FileDown, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  scopedCompanyIds: string[];
  companyNameMap: Record<string, string>;
  initialDateFrom?: string;
  initialDateTo?: string;
}

const STATUS_OPTIONS = [
  { value: "pendente", label: "Pendente" },
  { value: "separando", label: "Separando" },
  { value: "separado", label: "Separado" },
  { value: "expedido", label: "Expedido" },
  { value: "concluido", label: "Concluído" },
  { value: "cancelado", label: "Cancelado" },
];

type ColKey =
  // Expedition-level
  | "nota" | "status" | "unidade" | "armazem" | "cliente" | "data" | "hora"
  | "valor" | "source_scope" | "source_branch"
  | "nf_url" | "termo_url" | "fotos" | "observacao" | "criado_em"
  // Item-level
  | "codigo" | "codigo_barras" | "produto" | "ncm" | "cfop" | "unidade_medida"
  | "categoria" | "qtd" | "preco_un" | "custo_un" | "total_item" | "total_custo"
  | "peso_kg" | "localizacao"
  | "sns_qtd" | "sns_list" | "separado" | "separado_em" | "qtd_retornada";

const ALL_COLUMNS: { key: ColKey; label: string; itemLevel?: boolean }[] = [
  { key: "nota", label: "Nº Nota" },
  { key: "status", label: "Status" },
  { key: "unidade", label: "Unidade (Empresa)" },
  { key: "armazem", label: "Armazém" },
  { key: "cliente", label: "Cliente" },
  { key: "data", label: "Data" },
  { key: "hora", label: "Hora" },
  { key: "criado_em", label: "Criado em (completo)" },
  { key: "valor", label: "Valor da Nota" },
  { key: "source_scope", label: "Origem (Matriz/Filial)" },
  { key: "source_branch", label: "Filial de Origem" },
  { key: "codigo", label: "Código (SKU)", itemLevel: true },
  { key: "codigo_barras", label: "Código de Barras", itemLevel: true },
  { key: "produto", label: "Produto", itemLevel: true },
  { key: "ncm", label: "NCM", itemLevel: true },
  { key: "cfop", label: "CFOP", itemLevel: true },
  { key: "unidade_medida", label: "Unidade de Medida", itemLevel: true },
  { key: "qtd", label: "Quantidade", itemLevel: true },
  { key: "preco_un", label: "Preço Unitário", itemLevel: true },
  { key: "custo_un", label: "Custo Unitário", itemLevel: true },
  { key: "total_item", label: "Total do Item (venda)", itemLevel: true },
  { key: "total_custo", label: "Total do Item (custo)", itemLevel: true },
  { key: "peso_kg", label: "Peso (kg)", itemLevel: true },
  { key: "localizacao", label: "Localização (Corredor/Prat.)", itemLevel: true },
  { key: "sns_qtd", label: "Qtd Nº de Séries", itemLevel: true },
  { key: "sns_list", label: "Nº de Séries (lista)", itemLevel: true },
  { key: "separado", label: "Separado", itemLevel: true },
  { key: "separado_em", label: "Separado em", itemLevel: true },
  { key: "qtd_retornada", label: "Qtd Retornada", itemLevel: true },

  
  { key: "nf_url", label: "URL da NF" },
  { key: "termo_url", label: "URL do Termo" },
  { key: "fotos", label: "Qtd Fotos" },
  { key: "observacao", label: "Observação" },
];

const DEFAULT_COLS: ColKey[] = [
  "nota","status","unidade","cliente","data","hora","valor",
  "codigo","produto","qtd","preco_un","total_item","sns_qtd",
];

const csvEscape = (v: any) => {
  if (v === null || v === undefined) return "";
  const s = String(v).replace(/"/g, '""');
  return /[",;\n]/.test(s) ? `"${s}"` : s;
};

const extractClient = (obs: string | null): string => {
  if (!obs) return "";
  const m = obs.match(/Ref:\s*Separação\s+(.+)/i);
  return m ? m[1].trim() : obs;
};

export default function ExpeditionReportDialog({ 
  open, 
  onOpenChange, 
  scopedCompanyIds, 
  companyNameMap,
  initialDateFrom,
  initialDateTo
}: Props) {
  const today = format(new Date(), "yyyy-MM-dd");
  const firstDay = format(new Date(new Date().getFullYear(), new Date().getMonth(), 1), "yyyy-MM-dd");

  const [dateFrom, setDateFrom] = useState(initialDateFrom || firstDay);
  const [dateTo, setDateTo] = useState(initialDateTo || today);
  const [status, setStatus] = useState<string>("all");
  const [companyFilter, setCompanyFilter] = usePersistentFilter<string>("ExpeditionReportDialog:companyFilter", "all");
  const [includeItems, setIncludeItems] = useState(true);
  const [selectedCols, setSelectedCols] = useState<Set<ColKey>>(new Set(DEFAULT_COLS));
  const [loading, setLoading] = useState(false);

  const companyOptions = useMemo(
    () => scopedCompanyIds.map((id) => ({ id, name: companyNameMap[id] || "—" })),
    [scopedCompanyIds, companyNameMap]
  );

  const toggleCol = (key: ColKey) => {
    setSelectedCols((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  };

  const selectAll = () => setSelectedCols(new Set(ALL_COLUMNS.map((c) => c.key)));
  const clearAll = () => setSelectedCols(new Set());

  const activeCols = useMemo(
    () => ALL_COLUMNS.filter((c) => selectedCols.has(c.key) && (includeItems || !c.itemLevel)),
    [selectedCols, includeItems]
  );

  const handleGenerate = async () => {
    if (scopedCompanyIds.length === 0) return;
    if (activeCols.length === 0) { toast.error("Selecione ao menos uma coluna"); return; }
    setLoading(true);
    try {
      let q = supabase
        .from("warehouse_expeditions")
        .select("*, warehouses(nome)")
        .in("company_id", companyFilter === "all" ? scopedCompanyIds : [companyFilter])
        .gte("created_at", `${dateFrom}T00:00:00`)
        .lte("created_at", `${dateTo}T23:59:59`)
        .order("created_at", { ascending: false });

      if (status !== "all") q = q.eq("status", status);

      const { data: expeditions, error } = await q;
      if (error) throw error;

      const expIds = (expeditions || []).map((e: any) => e.id);
      const branchIds = Array.from(new Set((expeditions || []).map((e: any) => e.source_branch_id).filter(Boolean)));
      const branchNameMap: Record<string, string> = {};
      if (branchIds.length > 0) {
        const { data: branches } = await supabase
          .from("companies")
          .select("id, nome_fantasia, razao_social")
          .in("id", branchIds as string[]);
        (branches || []).forEach((b: any) => {
          branchNameMap[b.id] = b.nome_fantasia || b.razao_social || "";
        });
      }

      const itemsByExp: Record<string, any[]> = {};
      const productIds = new Set<string>();
      const allSerialIds = new Set<string>();
      const returnsMap: Record<string, number> = {};

      

      if (includeItems && expIds.length > 0) {
        // Buscar itens de expedição
        const { data: items } = await supabase
          .from("warehouse_expedition_items")
          .select("*")
          .in("expedition_id", expIds);


        (items || []).forEach((it: any) => {
          (itemsByExp[it.expedition_id] ||= []).push(it);
          if (it.product_id) productIds.add(it.product_id);
          (it.serial_number_ids || []).forEach((s: string) => allSerialIds.add(s));
        });

        // Buscar retornos vinculados às expedições no período
        const { data: retItems } = await supabase
          .from("warehouse_return_items")
          .select("*, warehouse_returns!inner(expedition_id)")
          .in("warehouse_returns.expedition_id", expIds);
        
        (retItems || []).forEach((ri: any) => {
          const key = `${ri.warehouse_returns.expedition_id}-${ri.product_id}`;
          returnsMap[key] = (returnsMap[key] || 0) + Number(ri.quantity || 0);
        });
      }


      const productMap: Record<string, any> = {};
      if (productIds.size > 0) {
        const { data: products } = await supabase
          .from("products")
          .select("id, sku, barcode, ncm, cfop, unit, cost, peso_kg, corredor, prateleira, nivel_prateleira, bloco_prateleira, zona")
          .in("id", Array.from(productIds));
        (products || []).forEach((p: any) => { productMap[p.id] = p; });
      }

      const serialMap: Record<string, string> = {};
      if (allSerialIds.size > 0) {
        const { data: serials } = await supabase
          .from("product_serial_numbers")
          .select("id, serial_number")
          .in("id", Array.from(allSerialIds));
        (serials || []).forEach((s: any) => { serialMap[s.id] = s.serial_number; });
      }

      const rows: string[] = [];
      rows.push(activeCols.map((c) => c.label).join(";"));

      const buildBase = (exp: any) => {
        const d = new Date(exp.data_venda || exp.created_at);
        return {
          nota: exp.numero_nota || "",
          status: exp.status || "",
          unidade: companyNameMap[exp.source_branch_id || exp.company_id] || "",
          armazem: exp.warehouses?.nome || "",
          cliente:
            exp.nfe_details?.destinatario?.nome ||
            exp.cliente_nome ||
            extractClient(exp.observacao),
          data: format(d, "dd/MM/yyyy"),
          hora: format(d, "HH:mm"),
          criado_em: format(d, "dd/MM/yyyy HH:mm:ss"),
          valor: exp.valor_nota ?? "",
          source_scope: exp.source_scope || "",
          source_branch: exp.source_branch_id ? (branchNameMap[exp.source_branch_id] || "") : "",
          nf_url: exp.nota_fiscal_url || "",
          termo_url: exp.termo_autorizacao_url || exp.termo_gerado_url || "",
          fotos: (exp.fotos || []).length,
          observacao: exp.observacao || "",
        } as Record<string, any>;
      };

      const buildItemCols = (it: any) => {
        const prod = it.product_id ? productMap[it.product_id] : null;
        const qty = Number(it.quantity) || 0;
        const preco = Number(it.preco_unitario) || 0;
        const custo = Number(prod?.cost) || 0;
        const sns = (it.serial_number_ids || []) as string[];
        const localizacao = prod ? [prod.corredor, prod.bloco_prateleira, prod.prateleira, prod.nivel_prateleira, prod.zona]
          .filter(Boolean).join(" / ") : "";
        return {
          codigo: prod?.sku || "",
          codigo_barras: prod?.barcode || "",
          produto: it.product_name || "",
          ncm: prod?.ncm || "",
          cfop: prod?.cfop || "",
          unidade_medida: prod?.unit || "",
          qtd: qty || "",
          preco_un: preco || "",
          custo_un: custo || "",
          total_item: qty * preco || "",
          total_custo: qty * custo || "",
          peso_kg: prod?.peso_kg ?? "",
          localizacao,
          sns_qtd: sns.length,
          sns_list: sns.map((id) => serialMap[id] || id).join(" | "),
          separado: it.separado ? "Sim" : "Não",
          separado_em: it.separado_em ? format(new Date(it.separado_em), "dd/MM/yyyy HH:mm") : "",
          qtd_retornada: returnsMap[`${it.expedition_id}-${it.product_id}`] || 0,
        } as Record<string, any>;

      };

      (expeditions || []).forEach((exp: any) => {
        const base = buildBase(exp);
        const items = itemsByExp[exp.id] || [];

        if (includeItems && items.length > 0) {
          items.forEach((it: any) => {
            const row = { ...base, ...buildItemCols(it) };
            rows.push(activeCols.map((c) => csvEscape(row[c.key])).join(";"));
          });
        } else {
          rows.push(activeCols.map((c) => csvEscape(base[c.key] ?? "")).join(";"));
        }
      });

      const csv = "\uFEFF" + rows.join("\n");
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `relatorio-expedicao-nf_${dateFrom}_a_${dateTo}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(`Relatório gerado: ${expeditions?.length || 0} nota(s)`);
      onOpenChange(false);
    } catch (err: any) {
      toast.error(err.message || "Erro ao gerar relatório");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog 
      open={open} 
      onOpenChange={(o) => {
        if (o) {
          if (initialDateFrom) setDateFrom(initialDateFrom);
          if (initialDateTo) setDateTo(initialDateTo);
        }
        onOpenChange(o);
      }}
    >
      <DialogContent className="max-w-2xl bg-[#161b22] border-white/10 text-white max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Gerar Relatório Detalhado</DialogTitle>
          <DialogDescription className="text-white/60">
            Personalize as colunas e filtros do CSV exportado.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label className="text-xs text-white/70">Data inicial</Label>
            <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="bg-white/5 border-white/10 text-white" />
          </div>
          <div>
            <Label className="text-xs text-white/70">Data final</Label>
            <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="bg-white/5 border-white/10 text-white" />
          </div>
          <div>
            <Label className="text-xs text-white/70">Status</Label>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger className="bg-white/5 border-white/10 text-white"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                {STATUS_OPTIONS.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs text-white/70">Unidade</Label>
            <Select value={companyFilter} onValueChange={setCompanyFilter}>
              <SelectTrigger className="bg-white/5 border-white/10 text-white"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas</SelectItem>
                {companyOptions.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="flex items-center gap-2 pt-2">
          <Checkbox id="incItems" checked={includeItems} onCheckedChange={(v) => setIncludeItems(!!v)} />
          <Label htmlFor="incItems" className="text-sm cursor-pointer">Detalhar por item (uma linha por produto)</Label>
        </div>

        <div className="border-t border-white/10 pt-3">
          <div className="flex items-center justify-between mb-2">
            <Label className="text-sm font-semibold">Colunas do relatório ({selectedCols.size})</Label>
            <div className="flex gap-2">
              <button type="button" onClick={selectAll} className="text-xs text-emerald-400 hover:text-emerald-300">Selecionar tudo</button>
              <span className="text-white/20">|</span>
              <button type="button" onClick={clearAll} className="text-xs text-white/60 hover:text-white">Limpar</button>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-64 overflow-y-auto p-2 rounded-md bg-white/5 border border-white/10">
            {ALL_COLUMNS.map((col) => {
              const disabled = col.itemLevel && !includeItems;
              const checked = selectedCols.has(col.key);
              return (
                <label
                  key={col.key}
                  className={`flex items-center gap-2 text-xs px-2 py-1.5 rounded cursor-pointer transition-colors ${
                    disabled ? "opacity-40 cursor-not-allowed" : "hover:bg-white/5"
                  }`}
                >
                  <Checkbox
                    checked={checked}
                    disabled={disabled}
                    onCheckedChange={() => !disabled && toggleCol(col.key)}
                  />
                  <span>{col.label}</span>
                </label>
              );
            })}
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} className="text-white hover:bg-white/10">Cancelar</Button>
          <Button onClick={handleGenerate} disabled={loading} className="bg-emerald-600 hover:bg-emerald-700 text-white">
            {loading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <FileDown className="h-4 w-4 mr-2" />}
            Gerar CSV
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
