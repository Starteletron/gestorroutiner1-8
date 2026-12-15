import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import {
  Barcode,
  Check,
  ChevronDown,
  ChevronRight,
  Layers,
  Search,
  ShieldQuestion,
  X,
} from "lucide-react";
import { toast } from "sonner";

export interface SnConfirmItem {
  /** chave única do item (id da linha ou product_id) */
  key: string;
  product_id: string;
  product_name: string;
  quantity: number;
  serial_number_ids: string[];
  components?: any[];
  component_selections?: Record<string, string[]>;
}


export interface SerialOption {
  id: string;
  serial_number: string;
  origem: "produto" | "controle_sn";
  status?: string | null;
  /** nome do produto ao qual o SN está associado (quando houver) */
  produto?: string | null;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  companyIds: string[];
  items: SnConfirmItem[];
  title?: string;
  description?: string;
  confirmLabel?: string;
  onConfirm: (selections: Record<string, string[]>, componentSelections?: Record<string, Record<string, string[]>>) => void;
}


const normalize = (v?: string | null) =>
  (v || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const tokens = (v?: string | null) => normalize(v).split(" ").filter((t) => t.length > 2);

/** Similaridade simples por sobreposição de palavras (0 a 1). */
const nameScore = (a?: string | null, b?: string | null) => {
  const na = normalize(a);
  const nb = normalize(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  if (na.includes(nb) || nb.includes(na)) return 0.9;
  const ta = tokens(a);
  const tb = tokens(b);
  if (ta.length === 0 || tb.length === 0) return 0;
  const setB = new Set(tb);
  const hits = ta.filter((t) => setB.has(t)).length;
  return hits / Math.max(ta.length, tb.length);
};

/** Busca paginada (contorna o limite padrão de 1000 linhas). */
async function fetchAll(build: (from: number, to: number) => any) {
  const page = 1000;
  let from = 0;
  const all: any[] = [];
  // máximo de 10 páginas para segurança
  for (let i = 0; i < 10; i++) {
    const { data, error } = await build(from, from + page - 1);
    if (error) break;
    all.push(...(data || []));
    if (!data || data.length < page) break;
    from += page;
  }
  return all;
}

/**
 * Pergunta, item a item, se existem Números de Série que saem junto com o produto.
 * Cada item recebe: SNs do próprio produto, SNs do Controle de SN vinculados ao
 * produto (por id ou por nome semelhante) e, opcionalmente, toda a base disponível.
 */
const ExpeditionSnConfirmDialog = ({
  open,
  onOpenChange,
  companyIds,
  items,
  title = "Números de Série da saída",
  description = "Alguns produtos estão sem SN informado. Confirme se há SNs que saem junto com cada produto.",
  confirmLabel = "Confirmar e continuar",
  onConfirm,
}: Props) => {
  const [selections, setSelections] = useState<Record<string, string[]>>({});
  const [componentSelections, setComponentSelections] = useState<Record<string, Record<string, string[]>>>({});
  const [semSn, setSemSn] = useState<Record<string, boolean>>({});

  const [search, setSearch] = useState<Record<string, string>>({});
  const [showAll, setShowAll] = useState<Record<string, boolean>>({});
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [productFilter, setProductFilter] = useState("");

  useEffect(() => {
    if (open) {
      const init: Record<string, string[]> = {};
      const compInit: Record<string, Record<string, string[]>> = {};
      const exp: Record<string, boolean> = {};
      const all: Record<string, boolean> = {};
      items.forEach((i) => {
        init[i.key] = i.serial_number_ids || [];
        compInit[i.key] = i.component_selections || {};
        exp[i.key] = items.length <= 6;
        all[i.key] = true; // Força "Ver toda a base" por padrão como solicitado
      });
      setSelections(init);
      setComponentSelections(compInit);
      setSemSn({});
      setSearch({});
      setShowAll(all);
      setExpanded(exp);
      setProductFilter("");
    }
  }, [open, items]);


  const productIds = useMemo(
    () => Array.from(new Set(items.map((i) => i.product_id).filter(Boolean))),
    [items]
  );
  const itemsKey = useMemo(() => items.map((i) => `${i.key}:${i.product_id}`).join("|"), [items]);

  const { data, isLoading } = useQuery({
    queryKey: ["sn-confirm-options", companyIds.join(","), itemsKey],
    queryFn: async () => {
      const byProduct: Record<string, SerialOption[]> = {};
      const pool: SerialOption[] = [];
      if (companyIds.length === 0) return { byProduct, pool };

      // 1) SNs agregados aos produtos
      if (productIds.length > 0) {
        const rows = await fetchAll((from, to) =>
          supabase
            .from("product_serial_numbers")
            .select("id, product_id, serial_number, status")
            .in("company_id", companyIds)
            .in("product_id", productIds)
            .in("status", ["disponivel", "em_kit"])
            .order("serial_number")
            .range(from, to)
        );
        rows.forEach((s: any) => {
          if (!byProduct[s.product_id]) byProduct[s.product_id] = [];
          byProduct[s.product_id].push({
            id: s.id,
            serial_number: s.serial_number,
            status: s.status,
            origem: "produto",
          });
        });
      }

      // 2) Base do Controle de SN (avulsos e vinculados)
      const standalone = await fetchAll((from, to) =>
        supabase
          .from("standalone_serials")
          .select("id, product_id, product_name, serial_number, status")
          .in("company_id", companyIds)
          .eq("status", "disponivel")
          .order("serial_number")
          .range(from, to)
      );

      standalone.forEach((s: any) => {
        const option: SerialOption = {
          id: s.id,
          serial_number: s.serial_number,
          status: s.status,
          origem: "controle_sn",
          produto: s.product_name || null,
        };
        
        pool.push(option);

        // Se tiver product_id, adiciona especificamente a esse produto
        if (s.product_id) {
          if (!byProduct[s.product_id]) byProduct[s.product_id] = [];
          byProduct[s.product_id].push(option);
        }
        
        // Também oferecemos SNs do controle para produtos que correspondam pelo nome
        items.forEach(item => {
          if (s.product_name && item.product_name && 
              s.product_name.trim().toLowerCase() === item.product_name.trim().toLowerCase()) {
            if (!byProduct[item.product_id]) byProduct[item.product_id] = [];
            // Evita duplicatas se o ID já estava lá
            if (!byProduct[item.product_id].some(o => o.id === s.id)) {
              byProduct[item.product_id].push(option);
            }
          }
        });
      });

      return { byProduct, pool };
    },
    enabled: open && companyIds.length > 0,
  });

  const byProduct = data?.byProduct || {};
  const pool = data?.pool || [];

  /** SNs sugeridos para cada item (produto + controle por id + nome semelhante). */
  const suggestionsByKey = useMemo(() => {
    const map: Record<string, SerialOption[]> = {};
    items.forEach((item) => {
      const list: SerialOption[] = [...(byProduct[item.product_id] || [])];
      pool.forEach((o) => {
        if (list.some((x) => x.id === o.id)) return;
        if (nameScore(item.product_name, o.produto) >= 0.6) list.push(o);
      });
      const seen = new Set<string>();
      map[item.key] = list.filter((o) => (seen.has(o.id) ? false : (seen.add(o.id), true)));
    });
    return map;
  }, [items, byProduct, pool]);

  const usedElsewhere = useMemo(() => {
    const m: Record<string, string> = {};
    Object.entries(selections).forEach(([k, ids]) => ids.forEach((id) => (m[id] = k)));
    return m;
  }, [selections]);

  const optionsFor = (item: SnConfirmItem) =>
    showAll[item.key] ? mergeUnique(suggestionsByKey[item.key] || [], pool) : suggestionsByKey[item.key] || [];

  const toggle = (item: SnConfirmItem, serialId: string) => {
    setSelections((prev) => {
      const current = prev[item.key] || [];
      if (current.includes(serialId)) {
        return { ...prev, [item.key]: current.filter((s) => s !== serialId) };
      }
      return { ...prev, [item.key]: [...current, serialId] };
    });
    setSemSn((prev) => ({ ...prev, [item.key]: false }));
  };

  const selectFirstAvailable = (item: SnConfirmItem, list: SerialOption[]) => {
    setSelections((prev) => {
      const current = [...(prev[item.key] || [])];
      for (const o of list) {
        if (current.includes(o.id)) continue;
        if (usedElsewhere[o.id] && usedElsewhere[o.id] !== item.key) continue;
        current.push(o.id);
      }
      return { ...prev, [item.key]: current };
    });
    setSemSn((prev) => ({ ...prev, [item.key]: false }));
  };

  const visibleItems = useMemo(() => {
    const term = normalize(productFilter);
    if (!term) return items;
    return items.filter((i) => normalize(i.product_name).includes(term));
  }, [items, productFilter]);

  const pending = items.filter((i) => {
    const sel = selections[i.key] || [];
    // Se o item já tem SNs vinculados (vindo da NF/venda), não é mais pendente
    if (i.serial_number_ids && i.serial_number_ids.length > 0) return false;
    if ((suggestionsByKey[i.key] || []).length === 0) return false; // sem sugestão, nada a responder
    return sel.length === 0 && !semSn[i.key];
  });

  const resolvedCount = items.length - pending.length;

  const handleConfirm = () => {
    if (pending.length > 0) return;
    onConfirm(selections, componentSelections);
  };



  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[90dvh] max-h-[90dvh] max-w-3xl flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldQuestion className="h-5 w-5" /> {title}
          </DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="h-8 pl-7 text-xs"
              placeholder="Filtrar produtos desta saída..."
              value={productFilter}
              onChange={(e) => setProductFilter(e.target.value)}
            />
          </div>
          <Badge variant="secondary" className="font-normal">
            {resolvedCount}/{items.length} respondidos
          </Badge>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 text-xs"
            onClick={() => {
              const all = Object.fromEntries(items.map((i) => [i.key, true]));
              const anyClosed = items.some((i) => !expanded[i.key]);
              setExpanded(anyClosed ? all : {});
            }}
          >
            {items.some((i) => !expanded[i.key]) ? "Expandir todos" : "Recolher todos"}
          </Button>
        </div>

        <div className="min-h-0 flex-1 -mx-2 overflow-y-auto overscroll-y-auto px-2 pr-3">
          <div className="space-y-3 py-1">
            {isLoading && (
              <p className="py-6 text-center text-sm text-muted-foreground">Carregando SNs...</p>
            )}
            {!isLoading && visibleItems.length === 0 && (
              <p className="py-6 text-center text-sm text-muted-foreground">
                Nenhum produto encontrado com esse filtro.
              </p>
            )}
            {!isLoading &&
              visibleItems.map((item) => {
                const opts = optionsFor(item);
                const suggested = suggestionsByKey[item.key] || [];
                const sel = selections[item.key] || [];
                const term = (search[item.key] || "").trim().toLowerCase();
                const filtered = term
                  ? opts.filter(
                      (o) =>
                        o.serial_number.toLowerCase().includes(term) ||
                        (o.produto || "").toLowerCase().includes(term)
                    )
                  : opts;
                const isOpen = expanded[item.key] ?? false;
                const done = sel.length > 0 || semSn[item.key] || suggested.length === 0;

                return (
                  <div
                    key={item.key}
                    className={cn(
                      "rounded-lg border",
                      done ? "border-border" : "border-amber-500/50"
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => setExpanded((p) => ({ ...p, [item.key]: !isOpen }))}
                      className="flex w-full items-center justify-between gap-3 p-3 text-left"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        {isOpen ? (
                          <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
                        ) : (
                          <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                        )}
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{item.product_name}</p>
                          <p className="text-xs text-muted-foreground">
                            Qtd: {item.quantity} • {sel.length} SN selecionado(s) •{" "}
                            {suggested.length} disponível(is)
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {semSn[item.key] && (
                          <Badge variant="outline" className="text-[10px]">
                            Sem SN
                          </Badge>
                        )}
                        {sel.length > 0 && (
                          <Badge className="gap-1 text-[10px]">
                            <Check className="h-3 w-3" /> {sel.length}/{item.quantity}
                          </Badge>
                        )}
                        {!done && (
                          <Badge variant="outline" className="border-amber-500/60 text-[10px] text-amber-500">
                            Pendente
                          </Badge>
                        )}
                      </div>
                    </button>

                    {isOpen && (
                      <div className="border-t p-3 pt-2">
                        <div className="flex flex-wrap gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant={semSn[item.key] ? "default" : "outline"}
                            className="h-7 text-xs"
                            onClick={() => {
                              setSemSn((p) => ({ ...p, [item.key]: !p[item.key] }));
                              setSelections((p) => ({ ...p, [item.key]: [] }));
                            }}
                          >
                            <X className="mr-1 h-3.5 w-3.5" /> Não há SN para sair
                          </Button>
                          {opts.length > 0 && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs"
                              onClick={() => selectFirstAvailable(item, filtered)}
                            >
                              <Check className="mr-1 h-3.5 w-3.5" /> Selecionar todos os visíveis
                            </Button>
                          )}
                          {sel.length > 0 && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-7 text-xs"
                              onClick={() => setSelections((p) => ({ ...p, [item.key]: [] }))}
                            >
                              Limpar
                            </Button>
                          )}
                          <Button
                            type="button"
                            size="sm"
                            variant={showAll[item.key] ? "secondary" : "ghost"}
                            className="h-7 text-xs"
                            onClick={() => setShowAll((p) => ({ ...p, [item.key]: !p[item.key] }))}
                          >
                            <Layers className="mr-1 h-3.5 w-3.5" />
                            {showAll[item.key] ? "Só os sugeridos" : "Ver toda a base de SN"}
                          </Button>
                        </div>

                        {opts.length === 0 ? (
                          <p className="mt-2 text-xs text-muted-foreground">
                            Nenhum SN sugerido para este produto. Use "Ver toda a base de SN" para
                            escolher manualmente ou siga sem SN.
                          </p>
                        ) : (
                          !semSn[item.key] && (
                            <div className="mt-3 space-y-2">
                              <div className="relative">
                                <Search className="absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                                <Input
                                  className="h-8 pl-7 text-xs"
                                  placeholder="Buscar SN ou produto..."
                                  value={search[item.key] || ""}
                                  onChange={(e) =>
                                    setSearch((p) => ({ ...p, [item.key]: e.target.value }))
                                  }
                                />
                              </div>
                              <div className="max-h-52 space-y-1 overflow-y-auto rounded-md border p-2">
                                {filtered.length === 0 && (
                                  <p className="py-2 text-center text-xs text-muted-foreground">
                                    Nenhum SN encontrado.
                                  </p>
                                )}
                                {filtered.slice(0, 300).map((o) => {
                                  const checked = sel.includes(o.id);
                                  const takenBy = usedElsewhere[o.id];
                                  const taken = !checked && takenBy && takenBy !== item.key;
                                  const blocked =
                                    !checked && !!taken;
                                  const isSelectedInExpedition = item.serial_number_ids.includes(o.id);

                                  return (
                                    <label
                                      key={o.id}
                                      className={cn(
                                        "flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-xs hover:bg-muted",
                                        blocked && "cursor-not-allowed opacity-50"
                                      )}
                                    >
                                      <Checkbox
                                        checked={checked}
                                        disabled={blocked || isSelectedInExpedition}
                                        onCheckedChange={() => toggle(item, o.id)}
                                      />
                                      <Barcode className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                                      <span className="font-mono">{o.serial_number}</span>
                                      {o.produto && (
                                        <span className="truncate text-[10px] text-muted-foreground">
                                          {o.produto}
                                        </span>
                                      )}
                                      <span className="ml-auto flex shrink-0 items-center gap-1">
                                        {isSelectedInExpedition && (
                                          <Badge variant="secondary" className="text-[10px] bg-sky-500/10 text-sky-500 border-sky-500/20">
                                            Já vinculado à NF
                                          </Badge>
                                        )}
                                        {taken && (
                                          <Badge variant="outline" className="text-[10px]">
                                            Em outro item
                                          </Badge>
                                        )}
                                        {o.status === "em_kit" && (
                                          <Badge variant="outline" className="text-[10px]">
                                            Em kit
                                          </Badge>
                                        )}
                                        <Badge variant="outline" className="text-[10px]">
                                          {o.origem === "controle_sn" ? "Controle de SN" : "Produto"}
                                        </Badge>
                                      </span>
                                    </label>
                                  );
                                })}
                                {filtered.length > 300 && (
                                  <p className="py-1 text-center text-[10px] text-muted-foreground">
                                    Mostrando 300 de {filtered.length}. Refine a busca.
                                  </p>
                                )}
                              </div>
                            </div>
                          )
                        )}

                        {/* Componentes do Kit */}
                        {item.components && item.components.length > 0 && !semSn[item.key] && (
                          <div className="mt-4 space-y-3 rounded-md border border-dashed p-3 bg-muted/20">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-blue-500 flex items-center gap-1">
                              <Layers className="h-3 w-3" /> Componentes do Kit/Conjunto
                            </p>
                            {item.components.map((comp) => {
                              const totalNeeded = comp.quantity * item.quantity;
                              const compSns = componentSelections[item.key]?.[comp.product_id || comp.local_id] || [];
                              const compAvailable = byProduct[comp.product_id] || [];
                              const isCompDone = compSns.length >= totalNeeded || !comp.product_id;

                              return (
                                <div key={comp.product_id || comp.local_id} className="space-y-2 border-b border-white/5 pb-2 last:border-0 last:pb-0">
                                  <div className="flex items-center justify-between">
                                    <div className="flex flex-col">
                                      <span className="text-xs font-medium">{comp.product_name}</span>
                                      <span className="text-[9px] text-muted-foreground">Necessário: {totalNeeded} {comp.product_unit || 'un'}</span>
                                    </div>
                                    <Badge variant={isCompDone ? "secondary" : "outline"} className={cn("text-[10px]", !isCompDone && "text-amber-500 border-amber-500/30")}>
                                      {compSns.length}/{totalNeeded} SNs
                                    </Badge>
                                  </div>

                                  {comp.product_id && (
                                    <div className="max-h-32 space-y-1 overflow-y-auto rounded-md border p-1.5 bg-background/50">
                                      {compAvailable.length === 0 ? (
                                        <p className="py-1 text-center text-[9px] text-muted-foreground">Sem SNs no estoque</p>
                                      ) : (
                                        compAvailable.map(sn => {
                                          const checked = compSns.includes(sn.id);
                                          const blocked = false; // Removido limite de quantidade por componente
                                          return (
                                            <label key={sn.id} className={cn("flex cursor-pointer items-center gap-2 rounded px-1.5 py-0.5 text-[10px] hover:bg-muted", blocked && "opacity-50 cursor-not-allowed")}>
                                              <Checkbox 
                                                checked={checked} 
                                                disabled={blocked}
                                                onCheckedChange={() => {
                                                  const next = checked ? compSns.filter(id => id !== sn.id) : [...compSns, sn.id];
                                                  setComponentSelections(prev => ({
                                                    ...prev,
                                                    [item.key]: {
                                                      ...(prev[item.key] || {}),
                                                      [comp.product_id]: next
                                                    }
                                                  }));
                                                }}
                                                className="h-3 w-3"
                                              />
                                              <span className="font-mono">{sn.serial_number}</span>
                                              <Badge variant="outline" className="ml-auto text-[8px] h-3.5 opacity-60">
                                                {sn.origem === 'controle_sn' ? 'Controle' : 'Estoque'}
                                              </Badge>
                                            </label>
                                          );
                                        })
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );

              })}
          </div>
        </div>

        <DialogFooter className="flex-col items-stretch gap-2 sm:flex-row sm:items-center sm:justify-between">
          {pending.length > 0 && (
            <p className="text-xs text-destructive">
              Responda todos os produtos: {pending.length} pendente(s).
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button onClick={handleConfirm} disabled={pending.length > 0}>
              {confirmLabel}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

function mergeUnique(a: SerialOption[], b: SerialOption[]) {
  const seen = new Set(a.map((o) => o.id));
  return [...a, ...b.filter((o) => (seen.has(o.id) ? false : (seen.add(o.id), true)))];
}

export default ExpeditionSnConfirmDialog;
