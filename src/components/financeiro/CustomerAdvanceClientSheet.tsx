import { useMemo, useState } from "react";
import { Ban, Coins, History, Plus, Receipt, Search, User, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  ADVANCE_SITUATION_LABEL,
  advanceCode,
  balanceOfAdvance,
  consumedOfAdvance,
  formatBRL,
  formatDateBr,
  formatDoc,
  matchesAdvanceFilter,
  paymentLabel,
  situationOfAdvance,
  type CustomerAdvance,
  type CustomerAdvanceUsage,
  type CustomerAdvancesGroup,
} from "@/lib/customer-advances";
import { cn } from "@/lib/utils";

interface Props {
  /** Cliente selecionado na listagem principal (null = painel fechado). */
  group: CustomerAdvancesGroup | null;
  usages: CustomerAdvanceUsage[];
  accountName: Map<string, string>;
  /** Nome das empresas por id — identifica a empresa/unidade de origem de cada adiantamento. */
  companyName?: Map<string, string>;
  onOpenChange: (open: boolean) => void;
  onOpenUsage: (advance: CustomerAdvance) => void;
  onCancel: (advance: CustomerAdvance) => void;
  onNew: () => void;
}

/** Gaveta lateral do CLIENTE: todos os adiantamentos individuais daquele cliente, com busca própria. */
export default function CustomerAdvanceClientSheet({
  group,
  usages,
  accountName,
  companyName,
  onOpenChange,
  onOpenUsage,
  onCancel,
  onNew,
}: Props) {
  const [search, setSearch] = useState("");

  const advances = group?.advances || [];

  const filtered = useMemo(
    () => advances.filter((a) => matchesAdvanceFilter(a, search, usages)),
    [advances, usages, search],
  );

  const saldo = group?.summary.saldoDisponivel || 0;

  return (
    <Sheet open={!!group} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 overflow-y-auto p-0 sm:max-w-5xl">
        <SheetHeader className="space-y-2 border-b border-border p-4 text-left">
          <SheetTitle className="flex items-center gap-2 text-base">
            <User className="h-4 w-4 shrink-0 text-primary" />
            <span className="truncate">{group?.clienteNome || "Adiantamentos do cliente"}</span>
          </SheetTitle>
          <SheetDescription asChild>
            <div className="space-y-2">
              <p className="text-xs text-muted-foreground">{formatDoc(group?.clienteDoc)}</p>
              {group && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="secondary" className="text-[10px]">
                    {group.advances.length} {group.advances.length === 1 ? "crédito" : "créditos"}
                  </Badge>
                  <Badge
                    className={cn(
                      "text-[10px]",
                      saldo > 0
                        ? "bg-emerald-600 text-white hover:bg-emerald-600/90"
                        : "bg-muted text-muted-foreground hover:bg-muted",
                    )}
                  >
                    Saldo disponível {formatBRL(saldo)}
                  </Badge>
                  {group.summary.comSaldo > 0 && (
                    <Badge variant="outline" className="text-[10px]">
                      {group.summary.comSaldo} ativo(s)
                    </Badge>
                  )}
                  {group.summary.compensados > 0 && (
                    <Badge variant="outline" className="text-[10px]">
                      {group.summary.compensados} quitado(s)
                    </Badge>
                  )}
                  {group.summary.cancelados > 0 && (
                    <Badge variant="outline" className="text-[10px]">
                      {group.summary.cancelados} cancelado(s)
                    </Badge>
                  )}
                </div>
              )}
            </div>
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-3 p-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por código, data, forma de pagamento, situação ou valor…"
                className="h-9 pl-9 text-sm"
              />
            </div>
            {search && (
              <Button variant="ghost" size="sm" className="h-8 gap-1 px-2 text-xs" onClick={() => setSearch("")}>
                <X className="h-3.5 w-3.5" /> Limpar
              </Button>
            )}
            <Button size="sm" className="h-9 shrink-0 gap-1.5" onClick={onNew}>
              <Plus className="h-4 w-4" /> Novo adiantamento
            </Button>
          </div>

          {advances.length === 0 ? (
            <div className="flex flex-col items-center gap-1 rounded-xl border border-dashed border-border py-8 text-center">
              <Coins className="h-6 w-6 text-muted-foreground/50" />
              <p className="text-sm font-medium text-foreground">Nenhum adiantamento para este cliente</p>
              <p className="text-xs text-muted-foreground">
                Clique em “Novo adiantamento” para registrar o primeiro recebimento antecipado.
              </p>
            </div>
          ) : filtered.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border py-6 text-center text-sm text-muted-foreground">
              Nenhum adiantamento encontrado com a busca.
            </div>
          ) : (
            <>
              {/* Tabela — desktop / tablet */}
              <div className="hidden overflow-x-auto rounded-xl border border-border md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-xs">Adiantamento</TableHead>
                      <TableHead className="text-xs">Recebimento</TableHead>
                      <TableHead className="text-xs">Pagamento / Conta</TableHead>
                      <TableHead className="text-right text-xs">Valor original</TableHead>
                      <TableHead className="text-right text-xs">Compensado</TableHead>
                      <TableHead className="text-right text-xs">Saldo</TableHead>
                      <TableHead className="text-xs">Situação</TableHead>
                      <TableHead className="text-right text-xs">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filtered.map((a) => {
                      const consumed = consumedOfAdvance(a.id, usages);
                      const balance = balanceOfAdvance(a, usages);
                      const sit = situationOfAdvance(a, usages);
                      const canceled = sit === "cancelado";
                      const count = usages.filter((u) => u.advance_id === a.id && u.status === "ativo").length;
                      return (
                        <TableRow key={a.id} className={cn(canceled && "opacity-70")}>
                          <TableCell className="max-w-[220px]">
                            <p className={cn("truncate text-sm font-medium text-foreground", canceled && "line-through")}>
                              {advanceCode(a.id)}
                            </p>
                            <p className="truncate text-[11px] text-muted-foreground">
                              {companyName?.get(a.company_id) || a.cliente_nome}
                            </p>
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-xs">{formatDateBr(a.data_recebimento)}</TableCell>
                          <TableCell className="text-xs">
                            <Badge variant="secondary" className="w-fit text-[10px]">
                              {paymentLabel(a.forma_pagamento)}
                            </Badge>
                            <p className="mt-1 truncate text-[11px] text-muted-foreground">
                              {a.bank_account_id ? accountName.get(a.bank_account_id) || "Conta bancária" : "Sem conta"}
                            </p>
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-right text-xs font-medium tabular-nums">
                            {formatBRL(a.valor)}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-right text-xs tabular-nums text-muted-foreground">
                            {formatBRL(consumed)}
                          </TableCell>
                          <TableCell
                            className={cn(
                              "whitespace-nowrap text-right text-xs font-semibold tabular-nums",
                              canceled
                                ? "text-muted-foreground line-through"
                                : balance > 0
                                  ? "text-emerald-600 dark:text-emerald-400"
                                  : "text-muted-foreground",
                            )}
                          >
                            {formatBRL(balance)}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={sit === "com_saldo" ? "default" : sit === "cancelado" ? "destructive" : "secondary"}
                              className={cn(
                                "whitespace-nowrap text-[10px]",
                                sit === "com_saldo" && "bg-emerald-600 text-white hover:bg-emerald-600/90",
                                sit === "compensado" && "bg-sky-500/15 text-sky-700 hover:bg-sky-500/20 dark:text-sky-300",
                              )}
                            >
                              {ADVANCE_SITUATION_LABEL[sit]}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                variant="outline"
                                size="sm"
                                className="h-8 gap-1.5 px-2 text-[11px]"
                                onClick={() => onOpenUsage(a)}
                                title="Ver utilização / Histórico de compensações"
                              >
                                <History className="h-3.5 w-3.5" /> Ver utilização
                                {count > 0 && <span className="text-muted-foreground">({count})</span>}
                              </Button>
                              {!canceled && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 text-destructive hover:bg-destructive/10 hover:text-destructive"
                                  title="Cancelar adiantamento"
                                  onClick={() => onCancel(a)}
                                >
                                  <Ban className="h-4 w-4" />
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>

              {/* Cartões — celular */}
              <ul className="space-y-2 md:hidden">
                {filtered.map((a) => {
                  const consumed = consumedOfAdvance(a.id, usages);
                  const balance = balanceOfAdvance(a, usages);
                  const sit = situationOfAdvance(a, usages);
                  const canceled = sit === "cancelado";
                  const count = usages.filter((u) => u.advance_id === a.id && u.status === "ativo").length;
                  return (
                    <li key={a.id} className={cn("rounded-xl border border-border bg-card p-3", canceled && "opacity-70")}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className={cn("truncate text-sm font-semibold text-foreground", canceled && "line-through")}>
                            {advanceCode(a.id)}
                          </p>
                          <p className="truncate text-[11px] text-muted-foreground">
                            {companyName?.get(a.company_id) || a.cliente_nome}
                          </p>
                        </div>
                        <Badge
                          variant={sit === "com_saldo" ? "default" : sit === "cancelado" ? "destructive" : "secondary"}
                          className={cn(
                            "shrink-0 whitespace-nowrap text-[10px]",
                            sit === "com_saldo" && "bg-emerald-600 text-white hover:bg-emerald-600/90",
                            sit === "compensado" && "bg-sky-500/15 text-sky-700 hover:bg-sky-500/20 dark:text-sky-300",
                          )}
                        >
                          {ADVANCE_SITUATION_LABEL[sit]}
                        </Badge>
                      </div>

                      <div className="mt-2 grid grid-cols-3 gap-2 rounded-lg bg-muted/40 p-2 text-[11px]">
                        <div>
                          <p className="text-muted-foreground">Original</p>
                          <p className="font-medium tabular-nums">{formatBRL(a.valor)}</p>
                        </div>
                        <div>
                          <p className="text-muted-foreground">Compensado</p>
                          <p className="font-medium tabular-nums">{formatBRL(consumed)}</p>
                        </div>
                        <div>
                          <p className="text-muted-foreground">Saldo</p>
                          <p
                            className={cn(
                              "font-semibold tabular-nums",
                              canceled ? "line-through" : balance > 0 ? "text-emerald-600 dark:text-emerald-400" : "",
                            )}
                          >
                            {formatBRL(balance)}
                          </p>
                        </div>
                      </div>

                      <p className="mt-2 text-[11px] text-muted-foreground">
                        {formatDateBr(a.data_recebimento)} · {paymentLabel(a.forma_pagamento)} ·{" "}
                        {a.bank_account_id ? accountName.get(a.bank_account_id) || "Conta bancária" : "Sem conta"}
                      </p>

                      <div className="mt-2 flex items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-8 flex-1 gap-1.5 text-[11px]"
                          onClick={() => onOpenUsage(a)}
                        >
                          <History className="h-3.5 w-3.5" /> Ver utilização{count > 0 ? ` (${count})` : ""}
                        </Button>
                        {!canceled && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 gap-1 px-2 text-[11px] text-destructive hover:bg-destructive/10 hover:text-destructive"
                            onClick={() => onCancel(a)}
                          >
                            <Ban className="h-3.5 w-3.5" /> Cancelar
                          </Button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          )}

          {advances.length > 0 && filtered.length > 0 && (
            <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <Receipt className="h-3.5 w-3.5" />
              {filtered.length} de {advances.length} adiantamento(s) — cada crédito permanece identificado individualmente.
            </p>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
