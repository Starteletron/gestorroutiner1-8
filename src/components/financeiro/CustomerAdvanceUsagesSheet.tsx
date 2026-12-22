import { useMemo } from "react";
import { History, Receipt, Undo2 } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  balanceOfAdvance,
  consumedOfAdvance,
  formatBRL,
  formatDateBr,
  formatDoc,
  paymentLabel,
  type CustomerAdvance,
  type CustomerAdvanceUsage,
} from "@/lib/customer-advances";
import { cn } from "@/lib/utils";

interface Props {
  advance: CustomerAdvance | null;
  usages: CustomerAdvanceUsage[];
  onOpenChange: (open: boolean) => void;
}

export default function CustomerAdvanceUsagesSheet({ advance, usages, onOpenChange }: Props) {
  const list = useMemo(() => {
    if (!advance) return [];
    return usages
      .filter((u) => u.advance_id === advance.id)
      .slice()
      .sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : 0));
  }, [advance, usages]);

  const consumed = advance ? consumedOfAdvance(advance.id, usages) : 0;
  const balance = advance ? balanceOfAdvance(advance, usages) : 0;

  return (
    <Sheet open={!!advance} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 overflow-y-auto sm:max-w-md">
        <SheetHeader className="space-y-1 text-left">
          <SheetTitle className="flex items-center gap-2 text-base">
            <History className="h-4 w-4 text-primary" />
            Extrato de utilizações
          </SheetTitle>
          <SheetDescription className="text-xs">
            {advance ? `${advance.cliente_nome}${advance.cliente_doc ? ` • ${formatDoc(advance.cliente_doc)}` : ""}` : ""}
          </SheetDescription>
        </SheetHeader>

        {advance && (
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-3 gap-2 rounded-xl border border-border bg-muted/30 p-3 text-center">
              <div>
                <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Recebido</p>
                <p className="text-sm font-semibold text-foreground">{formatBRL(advance.valor)}</p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Compensado</p>
                <p className="text-sm font-semibold text-foreground">{formatBRL(consumed)}</p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Saldo</p>
                <p
                  className={cn(
                    "text-sm font-semibold",
                    advance.status === "cancelado"
                      ? "text-muted-foreground line-through"
                      : balance > 0
                        ? "text-emerald-600"
                        : "text-muted-foreground",
                  )}
                >
                  {formatBRL(balance)}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <span>Recebido em {formatDateBr(advance.data_recebimento)}</span>
              <span>Forma: {paymentLabel(advance.forma_pagamento)}</span>
              {advance.status === "cancelado" && <Badge variant="destructive">Cancelado</Badge>}
            </div>

            {advance.observacao && (
              <p className="rounded-lg border border-border/70 bg-card p-2.5 text-xs text-muted-foreground">
                {advance.observacao}
              </p>
            )}

            <Separator />

            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Compensações ({list.length})
              </p>
              {list.length === 0 ? (
                <div className="flex flex-col items-center gap-1 rounded-xl border border-dashed border-border py-8 text-center">
                  <Receipt className="h-6 w-6 text-muted-foreground/60" />
                  <p className="text-sm text-muted-foreground">Nenhuma utilização registrada para este adiantamento.</p>
                </div>
              ) : (
                <ul className="space-y-2">
                  {list.map((u) => {
                    const estornado = u.status !== "ativo";
                    return (
                      <li
                        key={u.id}
                        className={cn(
                          "rounded-lg border border-border bg-card p-3 transition-colors",
                          estornado && "opacity-70",
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-foreground">
                              {u.referencia || "Sem referência"}
                            </p>
                            <p className="text-xs text-muted-foreground">{formatDateBr(u.data)}</p>
                          </div>
                          <div className="text-right">
                            <p
                              className={cn(
                                "text-sm font-semibold",
                                estornado ? "text-muted-foreground line-through" : "text-foreground",
                              )}
                            >
                              {formatBRL(u.valor)}
                            </p>
                            {estornado && (
                              <Badge variant="outline" className="mt-1 gap-1 text-[10px]">
                                <Undo2 className="h-3 w-3" /> Estornado
                              </Badge>
                            )}
                          </div>
                        </div>
                        {u.descricao && (
                          <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{u.descricao}</p>
                        )}
                        {estornado && u.estornado_em && (
                          <p className="mt-1 text-[11px] text-muted-foreground">
                            Estornado em {formatDateBr(u.estornado_em)}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
