import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useEffect, useState, useMemo } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Search, Link2, Check, X, Unlink, Ban } from "lucide-react";
import { getIconComponent, getColorClass } from "@/lib/category-icons";

function formatBRL(v: number) {
  return v.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

interface ExtratoTransaction {
  data: string;
  descricao: string;
  valor: number;
  codigo: string;
  _idx: number;
}

interface FinancialTransaction {
  id: string;
  descricao: string;
  valor: number;
  tipo: string;
  data_vencimento: string;
  origem: string | null;
  status: string;
  financial_categories: any;
  _source: string;
  _member_name?: string;
}

interface ExtratoLinkDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  extratoTransaction: ExtratoTransaction | null;
  financialTransactions: FinancialTransaction[];
  linkedMap: Record<number, { txId: string; txDescricao: string; txValor: number }>;
  onLink: (extratoIdx: number, financialTxId: string) => void;
  onUnlink: (extratoIdx: number) => void;
  onMarkNoLink?: (extratoIdx: number) => void;
  isNoLink?: boolean;
  prefilledSearch?: string;
}

export default function ExtratoLinkDialog({
  open,
  onOpenChange,
  extratoTransaction,
  financialTransactions,
  linkedMap,
  onLink,
  onUnlink,
  onMarkNoLink,
  isNoLink,
  prefilledSearch,
}: ExtratoLinkDialogProps) {
  const [search, setSearch] = usePersistentFilter("ExtratoLinkDialog:search", "");

  useEffect(() => {
    if (!open || !extratoTransaction) return;
    if (prefilledSearch) {
      setSearch(prefilledSearch);
    } else {
      setSearch(formatBRL(Math.abs(extratoTransaction.valor)));
    }
  }, [open, extratoTransaction, prefilledSearch]);

  const currentLink = extratoTransaction ? linkedMap[extratoTransaction._idx] : null;

  const suggestions = useMemo(() => {
    if (!extratoTransaction) return [];

    const absVal = Math.abs(extratoTransaction.valor);
    const searchLower = search
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");

    // Build set of already-linked financial tx IDs (exclude the current extrato transaction's own link)
    const usedTxIds = new Set<string>();
    Object.entries(linkedMap).forEach(([idxStr, link]) => {
      if (Number(idxStr) !== extratoTransaction._idx) {
        usedTxIds.add(link.txId);
      }
    });

    const candidates = financialTransactions.filter((tx) => {
      if (tx._source !== "transaction") return false;
      // Skip already-linked financial transactions
      if (usedTxIds.has(tx.id)) return false;

      if (searchLower) {
        const desc = (tx.descricao || "")
          .toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "");
        const date = tx.data_vencimento
          ? new Date(tx.data_vencimento + "T00:00:00").toLocaleDateString("pt-BR")
          : "";
        const val = formatBRL(tx.valor);
        const valRaw = tx.valor.toFixed(2);
        const cat = tx.financial_categories
          ? ((Array.isArray(tx.financial_categories)
              ? tx.financial_categories[0]?.nome
              : tx.financial_categories.nome) || "")
              .toLowerCase()
              .normalize("NFD")
              .replace(/[\u0300-\u036f]/g, "")
          : "";
        const member = (tx._member_name || "")
          .toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "");
        const origem = (tx.origem || "")
          .toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "");
        const tipo = (tx.tipo || "")
          .toLowerCase();

        const allText = [desc, date, val, valRaw, cat, member, origem, tipo].join(" ");
        const terms = searchLower.split(/\s+/).filter(t => t.length > 0);
        const allMatch = terms.every(term => {
          const termClean = term.replace(/\./g, "").replace(",", ".");
          return allText.includes(term) || allText.includes(termClean);
        });
        if (!allMatch) {
          return false;
        }
      }

      return true;
    });

    return candidates
      .map((tx) => {
        let score = 0;

        if (Math.abs(tx.valor - absVal) < 0.01) score += 100;
        else if (absVal > 0 && Math.abs(tx.valor - absVal) / absVal < 0.05) score += 50;

        if (tx.data_vencimento && extratoTransaction.data) {
          const [d, m, y] = extratoTransaction.data.split("/");
          const extratoDate = `${y}-${m}-${d}`;
          if (tx.data_vencimento === extratoDate) score += 80;
        }

        return { ...tx, _score: score };
      })
      .sort((a, b) => b._score - a._score);
  }, [extratoTransaction, financialTransactions, search]);

  if (!extratoTransaction) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[80vh] max-w-2xl flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="shrink-0 border-b px-6 pb-4 pt-6">
          <DialogTitle className="flex items-center gap-2 text-base">
            <Link2 className="h-4 w-4" />
            Vincular com Lançamento Financeiro
          </DialogTitle>
        </DialogHeader>

        <div className="flex min-h-0 flex-1 flex-col gap-4 px-6 py-4 overflow-hidden">
          <div className="rounded-lg border border-border bg-muted/30 p-3 space-y-1 shrink-0">
            <p className="text-xs text-muted-foreground">Transação do Extrato:</p>
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{extratoTransaction.descricao}</p>
                <p className="font-mono text-xs text-muted-foreground">{extratoTransaction.data}</p>
              </div>
              <span
                className={`shrink-0 font-mono text-sm font-semibold ${
                  extratoTransaction.valor < 0 ? "text-destructive" : "text-green-600"
                }`}
              >
                {extratoTransaction.valor < 0 ? "-" : "+"}R$ {formatBRL(Math.abs(extratoTransaction.valor))}
              </span>
            </div>
          </div>

          {currentLink && (
            <div className="shrink-0 rounded-lg border border-border bg-muted/30 p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <Check className="h-4 w-4 shrink-0 text-primary" />
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-primary">Vinculado a:</p>
                    <p className="truncate text-sm">{currentLink.txDescricao}</p>
                    <p className="font-mono text-xs text-muted-foreground">
                      R$ {formatBRL(currentLink.txValor)}
                    </p>
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs text-destructive hover:text-destructive"
                  onClick={() => onUnlink(extratoTransaction._idx)}
                >
                  <Unlink className="mr-1 h-3 w-3" />
                  Desvincular
                </Button>
              </div>
            </div>
          )}

          {!currentLink && onMarkNoLink && (
            <div className="shrink-0 flex items-center gap-2">
              {isNoLink ? (
                <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/30 p-3 w-full">
                  <Ban className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <span className="text-xs text-muted-foreground flex-1">Marcado como sem vínculo</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 text-xs"
                    onClick={() => {
                      onMarkNoLink(extratoTransaction._idx);
                      onOpenChange(false);
                    }}
                  >
                    Desfazer
                  </Button>
                </div>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs gap-1"
                  onClick={() => {
                    onMarkNoLink(extratoTransaction._idx);
                    onOpenChange(false);
                  }}
                >
                  <Ban className="h-3 w-3" />
                  Sem Vínculo
                </Button>
              )}
            </div>
          )}

          <div className="relative shrink-0">
            <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Buscar lançamento por descrição, valor, data, categoria..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-8 pl-8 text-xs"
            />
            {search && (
              <button
                onClick={() => setSearch("")}
                className="absolute right-2 top-1/2 -translate-y-1/2"
              >
                <X className="h-3.5 w-3.5 text-muted-foreground hover:text-foreground" />
              </button>
            )}
          </div>

          <div className="scrollbar-visible min-h-0 flex-1 overflow-y-auto pr-1">
            <div className="space-y-1 pb-2">
              {suggestions.length === 0 ? (
                <div className="py-8 text-center text-sm text-muted-foreground">
                  Nenhum lançamento encontrado para esta competência.
                </div>
              ) : (
                suggestions.map((tx) => {
                  const fc = tx.financial_categories;
                  const fcData = fc ? (Array.isArray(fc) ? fc[0] : fc) : null;
                  const IconComp = getIconComponent(fcData?.icone);
                  const colorCls = getColorClass(fcData?.cor);
                  const isExpense = tx.tipo === "despesa" || tx.tipo === "saida";
                  const isExactValue = Math.abs(tx.valor - Math.abs(extratoTransaction.valor)) < 0.01;
                  const isLinked = currentLink?.txId === tx.id;

                  return (
                    <button
                      key={tx.id}
                      className={`w-full rounded-lg border p-3 text-left transition-colors ${
                        isLinked
                          ? "border-primary/40 bg-primary/10"
                          : isExactValue
                            ? "border-primary/30 bg-primary/5 hover:bg-primary/10"
                            : "border-border hover:bg-muted/50"
                      }`}
                      onClick={() => {
                        onLink(extratoTransaction._idx, tx.id);
                        onOpenChange(false);
                      }}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-2">
                            <p className="truncate text-sm font-medium">{tx.descricao}</p>
                            {isExactValue && (
                              <Badge variant="secondary" className="shrink-0 text-[10px]">
                                Valor igual
                              </Badge>
                            )}
                            {tx._score >= 180 && (
                              <Badge variant="outline" className="shrink-0 text-[10px]">
                                Sugerido
                              </Badge>
                            )}
                          </div>
                          <div className="flex items-center gap-3 text-xs text-muted-foreground">
                            <span className="font-mono">
                              {tx.data_vencimento
                                ? new Date(tx.data_vencimento + "T00:00:00").toLocaleDateString("pt-BR")
                                : "—"}
                            </span>
                            {fcData && (
                              <span className="flex items-center gap-1">
                                <span className={`flex h-4 w-4 items-center justify-center rounded-full ${colorCls}`}>
                                  <IconComp className="h-2.5 w-2.5 text-white" />
                                </span>
                                {fcData.nome}
                              </span>
                            )}
                            {tx.origem && <span>{tx.origem}</span>}
                            {tx._member_name && <span>• {tx._member_name}</span>}
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <span
                            className={`font-mono text-sm font-semibold ${
                              isExpense ? "text-destructive" : "text-green-600"
                            }`}
                          >
                            {isExpense ? "-" : "+"}R$ {formatBRL(tx.valor)}
                          </span>
                          <div className="mt-1">
                            <Badge variant="outline" className="text-[10px]">
                              {tx.tipo === "receita"
                                ? "Receita"
                                : tx.tipo === "despesa"
                                  ? "Despesa"
                                  : tx.tipo}
                            </Badge>
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
