import { FileSignature } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface LavaJatoContractBadgeProps {
  /** Contrato vinculado à lavagem (lavajato_orders.contract_id). */
  contractId?: string | null;
  /** Nome já resolvido do contrato (ex.: "CTR-2026-511831 · SECRETARIA DE SAÚDE"). */
  contractName?: string | null;
  /** Quando não há contrato, exibe o selo "Avulsa · sem contrato" em vez de "—". */
  showAvulsa?: boolean;
  className?: string;
}

/**
 * Selo padrão para identificar, nas listagens de lavagens, se a lavagem é de contrato
 * e qual contrato está em uso.
 */
export default function LavaJatoContractBadge({
  contractId,
  contractName,
  showAvulsa = false,
  className,
}: LavaJatoContractBadgeProps) {
  if (!contractId && !contractName) {
    if (!showAvulsa) return <span className="text-xs text-muted-foreground">—</span>;
    return (
      <Badge
        variant="outline"
        title="Lavagem avulsa, sem contrato vinculado"
        className={cn("text-[10px] font-medium text-muted-foreground", className)}
      >
        Avulsa · sem contrato
      </Badge>
    );
  }

  const label = contractName || "Contrato vinculado";
  return (
    <Badge
      variant="outline"
      title={`Contrato em uso: ${label}`}
      className={cn(
        "max-w-full items-start gap-1 whitespace-normal border-primary/30 bg-primary/10 text-left text-[10px] font-medium leading-tight text-primary",
        className,
      )}
    >
      <FileSignature className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
      <span className="break-words">Contrato {label}</span>
    </Badge>
  );
}
