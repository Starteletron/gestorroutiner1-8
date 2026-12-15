import { useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertTriangle, Plus, SplitSquareHorizontal, Trash2, Wand2 } from "lucide-react";
const formatCurrency = (v: number) =>
  (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
import {
  FINALIDADES,
  RESUMO_GRUPOS,
  CENTROS_CUSTO_PADRAO,
  getFinalidade,
  type ItemClassification,
  type Finalidade,
} from "@/lib/purchase-classification";

export interface CostCenter { id: string; nome: string }
export interface FinCategory { id: string; nome: string; company_id: string | null }

export function useCostCenters(companyId?: string) {
  return useQuery({
    queryKey: ["cost-centers", companyId],
    queryFn: async () => {
      if (!companyId) return [] as CostCenter[];
      const { data, error } = await supabase
        .from("cost_centers")
        .select("id, nome")
        .eq("company_id", companyId)
        .eq("ativo", true)
        .order("nome");
      if (error) throw error;
      return (data ?? []) as CostCenter[];
    },
    enabled: !!companyId,
  });
}

export function useFinancialCategories(companyId?: string) {
  return useQuery({
    queryKey: ["purchase-financial-categories", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("purchase_financial_categories")
        .select("id, nome, company_id")
        .eq("ativo", true)
        .order("nome");
      if (error) throw error;
      return ((data ?? []) as FinCategory[]).filter((c) => !c.company_id || c.company_id === companyId);
    },
  });
}

interface Item { descricao: string; valorTotal: number; codigo?: string }

interface Props {
  itens: Item[];
  companyId?: string;
  classifications: Record<number, ItemClassification>;
  onChange: (idx: number, cls: ItemClassification) => void;
  onBulkChange: (indexes: number[], patch: Partial<ItemClassification>) => void;
  selected: Set<number>;
  onToggle: (idx: number) => void;
  onToggleAll: () => void;
  observacaoGeral: string;
  onObservacaoGeralChange: (v: string) => void;
}

export function PurchaseClassificationPanel({
  itens,
  companyId,
  classifications,
  onChange,
  onBulkChange,
  selected,
  onToggle,
  onToggleAll,
  observacaoGeral,
  onObservacaoGeralChange,
}: Props) {
  const queryClient = useQueryClient();
  const { data: costCenters = [] } = useCostCenters(companyId);
  const { data: categories = [] } = useFinancialCategories(companyId);
  const [novoCC, setNovoCC] = useState("");
  const [rateioIdx, setRateioIdx] = useState<number | null>(null);

  const catByName = useMemo(() => {
    const m = new Map<string, string>();
    categories.forEach((c) => { if (!m.has(c.nome)) m.set(c.nome, c.id); });
    return m;
  }, [categories]);

  const applyFinalidade = (indexes: number[], finalidade: Finalidade) => {
    const def = getFinalidade(finalidade);
    if (!def) return;
    const catId = def.categoriaSugerida ? catByName.get(def.categoriaSugerida) ?? null : null;
    indexes.forEach((i) => {
      const atual = classifications[i] || {};
      onChange(i, {
        ...atual,
        finalidade,
        destino: def.destino,
        financialCategoryId: atual.financialCategoryId ?? catId ?? null,
      });
    });
  };

  const criarCentroCusto = async (nome: string) => {
    if (!companyId || !nome.trim()) return;
    const { error } = await supabase.from("cost_centers").insert({ company_id: companyId, nome: nome.trim() } as any);
    if (error) { toast.error(error.message); return; }
    setNovoCC("");
    queryClient.invalidateQueries({ queryKey: ["cost-centers", companyId] });
    toast.success(`Centro de custo "${nome.trim()}" criado`);
  };

  const criarPadroes = async () => {
    if (!companyId) return;
    const existentes = new Set(costCenters.map((c) => c.nome.toLowerCase()));
    const novos = CENTROS_CUSTO_PADRAO.filter((n) => !existentes.has(n.toLowerCase()));
    if (novos.length === 0) { toast.info("Centros de custo padrão já cadastrados"); return; }
    const { error } = await supabase.from("cost_centers").insert(novos.map((nome) => ({ company_id: companyId, nome })) as any);
    if (error) { toast.error(error.message); return; }
    queryClient.invalidateQueries({ queryKey: ["cost-centers", companyId] });
    toast.success(`${novos.length} centros de custo criados`);
  };

  // Resumo
  const resumo = useMemo(() => {
    const porGrupo = new Map<string, number>();
    const porCC = new Map<string, number>();
    const porCat = new Map<string, number>();
    const porFinalidade = new Map<string, number>();
    let total = 0;
    let semClassificacao = 0;
    itens.forEach((it, i) => {
      const c = classifications[i];
      const def = getFinalidade(c?.finalidade);
      const v = Number(it.valorTotal) || 0;
      total += v;
      if (!def) { semClassificacao += v; return; }
      porGrupo.set(def.grupo, (porGrupo.get(def.grupo) || 0) + v);
      porFinalidade.set(def.label, (porFinalidade.get(def.label) || 0) + v);
      if (c?.financialCategoryId) {
        const nome = categories.find((x) => x.id === c.financialCategoryId)?.nome || "—";
        porCat.set(nome, (porCat.get(nome) || 0) + v);
      }
      if (c?.rateio && c.rateio.length > 0) {
        c.rateio.forEach((r) => {
          const nome = costCenters.find((x) => x.id === r.costCenterId)?.nome || "—";
          porCC.set(nome, (porCC.get(nome) || 0) + (v * (Number(r.percentual) || 0)) / 100);
        });
      } else if (c?.costCenterId) {
        const nome = costCenters.find((x) => x.id === c.costCenterId)?.nome || "—";
        porCC.set(nome, (porCC.get(nome) || 0) + v);
      }
    });
    return { porGrupo, porCC, porCat, porFinalidade, total, semClassificacao };
  }, [itens, classifications, costCenters, categories]);

  const selectedList = Array.from(selected);

  return (
    <div className="space-y-4">
      {/* Barra de classificação em massa */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm flex items-center gap-2">
            <Wand2 className="h-4 w-4" /> Classificação em massa
            {selectedList.length > 0 && (
              <Badge variant="secondary">{selectedList.length} item(ns) selecionado(s)</Badge>
            )}
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            Selecione os itens na tabela e aplique finalidade, centro de custo e categoria de uma vez. Depois é possível editar item a item.
          </p>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="space-y-1">
            <Label className="text-xs">Finalidade da compra</Label>
            <Select
              disabled={selectedList.length === 0}
              onValueChange={(v) => applyFinalidade(selectedList, v as Finalidade)}
            >
              <SelectTrigger className="h-9"><SelectValue placeholder="Aplicar finalidade…" /></SelectTrigger>
              <SelectContent className="max-h-[60vh] w-auto min-w-[300px] max-w-[min(420px,90vw)]">
                {FINALIDADES.map((f) => <SelectItem key={f.value} value={f.value} className="whitespace-normal">{f.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Centro de custo</Label>
            <Select
              disabled={selectedList.length === 0}
              onValueChange={(v) => onBulkChange(selectedList, { costCenterId: v, rateio: [] })}
            >
              <SelectTrigger className="h-9"><SelectValue placeholder="Aplicar centro de custo…" /></SelectTrigger>
              <SelectContent className="max-h-72">
                {costCenters.map((c) => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Categoria financeira</Label>
            <Select
              disabled={selectedList.length === 0}
              onValueChange={(v) => onBulkChange(selectedList, { financialCategoryId: v })}
            >
              <SelectTrigger className="h-9"><SelectValue placeholder="Aplicar categoria…" /></SelectTrigger>
              <SelectContent className="max-h-72">
                {categories.map((c) => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="md:col-span-3 flex flex-wrap items-end gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Novo centro de custo</Label>
              <div className="flex gap-2">
                <Input value={novoCC} onChange={(e) => setNovoCC(e.target.value)} placeholder="Ex.: Tecnologia" className="h-9 w-56" />
                <Button type="button" size="sm" variant="outline" className="h-9" onClick={() => criarCentroCusto(novoCC)} disabled={!novoCC.trim()}>
                  <Plus className="h-3.5 w-3.5 mr-1" /> Criar
                </Button>
              </div>
            </div>
            {costCenters.length === 0 && (
              <Button type="button" size="sm" variant="secondary" className="h-9" onClick={criarPadroes}>
                Criar centros de custo padrão
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Tabela de classificação */}
      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[44px]">
                    <Checkbox checked={selected.size === itens.length && itens.length > 0} onCheckedChange={onToggleAll} />
                  </TableHead>
                  <TableHead className="min-w-[220px]">Item</TableHead>
                  <TableHead className="w-[210px]">Finalidade <span className="text-destructive">*</span></TableHead>
                  <TableHead className="w-[190px]">Destino no sistema</TableHead>
                  <TableHead className="w-[190px]">Centro de custo</TableHead>
                  <TableHead className="w-[200px]">Categoria financeira</TableHead>
                  <TableHead className="w-[200px]">Observações</TableHead>
                  <TableHead className="w-[110px] text-right">Valor</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {itens.map((it, i) => {
                  const c = classifications[i] || {};
                  const def = getFinalidade(c.finalidade);
                  const temRateio = (c.rateio?.length ?? 0) > 0;
                  return (
                    <TableRow key={i} className={selected.has(i) ? "bg-muted/50" : undefined}>
                      <TableCell><Checkbox checked={selected.has(i)} onCheckedChange={() => onToggle(i)} /></TableCell>
                      <TableCell className="text-xs">
                        <div className="font-medium">{it.descricao}</div>
                        <div className="text-muted-foreground">{it.codigo ? `Cód. ${it.codigo}` : ""}</div>
                      </TableCell>
                      <TableCell>
                        <Select value={c.finalidade || ""} onValueChange={(v) => applyFinalidade([i], v as Finalidade)}>
                          <SelectTrigger className={`h-8 text-xs ${!def ? "border-destructive/60" : ""}`}>
                            <SelectValue placeholder="Selecionar…" />
                          </SelectTrigger>
                          <SelectContent className="max-h-[60vh] w-auto min-w-[300px] max-w-[min(420px,90vw)]">
                            {FINALIDADES.map((f) => <SelectItem key={f.value} value={f.value} className="text-xs whitespace-normal">{f.label}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">{def?.destino ?? "—"}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1">
                          <Select
                            value={temRateio ? "" : c.costCenterId ?? ""}
                            onValueChange={(v) => onChange(i, { ...c, costCenterId: v, rateio: [] })}
                            disabled={temRateio}
                          >
                            <SelectTrigger className="h-8 text-xs">
                              <SelectValue placeholder={temRateio ? "Rateado" : "Selecionar…"} />
                            </SelectTrigger>
                            <SelectContent className="max-h-72">
                              {costCenters.map((cc) => <SelectItem key={cc.id} value={cc.id}>{cc.nome}</SelectItem>)}
                            </SelectContent>
                          </Select>
                          <Button
                            type="button" size="icon" variant="ghost" className="h-8 w-8 shrink-0"
                            title="Ratear entre centros de custo"
                            onClick={() => setRateioIdx(i)}
                          >
                            <SplitSquareHorizontal className={`h-3.5 w-3.5 ${temRateio ? "text-primary" : ""}`} />
                          </Button>
                        </div>
                        {temRateio && (
                          <div className="mt-1 text-[10px] text-muted-foreground">
                            {c.rateio!.map((r) => `${costCenters.find((x) => x.id === r.costCenterId)?.nome ?? "?"} ${r.percentual}%`).join(" · ")}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <Select value={c.financialCategoryId ?? ""} onValueChange={(v) => onChange(i, { ...c, financialCategoryId: v })}>
                          <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Selecionar…" /></SelectTrigger>
                          <SelectContent className="max-h-72">
                            {categories.map((cat) => <SelectItem key={cat.id} value={cat.id}>{cat.nome}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell>
                        <Input
                          value={c.observacoes ?? ""}
                          onChange={(e) => onChange(i, { ...c, observacoes: e.target.value })}
                          placeholder="Motivo, setor, projeto…"
                          className="h-8 text-xs"
                        />
                      </TableCell>
                      <TableCell className="text-right text-xs font-medium">{formatCurrency(it.valorTotal)}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Observação geral */}
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">Observação geral da importação</CardTitle></CardHeader>
        <CardContent>
          <Textarea
            value={observacaoGeral}
            onChange={(e) => onObservacaoGeralChange(e.target.value)}
            placeholder="Informações gerais desta nota para o financeiro e para o armazém…"
            rows={2}
          />
        </CardContent>
      </Card>

      {/* Resumo */}
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">Resumo da classificação</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div>
            <p className="font-semibold mb-1">Por destino</p>
            {RESUMO_GRUPOS.filter((g) => (resumo.porGrupo.get(g.grupo) ?? 0) > 0).map((g) => (
              <div key={g.grupo} className="flex justify-between border-b border-border/50 py-0.5">
                <span className="text-muted-foreground">{g.label}</span>
                <span className="font-medium">{formatCurrency(resumo.porGrupo.get(g.grupo) || 0)}</span>
              </div>
            ))}
            {resumo.semClassificacao > 0 && (
              <div className="flex justify-between py-0.5 text-destructive">
                <span className="flex items-center gap-1"><AlertTriangle className="h-3 w-3" /> Sem classificação</span>
                <span className="font-medium">{formatCurrency(resumo.semClassificacao)}</span>
              </div>
            )}
            <div className="flex justify-between pt-1 mt-1 border-t font-semibold">
              <span>Total da nota</span><span>{formatCurrency(resumo.total)}</span>
            </div>
          </div>
          <div>
            <p className="font-semibold mb-1">Por centro de custo</p>
            {Array.from(resumo.porCC.entries()).map(([nome, v]) => (
              <div key={nome} className="flex justify-between border-b border-border/50 py-0.5">
                <span className="text-muted-foreground">{nome}</span><span className="font-medium">{formatCurrency(v)}</span>
              </div>
            ))}
            {resumo.porCC.size === 0 && <p className="text-muted-foreground">Nenhum centro de custo informado.</p>}
          </div>
          <div>
            <p className="font-semibold mb-1">Por categoria financeira</p>
            {Array.from(resumo.porCat.entries()).map(([nome, v]) => (
              <div key={nome} className="flex justify-between border-b border-border/50 py-0.5">
                <span className="text-muted-foreground">{nome}</span><span className="font-medium">{formatCurrency(v)}</span>
              </div>
            ))}
            {resumo.porCat.size === 0 && <p className="text-muted-foreground">Nenhuma categoria informada.</p>}
            <p className="font-semibold mt-3 mb-1">Por finalidade</p>
            {Array.from(resumo.porFinalidade.entries()).map(([nome, v]) => (
              <div key={nome} className="flex justify-between border-b border-border/50 py-0.5">
                <span className="text-muted-foreground">{nome}</span><span className="font-medium">{formatCurrency(v)}</span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <RateioDialog
        open={rateioIdx !== null}
        onOpenChange={(o) => !o && setRateioIdx(null)}
        item={rateioIdx !== null ? itens[rateioIdx] : null}
        costCenters={costCenters}
        value={rateioIdx !== null ? classifications[rateioIdx]?.rateio ?? [] : []}
        onSave={(rateio) => {
          if (rateioIdx === null) return;
          const atual = classifications[rateioIdx] || {};
          onChange(rateioIdx, { ...atual, rateio, costCenterId: rateio.length > 0 ? null : atual.costCenterId ?? null });
          setRateioIdx(null);
        }}
      />
    </div>
  );
}

function RateioDialog({
  open, onOpenChange, item, costCenters, value, onSave,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  item: Item | null;
  costCenters: CostCenter[];
  value: { costCenterId: string; percentual: number }[];
  onSave: (v: { costCenterId: string; percentual: number }[]) => void;
}) {
  const [rows, setRows] = useState<{ costCenterId: string; percentual: number }[]>(value);
  const [modo, setModo] = useState<"percentual" | "valor">("percentual");
  const [key, setKey] = useState(0);
  const total = item?.valorTotal ?? 0;

  // reinicia quando abre
  if (open && key === 0) { setKey(1); setRows(value.length ? value : [{ costCenterId: "", percentual: 100 }]); }
  if (!open && key === 1) setKey(0);

  const soma = rows.reduce((s, r) => s + (Number(r.percentual) || 0), 0);
  const somaValor = rows.reduce((s, r) => s + (total * (Number(r.percentual) || 0)) / 100, 0);
  const valido = Math.abs(soma - 100) <= 0.01 && rows.every((r) => r.costCenterId);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Rateio por centro de custo</DialogTitle>
        </DialogHeader>
        <p className="text-xs text-muted-foreground">
          {item?.descricao} — {formatCurrency(total)}
        </p>
        <div className="flex gap-2">
          <Button type="button" size="sm" variant={modo === "percentual" ? "default" : "outline"} onClick={() => setModo("percentual")}>Por %</Button>
          <Button type="button" size="sm" variant={modo === "valor" ? "default" : "outline"} onClick={() => setModo("valor")}>Por valor</Button>
        </div>
        <div className="space-y-2 max-h-[320px] overflow-auto">
          {rows.map((r, i) => (
            <div key={i} className="flex items-center gap-2">
              <Select value={r.costCenterId} onValueChange={(v) => setRows((p) => p.map((x, j) => (j === i ? { ...x, costCenterId: v } : x)))}>
                <SelectTrigger className="h-9 flex-1"><SelectValue placeholder="Centro de custo…" /></SelectTrigger>
                <SelectContent>
                  {costCenters.map((c) => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}
                </SelectContent>
              </Select>
              {modo === "percentual" ? (
                <Input
                  type="number" step="0.01" className="h-9 w-24 text-right"
                  value={r.percentual}
                  onChange={(e) => setRows((p) => p.map((x, j) => (j === i ? { ...x, percentual: Number(e.target.value) } : x)))}
                />
              ) : (
                <Input
                  type="number" step="0.01" className="h-9 w-28 text-right"
                  value={((total * (Number(r.percentual) || 0)) / 100).toFixed(2)}
                  onChange={(e) => {
                    const v = Number(e.target.value) || 0;
                    const pct = total > 0 ? (v / total) * 100 : 0;
                    setRows((p) => p.map((x, j) => (j === i ? { ...x, percentual: Number(pct.toFixed(4)) } : x)));
                  }}
                />
              )}
              <span className="text-xs text-muted-foreground w-4">{modo === "percentual" ? "%" : ""}</span>
              <Button type="button" size="icon" variant="ghost" className="h-8 w-8" onClick={() => setRows((p) => p.filter((_, j) => j !== i))}>
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          ))}
          <Button type="button" size="sm" variant="outline" onClick={() => setRows((p) => [...p, { costCenterId: "", percentual: 0 }])}>
            <Plus className="h-3.5 w-3.5 mr-1" /> Adicionar centro de custo
          </Button>
        </div>
        <div className={`text-xs ${valido ? "text-emerald-600 dark:text-emerald-400" : "text-destructive"}`}>
          Soma: {soma.toFixed(2)}% · {formatCurrency(somaValor)} (deve totalizar 100% / {formatCurrency(total)})
        </div>
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => { onSave([]); }}>Remover rateio</Button>
          <Button type="button" disabled={!valido} onClick={() => onSave(rows)}>Salvar rateio</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
