import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  CheckCircle2, Link2, Unlink, Ban, Search, PlusCircle, Sparkles, Loader2, ArrowRight, AlertCircle,
} from "lucide-react";
import {
  formatBRLConciliacao, isProducaoTx, isProducaoExpense, type LinkInfo,
} from "@/lib/extrato-conciliacao";

interface Props {
  sortedTransactions: any[];
  savedTransactions: any[];
  linkedMap: Record<number, LinkInfo>;
  noLinkSet: Set<number>;
  isAutoConciliando: boolean;
  onAutoConciliar: () => void;
  onVincular: (extratoIdx: number) => void;
  onDesvincular: (extratoIdx: number) => void;
  onIgnorar: (extratoIdx: number) => void;
  onLancarProducao: (extratoIdx: number) => Promise<void> | void;
  onBuscarNoExtrato: (valor: number) => void;
}

function fmtDateBR(iso?: string | null) {
  if (!iso) return "—";
  return new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString("pt-BR");
}

export default function ConciliacaoPanel({
  sortedTransactions, savedTransactions, linkedMap, noLinkSet,
  isAutoConciliando, onAutoConciliar, onVincular, onDesvincular, onIgnorar,
  onLancarProducao, onBuscarNoExtrato,
}: Props) {
  const [lancandoIdx, setLancandoIdx] = useState<number | null>(null);

  const producaoTxs = useMemo(
    () => savedTransactions.filter((t: any) => isProducaoTx(t)),
    [savedTransactions]
  );

  const linkedTxIds = useMemo(
    () => new Set(Object.values(linkedMap).map((l) => l.txId)),
    [linkedMap]
  );

  const pendentesExtrato = useMemo(
    () => sortedTransactions.filter((tx: any) => !linkedMap[tx._idx] && !noLinkSet.has(tx._idx)),
    [sortedTransactions, linkedMap, noLinkSet]
  );

  const conciliados = useMemo(
    () => sortedTransactions
      .filter((tx: any) => Boolean(linkedMap[tx._idx]))
      .map((tx: any) => ({ ext: tx, link: linkedMap[tx._idx] })),
    [sortedTransactions, linkedMap]
  );

  const pendentesProducao = useMemo(
    () => producaoTxs.filter((tx: any) => !linkedTxIds.has(tx.id)),
    [producaoTxs, linkedTxIds]
  );

  const total = sortedTransactions.length;
  const pct = total > 0 ? Math.round((conciliados.length / total) * 100) : 0;

  return (
    <div className="space-y-3">
      {/* Cabeçalho da conciliação */}
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-card p-3">
        <div className="min-w-[180px] flex-1">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-foreground">Índice de Conciliação</span>
            <span className="font-mono font-semibold text-foreground">{pct}%</span>
          </div>
          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary transition-all"
              style={{ width: `${pct}%` }}
            />
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            {conciliados.length} de {total} itens do extrato conciliados
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="gap-1 text-[11px]">
            <AlertCircle className="h-3 w-3 text-orange-500" />
            {pendentesExtrato.length} pendente(s) no extrato
          </Badge>
          <Badge variant="outline" className="gap-1 text-[11px]">
            <CheckCircle2 className="h-3 w-3 text-green-600" />
            {conciliados.length} conciliado(s)
          </Badge>
          <Badge variant="outline" className="gap-1 text-[11px]">
            <ArrowRight className="h-3 w-3 text-blue-500" />
            {pendentesProducao.length} só na produção
          </Badge>
          <Button
            size="sm"
            className="h-8 gap-1.5 text-xs"
            onClick={onAutoConciliar}
            disabled={isAutoConciliando || pendentesExtrato.length === 0 || pendentesProducao.length === 0}
          >
            {isAutoConciliando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            Executar Conciliação Automática
          </Button>
        </div>
      </div>

      {/* 3 colunas */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        {/* Coluna 1: Pendentes no Extrato */}
        <div className="flex min-w-0 flex-col rounded-lg border border-border bg-card">
          <div className="flex items-center justify-between border-b border-border px-3 py-2">
            <h4 className="text-xs font-semibold text-foreground">Pendentes no Extrato</h4>
            <Badge variant="secondary" className="text-[10px]">{pendentesExtrato.length}</Badge>
          </div>
          <div className="scrollbar-visible max-h-[520px] space-y-2 overflow-y-auto p-2">
            {pendentesExtrato.length === 0 ? (
              <p className="py-8 text-center text-xs text-muted-foreground">Nenhuma pendência no extrato.</p>
            ) : pendentesExtrato.map((tx: any) => {
              const fc = tx.matchedRule?.financial_categories;
              const fcData = fc ? (Array.isArray(fc) ? fc[0] : fc) : null;
              const catNome = tx.matchedRule?.categoria_nome || fcData?.nome || "Sem categoria";
              const isBusy = lancandoIdx === tx._idx;
              return (
                <div key={tx._idx} className="rounded-md border border-border bg-background p-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-foreground">{tx.descricao}</p>
                      <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                        {tx.data}{tx.hora ? ` às ${tx.hora.slice(0, 5)}` : ""}
                      </p>
                    </div>
                    <span className={`shrink-0 font-mono text-xs font-semibold ${tx.valor < 0 ? "text-destructive" : "text-green-600"}`}>
                      {tx.valor < 0 ? "-" : "+"}R$ {formatBRLConciliacao(tx.valor)}
                    </span>
                  </div>
                  <p className="mt-1 truncate text-[11px] text-muted-foreground">Categoria: {catNome}</p>
                  <div className="mt-2 flex flex-wrap gap-1">
                    <Button
                      size="sm"
                      variant="default"
                      className="h-6 gap-1 px-2 text-[11px]"
                      disabled={isBusy}
                      onClick={async () => {
                        setLancandoIdx(tx._idx);
                        try { await onLancarProducao(tx._idx); } finally { setLancandoIdx(null); }
                      }}
                    >
                      {isBusy ? <Loader2 className="h-3 w-3 animate-spin" /> : <PlusCircle className="h-3 w-3" />}
                      Lançar na Produção
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-6 gap-1 px-2 text-[11px]"
                      onClick={() => onVincular(tx._idx)}
                    >
                      <Link2 className="h-3 w-3" />
                      Vincular
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 gap-1 px-2 text-[11px] text-muted-foreground"
                      onClick={() => onIgnorar(tx._idx)}
                    >
                      <Ban className="h-3 w-3" />
                      Ignorar
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Coluna 2: Conciliados */}
        <div className="flex min-w-0 flex-col rounded-lg border border-border bg-card">
          <div className="flex items-center justify-between border-b border-border px-3 py-2">
            <h4 className="text-xs font-semibold text-foreground">Conciliados (Batidos)</h4>
            <Badge variant="secondary" className="text-[10px]">{conciliados.length}</Badge>
          </div>
          <div className="scrollbar-visible max-h-[520px] space-y-2 overflow-y-auto p-2">
            {conciliados.length === 0 ? (
              <p className="py-8 text-center text-xs text-muted-foreground">Nenhum item conciliado ainda.</p>
            ) : conciliados.map(({ ext, link }: any) => (
              <div key={ext._idx} className="rounded-md border border-green-500/30 bg-green-500/5 p-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-foreground">{ext.descricao}</p>
                    <p className="font-mono text-[11px] text-muted-foreground">
                      {ext.data} · {ext.valor < 0 ? "-" : "+"}R$ {formatBRLConciliacao(ext.valor)}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-6 w-6 shrink-0 p-0 text-destructive hover:text-destructive"
                    title="Desvincular"
                    onClick={() => onDesvincular(ext._idx)}
                  >
                    <Unlink className="h-3 w-3" />
                  </Button>
                </div>
                <div className="my-1.5 flex items-center gap-1 text-[10px] text-muted-foreground">
                  <span className="h-px flex-1 bg-border" />
                  <Link2 className="h-3 w-3 text-primary" />
                  <span className="h-px flex-1 bg-border" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-foreground">{link.txDescricao}</p>
                  <p className="font-mono text-[11px] text-muted-foreground">
                    R$ {formatBRLConciliacao(link.txValor)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Coluna 3: Pendentes na Produção */}
        <div className="flex min-w-0 flex-col rounded-lg border border-border bg-card">
          <div className="flex items-center justify-between border-b border-border px-3 py-2">
            <h4 className="text-xs font-semibold text-foreground">Pendentes na Produção</h4>
            <Badge variant="secondary" className="text-[10px]">{pendentesProducao.length}</Badge>
          </div>
          <div className="scrollbar-visible max-h-[520px] space-y-2 overflow-y-auto p-2">
            {pendentesProducao.length === 0 ? (
              <p className="py-8 text-center text-xs text-muted-foreground">Todos os lançamentos da produção estão conciliados.</p>
            ) : pendentesProducao.map((tx: any) => {
              const isExp = isProducaoExpense(tx);
              const fc = tx.financial_categories;
              const fcData = fc ? (Array.isArray(fc) ? fc[0] : fc) : null;
              return (
                <div key={tx.id} className="rounded-md border border-border bg-background p-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-foreground">{tx.descricao}</p>
                      <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                        {fmtDateBR(tx.data_pagamento || tx.data_vencimento)}
                        {tx.status ? ` · ${tx.status}` : ""}
                      </p>
                    </div>
                    <span className={`shrink-0 font-mono text-xs font-semibold ${isExp ? "text-destructive" : "text-green-600"}`}>
                      {isExp ? "-" : "+"}R$ {formatBRLConciliacao(tx.valor)}
                    </span>
                  </div>
                  {fcData?.nome && (
                    <p className="mt-1 truncate text-[11px] text-muted-foreground">{fcData.nome}</p>
                  )}
                  <div className="mt-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-6 gap-1 px-2 text-[11px]"
                      onClick={() => onBuscarNoExtrato(Math.abs(Number(tx.valor) || 0))}
                    >
                      <Search className="h-3 w-3" />
                      Buscar no Extrato
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
