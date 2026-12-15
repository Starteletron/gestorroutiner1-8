import { useEffect, useMemo, useState } from "react";
import { Check, Link2, Search, Unlink } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

type ExtratoTransaction = {
  data: string;
  hora?: string;
  descricao: string;
  codigo: string;
  valor: number;
  _idx: number;
};

type FinancialTransaction = {
  id: string;
  descricao: string;
  valor: number;
  tipo: string;
  data_vencimento: string;
};

type LinkMap = Record<number, { txId: string; txDescricao: string; txValor: number }>;

interface MovimentacaoLinkDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  financialTransaction: FinancialTransaction | null;
  extratoTransactions: ExtratoTransaction[];
  linkedMap: LinkMap;
  onLink: (extratoIdx: number, financialTxId: string) => void;
  onUnlink: (financialTxId: string) => void;
}

const formatBRL = (value: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Math.abs(value));

const normalize = (value: string) =>
  value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

const toIsoDate = (value: string) => {
  const [day, month, year] = value.split("/");
  return day && month && year ? `${year}-${month}-${day}` : value.slice(0, 10);
};

export default function MovimentacaoLinkDialog({
  open,
  onOpenChange,
  financialTransaction,
  extratoTransactions,
  linkedMap,
  onLink,
  onUnlink,
}: MovimentacaoLinkDialogProps) {
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (!open || !financialTransaction) return;
    setSearch(formatBRL(financialTransaction.valor).replace("R$", "").trim());
  }, [open, financialTransaction]);

  const currentEntry = useMemo(() => {
    if (!financialTransaction) return null;
    const entry = Object.entries(linkedMap).find(([, link]) => link.txId === financialTransaction.id);
    if (!entry) return null;
    return {
      extratoIdx: Number(entry[0]),
      transaction: extratoTransactions.find((item) => item._idx === Number(entry[0])) || null,
    };
  }, [extratoTransactions, financialTransaction, linkedMap]);

  const suggestions = useMemo(() => {
    if (!financialTransaction) return [];
    const usedIndices = new Set(
      Object.entries(linkedMap)
        .filter(([, link]) => link.txId !== financialTransaction.id)
        .map(([index]) => Number(index)),
    );
    const terms = normalize(search).split(/\s+/).filter(Boolean);

    return extratoTransactions
      .filter((transaction) => !usedIndices.has(transaction._idx))
      .filter((transaction) => {
        if (terms.length === 0) return true;
        const text = normalize([
          transaction.descricao,
          transaction.data,
          transaction.hora || "",
          transaction.codigo,
          formatBRL(transaction.valor),
          Math.abs(transaction.valor).toFixed(2).replace(".", ","),
        ].join(" "));
        return terms.every((term) => text.includes(term));
      })
      .map((transaction) => {
        const sameValue = Math.abs(Math.abs(transaction.valor) - Math.abs(financialTransaction.valor)) < 0.01;
        const sameDate = toIsoDate(transaction.data) === financialTransaction.data_vencimento?.slice(0, 10);
        return { ...transaction, score: (sameValue ? 100 : 0) + (sameDate ? 80 : 0), sameValue, sameDate };
      })
      .sort((a, b) => b.score - a.score || a._idx - b._idx);
  }, [extratoTransactions, financialTransaction, linkedMap, search]);

  if (!financialTransaction) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[80vh] max-w-2xl flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="shrink-0 border-b px-6 pb-4 pt-6">
          <DialogTitle className="flex items-center gap-2 text-base">
            <Link2 className="h-4 w-4" />
            Vincular com transação do extrato
          </DialogTitle>
        </DialogHeader>

        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden px-6 py-4">
          <div className="shrink-0 space-y-1 rounded-md border bg-muted/30 p-3">
            <p className="text-xs text-muted-foreground">Lançamento financeiro</p>
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{financialTransaction.descricao}</p>
                <p className="font-mono text-xs text-muted-foreground">
                  {new Date(`${financialTransaction.data_vencimento.slice(0, 10)}T00:00:00`).toLocaleDateString("pt-BR")}
                </p>
              </div>
              <span className="shrink-0 font-mono text-sm font-semibold">{formatBRL(financialTransaction.valor)}</span>
            </div>
          </div>

          {currentEntry?.transaction && (
            <div className="flex shrink-0 items-center gap-3 rounded-md border border-primary/30 bg-primary/5 p-3">
              <Check className="h-4 w-4 shrink-0 text-primary" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-primary">Vinculado a</p>
                <p className="truncate text-sm">{currentEntry.transaction.descricao}</p>
                <p className="text-xs text-muted-foreground">{currentEntry.transaction.data}</p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-destructive hover:text-destructive"
                onClick={() => {
                  onUnlink(financialTransaction.id);
                  onOpenChange(false);
                }}
              >
                <Unlink className="mr-1 h-3.5 w-3.5" />
                Desvincular
              </Button>
            </div>
          )}

          <div className="relative shrink-0">
            <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar no extrato por descrição, valor, data ou código..."
              className="h-8 pl-8 text-xs"
            />
          </div>

          <div className="min-h-0 flex-1 space-y-1 overflow-y-auto pb-2 pr-1">
            {suggestions.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">Nenhuma transação do extrato encontrada.</p>
            ) : suggestions.map((transaction) => {
              const selected = currentEntry?.extratoIdx === transaction._idx;
              return (
                <Button
                  key={transaction._idx}
                  type="button"
                  variant="outline"
                  className={`h-auto w-full justify-start whitespace-normal p-3 text-left ${selected ? "border-primary bg-primary/10" : ""}`}
                  onClick={() => {
                    onLink(transaction._idx, financialTransaction.id);
                    onOpenChange(false);
                  }}
                >
                  <div className="flex w-full min-w-0 items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium">{transaction.descricao}</span>
                        {transaction.score >= 180 && <Badge variant="secondary" className="shrink-0 text-[10px]">Sugerido</Badge>}
                        {transaction.sameValue && transaction.score < 180 && <Badge variant="outline" className="shrink-0 text-[10px]">Valor igual</Badge>}
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {transaction.data}{transaction.hora ? ` às ${transaction.hora.slice(0, 5)}` : ""}
                        {transaction.codigo ? ` · ${transaction.codigo}` : ""}
                      </p>
                    </div>
                    <span className={`shrink-0 font-mono text-sm font-semibold ${transaction.valor < 0 ? "text-destructive" : "text-green-600"}`}>
                      {transaction.valor < 0 ? "-" : "+"}{formatBRL(transaction.valor)}
                    </span>
                  </div>
                </Button>
              );
            })}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}