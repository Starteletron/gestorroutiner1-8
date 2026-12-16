import type { ReactNode } from "react";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, type LucideIcon } from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { cn } from "@/lib/utils";

export function ClientMobileMonth({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return <label className="client-mobile-month">
    <CalendarDays className="h-6 w-6 shrink-0" />
    <span className="flex-1"><span className="block text-[11px] text-muted-foreground">Competência</span><span className="block text-sm font-semibold capitalize">{format(new Date(`${value}-01T12:00:00`), "MMMM 'de' yyyy", { locale: ptBR })}</span></span>
    <ChevronDown className="h-4 w-4" />
    <input type="month" aria-label="Competência" value={value} onChange={e => e.target.value && onChange(e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
  </label>;
}

export function ClientMobileMetric({ label, value, icon: Icon, tone, onClick, hidden = false }: { label: string; value: number; icon: LucideIcon; tone: "income" | "expense" | "balance"; onClick?: () => void; hidden?: boolean }) {
  const content = <><span className="client-mobile-metric-icon"><Icon className="h-6 w-6" /></span><span className="flex-1 text-left"><span className="block text-xs text-foreground">{label}</span><strong className={cn("block text-[22px] leading-tight tabular-nums", hidden && "blur-md select-none")}>{value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</strong></span>{onClick && <ChevronRight className="h-4 w-4 text-muted-foreground" />}</>;
  const className = cn("client-mobile-metric", { "client-mobile-income": tone === "income", "client-mobile-expense": tone === "expense", "client-mobile-balance": tone === "balance" });
  return onClick ? <button type="button" className={className} onClick={onClick}>{content}</button> : <div className={className}>{content}</div>;
}

export type ClientMobileTone = "success" | "danger" | "info" | "warning" | "violet" | "neutral";

const toneClass: Record<ClientMobileTone, string> = {
  success: "client-tone-success",
  danger: "client-tone-danger",
  info: "client-tone-info",
  warning: "client-tone-warning",
  violet: "client-tone-violet",
  neutral: "client-tone-neutral",
};

export const clientMobileTone = (tone: ClientMobileTone) => cn("client-mobile-tone", toneClass[tone]);

export function ClientMobileHeader({ title, subtitle, icon: Icon, onBack, banner = false, actions, children }: { title: string; subtitle?: string; icon?: LucideIcon; onBack: () => void; banner?: boolean; actions?: ReactNode; children?: ReactNode }) {
  return <div className={cn(banner ? "client-mobile-banner" : "pb-1")}>
    <div className="flex items-center gap-3">
      <button type="button" aria-label="Voltar" onClick={onBack} className="-ml-2 flex h-10 w-8 shrink-0 items-center justify-center"><ChevronLeft className="h-6 w-6" /></button>
      {Icon && <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl", banner ? "bg-primary text-primary-foreground" : "bg-primary text-primary-foreground shadow-sm")}><Icon className="h-6 w-6" /></span>}
      <div className="min-w-0 flex-1"><h1 className="truncate text-xl font-bold leading-tight">{title}</h1>{subtitle && <p className={cn("truncate text-xs", banner ? "opacity-85" : "text-muted-foreground")}>{subtitle}</p>}</div>
      {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
    </div>
    {children}
  </div>;
}

export function ClientMobileStat({ label, value, icon: Icon, tone, onClick, active = false, inline = false }: { label: string; value: number; icon: LucideIcon; tone: ClientMobileTone; onClick?: () => void; active?: boolean; inline?: boolean }) {
  const content = inline
    ? <><span className="flex items-center gap-2"><Icon className="h-5 w-5 shrink-0" /><strong className="text-xl leading-none tabular-nums text-foreground">{value}</strong></span><span className="w-full text-[10px] leading-tight text-muted-foreground">{label}</span></>
    : <><Icon className="h-6 w-6" /><span className="w-full text-[11px] leading-tight text-foreground">{label}</span><strong className="text-2xl leading-none tabular-nums">{value}</strong></>;
  const className = cn("client-mobile-stat", clientMobileTone(tone), active && "ring-2 ring-current");
  return onClick ? <button type="button" aria-pressed={active} className={className} onClick={onClick}>{content}</button> : <div className={className}>{content}</div>;
}

export function ClientMobileTile({ label, icon: Icon, active = false, alert = false, onClick }: { label: string; icon: LucideIcon; active?: boolean; alert?: boolean; onClick: () => void }) {
  return <button type="button" data-active={active} aria-pressed={active} onClick={onClick} className="client-mobile-tile relative">
    <Icon className="h-6 w-6 shrink-0" />
    <span className="line-clamp-2 w-full break-words">{label}</span>
    {alert && <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-destructive" />}
  </button>;
}
