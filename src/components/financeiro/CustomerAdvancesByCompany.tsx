import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Ban,
  Building2,
  ChevronRight,
  Coins,
  Loader2,
  Plus,
  Receipt,
  Search,
  TrendingDown,
  Undo2,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useFinanceiroScope } from "@/hooks/useFinanceiroScope";
import {
  useBankAccountsMulti,
  useCancelCustomerAdvance,
  useCustomerAdvancesMulti,
} from "@/hooks/useCustomerAdvances";
import {
  balanceOfAdvance,
  consumedOfAdvance,
  formatBRL,
  formatDateBr,
  formatDoc,
  matchesAdvanceSearch,
  paymentLabel,
  situationOfAdvance,
  summarizeAdvances,
  summarizeAdvancesByCompany,
  type AdvanceSituation,
  type CustomerAdvance,
  type CustomerAdvanceUsage,
} from "@/lib/customer-advances";
import { cn } from "@/lib/utils";
import NewCustomerAdvanceDialog from "./NewCustomerAdvanceDialog";

type SituationFilter = "todos" | AdvanceSituation;

const SITUATION_LABEL: Record<AdvanceSituation, string> = {
  com_saldo: "Ativo com saldo",
  compensado: "Quitado / Compensado",
  cancelado: "Cancelado",
};

const onlyDigits = (v?: string | null) => (v || "").replace(/\D/g, "");

interface ByCompanyProps {
  /** Empresa já escolhida no seletor do Financeiro: abre a lateral dela automaticamente. */
  initialCompanyId?: string;
}

/** Visão do escritório: adiantamentos organizados por empresa; ao clicar, abre a lateral com todos os detalhes. */
export default function CustomerAdvancesByCompany({ initialCompanyId }: ByCompanyProps) {
  const { companies, loadingCompanies } = useFinanceiroScope();
  const companyIds = useMemo(() => companies.map((c) => c.id), [companies]);
  const { advances, usages, isLoading, isError, error } = useCustomerAdvancesMulti(companyIds);
  const { data: accounts = [] } = useBankAccountsMulti(companyIds);
  const cancelAdvance = useCancelCustomerAdvance();

  const [companySearch, setCompanySearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(initialCompanyId || null);

  useEffect(() => {
    if (initialCompanyId) setSelectedId(initialCompanyId);
  }, [initialCompanyId]);
  const [advSearch, setAdvSearch] = useState("");
  const [situation, setSituation] = useState<SituationFilter>("todos");
  const [newOpen, setNewOpen] = useState(false);
  const [canceling, setCanceling] = useState<CustomerAdvance | null>(null);

  const accountName = useMemo(() => {
    const map = new Map<string, string>();
    accounts.forEach((a) => map.set(a.id, `${a.banco} • ${a.conta}`));
    return map;
  }, [accounts]);

  const summaries = useMemo(() => summarizeAdvancesByCompany(advances, usages), [advances, usages]);
  const overall = useMemo(() => summarizeAdvances(advances, usages), [advances, usages]);

  const filteredCompanies = useMemo(() => {
    const q = companySearch.trim().toLowerCase();
    const digits = onlyDigits(companySearch);
    if (!q) return companies;
    return companies.filter((c) => {
      const nome = `${c.nome_fantasia || ""} ${c.razao_social || ""}`.toLowerCase();
      if (nome.includes(q)) return true;
      if ((c.cnpj || "").toLowerCase().includes(q)) return true;
      return digits.length >= 3 && onlyDigits(c.cnpj).includes(digits);
    });
  }, [companies, companySearch]);

  const selectedCompany = useMemo(
    () => companies.find((c) => c.id === selectedId) || null,
    [companies, selectedId],
  );

  const companyAdvances = useMemo(
    () => advances.filter((a) => a.company_id === selectedId),
    [advances, selectedId],
  );

  const companyUsages = useMemo(() => {
    const ids = new Set(companyAdvances.map((a) => a.id));
    return usages.filter((u) => ids.has(u.advance_id));
  }, [companyAdvances, usages]);

  const companySummary = selectedId ? summaries.get(selectedId) : undefined;

  const filteredAdvances = useMemo(() => {
    return companyAdvances.filter((a) => {
      if (!matchesAdvanceSearch(a, advSearch)) return false;
      if (situation !== "todos" && situationOfAdvance(a, usages) !== situation) return false;
      return true;
    });
  }, [companyAdvances, usages, advSearch, situation]);

  const openCompany = (id: string) => {
    setAdvSearch("");
    setSituation("todos");
    setSelectedId(id);
  };

  const confirmCancel = async () => {
    if (!canceling) return;
    try {
      await cancelAdvance.mutateAsync(canceling.id);
      toast.success("Adiantamento cancelado e títulos vinculados reabertos.");
      setCanceling(null);
    } catch (err: any) {
      toast.error(err?.message || "Não foi possível cancelar o adiantamento.");
    }
  };

  const overallKpis = [
    { label: "Total recebido", value: formatBRL(overall.totalRecebido), icon: Wallet, tone: "text-primary bg-primary/10" },
    { label: "Total compensado", value: formatBRL(overall.totalCompensado), icon: TrendingDown, tone: "text-sky-600 bg-sky-500/10" },
    { label: "Saldo disponível", value: formatBRL(overall.saldoDisponivel), icon: Coins, tone: "text-emerald-600 bg-emerald-500/10" },
    { label: "Clientes com crédito", value: String(overall.clientesComCredito), icon: Users, tone: "text-amber-600 bg-amber-500/10" },
  ];

  return (
    <div className="space-y-4">
      {/* Indicadores gerais */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {overallKpis.map((k) => {
          const Icon = k.icon;
          return (
            <Card key={k.label} className="border-border/70">
              <CardContent className="flex items-center gap-3 p-4">
                <div className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-lg", k.tone)}>
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground">{k.label}</p>
                  <p className="truncate text-lg font-bold tracking-tight text-foreground">{k.value}</p>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Busca de empresa */}
      <Card className="border-border/70">
        <CardContent className="p-3 sm:p-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={companySearch}
              onChange={(e) => setCompanySearch(e.target.value)}
              placeholder="Buscar empresa por nome ou CNPJ…"
              className="pl-9"
            />
          </div>
        </CardContent>
      </Card>

      {/* Empresas */}
      {loadingCompanies || isLoading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : isError ? (
        <div className="flex flex-col items-center gap-2 py-12 text-center">
          <AlertTriangle className="h-6 w-6 text-destructive" />
          <p className="text-sm text-muted-foreground">
            Não foi possível carregar os adiantamentos. {(error as any)?.message || ""}
          </p>
        </div>
      ) : filteredCompanies.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
          {companies.length === 0 ? "Nenhuma empresa disponível para o seu usuário." : "Nenhuma empresa encontrada com a busca."}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filteredCompanies.map((c) => {
            const s = summaries.get(c.id);
            const saldo = s?.saldoDisponivel || 0;
            const total = s?.totalAdiantamentos || 0;
            return (
              <Card
                key={c.id}
                className="cursor-pointer border-border/70 transition-all hover:border-primary/50 hover:shadow-md"
                onClick={() => openCompany(c.id)}
              >
                <CardContent className="space-y-3 p-4">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <Building2 className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-foreground">{c.nome_fantasia || c.razao_social}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">{formatDoc(c.cnpj)}</p>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                  </div>

                  <div className="grid grid-cols-3 gap-2 rounded-lg border border-border/70 bg-muted/30 p-2 text-center">
                    <div>
                      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Recebido</p>
                      <p className="truncate text-xs font-semibold text-foreground">{formatBRL(s?.totalRecebido || 0)}</p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Compensado</p>
                      <p className="truncate text-xs font-semibold text-foreground">{formatBRL(s?.totalCompensado || 0)}</p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Saldo</p>
                      <p className={cn("truncate text-xs font-semibold", saldo > 0 ? "text-emerald-600" : "text-muted-foreground")}>
                        {formatBRL(saldo)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                    <Badge variant="secondary" className="text-[10px]">
                      {total} {total === 1 ? "adiantamento" : "adiantamentos"}
                    </Badge>
                    {(s?.comSaldo || 0) > 0 && (
                      <Badge className="bg-emerald-600 text-[10px] text-white hover:bg-emerald-600/90">
                        {s?.comSaldo} com saldo
                      </Badge>
                    )}
                    {(s?.totalCompensacoes || 0) > 0 && (
                      <Badge variant="outline" className="text-[10px]">
                        {s?.totalCompensacoes} compensações
                      </Badge>
                    )}
                    {s?.ultimoRecebimento && <span>Último: {formatDateBr(s.ultimoRecebimento)}</span>}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Lateral com os adiantamentos e compensações da empresa */}
      <Sheet open={!!selectedCompany} onOpenChange={(open) => !open && setSelectedId(null)}>
        <SheetContent side="right" className="flex w-full flex-col gap-0 overflow-y-auto p-0 sm:max-w-2xl">
          <SheetHeader className="space-y-1 border-b border-border p-4 text-left">
            <SheetTitle className="flex items-center gap-2 text-base">
              <Building2 className="h-4 w-4 text-primary" />
              {selectedCompany ? selectedCompany.nome_fantasia || selectedCompany.razao_social : "Empresa"}
            </SheetTitle>
            <SheetDescription className="text-xs">
              {selectedCompany ? formatDoc(selectedCompany.cnpj) : ""} • Adiantamentos e compensações
            </SheetDescription>
          </SheetHeader>

          {selectedCompany && (
            <div className="space-y-4 p-4">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  { label: "Recebido", value: formatBRL(companySummary?.totalRecebido || 0), tone: "text-foreground" },
                  { label: "Compensado", value: formatBRL(companySummary?.totalCompensado || 0), tone: "text-sky-600" },
                  { label: "Saldo", value: formatBRL(companySummary?.saldoDisponivel || 0), tone: "text-emerald-600" },
                  { label: "Clientes c/ crédito", value: String(companySummary?.clientesComCredito || 0), tone: "text-amber-600" },
                ].map((k) => (
                  <div key={k.label} className="rounded-lg border border-border bg-muted/30 p-2 text-center">
                    <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{k.label}</p>
                    <p className={cn("truncate text-sm font-semibold", k.tone)}>{k.value}</p>
                  </div>
                ))}
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={advSearch}
                    onChange={(e) => setAdvSearch(e.target.value)}
                    placeholder="Buscar cliente ou CPF/CNPJ…"
                    className="pl-9"
                  />
                </div>
                <Select value={situation} onValueChange={(v) => setSituation(v as SituationFilter)}>
                  <SelectTrigger className="w-full sm:w-48">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todos">Todos</SelectItem>
                    <SelectItem value="com_saldo">Com saldo disponível</SelectItem>
                    <SelectItem value="compensado">Totalmente compensados</SelectItem>
                    <SelectItem value="cancelado">Cancelados</SelectItem>
                  </SelectContent>
                </Select>
                <Button onClick={() => setNewOpen(true)} className="shrink-0 gap-1.5">
                  <Plus className="h-4 w-4" /> Novo
                </Button>
              </div>

              {filteredAdvances.length === 0 ? (
                <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border py-10 text-center">
                  <Coins className="h-7 w-7 text-muted-foreground/50" />
                  <p className="text-sm font-medium text-foreground">
                    {companyAdvances.length === 0 ? "Nenhum adiantamento nesta empresa" : "Nenhum adiantamento com os filtros"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {companyAdvances.length === 0
                      ? "Clique em “Novo” para registrar o primeiro recebimento antecipado."
                      : "Ajuste a busca ou a situação."}
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredAdvances.map((a) => (
                    <AdvanceDetailCard
                      key={a.id}
                      advance={a}
                      usages={usages}
                      accountLabel={a.bank_account_id ? accountName.get(a.bank_account_id) || "Conta bancária" : "Sem conta"}
                      onCancel={() => setCanceling(a)}
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </SheetContent>
      </Sheet>

      {selectedCompany && (
        <NewCustomerAdvanceDialog
          open={newOpen}
          onOpenChange={setNewOpen}
          companyId={selectedCompany.id}
          companyName={selectedCompany.nome_fantasia || selectedCompany.razao_social}
        />
      )}

      <AlertDialog open={!!canceling} onOpenChange={(open) => !open && setCanceling(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancelar adiantamento?</AlertDialogTitle>
            <AlertDialogDescription>
              O adiantamento de <strong>{canceling?.cliente_nome}</strong> no valor de{" "}
              <strong>{formatBRL(canceling?.valor || 0)}</strong> será marcado como cancelado e os títulos/notas que
              foram abatidos com este saldo serão reabertos automaticamente. Esta ação não exclui o histórico.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={cancelAdvance.isPending}>Voltar</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void confirmCancel();
              }}
              disabled={cancelAdvance.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {cancelAdvance.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Cancelar adiantamento
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function AdvanceDetailCard({
  advance,
  usages,
  accountLabel,
  onCancel,
}: {
  advance: CustomerAdvance;
  usages: CustomerAdvanceUsage[];
  accountLabel: string;
  onCancel: () => void;
}) {
  const consumed = consumedOfAdvance(advance.id, usages);
  const balance = balanceOfAdvance(advance, usages);
  const sit = situationOfAdvance(advance, usages);
  const canceled = sit === "cancelado";
  const list = usages
    .filter((u) => u.advance_id === advance.id)
    .slice()
    .sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : 0));

  return (
    <div className={cn("rounded-xl border border-border bg-card p-3", canceled && "opacity-70")}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className={cn("truncate text-sm font-semibold text-foreground", canceled && "line-through")}>
            {advance.cliente_nome}
          </p>
          <p className="text-xs text-muted-foreground">{formatDoc(advance.cliente_doc)}</p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <Badge
            variant={sit === "com_saldo" ? "default" : sit === "cancelado" ? "destructive" : "secondary"}
            className={cn(
              "whitespace-nowrap text-[10px]",
              sit === "com_saldo" && "bg-emerald-600 text-white hover:bg-emerald-600/90",
              sit === "compensado" && "bg-sky-500/15 text-sky-700 hover:bg-sky-500/20 dark:text-sky-300",
            )}
          >
            {SITUATION_LABEL[sit]}
          </Badge>
          {!canceled && (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 gap-1 px-2 text-[11px] text-destructive hover:bg-destructive/10 hover:text-destructive"
              onClick={onCancel}
            >
              <Ban className="h-3.5 w-3.5" /> Cancelar
            </Button>
          )}
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg border border-border/70 bg-muted/30 p-2 text-xs sm:grid-cols-3">
        <div>
          <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Recebido em</p>
          <p className="font-medium text-foreground">{formatDateBr(advance.data_recebimento)}</p>
        </div>
        <div>
          <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Forma</p>
          <p className="font-medium text-foreground">{paymentLabel(advance.forma_pagamento)}</p>
        </div>
        <div>
          <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Conta</p>
          <p className="truncate font-medium text-foreground">{accountLabel}</p>
        </div>
        <div>
          <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Valor original</p>
          <p className="font-semibold text-foreground">{formatBRL(advance.valor)}</p>
        </div>
        <div>
          <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Compensado</p>
          <p className="font-semibold text-foreground">{formatBRL(consumed)}</p>
        </div>
        <div>
          <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Saldo</p>
          <p
            className={cn(
              "font-semibold",
              canceled ? "text-muted-foreground line-through" : balance > 0 ? "text-emerald-600" : "text-muted-foreground",
            )}
          >
            {formatBRL(balance)}
          </p>
        </div>
      </div>

      {advance.observacao && (
        <p className="mt-2 rounded-lg border border-border/70 bg-card p-2 text-xs text-muted-foreground">
          {advance.observacao}
        </p>
      )}

      <div className="mt-3 space-y-1.5">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          Compensações ({list.length})
        </p>
        {list.length === 0 ? (
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Receipt className="h-3.5 w-3.5" /> Nenhuma compensação registrada.
          </p>
        ) : (
          <ul className="space-y-1.5">
            {list.map((u) => {
              const estornado = u.status !== "ativo";
              return (
                <li
                  key={u.id}
                  className={cn(
                    "flex items-start justify-between gap-2 rounded-lg border border-border/70 bg-background/60 px-2.5 py-2",
                    estornado && "opacity-70",
                  )}
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-foreground">{u.referencia || "Sem referência"}</p>
                    <p className="text-[11px] text-muted-foreground">{formatDateBr(u.data)}</p>
                    {u.descricao && <p className="mt-0.5 text-[11px] text-muted-foreground">{u.descricao}</p>}
                    {estornado && u.estornado_em && (
                      <p className="text-[10px] text-muted-foreground">Estornado em {formatDateBr(u.estornado_em)}</p>
                    )}
                  </div>
                  <div className="shrink-0 text-right">
                    <p className={cn("text-xs font-semibold", estornado ? "text-muted-foreground line-through" : "text-foreground")}>
                      {formatBRL(u.valor)}
                    </p>
                    {estornado && (
                      <Badge variant="outline" className="mt-1 gap-1 text-[10px]">
                        <Undo2 className="h-3 w-3" /> Estornado
                      </Badge>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
