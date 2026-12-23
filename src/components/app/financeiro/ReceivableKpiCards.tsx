import { AlertTriangle, CalendarCheck, CalendarClock, HandCoins, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

const formatPrice = (v: number) =>
  (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export interface ReceivableKpi {
  key: string;
  label: string;
  value: number;
  hint: string;
  icon: LucideIcon;
  /** Classe de cor do valor e do ícone. */
  tone: string;
  /** Classe de fundo suave do ícone. */
  soft: string;
  /** Classe da borda/realce lateral. */
  accent: string;
}

interface Props {
  items: ReceivableKpi[];
  loading?: boolean;
}

/** Cartões de indicadores do Contas a Receber (valores calculados pelas regras atuais). */
const ReceivableKpiCards = ({ items, loading }: Props) => (
  <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
    {items.map((item) => (
      <div
        key={item.key}
        className={cn(
          "relative overflow-hidden rounded-xl border border-border/70 bg-card p-3 shadow-sm transition-shadow hover:shadow-md sm:p-4",
        )}
      >
        <span className={cn("absolute inset-y-0 left-0 w-1", item.accent)} aria-hidden />
        <div className="flex items-start justify-between gap-2">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground sm:text-[11px]">
            {item.label}
          </p>
          <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-lg sm:h-8 sm:w-8", item.soft)}>
            <item.icon className={cn("h-3.5 w-3.5 sm:h-4 sm:w-4", item.tone)} />
          </span>
        </div>
        <p
          data-testid={`receber-${item.key}`}
          className={cn(
            "mt-1.5 truncate text-base font-bold tabular-nums tracking-tight sm:text-xl lg:text-2xl",
            item.tone,
            loading && "animate-pulse opacity-60",
          )}
          title={formatPrice(item.value)}
        >
          {formatPrice(item.value)}
        </p>
        <p className="mt-0.5 truncate text-[10px] text-muted-foreground sm:text-[11px]">{item.hint}</p>
      </div>
    ))}
  </div>
);

/** Monta os quatro indicadores a partir dos totais já calculados na tela. */
export const buildReceivableKpis = (args: {
  saldo: number;
  vencido: number;
  aVencer: number;
  titulos: number;
  parciais: number;
  receivedTotal: number;
  receiptsCount: number;
  receiptLabel: string;
  /** Total e quantidade de utilizações de adiantamento no período (não são nova entrada de caixa). */
  advanceTotal?: number;
  advanceCount?: number;
}): ReceivableKpi[] => [
  {
    key: "total",
    label: "Total a receber",
    value: args.saldo,
    hint: `${args.titulos} título(s) em aberto`,
    icon: HandCoins,
    tone: "text-amber-600 dark:text-amber-400",
    soft: "bg-amber-500/10",
    accent: "bg-amber-500/70",
  },
  {
    key: "vencido",
    label: "Vencido",
    value: args.vencido,
    hint: "Vencimento antes de hoje",
    icon: AlertTriangle,
    tone: "text-destructive",
    soft: "bg-destructive/10",
    accent: "bg-destructive/70",
  },
  {
    key: "a-vencer",
    label: "A vencer",
    value: args.aVencer,
    hint: `${args.parciais} recebido(s) em parte`,
    icon: CalendarClock,
    tone: "text-sky-600 dark:text-sky-400",
    soft: "bg-sky-500/10",
    accent: "bg-sky-500/70",
  },
  {
    key: "recebido",
    label: `Recebido ${args.receiptLabel}`.trim(),
    value: args.receivedTotal,
    hint: `${args.receiptsCount} recebimento(s)${args.advanceCount ? ` · ${args.advanceCount} por adiantamento` : ""}`,
    icon: CalendarCheck,
    tone: "text-emerald-600 dark:text-emerald-400",
    soft: "bg-emerald-500/10",
    accent: "bg-emerald-500/70",
  },
];

export default ReceivableKpiCards;
