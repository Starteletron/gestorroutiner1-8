import { useState } from "react";
import { Bot, Loader2, Package, Receipt, RefreshCw, ShoppingCart, Store, Wrench, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SefazManualQueryDialog } from "@/components/app/central/SefazManualQueryDialog";
import { SefazSyncDialog } from "@/components/app/central/SefazSyncDialog";
import { SefazSyncProgressCard } from "@/components/app/central/SefazSyncProgressCard";
import { useActiveSefazSync } from "@/hooks/useSefazSync";
import { useFiscalMovement } from "@/hooks/useFiscalMovement";
import { useOfficeCompanies } from "@/hooks/useOfficeCompanies";
import { money } from "@/lib/central-rules";
import { MOVEMENT_KINDS, monthLabel, previousMonth, type MovementKind } from "@/lib/fiscal-movement";
import { cn } from "@/lib/utils";

const ICON: Record<MovementKind, LucideIcon> = {
  compras: ShoppingCart, vendas: Store, servicos_prestados: Wrench, servicos_tomados: Package, outras: Receipt,
};

interface Props { companyId: string; competenceAnoMes: string; onOpen?: () => void; className?: string }

/**
 * Aviso no topo da empresa: teve nota fiscal na competência ANTERIOR à competência
 * trabalhada? Quantas de cada tipo? (Ex.: competência 2026-12 → confere 2026-11.)
 */
export function FiscalMovementNotice({ companyId, competenceAnoMes, onOpen, className }: Props) {
  const anoMesAnterior = previousMonth(competenceAnoMes);
  const { data, isLoading, error } = useFiscalMovement(companyId, competenceAnoMes);
  const { companies, byId } = useOfficeCompanies();
  const [queryOpen, setQueryOpen] = useState(false);
  const [syncOpen, setSyncOpen] = useState(false);
  const { active: activeSync } = useActiveSefazSync(companyId);
  const has = !!data?.total;
  const kinds = MOVEMENT_KINDS.filter((k) => k.kind !== "outras" || (data?.byKind.outras.count ?? 0) > 0);
  const sefazCount = data?.sefazCount ?? 0;
  const company = byId.get(companyId);
  const dialogCompanies = company ? [company] : companies;
  const periodo = monthLabel(anoMesAnterior);

  return (
    <section
      aria-label="Movimentação de notas fiscais"
      className={cn(
        "rounded-lg border p-3",
        has ? "border-warning/40 bg-warning/10" : "border-border bg-muted/40",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-sm font-semibold">
            <Receipt className="h-4 w-4 shrink-0" />
            {isLoading ? "Conferindo notas fiscais…" : error ? "Notas fiscais" : has ? "Teve movimentação de notas" : "Sem movimentação de notas"}
          </p>
          <p className="text-xs text-muted-foreground">
            {error ? `Não foi possível conferir as notas de ${periodo}.`
              : has ? `${data!.total} nota(s) em ${periodo} · ${money(data!.value)}`
              : isLoading ? "Aguarde um instante." : `Nenhuma nota de compra, venda ou serviço em ${periodo}.`}
          </p>
          {!isLoading && !error && sefazCount > 0 && (
            <p className="mt-0.5 text-xs text-muted-foreground">
              {sefazCount} capturada(s) pelo robô na Central SEFAZ em {periodo}
            </p>
          )}
        </div>
        {isLoading && <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted-foreground" />}
        {has && onOpen && (
          <button type="button" onClick={onOpen} className="shrink-0 text-xs font-medium text-primary underline-offset-2 hover:underline">
            Ver notas
          </button>
        )}
      </div>

      {data && !error && (
        <ul className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {kinds.map(({ kind, label }) => {
            const Icon = ICON[kind];
            const n = data.byKind[kind].count;
            return (
              <li key={kind} title={n ? money(data.byKind[kind].value) : undefined}
                className={cn("flex items-center gap-1.5 rounded-md border bg-card px-2 py-1 text-xs", n ? "border-warning/40" : "text-muted-foreground")}>
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="min-w-0 flex-1 truncate">{label}</span>
                <span className={cn("font-semibold tabular-nums", n && "text-foreground")}>{n}</span>
              </li>
            );
          })}
        </ul>
      )}

      <div className="mt-2 flex flex-wrap justify-end gap-2">
        <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => setSyncOpen(true)}>
          <RefreshCw className="mr-1 h-3.5 w-3.5" />Sincronizar notas fiscais
        </Button>
        <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => setQueryOpen(true)}>
          <Bot className="mr-1 h-3.5 w-3.5" />Buscar notas SEFAZ
        </Button>
      </div>

      {activeSync && <div className="mt-2"><SefazSyncProgressCard job={activeSync} /></div>}

      <SefazSyncDialog
        open={syncOpen}
        onOpenChange={setSyncOpen}
        companies={dialogCompanies}
        cnpjOf={(id) => byId.get(id)?.cnpj}
        defaultCompany={companyId}
        defaultMonth={anoMesAnterior}
      />

      <SefazManualQueryDialog
        open={queryOpen}
        onOpenChange={setQueryOpen}
        companies={dialogCompanies}
        cnpjOf={(id) => byId.get(id)?.cnpj}
        defaultCompany={companyId}
        defaultMonth={anoMesAnterior}
      />
    </section>
  );
}
