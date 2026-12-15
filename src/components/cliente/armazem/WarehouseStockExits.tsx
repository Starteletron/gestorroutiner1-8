import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { format, isToday, isThisWeek, isThisMonth } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  Search,
  PackageMinus,
  Image as ImageIcon,
  ArrowDownToLine,
  Trash2,
  Loader2,
  Package,
  DollarSign,
  TrendingDown,
  Calendar,
  Filter,
} from "lucide-react";

type ExitType = "all" | "saida" | "venda" | "emprestimo" | "kit_componente";

const TYPE_LABELS: Record<string, { label: string; color: string; dot: string }> = {
  saida: {
    label: "Saída",
    color: "bg-rose-500/15 text-rose-300 border-rose-500/30",
    dot: "bg-rose-400",
  },
  venda: {
    label: "Venda",
    color: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    dot: "bg-emerald-400",
  },
  emprestimo: {
    label: "Empréstimo",
    color: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    dot: "bg-amber-400",
  },
  kit_componente: {
    label: "Componente de Kit",
    color: "bg-violet-500/15 text-violet-300 border-violet-500/30",
    dot: "bg-violet-400",
  },
};

const PERIODS = [
  { id: "all", label: "Tudo" },
  { id: "today", label: "Hoje" },
  { id: "week", label: "Semana" },
  { id: "month", label: "Mês" },
] as const;

const formatCurrency = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const WarehouseStockExits = () => {
  const { selectedCompany, companies } = useClient();
  const { theme } = useClientThemeClasses();
  const qc = useQueryClient();
  const [search, setSearch] = usePersistentFilter("WarehouseStockExits:search", "");
  const [typeFilter, setTypeFilter] = usePersistentFilter<ExitType>("WarehouseStockExits:typeFilter", "all");
  const [period, setPeriod] = useState<(typeof PERIODS)[number]["id"]>("all");
  const [toDelete, setToDelete] = useState<any>(null);
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);
  const companyId = selectedCompany?.id;

  const { data: exits = [], isLoading } = useQuery({
    queryKey: ["warehouse-stock-exits", companyId],
    queryFn: async () => {
      if (!companyId) return [];
      const { data, error } = await supabase
        .from("stock_movements")
        .select("id, product_id, type, quantity, notes, created_at, unit_cost, company_id, products(name, sku, image_url)")
        .eq("company_id", companyId)
        .in("type", ["saida", "venda", "emprestimo", "kit_componente"])
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return data || [];
    },
    enabled: !!companyId,
  });

  const deleteMutation = useMutation({
    mutationFn: async (group: any) => {
      const ids: string[] = group.ids || [group.id];
      const totalQty = Math.abs(Number(group.quantity || 0));
      if (group.product_id && totalQty > 0) {
        const { data: prod } = await supabase
          .from("products")
          .select("stock_quantity")
          .eq("id", group.product_id)
          .maybeSingle();
        const current = Number(prod?.stock_quantity || 0);
        await supabase
          .from("products")
          .update({ stock_quantity: current + totalQty, updated_at: new Date().toISOString() })
          .eq("id", group.product_id);
      }
      const { error } = await supabase.from("stock_movements").delete().in("id", ids);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Saída excluída e estoque restaurado");
      qc.invalidateQueries({ queryKey: ["warehouse-stock-exits", companyId] });
      qc.invalidateQueries({ queryKey: ["warehouse-products-stats", companyId] });
      setToDelete(null);
    },
    onError: (e: any) => toast.error("Erro ao excluir: " + (e?.message || "desconhecido")),
  });

  const deleteAllMutation = useMutation({
    mutationFn: async (groups: any[]) => {
      const restoreMap: Record<string, number> = {};
      const allIds: string[] = [];
      groups.forEach((g) => {
        (g.ids || [g.id]).forEach((id: string) => allIds.push(id));
        if (!g.product_id) return;
        restoreMap[g.product_id] = (restoreMap[g.product_id] || 0) + Math.abs(Number(g.quantity || 0));
      });
      const productIds = Object.keys(restoreMap);
      if (productIds.length > 0) {
        const { data: prods } = await supabase
          .from("products")
          .select("id, stock_quantity")
          .in("id", productIds);
        await Promise.all(
          (prods || []).map((p: any) =>
            supabase
              .from("products")
              .update({
                stock_quantity: Number(p.stock_quantity || 0) + (restoreMap[p.id] || 0),
                updated_at: new Date().toISOString(),
              })
              .eq("id", p.id)
          )
        );
      }
      const { error } = await supabase.from("stock_movements").delete().in("id", allIds);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Todas as saídas foram excluídas e o estoque restaurado");
      qc.invalidateQueries({ queryKey: ["warehouse-stock-exits", companyId] });
      qc.invalidateQueries({ queryKey: ["warehouse-products-stats", companyId] });
      setConfirmDeleteAll(false);
    },
    onError: (e: any) => toast.error("Erro ao excluir todas: " + (e?.message || "desconhecido")),
  });

  // Group movements by product+type+notes+company (consolidates repeated entries)
  const grouped = useMemo(() => {
    const map = new Map<string, any>();
    exits.forEach((m: any) => {
      const key = `${m.product_id || "_"}|${m.type}|${m.notes || ""}|${m.company_id}`;
      const existing = map.get(key);
      if (existing) {
        existing.quantity = Number(existing.quantity || 0) + Number(m.quantity || 0);
        existing.count += 1;
        existing.ids.push(m.id);
        if (new Date(m.created_at) > new Date(existing.created_at)) {
          existing.created_at = m.created_at;
        }
      } else {
        map.set(key, { ...m, count: 1, ids: [m.id] });
      }
    });
    return Array.from(map.values()).sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  }, [exits]);

  const filtered = useMemo(() => {
    const t = search.trim().toLowerCase();
    return grouped.filter((m: any) => {
      if (typeFilter !== "all" && m.type !== typeFilter) return false;
      if (period !== "all") {
        const d = new Date(m.created_at);
        if (period === "today" && !isToday(d)) return false;
        if (period === "week" && !isThisWeek(d, { weekStartsOn: 1 })) return false;
        if (period === "month" && !isThisMonth(d)) return false;
      }
      if (!t) return true;
      return (
        m.products?.name?.toLowerCase().includes(t) ||
        m.products?.sku?.toLowerCase().includes(t) ||
        m.notes?.toLowerCase().includes(t)
      );
    });
  }, [grouped, search, typeFilter, period]);

  // KPIs based on filtered list
  const stats = useMemo(() => {
    let totalQty = 0;
    let totalValue = 0;
    const byType: Record<string, number> = {};
    filtered.forEach((m: any) => {
      const qty = Math.abs(Number(m.quantity || 0));
      totalQty += qty;
      totalValue += qty * Number(m.unit_cost || 0);
      byType[m.type] = (byType[m.type] || 0) + qty;
    });
    return { totalQty, totalValue, byType, count: filtered.length };
  }, [filtered]);

  const companyNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    if (selectedCompany) {
      map[selectedCompany.id] = selectedCompany.nome_fantasia || selectedCompany.razao_social || "Empresa";
    }
    (companies || []).forEach((c: any) => {
      map[c.id] = c.nome_fantasia || c.razao_social || "Filial";
    });
    return map;
  }, [selectedCompany, companies]);

  const typeCounts = useMemo(() => {
    const counts: Record<string, number> = { all: grouped.length };
    grouped.forEach((m: any) => {
      counts[m.type] = (counts[m.type] || 0) + 1;
    });
    return counts;
  }, [grouped]);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center gap-2 flex-wrap">
        <PackageMinus className="h-4 w-4 text-primary" />
        <h3 className={cn("font-semibold text-sm", theme.textPrimary)}>
          Produtos que saíram do armazém
        </h3>
        <Badge variant="outline" className="text-[10px]">
          {filtered.length}
        </Badge>
        {filtered.length > 0 && (
          <Button
            variant="outline"
            size="sm"
            className="ml-auto h-7 gap-1.5 text-xs text-rose-400 border-rose-500/30 hover:bg-rose-500/10 hover:text-rose-300"
            onClick={() => setConfirmDeleteAll(true)}
          >
            <Trash2 className="h-3.5 w-3.5" />
            Excluir todos
          </Button>
        )}
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div className={cn("rounded-lg border p-3", theme.cardBg, theme.border)}>
          <div className={cn("flex items-center gap-1.5 text-[10px] uppercase tracking-wider", theme.textSecondary)}>
            <Package className="h-3 w-3" /> Movimentações
          </div>
          <div className={cn("text-xl font-bold mt-1", theme.textPrimary)}>{stats.count}</div>
        </div>
        <div className={cn("rounded-lg border p-3", theme.cardBg, theme.border)}>
          <div className={cn("flex items-center gap-1.5 text-[10px] uppercase tracking-wider", theme.textSecondary)}>
            <TrendingDown className="h-3 w-3" /> Qtd. total
          </div>
          <div className={cn("text-xl font-bold mt-1", theme.textPrimary)}>{stats.totalQty}</div>
        </div>
        <div className={cn("rounded-lg border p-3", theme.cardBg, theme.border)}>
          <div className={cn("flex items-center gap-1.5 text-[10px] uppercase tracking-wider", theme.textSecondary)}>
            <DollarSign className="h-3 w-3" /> Valor (custo)
          </div>
          <div className={cn("text-xl font-bold mt-1", theme.textPrimary)}>
            {formatCurrency(stats.totalValue)}
          </div>
        </div>
        <div className={cn("rounded-lg border p-3", theme.cardBg, theme.border)}>
          <div className={cn("flex items-center gap-1.5 text-[10px] uppercase tracking-wider", theme.textSecondary)}>
            <Calendar className="h-3 w-3" /> Por tipo
          </div>
          <div className="flex flex-wrap gap-1 mt-1.5">
            {Object.entries(stats.byType).length === 0 ? (
              <span className={cn("text-xs", theme.textSecondary)}>—</span>
            ) : (
              Object.entries(stats.byType).map(([t, q]) => {
                const cfg = TYPE_LABELS[t];
                return (
                  <span
                    key={t}
                    className="inline-flex items-center gap-1 text-[10px] font-mono"
                    title={cfg?.label || t}
                  >
                    <span className={cn("w-1.5 h-1.5 rounded-full", cfg?.dot || "bg-slate-400")} />
                    <span className={theme.textPrimary}>{q}</span>
                  </span>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className={cn("absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4", theme.textSecondary)} />
          <Input
            placeholder="Buscar por produto, SKU ou observação..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <div className="flex gap-1 flex-wrap">
          {PERIODS.map((p) => (
            <Button
              key={p.id}
              variant={period === p.id ? "default" : "outline"}
              size="sm"
              className="h-9 text-xs"
              onClick={() => setPeriod(p.id)}
            >
              {p.label}
            </Button>
          ))}
        </div>
      </div>

      {/* Type chips */}
      <div className="flex items-center gap-1.5 flex-wrap">
        <Filter className={cn("h-3.5 w-3.5", theme.textSecondary)} />
        {(["all", "saida", "venda", "emprestimo", "kit_componente"] as ExitType[]).map((t) => {
          const cfg = t === "all" ? null : TYPE_LABELS[t];
          const active = typeFilter === t;
          return (
            <button
              key={t}
              onClick={() => setTypeFilter(t)}
              className={cn(
                "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] transition",
                active
                  ? "bg-primary/20 border-primary/40 text-primary"
                  : cn(theme.cardBg, theme.border, theme.textSecondary, "hover:opacity-80")
              )}
            >
              {cfg && <span className={cn("w-1.5 h-1.5 rounded-full", cfg.dot)} />}
              {t === "all" ? "Todos" : cfg?.label}
              <span className="opacity-60">{typeCounts[t] || 0}</span>
            </button>
          );
        })}
      </div>

      {/* List */}
      {isLoading ? (
        <div className={cn("text-center py-8 text-sm", theme.textSecondary)}>Carregando...</div>
      ) : filtered.length === 0 ? (
        <div className={cn("text-center py-12", theme.textSecondary)}>
          <ArrowDownToLine className="h-10 w-10 mx-auto mb-2 opacity-40" />
          <p className="text-sm">Nenhuma saída registrada</p>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((m: any) => {
            const t = TYPE_LABELS[m.type] || {
              label: m.type,
              color: "bg-slate-500/15 text-slate-300 border-slate-500/30",
              dot: "bg-slate-400",
            };
            const qty = Math.abs(Number(m.quantity || 0));
            const unitCost = Number(m.unit_cost || 0);
            const totalVal = qty * unitCost;
            return (
              <div
                key={m.id}
                className={cn(
                  "group border rounded-lg p-3 flex items-start gap-3 transition hover:border-primary/30",
                  theme.cardBg,
                  theme.border
                )}
              >
                <div
                  className={cn(
                    "shrink-0 w-14 h-14 rounded-lg overflow-hidden flex items-center justify-center relative",
                    theme.mutedBg
                  )}
                >
                  {m.products?.image_url ? (
                    <img src={m.products.image_url} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <ImageIcon className={cn("h-5 w-5 opacity-40", theme.textSecondary)} />
                  )}
                  <span
                    className={cn(
                      "absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full ring-2 ring-background",
                      t.dot
                    )}
                  />
                </div>
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className={cn("font-semibold text-sm break-words", theme.textPrimary)} title={m.products?.name || undefined}>
                      {m.products?.name || "Produto removido"}
                    </h4>
                    <Badge variant="outline" className={cn("text-[10px] border", t.color)}>
                      {t.label}
                    </Badge>
                    <Badge variant="outline" className="text-[10px] border-white/10 opacity-70">
                      {companyNameMap[m.company_id] || "Unidade"}
                    </Badge>
                    {m.count > 1 && (
                      <Badge variant="outline" className="text-[10px]">
                        {m.count}× agrupadas
                      </Badge>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                    <span className={cn("font-mono", theme.textSecondary)}>
                      Qtd: <strong className={theme.textPrimary}>{qty}</strong>
                    </span>
                    {unitCost > 0 && (
                      <span className={cn("font-mono", theme.textSecondary)}>
                        Custo unit.: <strong className={theme.textPrimary}>{formatCurrency(unitCost)}</strong>
                      </span>
                    )}
                    {totalVal > 0 && (
                      <span className={cn("font-mono", theme.textSecondary)}>
                        Total: <strong className="text-emerald-400">{formatCurrency(totalVal)}</strong>
                      </span>
                    )}
                    {m.products?.sku && (
                      <span className={cn("font-mono", theme.textSecondary)}>
                        SKU: <strong className={theme.textPrimary}>{m.products.sku}</strong>
                      </span>
                    )}
                  </div>
                  {m.notes && (
                    <div className={cn("text-xs opacity-80 whitespace-pre-wrap break-words", theme.textSecondary)}>
                      {m.notes}
                    </div>
                  )}
                  <div className={cn("text-[11px] opacity-70 flex items-center gap-1", theme.textSecondary)}>
                    <Calendar className="h-3 w-3" />
                    {format(new Date(m.created_at), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="shrink-0 h-8 w-8 p-0 text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 opacity-0 group-hover:opacity-100 transition"
                  onClick={() => setToDelete(m)}
                  title="Excluir saída"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            );
          })}
        </div>
      )}

      <AlertDialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir esta saída?</AlertDialogTitle>
            <AlertDialogDescription>
              A movimentação <strong>{toDelete?.products?.name}</strong> (Qtd: {toDelete?.quantity}) será
              removida e o estoque do produto será restaurado. Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                if (toDelete) deleteMutation.mutate(toDelete);
              }}
              disabled={deleteMutation.isPending}
              className="bg-rose-500 hover:bg-rose-600"
            >
              {deleteMutation.isPending && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmDeleteAll} onOpenChange={setConfirmDeleteAll}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir todas as saídas?</AlertDialogTitle>
            <AlertDialogDescription>
              Todas as <strong>{filtered.length}</strong> movimentações listadas serão removidas e o
              estoque dos produtos será restaurado. Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteAllMutation.isPending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                deleteAllMutation.mutate(filtered);
              }}
              disabled={deleteAllMutation.isPending}
              className="bg-rose-500 hover:bg-rose-600"
            >
              {deleteAllMutation.isPending && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              Excluir todas
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default WarehouseStockExits;
