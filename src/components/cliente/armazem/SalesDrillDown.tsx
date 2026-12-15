import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { format, parseISO } from "date-fns";
import { Package, TrendingUp, Info, ShoppingBag } from "lucide-react";

interface SalesDrillDownProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  data: any[];
  items: any[];
}

const fmtBRL = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export const SalesDrillDown = ({ open, onOpenChange, title, data, items }: SalesDrillDownProps) => {
  const { theme, isDark } = useClientThemeClasses();
  const [activeTab, setActiveTab] = useState("transacoes");

  const drillStats = useMemo(() => {
    // ABC Analysis — key by SKU when available, name fallback
    const prodMap: Record<string, { name: string; qtd: number; valor: number; custo: number; lucro: number; margem: number; sku?: string; isNew?: boolean }> = {};
    items.forEach((it: any) => {
      const name = it.product_name || it.products?.name || it.product_description || "—";
      const sku = it.products?.sku || it.sku || it.product_code;
      const key = sku ? `sku:${sku}` : `name:${name}`;
      const qty = Number(it.quantity) || 0;
      const unitPrice = Number(it.products?.price) || Number(it.valor_unitario) || Number(it.unit_price) || 0;
      const unitCost = Number(it.products?.cost) || 0;
      const lineRevenue = Number(it.total_price) || qty * unitPrice;

      prodMap[key] ||= { name, qtd: 0, valor: 0, custo: 0, lucro: 0, margem: 0, sku, isNew: !!it.isNew };
      prodMap[key].qtd += qty;
      prodMap[key].valor += lineRevenue;
      prodMap[key].custo += qty * unitCost;
      if (it.isNew) prodMap[key].isNew = true;
    });

    Object.values(prodMap).forEach(p => {
      p.lucro = p.valor - p.custo;
      p.margem = p.valor > 0 ? (p.lucro / p.valor) * 100 : 0;
    });

    const sortedByValor = Object.values(prodMap).sort((a, b) => b.valor - a.valor);
    const totalValor = sortedByValor.reduce((s, p) => s + p.valor, 0);

    let accValor = 0;
    const abc = sortedByValor.map((p) => {
      accValor += p.valor;
      const pct = totalValor > 0 ? (accValor / totalValor) * 100 : 0;
      let curve = "C";
      if (pct <= 70) curve = "A";
      else if (pct <= 90) curve = "B";

      return { ...p, curve, share: totalValor > 0 ? (p.valor / totalValor) * 100 : 0 };
    });

    return { abc, totalValor };
  }, [items]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn("max-w-4xl max-h-[90vh] overflow-hidden flex flex-col p-0 gap-0", isDark ? "bg-[#0a0a0a] border-white/10" : "bg-white border-slate-200")}>
        <DialogHeader className="p-6 pb-2 border-b border-white/5">
          <DialogTitle className={cn("text-lg font-bold flex items-center gap-2", theme.textPrimary)}>
            <div className="w-8 h-8 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
              <TrendingUp className="h-4 w-4" />
            </div>
            {title}
          </DialogTitle>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto p-6 pt-2">
          <Tabs value={activeTab} onValueChange={setActiveTab} className="flex flex-col">
            <TabsList className={cn("bg-transparent border-b border-white/5 w-full justify-start rounded-none h-auto p-0 mb-4 gap-4 sticky top-0 z-10", isDark ? "bg-[#0a0a0a]" : "bg-white")}>
              <TabsTrigger value="transacoes" className="rounded-none border-b-2 border-transparent data-[state=active]:border-emerald-500 bg-transparent px-2 py-2 text-xs font-semibold uppercase tracking-wider transition-none shadow-none">
                Transações ({data.length})
              </TabsTrigger>
              <TabsTrigger value="produtos" className="rounded-none border-b-2 border-transparent data-[state=active]:border-indigo-500 bg-transparent px-2 py-2 text-xs font-semibold uppercase tracking-wider transition-none shadow-none">
                Curva ABC de Produtos
              </TabsTrigger>
              <TabsTrigger value="margem" className="rounded-none border-b-2 border-transparent data-[state=active]:border-purple-500 bg-transparent px-2 py-2 text-xs font-semibold uppercase tracking-wider transition-none shadow-none">
                Margem por Produto
              </TabsTrigger>
            </TabsList>

            <TabsContent value="transacoes" className="mt-0">
              <div className="space-y-3">
                {data.map((r) => (
                  <div key={r.id} className={cn("p-3 rounded-lg border", isDark ? "bg-white/5 border-white/10" : "bg-slate-50 border-slate-200")}>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-2">
                          <span className={cn("text-xs font-mono font-bold", theme.textPrimary)}>NF: {r.nota}</span>
                          <span className={cn("text-[10px] px-1.5 py-0.5 rounded uppercase font-bold", r.tipo === "Matriz" ? "bg-blue-500/20 text-blue-400" : "bg-purple-500/20 text-purple-400")}>
                            {r.tipo}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <ShoppingBag className="h-3 w-3 text-emerald-400" />
                          <span className={cn("text-[11px] font-medium", theme.textPrimary)}>
                            {r.cliente || "Consumidor Final"}
                          </span>
                        </div>
                      </div>
                      <span className={cn("text-xs font-semibold", theme.textPrimary)}>{fmtBRL(r.valor)}</span>
                    </div>
                    <div className="flex items-center justify-between text-[10px]">
                      <span className={theme.textSecondary}>{r.unidade}</span>
                      <span className={theme.textSecondary}>{r.createdAt ? format(parseISO(r.createdAt), "dd/MM/yy HH:mm") : "—"}</span>
                    </div>
                  </div>
                ))}
                {data.length === 0 && <p className={cn("text-center py-8 text-sm", theme.textSecondary)}>Nenhuma transação encontrada.</p>}
              </div>
            </TabsContent>

            <TabsContent value="produtos" className="mt-0">
              <div className="space-y-4">
                <div className="grid grid-cols-3 gap-3 mb-4">
                  <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
                    <p className="text-[10px] text-emerald-400 font-bold uppercase mb-1">Curva A (70%)</p>
                    <p className={cn("text-lg font-bold", theme.textPrimary)}>{drillStats.abc.filter(p => p.curve === 'A').length} Itens</p>
                  </div>
                  <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/20">
                    <p className="text-[10px] text-amber-400 font-bold uppercase mb-1">Curva B (20%)</p>
                    <p className={cn("text-lg font-bold", theme.textPrimary)}>{drillStats.abc.filter(p => p.curve === 'B').length} Itens</p>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-500/10 border border-slate-500/20">
                    <p className="text-[10px] text-slate-400 font-bold uppercase mb-1">Curva C (10%)</p>
                    <p className={cn("text-lg font-bold", theme.textPrimary)}>{drillStats.abc.filter(p => p.curve === 'C').length} Itens</p>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className={cn("text-left border-b border-white/5", theme.textSecondary)}>
                        <th className="py-2 pr-3 font-medium">Curva</th>
                        <th className="py-2 pr-3 font-medium">Produto</th>
                        <th className="py-2 pr-3 font-medium text-right">Qtd</th>
                        <th className="py-2 pr-3 font-medium text-right">Valor</th>
                        <th className="py-2 pr-3 font-medium text-right">%</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {drillStats.abc.map((p, idx) => (
                        <tr key={idx}>
                          <td className="py-2 pr-3">
                            <span className={cn(
                              "w-6 h-6 rounded flex items-center justify-center font-bold text-[10px]",
                              p.curve === 'A' ? "bg-emerald-500 text-white" :
                              p.curve === 'B' ? "bg-amber-500 text-white" :
                              "bg-slate-500 text-white"
                            )}>
                              {p.curve}
                            </span>
                          </td>
                          <td className="py-2 pr-3">
                            <p className={cn("font-medium", theme.textPrimary)}>{p.name}</p>
                            {p.sku && <p className={cn("text-[10px]", theme.textSecondary)}>{p.sku}</p>}
                          </td>
                          <td className={cn("py-2 pr-3 text-right tabular-nums", theme.textPrimary)}>{p.qtd}</td>
                          <td className={cn("py-2 pr-3 text-right tabular-nums font-semibold", theme.textPrimary)}>{fmtBRL(p.valor)}</td>
                          <td className={cn("py-2 pr-3 text-right tabular-nums", theme.textSecondary)}>{p.share.toFixed(1)}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </TabsContent>
            <TabsContent value="margem" className="mt-0">
              <div className="space-y-4">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className={cn("text-left border-b border-white/5", theme.textSecondary)}>
                        <th className="py-2 pr-3 font-medium">Produto</th>
                        <th className="py-2 pr-3 font-medium text-right">Faturamento</th>
                        <th className="py-2 pr-3 font-medium text-right">Custo</th>
                        <th className="py-2 pr-3 font-medium text-right">Lucro</th>
                        <th className="py-2 pr-3 font-medium text-right">Margem %</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {Object.values(drillStats.abc)
                        .sort((a, b) => b.lucro - a.lucro)
                        .map((p, idx) => (
                        <tr key={idx}>
                          <td className="py-2 pr-3">
                            <p className={cn("font-medium", theme.textPrimary)}>{p.name}</p>
                            {p.sku && <p className={cn("text-[10px]", theme.textSecondary)}>{p.sku}</p>}
                          </td>
                          <td className={cn("py-2 pr-3 text-right tabular-nums", theme.textPrimary)}>{fmtBRL(p.valor)}</td>
                          <td className={cn("py-2 pr-3 text-right tabular-nums text-red-400", isDark ? "" : "text-red-600")}>{fmtBRL(p.custo)}</td>
                          <td className={cn("py-2 pr-3 text-right tabular-nums font-semibold text-emerald-400", isDark ? "" : "text-emerald-600")}>{fmtBRL(p.lucro)}</td>
                          <td className="py-2 pr-3 text-right">
                            <span className={cn(
                              "px-2 py-0.5 rounded text-[10px] font-bold",
                              p.margem > 30 ? "bg-emerald-500/20 text-emerald-400" :
                              p.margem > 15 ? "bg-amber-500/20 text-amber-400" :
                              "bg-red-500/20 text-red-400"
                            )}>
                              {p.margem.toFixed(1)}%
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </TabsContent>
          </Tabs>
        </div>
      </DialogContent>
    </Dialog>
  );
};
