import { FileSignature } from "lucide-react";
import { cn } from "@/lib/utils";

interface LavaJatoContractBadgeProps {
  /** Vínculo real da operação: lavajato_orders.contract_id. Sem ele, a lavagem é avulsa. */
  contractId?: string | null;
  /** Nome já resolvido do contrato (ex.: "CTR-2026-511831 · SECRETARIA DE SAÚDE"). */
  contractName?: string | null;
  /** Quando não há contrato, exibe o selo "Avulsa" em vez de não renderizar nada. */
  showAvulsa?: boolean;
  /** Exibe o nome do contrato ao lado do selo CONTRATO. */
  showName?: boolean;
  className?: string;
}

/**
 * Selo azul "CONTRATO" exibido ao lado da placa das lavagens que possuem
 * vínculo efetivo com um contrato (lavajato_orders.contract_id).
 * Lavagens avulsas não recebem o selo.
 */
export default function LavaJatoContractBadge({
  contractId,
  contractName,
  showAvulsa = false,
  showName = false,
  className,
}: LavaJatoContractBadgeProps) {
  if (!contractId) {
    if (!showAvulsa) return null;
    return (
      <span
        title="Lavagem avulsa, sem contrato vinculado"
        className={cn(
          "inline-flex shrink-0 items-center rounded-full border border-border bg-muted px-2 py-0.5 text-[10px] font-medium leading-none text-muted-foreground",
          className,
        )}
      >
        Avulsa
      </span>
    );
  }

  const label = contractName || "Contrato vinculado";
  return (
    <span
      title={`Contrato em uso: ${label}`}
      aria-label={`Lavagem vinculada ao contrato ${label}`}
      className={cn(
        "inline-flex max-w-full shrink-0 items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-semibold uppercase leading-none tracking-wide text-blue-900 dark:border-blue-400/30 dark:bg-blue-500/15 dark:text-blue-200",
        className,
      )}
    >
      <FileSignature className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span className="whitespace-nowrap">CONTRATO</span>
      {showName && (
        <span className="max-w-[160px] truncate font-medium normal-case tracking-normal text-blue-800/80 dark:text-blue-200/80">
          · {label}
        </span>
      )}
    </span>
  );
}
