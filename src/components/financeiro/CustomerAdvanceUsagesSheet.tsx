import { useMemo, useState } from "react";
import { ArrowDownCircle, ArrowUpCircle, History, Receipt, Search, Undo2, X } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  ADVANCE_SITUATION_LABEL,
  advanceCode,
  balanceOfAdvance,
  buildAdvanceLedger,
  consumedOfAdvance,
  formatBRL,
  formatDateBr,
  formatDateTimeBr,
  formatDoc,
  formatTimeBr,
  operationCode,
  paymentLabel,
  situationOfAdvance,
  type CustomerAdvance,
  type CustomerAdvanceUsage,
} from "@/lib/customer-advances";
import type { AdvanceUsageContext } from "@/hooks/useAdvanceUsageContext";
import { cn } from "@/lib/utils";

interface Props {
  advance: CustomerAdvance | null;
  usages: CustomerAdvanceUsage[];
  context?: AdvanceUsageContext;
  companyName?: string;
  accountLabel?: string;
  onOpenChange: (open: boolean) => void;
}

const norm = (v?: string | null) =>
  String(v || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

export default function CustomerAdvanceUsagesSheet({
  advance,
  usages,
  context,
  companyName,
  accountLabel,
  onOpenChange,
}: Props) {
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const list = useMemo(() => {
    if (!advance) return [];
    return usages
      .filter((u) => u.advance_id === advance.id)
      .slice()
      .sort((a, b) => {
        const d = String(b.data).localeCompare(String(a.data));
        if (d !== 0) return d;
        return String(b.created_at || "").localeCompare(String(a.created_at || ""));
      });
  }, [advance, usages]);

  const ledger = useMemo(() => (advance ? buildAdvanceLedger(advance, usages) : []), [advance, usages]);

  const filtered = useMemo(() => {
    const q = norm(search);
    return list.filter((u) => {
      const d = String(u.data || "").slice(0, 10);
      if (from && d < from) return false;
      if (to && d > to) return false;
      if (!q) return true;
      const title = context?.titles[u.id];
      const hay = norm(
        [
          u.referencia,
          u.descricao,
          operationCode(u.operation_id),
          u.operation_id,
          title?.numero_nota,
          title?.descricao,
          title?.contract_id ? context?.contracts[title.contract_id] : null,
          u.status === "ativo" ? "ativo" : "estornado",
        ]
          .filter(Boolean)
          .join(" "),
      );
      return hay.includes(q);
    });
  }, [list, search, from, to, context]);

  const consumed = advance ? consumedOfAdvance(advance.id, usages) : 0;
  const balance = advance ? balanceOfAdvance(advance, usages) : 0;
  const sit = advance ? situationOfAdvance(advance, usages) : "com_saldo";
  const hasFilter = !!(search.trim() || from || to);
  const clear = () => {
    setSearch("");
    setFrom("");
    setTo("");
  };

  return (
    <Sheet open={!!advance} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 overflow-y-auto p-0 sm:max-w-3xl">
        <SheetHeader className="space-y-1 border-b border-border p-4 text-left">
          <SheetTitle className="flex items-center gap-2 text-base">
            <History className="h-4 w-4 text-primary" />
            Ver utilização / Histórico de compensações
          </SheetTitle>
          <SheetDescription className="text-xs">
            {advance
              ? `${advanceCode(advance.id)} • ${advance.cliente_nome}${advance.cliente_doc ? ` • ${formatDoc(advance.cliente_doc)}` : ""}`
              : ""}
          </SheetDescription>
        </SheetHeader>

        {advance && (
          <div className="space-y-4 p-4">
            {/* Resumo do adiantamento */}
            <div className="grid grid-cols-2 gap-2 rounded-xl border border-border bg-muted/30 p-3 sm:grid-cols-4">
              <div>
                <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Valor original</p>
                <p className="text-sm font-semibold text-foreground">{formatBRL(advance.valor)}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Total utilizado</p>
                <p className="text-sm font-semibold text-sky-600 dark:text-sky-400">{formatBRL(consumed)}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Saldo disponível</p>
                <p
                  className={cn(
                    "text-sm font-semibold",
                    sit === "cancelado"
                      ? "text-muted-foreground line-through"
                      : balance > 0
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-muted-foreground",
                  )}
                >
                  {formatBRL(balance)}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Situação</p>
                <Badge
                  variant={sit === "com_saldo" ? "default" : sit === "cancelado" ? "destructive" : "secondary"}
                  className={cn(
                    "mt-0.5 whitespace-nowrap text-[10px]",
                    sit === "com_saldo" && "bg-emerald-600 text-white hover:bg-emerald-600/90",
                    sit === "compensado" && "bg-sky-500/15 text-sky-700 hover:bg-sky-500/20 dark:text-sky-300",
                  )}
                >
                  {ADVANCE_SITUATION_LABEL[sit]}
                </Badge>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <span>Recebido em {formatDateBr(advance.data_recebimento)}</span>
              <span>Forma: {paymentLabel(advance.forma_pagamento)}</span>
              {accountLabel && <span>Conta: {accountLabel}</span>}
              {companyName && <span>Empresa: {companyName}</span>}
            </div>

            {advance.observacao && (
              <p className="rounded-lg border border-border/70 bg-card p-2.5 text-xs text-muted-foreground">
                {advance.observacao}
              </p>
            )}

            <Separator />

            {/* Filtros do histórico */}
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar por título, documento, contrato ou operação…"
                  className="h-9 pl-9 text-sm"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <Input
                  type="date"
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                  className="h-9 w-[140px] text-xs"
                  aria-label="Período inicial"
                />
                <span className="text-xs text-muted-foreground">até</span>
                <Input
                  type="date"
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                  className="h-9 w-[140px] text-xs"
                  aria-label="Período final"
                />
                {hasFilter && (
                  <Button variant="ghost" size="sm" className="h-8 gap-1 px-2 text-xs" onClick={clear}>
                    <X className="h-3.5 w-3.5" /> Limpar
                  </Button>
                )}
              </div>
            </div>

            {/* Compensações — tabela (desktop/tablet) */}
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Compensações ({filtered.length}
                {hasFilter ? ` de ${list.length}` : ""})
              </p>

              {list.length === 0 ? (
                <div className="flex flex-col items-center gap-1 rounded-xl border border-dashed border-border py-8 text-center">
                  <Receipt className="h-6 w-6 text-muted-foreground/60" />
                  <p className="text-sm text-muted-foreground">Nenhuma utilização registrada para este adiantamento.</p>
                </div>
              ) : filtered.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border py-6 text-center text-sm text-muted-foreground">
                  Nenhuma compensação encontrada com os filtros.
                </div>
              ) : (
                <>
                  <div className="hidden overflow-x-auto rounded-xl border border-border md:block">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="text-xs">Data / hora</TableHead>
                          <TableHead className="text-xs">Título / documento</TableHead>
                          <TableHead className="text-xs">Descrição</TableHead>
                          <TableHead className="text-xs">Responsável</TableHead>
                          <TableHead className="text-right text-xs">Valor</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {filtered.map((u) => {
                          const estornado = u.status !== "ativo";
                          const title = context?.titles[u.id];
                          const contrato = title?.contract_id ? context?.contracts[title.contract_id] : null;
                          const responsavel = u.created_by ? context?.profiles[u.created_by] : null;
                          return (
                            <TableRow key={u.id} className={cn(estornado && "opacity-70")}>
                              <TableCell className="whitespace-nowrap align-top text-xs">
                                <p className="font-medium text-foreground">{formatDateBr(u.data)}</p>
                                <p className="text-[11px] text-muted-foreground">
                                  {formatTimeBr(u.created_at) || "—"}
                                </p>
                              </TableCell>
                              <TableCell className="align-top text-xs">
                                <p className="font-medium text-foreground">{u.referencia || "Sem referência"}</p>
                                {title?.numero_nota && (
                                  <p className="text-[11px] text-muted-foreground">NF {title.numero_nota}</p>
                                )}
                                {contrato && <p className="text-[11px] text-muted-foreground">{contrato}</p>}
                                <p className="text-[10px] text-muted-foreground/80">{operationCode(u.operation_id)}</p>
                              </TableCell>
                              <TableCell className="max-w-[220px] align-top text-xs text-muted-foreground">
                                <p className="line-clamp-3">{u.descricao || title?.descricao || "—"}</p>
                                {estornado && u.estornado_em && (
                                  <p className="mt-1 text-[10px]">Estornado em {formatDateTimeBr(u.estornado_em)}</p>
                                )}
                              </TableCell>
                              <TableCell className="align-top text-xs text-muted-foreground">
                                {responsavel || "—"}
                              </TableCell>
                              <TableCell className="whitespace-nowrap text-right align-top text-xs">
                                <p
                                  className={cn(
                                    "font-semibold",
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
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>

                  {/* Compensações — cartões (celular) */}
                  <ul className="space-y-2 md:hidden">
                    {filtered.map((u) => {
                      const estornado = u.status !== "ativo";
                      const title = context?.titles[u.id];
                      const contrato = title?.contract_id ? context?.contracts[title.contract_id] : null;
                      const responsavel = u.created_by ? context?.profiles[u.created_by] : null;
                      return (
                        <li
                          key={u.id}
                          className={cn(
                            "rounded-xl border border-border bg-card p-3",
                            estornado && "opacity-70",
                          )}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-foreground">
                                {u.referencia || "Sem referência"}
                              </p>
                              <p className="text-[11px] text-muted-foreground">
                                {formatDateBr(u.data)}
                                {formatTimeBr(u.created_at) ? ` · ${formatTimeBr(u.created_at)}` : ""}
                              </p>
                            </div>
                            <div className="shrink-0 text-right">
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
                          <div className="mt-2 space-y-0.5 text-[11px] text-muted-foreground">
                            {title?.numero_nota && <p>NF {title.numero_nota}</p>}
                            {contrato && <p>{contrato}</p>}
                            {u.descricao && <p className="leading-relaxed">{u.descricao}</p>}
                            {responsavel && <p>Responsável: {responsavel}</p>}
                            <p className="text-[10px] text-muted-foreground/80">{operationCode(u.operation_id)}</p>
                            {estornado && u.estornado_em && (
                              <p>Estornado em {formatDateTimeBr(u.estornado_em)}</p>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
            </div>

            <Separator />

            {/* Memória financeira do crédito */}
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Memória financeira do adiantamento
              </p>
              <div className="overflow-x-auto rounded-xl border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-xs">Data</TableHead>
                      <TableHead className="text-xs">Movimentação</TableHead>
                      <TableHead className="text-right text-xs">Valor</TableHead>
                      <TableHead className="text-right text-xs">Saldo</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {ledger.map((e) => (
                      <TableRow key={e.id}>
                        <TableCell className="whitespace-nowrap text-xs">{formatDateBr(e.data)}</TableCell>
                        <TableCell className="text-xs">
                          <span className="flex items-start gap-1.5">
                            {e.valor >= 0 ? (
                              <ArrowUpCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                            ) : (
                              <ArrowDownCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-600" />
                            )}
                            <span className="min-w-0">
                              <span className="block font-medium text-foreground">
                                {e.kind === "entrada"
                                  ? "Entrada original do adiantamento"
                                  : e.kind === "compensacao"
                                    ? "Compensação em título"
                                    : e.kind === "estorno"
                                      ? "Estorno / reversão"
                                      : "Cancelamento"}
                              </span>
                              <span className="block text-[11px] text-muted-foreground">
                                {e.referencia ? `${e.referencia} — ` : ""}
                                {e.descricao}
                              </span>
                            </span>
                          </span>
                        </TableCell>
                        <TableCell
                          className={cn(
                            "whitespace-nowrap text-right text-xs font-medium tabular-nums",
                            e.valor >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-foreground",
                          )}
                        >
                          {e.valor >= 0 ? "+" : "−"} {formatBRL(Math.abs(e.valor))}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-right text-xs font-semibold tabular-nums text-foreground">
                          {formatBRL(e.saldo)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <p className="text-[11px] text-muted-foreground">
                A utilização de adiantamento não gera nova entrada de caixa ou banco: o recurso já foi registrado no
                recebimento original do adiantamento.
              </p>
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
