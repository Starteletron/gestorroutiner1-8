import { useEffect, useMemo, useState } from "react";
import { format, startOfMonth, startOfYear, subMonths } from "date-fns";
import {
  AlertTriangle,
  ChevronRight,
  Coins,
  FileDown,
  Loader2,
  Plus,
  Search,
  TrendingDown,
  User,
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useFinanceiroScope } from "@/hooks/useFinanceiroScope";
import {
  useBankAccounts,
  useBankAccountsMulti,
  useCancelCustomerAdvance,
  useCustomerAdvances,
  useCustomerAdvancesMulti,
  type BankAccountOption,
} from "@/hooks/useCustomerAdvances";
import { useAdvanceUsageContext } from "@/hooks/useAdvanceUsageContext";
import {
  customerGroupMatchesSearch,
  formatBRL,
  formatDoc,
  groupAdvancesByCustomer,
  situationOfAdvance,
  summarizeAdvances,
  type AdvanceSituationFilter,
  type CustomerAdvance,
  type CustomerAdvanceUsage,
  type CustomerAdvancesGroup,
} from "@/lib/customer-advances";
import { cn } from "@/lib/utils";
import NewCustomerAdvanceDialog from "./NewCustomerAdvanceDialog";
import ExportAdvancesReportDialog from "./ExportAdvancesReportDialog";
import CustomerAdvanceClientSheet from "./CustomerAdvanceClientSheet";
import CustomerAdvanceUsagesSheet from "./CustomerAdvanceUsagesSheet";

const isoDate = (d: Date) => format(d, "yyyy-MM-dd");

interface CompanyOption {
  id: string;
  nome: string;
}

interface ClientRef {
  id: string | null;
  nome: string;
  doc: string;
}

const clientRefOf = (group: CustomerAdvancesGroup): ClientRef => ({
  id: group.advances.find((a) => a.customer_id)?.customer_id || null,
  nome: group.clienteNome,
  doc: group.clienteDoc || "",
});

interface Props {
  /** Empresa fixa (área do cliente). Quando ausente, usa o escopo do Financeiro (escritório). */
  companyId?: string;
  companyName?: string;
  /** Empresa escolhida no seletor do Financeiro: abre o painel lateral do primeiro cliente dela. */
  initialCompanyId?: string;
}

/**
 * Listagem de adiantamentos agrupada por CLIENTE (uma linha por cliente), usada tanto na área do
 * cliente quanto no Financeiro do escritório. Ao clicar no cliente, abre a gaveta lateral com os créditos.
 */
export default function CustomerAdvancesByClient({ companyId, companyName, initialCompanyId }: Props) {
  if (companyId) return <ClientAdvancesView companyId={companyId} companyName={companyName} />;
  return <OfficeAdvancesView initialCompanyId={initialCompanyId} />;
}

function ClientAdvancesView({ companyId, companyName }: { companyId: string; companyName?: string }) {
  const { advances, usages, isLoading, isError, error } = useCustomerAdvances(companyId);
  const { data: accounts = [] } = useBankAccounts(companyId);
  const companies = useMemo<CompanyOption[]>(
    () => (companyId ? [{ id: companyId, nome: companyName || "Empresa" }] : []),
    [companyId, companyName],
  );
  return (
    <AdvancesByClientView
      advances={advances}
      usages={usages}
      accounts={accounts}
      companies={companies}
      isLoading={isLoading}
      isError={isError}
      error={error}
      fixedCompanyId={companyId || undefined}
    />
  );
}

function OfficeAdvancesView({ initialCompanyId }: { initialCompanyId?: string }) {
  const { companies: scopeCompanies, loadingCompanies } = useFinanceiroScope();
  const companyIds = useMemo(() => scopeCompanies.map((c) => c.id), [scopeCompanies]);
  const { advances, usages, isLoading, isError, error } = useCustomerAdvancesMulti(companyIds);
  const { data: accounts = [] } = useBankAccountsMulti(companyIds);
  const companies = useMemo<CompanyOption[]>(
    () => scopeCompanies.map((c) => ({ id: c.id, nome: c.nome_fantasia || c.razao_social })),
    [scopeCompanies],
  );
  return (
    <AdvancesByClientView
      advances={advances}
      usages={usages}
      accounts={accounts}
      companies={companies}
      isLoading={loadingCompanies || isLoading}
      isError={isError}
      error={error}
      initialCompanyId={initialCompanyId}
    />
  );
}

interface ViewProps {
  advances: CustomerAdvance[];
  usages: CustomerAdvanceUsage[];
  accounts: BankAccountOption[];
  companies: CompanyOption[];
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  initialCompanyId?: string;
  /** Quando definido, o novo adiantamento é lançado direto nesta empresa (área do cliente). */
  fixedCompanyId?: string;
}

function AdvancesByClientView({
  advances,
  usages,
  accounts,
  companies,
  isLoading,
  isError,
  error,
  initialCompanyId,
  fixedCompanyId,
}: ViewProps) {
  const cancelAdvance = useCancelCustomerAdvance();

  const [search, setSearch] = useState("");
  const [situation, setSituation] = useState<AdvanceSituationFilter>("todos");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [detail, setDetail] = useState<CustomerAdvance | null>(null);
  const [canceling, setCanceling] = useState<CustomerAdvance | null>(null);
  const [newTarget, setNewTarget] = useState<{ companyId: string; customer: ClientRef | null } | null>(null);
  const [pickOpen, setPickOpen] = useState(false);
  const [pickCompanyId, setPickCompanyId] = useState("");
  const [pendingCustomer, setPendingCustomer] = useState<ClientRef | null>(null);
  const [reportOpen, setReportOpen] = useState(false);

  const accountName = useMemo(() => {
    const map = new Map<string, string>();
    accounts.forEach((a) => map.set(a.id, `${a.banco} • ${a.conta}`));
    return map;
  }, [accounts]);

  const companyNameById = useMemo(() => {
    const map = new Map<string, string>();
    companies.forEach((c) => map.set(c.id, c.nome));
    return map;
  }, [companies]);

  /** Adiantamentos que respeitam os filtros de período e situação. */
  const filteredAdvances = useMemo(() => {
    return advances.filter((a) => {
      if (situation !== "todos" && situationOfAdvance(a, usages) !== situation) return false;
      const d = String(a.data_recebimento || "").slice(0, 10);
      if (from && d < from) return false;
      if (to && d > to) return false;
      return true;
    });
  }, [advances, usages, situation, from, to]);

  /** Agrupamento principal: um registro por CLIENTE (customer_key), com todos os seus adiantamentos. */
  const groups = useMemo(() => groupAdvancesByCustomer(filteredAdvances, usages), [filteredAdvances, usages]);

  const rows = useMemo(() => groups.filter((g) => customerGroupMatchesSearch(g, search)), [groups, search]);

  /** Ao abrir com uma empresa escolhida no seletor, abre a gaveta do primeiro cliente dela. */
  useEffect(() => {
    if (!initialCompanyId || selectedKey) return;
    const first = groups.find((g) => g.companyIds.includes(initialCompanyId));
    if (first) setSelectedKey(first.key);
  }, [initialCompanyId, groups, selectedKey]);

  const selectedGroup = useMemo(() => groups.find((g) => g.key === selectedKey) || null, [groups, selectedKey]);

  /** Indicadores respeitam o escopo: cliente aberto na gaveta ou consolidado dos clientes visíveis. */
  const scoped = useMemo(() => {
    const list = selectedGroup ? selectedGroup.advances : filteredAdvances;
    const ids = new Set(list.map((a) => a.id));
    const scopedUsages = usages.filter((u) => ids.has(u.advance_id));
    return summarizeAdvances(list, scopedUsages);
  }, [filteredAdvances, usages, selectedGroup]);

  const detailUsages = useMemo(
    () => (detail ? usages.filter((u) => u.advance_id === detail.id) : []),
    [detail, usages],
  );
  const usageContext = useAdvanceUsageContext(detailUsages);

  const hasFilter = !!(search.trim() || situation !== "todos" || from || to);
  const clearFilters = () => {
    setSearch("");
    setSituation("todos");
    setFrom("");
    setTo("");
  };

  const applyShortcut = (kind: "mes" | "3meses" | "ano") => {
    const today = new Date();
    if (kind === "mes") {
      setFrom(isoDate(startOfMonth(today)));
      setTo(isoDate(today));
    } else if (kind === "3meses") {
      setFrom(isoDate(startOfMonth(subMonths(today, 2))));
      setTo(isoDate(today));
    } else {
      setFrom(isoDate(startOfYear(today)));
      setTo(isoDate(today));
    }
  };

  const openNewAdvance = (customer: ClientRef | null = null) => {
    if (fixedCompanyId) {
      setNewTarget({ companyId: fixedCompanyId, customer });
      return;
    }
    if (companies.length === 0) {
      toast.error("Nenhuma empresa disponível para lançar adiantamentos.");
      return;
    }
    if (companies.length === 1) {
      setNewTarget({ companyId: companies[0].id, customer });
      return;
    }
    setPendingCustomer(customer);
    setPickCompanyId(initialCompanyId || companies[0].id);
    setPickOpen(true);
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

  const kpis = [
    { label: "Total recebido", value: formatBRL(scoped.totalRecebido), icon: Wallet, tone: "text-primary bg-primary/10" },
    { label: "Total compensado", value: formatBRL(scoped.totalCompensado), icon: TrendingDown, tone: "text-sky-600 bg-sky-500/10" },
    { label: "Saldo disponível", value: formatBRL(scoped.saldoDisponivel), icon: Coins, tone: "text-emerald-600 bg-emerald-500/10" },
    { label: "Clientes com crédito", value: String(scoped.clientesComCredito), icon: Users, tone: "text-amber-600 bg-amber-500/10" },
  ];

  return (
    <div className="space-y-4">
      {/* Indicadores (escopo: cliente selecionado ou consolidado) */}
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-xs text-muted-foreground">
            Indicadores {selectedGroup ? "do cliente selecionado" : "consolidados dos clientes visíveis"}
          </p>
          {selectedGroup && (
            <Badge variant="secondary" className="gap-1 text-[10px]">
              <User className="h-3 w-3" />
              {selectedGroup.clienteNome}
              <button
                type="button"
                className="ml-1 rounded hover:bg-muted"
                title="Ver consolidado"
                onClick={() => setSelectedKey(null)}
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          )}
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {kpis.map((k) => {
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
      </div>

      {/* Filtros */}
      <Card className="border-border/70">
        <CardContent className="space-y-3 p-3 sm:p-4">
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por cliente, CPF/CNPJ ou identificação do adiantamento…"
                className="pl-9"
              />
            </div>
            <Select value={situation} onValueChange={(v) => setSituation(v as AdvanceSituationFilter)}>
              <SelectTrigger className="w-full lg:w-56">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos</SelectItem>
                <SelectItem value="com_saldo">Com saldo disponível</SelectItem>
                <SelectItem value="compensado">Totalmente compensados</SelectItem>
                <SelectItem value="cancelado">Cancelados</SelectItem>
              </SelectContent>
            </Select>
            <Button variant="outline" onClick={() => setReportOpen(true)} className="shrink-0 gap-1.5">
              <FileDown className="h-4 w-4" /> Relatórios
            </Button>
            <Button onClick={() => openNewAdvance(null)} className="shrink-0 gap-1.5">
              <Plus className="h-4 w-4" /> Novo adiantamento
            </Button>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:flex-wrap">
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">Período</span>
              <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-9 w-[150px]" />
              <span className="text-xs text-muted-foreground">até</span>
              <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="h-9 w-[150px]" />
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => applyShortcut("mes")}>
                Mês atual
              </Button>
              <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => applyShortcut("3meses")}>
                Últimos 3 meses
              </Button>
              <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => applyShortcut("ano")}>
                Ano atual
              </Button>
              {hasFilter && (
                <Button variant="ghost" size="sm" className="h-8 gap-1 text-xs" onClick={clearFilters}>
                  <X className="h-3.5 w-3.5" /> Limpar
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Listagem principal agrupada por cliente */}
      {isLoading ? (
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
      ) : rows.length === 0 ? (
        <div className="flex flex-col items-center gap-1 rounded-xl border border-dashed border-border bg-card p-8 text-center">
          <Coins className="h-7 w-7 text-muted-foreground/50" />
          <p className="text-sm font-medium text-foreground">
            {advances.length === 0 ? "Nenhum adiantamento registrado" : "Nenhum cliente encontrado com os filtros"}
          </p>
          <p className="text-xs text-muted-foreground">
            {advances.length === 0
              ? "Clique em “Novo adiantamento” para registrar o primeiro recebimento antecipado."
              : "Ajuste a busca, a situação ou o período."}
          </p>
        </div>
      ) : (
        <>
          {/* Tabela agrupada por cliente — desktop / tablet */}
          <Card className="hidden overflow-hidden border-border/70 md:block">
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-10"></TableHead>
                      <TableHead>Cliente</TableHead>
                      <TableHead className="text-center">Adiant.</TableHead>
                      <TableHead className="text-right">Total recebido</TableHead>
                      <TableHead className="text-right">Compensado</TableHead>
                      <TableHead className="text-right">Saldo disponível</TableHead>
                      <TableHead className="text-center">Ativos</TableHead>
                      <TableHead className="text-center">Quitados</TableHead>
                      <TableHead className="text-center">Cancelados</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((group) => {
                      const open = selectedKey === group.key;
                      const saldo = group.summary.saldoDisponivel || 0;
                      return (
                        <TableRow
                          key={group.key}
                          className={cn("cursor-pointer transition-colors hover:bg-muted/40", open && "bg-muted/40")}
                          onClick={() => setSelectedKey(group.key)}
                        >
                          <TableCell className="pr-0">
                            <span
                              aria-label={`Abrir adiantamentos de ${group.clienteNome}`}
                              className="flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary"
                            >
                              <ChevronRight className="h-4 w-4" />
                            </span>
                          </TableCell>
                          <TableCell className="font-medium">
                            <span className="block">{group.clienteNome}</span>
                            <span className="mt-0.5 block text-xs text-muted-foreground">
                              {formatDoc(group.clienteDoc)}
                            </span>
                          </TableCell>
                          <TableCell className="text-center tabular-nums">{group.advances.length}</TableCell>
                          <TableCell className="whitespace-nowrap text-right tabular-nums">
                            {formatBRL(group.summary.totalRecebido)}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-right tabular-nums text-sky-600 dark:text-sky-400">
                            {formatBRL(group.summary.totalCompensado)}
                          </TableCell>
                          <TableCell
                            className={cn(
                              "whitespace-nowrap text-right font-semibold tabular-nums",
                              saldo > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground",
                            )}
                          >
                            {formatBRL(saldo)}
                          </TableCell>
                          <TableCell className="text-center tabular-nums text-emerald-600 dark:text-emerald-400">
                            {group.summary.comSaldo}
                          </TableCell>
                          <TableCell className="text-center tabular-nums text-sky-600 dark:text-sky-400">
                            {group.summary.compensados}
                          </TableCell>
                          <TableCell className="text-center tabular-nums text-muted-foreground">
                            {group.summary.cancelados}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>

          {/* Cartões agrupados por cliente — celular */}
          <div className="space-y-2 md:hidden">
            {rows.map((group) => {
              const open = selectedKey === group.key;
              const saldo = group.summary.saldoDisponivel || 0;
              return (
                <button
                  key={group.key}
                  type="button"
                  onClick={() => setSelectedKey(group.key)}
                  className={cn(
                    "w-full rounded-xl border border-border bg-card p-3 text-left shadow-sm transition-colors active:bg-muted/50",
                    open && "border-primary/50",
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-foreground">{group.clienteNome}</p>
                      <p className="text-[11px] text-muted-foreground">{formatDoc(group.clienteDoc)}</p>
                    </div>
                    <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-2 rounded-lg bg-muted/40 p-2 text-[11px]">
                    <div>
                      <p className="text-muted-foreground">Recebido</p>
                      <p className="font-medium tabular-nums">{formatBRL(group.summary.totalRecebido)}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Compensado</p>
                      <p className="font-medium tabular-nums text-sky-600 dark:text-sky-400">
                        {formatBRL(group.summary.totalCompensado)}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Saldo</p>
                      <p
                        className={cn(
                          "font-semibold tabular-nums",
                          saldo > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground",
                        )}
                      >
                        {formatBRL(saldo)}
                      </p>
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px] text-muted-foreground">
                    <Badge variant="secondary" className="text-[10px]">
                      {group.advances.length} {group.advances.length === 1 ? "adiantamento" : "adiantamentos"}
                    </Badge>
                    {group.summary.comSaldo > 0 && (
                      <Badge className="bg-emerald-600 text-[10px] text-white hover:bg-emerald-600/90">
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
                </button>
              );
            })}
          </div>
        </>
      )}

      {/* Gaveta lateral do cliente: adiantamentos individuais */}
      <CustomerAdvanceClientSheet
        group={selectedGroup}
        usages={usages}
        accountName={accountName}
        companyName={companyNameById}
        onOpenChange={(open) => !open && setSelectedKey(null)}
        onOpenUsage={(a) => setDetail(a)}
        onCancel={(a) => setCanceling(a)}
        onNew={() => selectedGroup && openNewAdvance(clientRefOf(selectedGroup))}
      />

      {/* Histórico de utilização do adiantamento */}
      <CustomerAdvanceUsagesSheet
        advance={detail}
        usages={usages}
        context={usageContext.data}
        companyName={detail ? companyNameById.get(detail.company_id) : undefined}
        accountLabel={
          detail?.bank_account_id ? accountName.get(detail.bank_account_id) || "Conta bancária" : "Sem conta"
        }
        onOpenChange={(open) => !open && setDetail(null)}
      />

      {newTarget && (
        <NewCustomerAdvanceDialog
          key={`${newTarget.companyId}-${newTarget.customer?.nome || ""}`}
          open
          onOpenChange={(open) => !open && setNewTarget(null)}
          companyId={newTarget.companyId}
          companyName={companyNameById.get(newTarget.companyId)}
          initialCustomer={newTarget.customer}
        />
      )}

      {/* Escolha da empresa ao lançar um novo adiantamento (escritório com várias empresas) */}
      <Dialog open={pickOpen} onOpenChange={setPickOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Novo adiantamento</DialogTitle>
            <DialogDescription>Selecione a empresa em que o recebimento antecipado será registrado.</DialogDescription>
          </DialogHeader>
          <Select value={pickCompanyId} onValueChange={setPickCompanyId}>
            <SelectTrigger>
              <SelectValue placeholder="Selecione a empresa" />
            </SelectTrigger>
            <SelectContent>
              {companies.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPickOpen(false)}>
              Cancelar
            </Button>
            <Button
              disabled={!pickCompanyId}
              onClick={() => {
                setPickOpen(false);
                setNewTarget({ companyId: pickCompanyId, customer: pendingCustomer });
              }}
            >
              Continuar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ExportAdvancesReportDialog
        open={reportOpen}
        onOpenChange={setReportOpen}
        advances={advances}
        usages={usages}
        companyIds={[...new Set(advances.map((a) => a.company_id).filter(Boolean))]}
        unitLabel={companies.length === 1 ? companies[0]?.nome ?? null : null}
      />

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
