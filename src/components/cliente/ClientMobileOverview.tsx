import { CalendarDays, ChevronDown, ChevronRight, type LucideIcon } from "lucide-react";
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
