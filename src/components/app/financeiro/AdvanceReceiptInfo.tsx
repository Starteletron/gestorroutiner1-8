import { Coins, UserRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { formatBRL, formatDateBr } from "@/lib/customer-advances";
import { ADVANCE_PAYMENT_LABEL, type AdvanceReceipt } from "@/lib/advance-receipts";

interface Props {
  receipt: AdvanceReceipt;
  /** Oculta a descrição longa da operação (mantém valor, data, origem, cliente, saldos e responsável). */
  compact?: boolean;
  className?: string;
}

/** Detalhamento de um pagamento feito com Utilização de Adiantamento (rastreabilidade até o crédito de origem). */
const AdvanceReceiptInfo = ({ receipt: r, compact = false, className }: Props) => {
  const estornado = r.status !== "ativo";
  return (
    <div className={cn("space-y-1 text-[11px] leading-relaxed", estornado && "opacity-70", className)}>
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge
          variant="outline"
          className="gap-1 border-violet-500/40 bg-violet-500/10 text-[10px] text-violet-700 dark:text-violet-300"
        >
          <Coins className="h-3 w-3" /> {ADVANCE_PAYMENT_LABEL}
        </Badge>
        {estornado && (
          <Badge variant="outline" className="text-[10px]">
            Estornado{r.estornado_em ? ` em ${formatDateBr(r.estornado_em)}` : ""}
          </Badge>
        )}
      </div>
      <p className="text-muted-foreground">
        <span className="font-semibold text-foreground tabular-nums">{formatBRL(r.valor)}</span> utilizado em{" "}
        {formatDateBr(r.data)}
      </p>
      <p className="text-muted-foreground">
        Origem: <span className="text-foreground">{r.advanceLabel}</span>
      </p>
      <p className="text-muted-foreground">
        Crédito de: <span className="text-foreground">{r.cliente}</span>
      </p>
      {(r.previousBalance !== null || r.remainingBalance !== null) && (
        <p className="text-muted-foreground">
          Saldo do adiantamento:{" "}
          <span className="text-foreground tabular-nums">
            {r.previousBalance !== null ? formatBRL(r.previousBalance) : "—"}
          </span>{" "}
          →{" "}
          <span className="text-foreground tabular-nums">
            {r.remainingBalance !== null ? formatBRL(r.remainingBalance) : "—"}
          </span>
        </p>
      )}
      {r.userName && (
        <p className="flex items-center gap-1 text-muted-foreground">
          <UserRound className="h-3 w-3 shrink-0" /> Responsável: <span className="text-foreground">{r.userName}</span>
        </p>
      )}
      {!compact && r.referencia && (
        <p className="text-muted-foreground">
          Referência: <span className="text-foreground">{r.referencia}</span>
        </p>
      )}
      {!compact && r.observacao && r.observacao !== r.referencia && (
        <p className="text-muted-foreground">{r.observacao}</p>
      )}
    </div>
  );
};

export default AdvanceReceiptInfo;
