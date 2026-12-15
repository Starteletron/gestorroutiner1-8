import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { format, isToday, isYesterday, isThisWeek, isThisMonth } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  Search,
  X,
  FileText,
  ShoppingCart,
  Send,
  CheckCircle2,
  XCircle,
  Clock,
  User,
} from "lucide-react";
import { QUOTE_STATUS_LABELS, formatMoney } from "@/lib/quotes";

type Origin = "venda" | "cotacao";

interface TimelineEvent {
  id: string;
  origin: Origin;
  at: string;
  title: string;
  action: string;
  detail?: string | null;
  user?: string | null;
  amount?: number | null;
  tone: "neutral" | "success" | "danger" | "info";
}

const QUOTE_ACTION_LABELS: Record<string, string> = {
  criada: "Cotação criada",
  editada: "Cotação editada",
  preco: "Alteração de preço",
  quantidade: "Alteração de quantidade",
  item_add: "Produto incluído",
  item_remove: "Produto removido",
  desconto: "Alteração de desconto",
  status: "Mudança de status",
  pdf: "PDF gerado",
  envio: "Cotação enviada",
  conversao: "Convertida em venda",
  cancelamento: "Cotação cancelada",
};

const SalesQuotesTimeline = () => {
  const { selectedCompany } = useClient();
  const { isDark, theme } = useClientThemeClasses();
  const [search, setSearch] = usePersistentFilter("PDVMovimentacoes:search", "");
  const [originFilter, setOriginFilter] = useState<"all" | Origin>("all");
  const [periodFilter, setPeriodFilter] = useState("all");

  const companyId = selectedCompany?.id;

  const { data: sales = [] } = useQuery({
    queryKey: ["timeline-sales", companyId],
    enabled: !!companyId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sales")
        .select("id, sale_number, customer_name, total, status, created_at, updated_at, quote_id, sold_by")
        .eq("company_id", companyId!)
        .order("created_at", { ascending: false })
        .limit(300);
      if (error) throw error;
      return data || [];
    },
  });

  const { data: quotes = [] } = useQuery({
    queryKey: ["timeline-quotes", companyId],
    enabled: !!companyId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("quotes")
        .select("id, quote_number, customer_name, total, status, created_at, updated_at, salesperson_name")
        .eq("company_id", companyId!)
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
        .limit(300);
      if (error) throw error;
      return data || [];
    },
  });

  const quoteIds = useMemo(() => quotes.map((q: any) => q.id), [quotes]);
  const quoteMap = useMemo(() => {
    const map: Record<string, any> = {};
    quotes.forEach((q: any) => (map[q.id] = q));
    return map;
  }, [quotes]);

  const { data: quoteHistory = [] } = useQuery({
    queryKey: ["timeline-quote-history", quoteIds],
    enabled: quoteIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("quote_history")
        .select("*")
        .in("quote_id", quoteIds)
        .order("created_at", { ascending: false })
        .limit(1000);
      if (error) throw error;
      return data || [];
    },
  });

  const { data: quoteSends = [] } = useQuery({
    queryKey: ["timeline-quote-sends", quoteIds],
    enabled: quoteIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("quote_sends")
        .select("*")
        .in("quote_id", quoteIds)
        .order("created_at", { ascending: false })
        .limit(500);
      if (error) throw error;
      return data || [];
    },
  });

  const events = useMemo<TimelineEvent[]>(() => {
    const list: TimelineEvent[] = [];

    sales.forEach((s: any) => {
      list.push({
        id: `sale-created-${s.id}`,
        origin: "venda",
        at: s.created_at,
        title: `Venda #${s.sale_number}`,
        action: s.quote_id ? "Venda gerada a partir de cotação" : "Venda registrada",
        detail: s.customer_name || "Consumidor final",
        user: s.sold_by,
        amount: Number(s.total) || 0,
        tone: "success",
      });
      if (s.status === "cancelada") {
        list.push({
          id: `sale-cancelled-${s.id}`,
          origin: "venda",
          at: s.updated_at || s.created_at,
          title: `Venda #${s.sale_number}`,
          action: "Venda cancelada",
          detail: s.customer_name || "Consumidor final",
          user: s.sold_by,
          amount: Number(s.total) || 0,
          tone: "danger",
        });
      }
    });

    quoteHistory.forEach((h: any) => {
      const quote = quoteMap[h.quote_id];
      const changed = [h.field, h.old_value, h.new_value].some(Boolean)
        ? `${h.field ? `${h.field}: ` : ""}${h.old_value ? `${h.old_value} → ` : ""}${h.new_value ?? ""}`
        : null;
      list.push({
        id: `qh-${h.id}`,
        origin: "cotacao",
        at: h.created_at,
        title: `Cotação ${quote?.quote_number || ""}`.trim(),
        action: QUOTE_ACTION_LABELS[h.action] || h.action,
        detail: [quote?.customer_name, changed, h.reason ? `Motivo: ${h.reason}` : null]
          .filter(Boolean)
          .join(" · "),
        user: h.user_name,
        amount: quote ? Number(quote.total) || 0 : null,
        tone: h.action === "cancelamento" ? "danger" : h.action === "conversao" ? "success" : "info",
      });
    });

    quoteSends.forEach((qs: any) => {
      const quote = quoteMap[qs.quote_id];
      list.push({
        id: `qs-${qs.id}`,
        origin: "cotacao",
        at: qs.created_at,
        title: `Cotação ${quote?.quote_number || ""}`.trim(),
        action: `Envio (${qs.channel})`,
        detail: [qs.recipient, qs.status, qs.error_message].filter(Boolean).join(" · "),
        user: qs.user_name,
        amount: quote ? Number(quote.total) || 0 : null,
        tone: qs.status === "erro" ? "danger" : "info",
      });
    });

    // Estado atual das cotações sem histórico de criação
    quotes.forEach((q: any) => {
      const hasCreation = quoteHistory.some(
        (h: any) => h.quote_id === q.id && h.action === "criada"
      );
      if (!hasCreation) {
        list.push({
          id: `quote-created-${q.id}`,
          origin: "cotacao",
          at: q.created_at,
          title: `Cotação ${q.quote_number}`,
          action: "Cotação criada",
          detail: [q.customer_name, QUOTE_STATUS_LABELS[q.status as keyof typeof QUOTE_STATUS_LABELS]]
            .filter(Boolean)
            .join(" · "),
          user: q.salesperson_name,
          amount: Number(q.total) || 0,
          tone: "info",
        });
      }
    });

    return list.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
  }, [sales, quotes, quoteHistory, quoteSends, quoteMap]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return events.filter((e) => {
      if (originFilter !== "all" && e.origin !== originFilter) return false;
      if (term) {
        const haystack = `${e.title} ${e.action} ${e.detail || ""} ${e.user || ""}`.toLowerCase();
        if (!haystack.includes(term)) return false;
      }
      if (periodFilter !== "all") {
        const d = new Date(e.at);
        if (periodFilter === "hoje" && !isToday(d)) return false;
        if (periodFilter === "ontem" && !isYesterday(d)) return false;
        if (periodFilter === "semana" && !isThisWeek(d, { weekStartsOn: 1 })) return false;
        if (periodFilter === "mes" && !isThisMonth(d)) return false;
      }
      return true;
    });
  }, [events, search, originFilter, periodFilter]);

  const toneClasses = (tone: TimelineEvent["tone"]) => {
    switch (tone) {
      case "success":
        return isDark ? "border-emerald-500/40 bg-emerald-500/10" : "border-emerald-500/30 bg-emerald-50";
      case "danger":
        return isDark ? "border-red-500/40 bg-red-500/10" : "border-red-500/30 bg-red-50";
      case "info":
        return isDark ? "border-blue-500/40 bg-blue-500/10" : "border-blue-500/30 bg-blue-50";
      default:
        return isDark ? "border-white/10 bg-white/5" : "border-slate-200 bg-slate-50";
    }
  };

  const iconFor = (e: TimelineEvent) => {
    if (e.origin === "venda")
      return e.tone === "danger" ? (
        <XCircle className="h-4 w-4 text-red-500" />
      ) : (
        <ShoppingCart className="h-4 w-4 text-emerald-500" />
      );
    if (e.action.startsWith("Envio")) return <Send className="h-4 w-4 text-blue-500" />;
    if (e.tone === "success") return <CheckCircle2 className="h-4 w-4 text-emerald-500" />;
    if (e.tone === "danger") return <XCircle className="h-4 w-4 text-red-500" />;
    return <FileText className="h-4 w-4 text-blue-500" />;
  };

  const hasFilters = !!search || originFilter !== "all" || periodFilter !== "all";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search className={cn("absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4", theme.textSecondary)} />
          <Input
            placeholder="Buscar por venda, cotação, cliente ou usuário..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={cn("pl-10 rounded-none border-x-0 border-t-0", theme.inputBg, theme.border, theme.textPrimary)}
          />
        </div>

        <Select value={originFilter} onValueChange={(v: any) => setOriginFilter(v)}>
          <SelectTrigger className={cn("h-9 w-[150px] rounded-none", theme.inputBg, theme.border, theme.textPrimary)}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
            <SelectItem value="all" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>Tudo</SelectItem>
            <SelectItem value="venda" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>Vendas</SelectItem>
            <SelectItem value="cotacao" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>Cotações</SelectItem>
          </SelectContent>
        </Select>

        <Select value={periodFilter} onValueChange={setPeriodFilter}>
          <SelectTrigger className={cn("h-9 w-[150px] rounded-none", theme.inputBg, theme.border, theme.textPrimary)}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
            <SelectItem value="all" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>Todo período</SelectItem>
            <SelectItem value="hoje" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>Hoje</SelectItem>
            <SelectItem value="ontem" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>Ontem</SelectItem>
            <SelectItem value="semana" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>Esta semana</SelectItem>
            <SelectItem value="mes" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>Este mês</SelectItem>
          </SelectContent>
        </Select>

        <Badge variant="outline" className={cn("h-9 flex items-center rounded-none", isDark && "border-white/20 text-white/70")}>
          {filtered.length} movimentaç{filtered.length === 1 ? "ão" : "ões"}
        </Badge>

        {hasFilters && (
          <Button
            variant="ghost"
            size="sm"
            className="h-9 text-xs text-destructive"
            onClick={() => {
              setSearch("");
              setOriginFilter("all");
              setPeriodFilter("all");
            }}
          >
            <X className="h-3 w-3 mr-1" /> Limpar
          </Button>
        )}
      </div>

      {filtered.length === 0 ? (
        <p className={cn("text-center py-10 text-sm", theme.textSecondary)}>
          Nenhuma movimentação encontrada.
        </p>
      ) : (
        <div className="space-y-1.5">
          {filtered.slice(0, 300).map((e) => (
            <div
              key={e.id}
              className={cn("flex items-start gap-3 p-3 border", toneClasses(e.tone))}
            >
              <div className="mt-0.5 shrink-0">{iconFor(e)}</div>
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={cn("text-sm font-medium", theme.textPrimary)}>{e.title}</span>
                  <Badge variant="outline" className={cn("text-[10px] h-5 rounded-none", isDark && "border-white/20 text-white/70")}>
                    {e.action}
                  </Badge>
                  {e.amount != null && (
                    <span className={cn("text-xs font-semibold tabular-nums", theme.textPrimary)}>
                      {formatMoney(e.amount)}
                    </span>
                  )}
                </div>
                {e.detail && (
                  <p className={cn("text-xs mt-0.5 break-words", theme.textSecondary)}>{e.detail}</p>
                )}
                <div className="flex items-center gap-3 mt-1">
                  {e.user && (
                    <span className={cn("text-[10px] flex items-center gap-1", theme.textSecondary)}>
                      <User className="h-2.5 w-2.5" />
                      {e.user}
                    </span>
                  )}
                  <span className={cn("text-[10px] flex items-center gap-1", theme.textSecondary)}>
                    <Clock className="h-2.5 w-2.5" />
                    {format(new Date(e.at), "dd/MM/yyyy HH:mm", { locale: ptBR })}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default SalesQuotesTimeline;
