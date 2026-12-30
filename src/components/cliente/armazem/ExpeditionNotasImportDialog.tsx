import { useEffect, useMemo, useRef, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Upload, FileText, Trash2, AlertTriangle, Package, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { parseNFe, nfeDupKey, formatCurrency, type NFeData, type ProductOption, type LinkState } from "../NFeAnalyzerDialog";
import { buildProductIndex, matchItems, fetchAllProducts } from "@/lib/product-matching";

export interface NotaImportada {
  numero: string;
  serie: string;
  chave: string;
  dataEmissao: string;
  valor: number;
  fileName: string;
  emitente?: NFeData["emitente"];
  destinatario?: NFeData["destinatario"];
  totais?: NFeData["totais"];
  transporte?: NFeData["transporte"];
  naturezaOperacao?: string;
  protocolo?: string;
  infoAdicional?: string;
  xmlContent?: string;
}

export interface NotaImportItem {
  product_id: string;
  product_name: string;
  product_sku?: string | null;
  product_code?: string | null;
  quantity: number;
  unit_price: number;
  stock_quantity?: number;
  source_company_id?: string;
  is_unlinked?: boolean;
  nota_numero: string;
  nota_qty_original: number;
  ncm?: string | null;
  cfop?: string | null;
}

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  companyIds: string[];
  onImport: (notas: NotaImportada[], items: NotaImportItem[]) => void;
}

interface Selection {
  checked: boolean;
  qty: number;
}

export default function ExpeditionNotasImportDialog({ open, onOpenChange, companyIds, onImport }: Props) {
  const { isDark } = useClientThemeClasses();
  const [notas, setNotas] = useState<NFeData[]>([]);
  const [links, setLinks] = useState<Record<string, Record<number, LinkState>>>({});
  const [selection, setSelection] = useState<Record<string, Record<number, Selection>>>({});
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const companyKey = companyIds.join(",");

  useEffect(() => {
    if (!open) {
      setNotas([]);
      setLinks({});
      setSelection({});
      return;
    }
    if (companyIds.length === 0) return;
    let cancelled = false;
    setLoadingProducts(true);
    fetchAllProducts(supabase, companyIds)
      .then((rows) => { if (!cancelled) setProducts(rows as unknown as ProductOption[]); })
      .catch(() => { if (!cancelled) setProducts([]); })
      .finally(() => { if (!cancelled) setLoadingProducts(false); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, companyKey]);

  const productIndex = useMemo(() => buildProductIndex(products as any[]), [products]);

  useEffect(() => {
    if (!open || products.length === 0 || notas.length === 0) return;
    setLinks((prev) => {
      const next = { ...prev };
      let changed = false;
      notas.forEach((nota) => {
        if (next[nota.id]) return;
        changed = true;
        const results = matchItems(nota.itens as any[], productIndex);
        const map: Record<number, LinkState> = {};
        results.forEach((res, i) => {
          map[i] = res.product
            ? { status: "linked", productId: res.product.id, productName: res.product.name, matchBy: res.matchBy as LinkState["matchBy"] }
            : { status: "new" };
        });
        next[nota.id] = map;
      });
      return changed ? next : prev;
    });
  }, [open, notas, products, productIndex]);

  const handleFiles = async (files: FileList | File[]) => {
    const arr = Array.from(files);
    const novas: NFeData[] = [];
    for (const file of arr) {
      if (!file.name.toLowerCase().endsWith(".xml")) {
        toast.error(`${file.name}: envie o arquivo XML da NF-e/NFC-e`);
        continue;
      }
      try {
        const content = await file.text();
        const parsed = parseNFe(content, file.name);
        const key = nfeDupKey(parsed);
        if ([...notas, ...novas].some((n) => nfeDupKey(n) === key)) {
          toast.warning(`${file.name}: nota ${parsed.numero} já foi carregada`);
          continue;
        }
        novas.push(parsed);
      } catch (e: any) {
        toast.error(`${file.name}: ${e?.message || "XML inválido"}`);
      }
    }
    if (novas.length > 0) {
      setNotas((prev) => [...prev, ...novas]);
      setSelection((prev) => {
        const next = { ...prev };
        novas.forEach((n) => {
          const map: Record<number, Selection> = {};
          n.itens.forEach((it, idx) => {
            map[idx] = { checked: true, qty: Math.max(1, Math.round(it.quantidade)) };
          });
          next[n.id] = map;
        });
        return next;
      });
      toast.success(`${novas.length} nota(s) carregada(s)`);
    }
    if (inputRef.current) inputRef.current.value = "";
  };

  const removeNota = (id: string) => {
    setNotas((prev) => prev.filter((n) => n.id !== id));
    setSelection((prev) => { const next = { ...prev }; delete next[id]; return next; });
    setLinks((prev) => { const next = { ...prev }; delete next[id]; return next; });
  };

  const toggleItem = (notaId: string, idx: number, checked: boolean) => {
    setSelection((prev) => {
      const current = prev[notaId]?.[idx] || { checked: true, qty: 1 };
      return { ...prev, [notaId]: { ...(prev[notaId] || {}), [idx]: { ...current, checked } } };
    });
  };

  const setQty = (notaId: string, idx: number, qty: number, max: number) => {
    const safe = Math.max(1, Math.min(max, Math.round(qty) || 1));
    setSelection((prev) => {
      const current = prev[notaId]?.[idx] || { checked: true, qty: safe };
      return { ...prev, [notaId]: { ...(prev[notaId] || {}), [idx]: { ...current, qty: safe, checked: true } } };
    });
  };

  const summary = useMemo(() => {
    let count = 0;
    let qty = 0;
    let value = 0;
    notas.forEach((nota) => {
      const sel = selection[nota.id] || {};
      nota.itens.forEach((it, idx) => {
        const s = sel[idx];
        if (!s?.checked) return;
        count += 1;
        qty += s.qty;
        value += s.qty * (it.valorUnitario || 0);
      });
    });
    return { count, qty, value };
  }, [notas, selection]);

  const handleConfirm = () => {
    const notasSel: NotaImportada[] = [];
    const items: NotaImportItem[] = [];
    notas.forEach((nota) => {
      const sel = selection[nota.id] || {};
      const notaItems: NotaImportItem[] = [];
      nota.itens.forEach((it, idx) => {
        const s = sel[idx];
        if (!s?.checked) return;
        const link = links[nota.id]?.[idx];
        const original = Math.max(1, Math.round(it.quantidade));
        const qty = Math.max(1, Math.min(original, Math.round(s.qty)));
        if (link?.status === "linked" && link.productId) {
          const prod = products.find((p) => p.id === link.productId);
          notaItems.push({
            product_id: link.productId,
            product_name: link.productName || prod?.name || it.descricao,
            product_sku: prod?.sku ?? null,
            quantity: qty,
            unit_price: it.valorUnitario || 0,
            stock_quantity: 0,
            source_company_id: prod?.company_id,
            nota_numero: nota.numero,
            nota_qty_original: original,
            ncm: it.ncm || null,
            cfop: it.cfop || null,
          });
        } else {
          notaItems.push({
            product_id: `unlinked-nf-${nota.id}-${idx}`,
            product_name: it.descricao,
            product_code: it.codigo,
            quantity: qty,
            unit_price: it.valorUnitario || 0,
            is_unlinked: true,
            nota_numero: nota.numero,
            nota_qty_original: original,
            ncm: it.ncm || null,
            cfop: it.cfop || null,
          });
        }
      });
      if (notaItems.length > 0) {
        notasSel.push({
          numero: nota.numero,
          serie: nota.serie,
          chave: nota.chave,
          dataEmissao: nota.dataEmissao,
          valor: notaItems.reduce((s, i) => s + i.quantity * i.unit_price, 0),
          fileName: nota.fileName,
          emitente: nota.emitente,
          destinatario: nota.destinatario,
          totais: nota.totais,
          transporte: nota.transporte,
          naturezaOperacao: nota.naturezaOperacao,
          protocolo: nota.protocolo,
          infoAdicional: nota.infoAdicional,
          xmlContent: nota.xmlContent,
        });
        items.push(...notaItems);
      }
    });
    if (items.length === 0) {
      toast.error("Selecione ao menos um item para importar.");
      return;
    }
    onImport(notasSel, items);
  };

  const cardCls = cn("rounded-xl border p-3 space-y-2", isDark ? "bg-white/[0.03] border-white/10" : "bg-slate-50 border-slate-200");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn(
        "max-w-4xl w-[98vw] sm:w-[92vw] max-h-[92dvh] flex flex-col p-0 gap-0 overflow-hidden",
        isDark ? "bg-[#161b22] border-white/10" : "bg-white"
      )}>
        <DialogHeader className={cn("px-4 py-3 border-b shrink-0", isDark ? "bg-slate-900/50 border-white/10" : "bg-slate-50 border-slate-200")}>
          <div className="flex items-center gap-3">
            <div className={cn("p-2 rounded-lg", isDark ? "bg-indigo-500/10 text-indigo-300" : "bg-indigo-50 text-indigo-600")}>
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle className={cn("text-base font-bold", isDark ? "text-white" : "text-slate-900")}>
                Importar Notas Fiscais (XML)
              </DialogTitle>
              <p className={cn("text-[10px] font-medium", isDark ? "text-slate-400" : "text-slate-500")}>
                Importe uma ou várias notas e escolha os itens/quantidades que realmente saem nesta expedição
              </p>
            </div>
          </div>
        </DialogHeader>

        <div className="px-4 py-3 border-b shrink-0 flex flex-wrap items-center gap-2">
          <input
            ref={inputRef}
            type="file"
            accept=".xml,text/xml,application/xml"
            multiple
            className="hidden"
            onChange={(e) => { if (e.target.files) handleFiles(e.target.files); }}
          />
          <Button type="button" size="sm" onClick={() => inputRef.current?.click()} className="gap-1.5">
            <Upload className="h-3.5 w-3.5" /> Selecionar XMLs (várias notas)
          </Button>
          <span className={cn("text-[11px]", isDark ? "text-slate-400" : "text-slate-500")}>
            {loadingProducts ? "Carregando produtos..." : `${notas.length} nota(s) carregada(s)`}
          </span>
        </div>

        <ScrollArea className="flex-1 min-h-0">
          <div className="p-4 space-y-3">
            {notas.length === 0 ? (
              <div className={cn("border border-dashed rounded-xl py-10 text-center", isDark ? "border-white/15" : "border-slate-300")}>
                <Package className={cn("h-8 w-8 mx-auto mb-2 opacity-40", isDark ? "text-white" : "text-slate-400")} />
                <p className={cn("text-xs font-medium", isDark ? "text-slate-300" : "text-slate-600")}>
                  Nenhuma nota carregada
                </p>
                <p className="text-[10px] text-muted-foreground mt-1">
                  Selecione os arquivos XML das notas fiscais (pode escolher mais de um de uma vez)
                </p>
              </div>
            ) : notas.map((nota) => {
              const sel = selection[nota.id] || {};
              const notaLink = links[nota.id] || {};
              return (
                <div key={nota.id} className={cardCls}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge variant="outline" className="text-[10px] font-mono">NF {nota.numero}</Badge>
                        {nota.serie && <Badge variant="outline" className="text-[10px]">Série {nota.serie}</Badge>}
                        <span className={cn("text-[11px] font-semibold truncate", isDark ? "text-slate-200" : "text-slate-800")}>
                          {nota.destinatario?.nome || nota.emitente?.nome || "—"}
                        </span>
                      </div>
                      <p className="text-[10px] text-muted-foreground mt-0.5">
                        {nota.dataEmissao ? new Date(nota.dataEmissao).toLocaleDateString("pt-BR") : "—"} • Total da nota: {formatCurrency(nota.totais?.valorNF || 0)} • {nota.itens.length} item(ns)
                      </p>
                    </div>
                    <Button type="button" variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={() => removeNota(nota.id)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>

                  <div className="space-y-1.5">
                    {nota.itens.map((it, idx) => {
                      const s = sel[idx] || { checked: false, qty: 1 };
                      const link = notaLink[idx];
                      const original = Math.max(1, Math.round(it.quantidade));
                      const isPartial = s.checked && s.qty < original;
                      const linked = link?.status === "linked";
                      return (
                        <div
                          key={idx}
                          className={cn(
                            "rounded-lg border p-2 flex flex-col sm:flex-row sm:items-center gap-2",
                            isDark ? "bg-white/[0.02] border-white/10" : "bg-white border-slate-200",
                            !s.checked && "opacity-50"
                          )}
                        >
                          <Checkbox
                            checked={s.checked}
                            onCheckedChange={(v) => toggleItem(nota.id, idx, !!v)}
                            className="shrink-0"
                          />
                          <div className="flex-1 min-w-0">
                            <p className={cn("text-[11px] font-semibold leading-tight break-words", isDark ? "text-slate-200" : "text-slate-900")}>
                              {it.descricao}
                            </p>
                            <div className="flex items-center gap-2 flex-wrap mt-0.5">
                              <span className="text-[10px] font-mono text-muted-foreground">Cód: {it.codigo || "—"}</span>
                              {it.ncm && <span className="text-[10px] font-mono text-muted-foreground">NCM: {it.ncm}</span>}
                              <span className="text-[10px] text-muted-foreground">{formatCurrency(it.valorUnitario || 0)} / un.</span>
                              {linked ? (
                                <Badge variant="outline" className="text-[9px] h-3.5 px-1 border-none bg-emerald-500/10 text-emerald-600">
                                  <CheckCircle2 className="h-2.5 w-2.5 mr-0.5" /> {link?.productName}
                                </Badge>
                              ) : (
                                <Badge variant="outline" className="text-[9px] h-3.5 px-1 border-none bg-amber-500/10 text-amber-600">
                                  <AlertTriangle className="h-2.5 w-2.5 mr-0.5" /> Sem vínculo (item novo)
                                </Badge>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-[10px] text-muted-foreground">Nota: {original}</span>
                            <Input
                              type="number"
                              min={1}
                              max={original}
                              value={s.qty}
                              disabled={!s.checked}
                              onChange={(e) => setQty(nota.id, idx, Number(e.target.value), original)}
                              className="h-7 w-16 text-center text-xs font-bold"
                            />
                            {isPartial && (
                              <Badge variant="outline" className="text-[9px] h-3.5 px-1 border-none bg-amber-500/10 text-amber-600">
                                Parcial
                              </Badge>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </ScrollArea>

        <DialogFooter className={cn("px-4 py-3 border-t shrink-0 flex flex-row items-center justify-between gap-2", isDark ? "border-white/10" : "border-slate-200")}>
          <div className={cn("text-[11px] font-medium", isDark ? "text-slate-300" : "text-slate-600")}>
            {summary.count} item(ns) selecionado(s) • {summary.qty} un. • {formatCurrency(summary.value)}
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>Cancelar</Button>
            <Button type="button" size="sm" onClick={handleConfirm} disabled={summary.count === 0} className="gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5" /> Importar selecionados
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
