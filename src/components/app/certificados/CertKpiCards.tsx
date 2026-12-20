import { Building2, ShieldCheck, ShieldAlert, Clock, ShieldOff, Wallet } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatCurrency } from "@/lib/certificados";

export interface CertKpis {
  totalEmpresas: number;
  validos: number;
  vencidos: number;
  venceBreve: number;
  semCertificado: number;
  investimento: number;
  renovacaoPrevista: number;
  taxaValidade: number;
}

interface CardDef {
  key: string;
  label: string;
  value: string;
  hint: string;
  icon: typeof Building2;
  tone: "blue" | "emerald" | "red" | "amber" | "slate" | "violet";
  onClick?: () => void;
}

const TONES: Record<CardDef["tone"], { ring: string; icon: string; value: string; bar: string }> = {
  blue: { ring: "border-blue-500/25", icon: "bg-blue-500/10 text-blue-600 dark:text-blue-400", value: "text-foreground", bar: "bg-blue-500" },
  emerald: { ring: "border-emerald-500/25", icon: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400", value: "text-emerald-600 dark:text-emerald-400", bar: "bg-emerald-500" },
  red: { ring: "border-red-500/30", icon: "bg-red-500/10 text-red-600 dark:text-red-400", value: "text-red-600 dark:text-red-400", bar: "bg-red-500" },
  amber: { ring: "border-amber-500/30", icon: "bg-amber-500/10 text-amber-600 dark:text-amber-400", value: "text-amber-600 dark:text-amber-400", bar: "bg-amber-500" },
  slate: { ring: "border-border", icon: "bg-muted text-muted-foreground", value: "text-foreground", bar: "bg-slate-400" },
  violet: { ring: "border-violet-500/25", icon: "bg-violet-500/10 text-violet-600 dark:text-violet-400", value: "text-foreground", bar: "bg-violet-500" },
};

export function CertKpiCards({ kpis, onFilter }: { kpis: CertKpis; onFilter?: (shortcut: string) => void }) {
  const cards: CardDef[] = [
    {
      key: "total",
      label: "Total de empresas",
      value: String(kpis.totalEmpresas),
      hint: "Empresas no gerenciamento",
      icon: Building2,
      tone: "blue",
      onClick: () => onFilter?.("todos"),
    },
    {
      key: "validos",
      label: "Certificados válidos",
      value: String(kpis.validos),
      hint: `${kpis.taxaValidade.toFixed(0)}% do total de empresas`,
      icon: ShieldCheck,
      tone: "emerald",
      onClick: () => onFilter?.("validos"),
    },
    {
      key: "vencidos",
      label: "Certificados vencidos",
      value: String(kpis.vencidos),
      hint: kpis.vencidos > 0 ? "Renovação imediata" : "Nenhum vencido",
      icon: ShieldAlert,
      tone: "red",
      onClick: () => onFilter?.("vencidos"),
    },
    {
      key: "breve",
      label: "Vencimento próximo",
      value: String(kpis.venceBreve),
      hint: "Vencem nos próximos 30 dias",
      icon: Clock,
      tone: "amber",
      onClick: () => onFilter?.("30dias"),
    },
    {
      key: "sem",
      label: "Empresas sem certificado",
      value: String(kpis.semCertificado),
      hint: "Sem certificado cadastrado",
      icon: ShieldOff,
      tone: "slate",
      onClick: () => onFilter?.("sem"),
    },
    {
      key: "invest",
      label: "Investimento em certificados",
      value: formatCurrency(kpis.investimento),
      hint: kpis.renovacaoPrevista > 0
        ? `Renovações previstas: ${formatCurrency(kpis.renovacaoPrevista)}`
        : "Sem renovações previstas",
      icon: Wallet,
      tone: "violet",
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-3">
      {cards.map((c) => {
        const tone = TONES[c.tone];
        const Icon = c.icon;
        return (
          <button
            key={c.key}
            type="button"
            onClick={c.onClick}
            disabled={!c.onClick}
            className={cn(
              "group text-left rounded-xl border bg-card p-4 shadow-sm transition-all",
              tone.ring,
              c.onClick && "hover:shadow-md hover:-translate-y-0.5 cursor-pointer",
              !c.onClick && "cursor-default",
            )}
          >
            <div className="flex items-start justify-between gap-2">
              <span className={cn("inline-flex h-9 w-9 items-center justify-center rounded-lg", tone.icon)}>
                <Icon className="h-4 w-4" />
              </span>
              <span className={cn("h-1.5 w-8 rounded-full opacity-70", tone.bar)} />
            </div>
            <p className="mt-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">{c.label}</p>
            <p className={cn("mt-1 text-2xl font-bold tabular-nums leading-tight", tone.value)}>{c.value}</p>
            <p className="mt-1 text-xs text-muted-foreground line-clamp-2">{c.hint}</p>
          </button>
        );
      })}
    </div>
  );
}
