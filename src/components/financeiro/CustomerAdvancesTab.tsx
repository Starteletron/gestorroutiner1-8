import { useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import { format, startOfMonth, startOfYear, subMonths } from "date-fns";
import {
  AlertTriangle,
  Ban,
  Coins,
  History,
  Loader2,
  Plus,
  Search,
  TrendingDown,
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
  useBankAccounts,
  useCancelCustomerAdvance,
  useCustomerAdvances,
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
  type AdvanceSituation,
  type CustomerAdvance,
} from "@/lib/customer-advances";
import { cn } from "@/lib/utils";
import NewCustomerAdvanceDialog from "./NewCustomerAdvanceDialog";
import CustomerAdvanceUsagesSheet from "./CustomerAdvanceUsagesSheet";
import CustomerAdvancesByCompany from "./CustomerAdvancesByCompany";
import { useAdvanceUsageContext } from "@/hooks/useAdvanceUsageContext";

interface Props {
  companyId: string;
  companyName?: string;
}

type SituationFilter = "todos" | AdvanceSituation;

const SITUATION_LABEL: Record<AdvanceSituation, string> = {
  com_saldo: "Ativo com saldo",
  compensado: "Quitado / Compensado",
  cancelado: "Cancelado",
};

const isoDate = (d: Date) => format(d, "yyyy-MM-dd");

export default function CustomerAdvancesTab({ companyId, companyName }: Props) {
  const location = useLocation();
  const isOfficeArea = location.pathname.startsWith("/app/");
  if (isOfficeArea) {
    return <CustomerAdvancesByCompany initialCompanyId={companyId || undefined} />;
  }
  return <CustomerAdvancesCompanyView companyId={companyId} companyName={companyName} />;
}

function CustomerAdvancesCompanyView({ companyId, companyName }: Props) {
  const { advances, usages, isLoading, isError, error } = useCustomerAdvances(companyId);
  const { data: accounts = [] } = useBankAccounts(companyId);
  const cancelAdvance = useCancelCustomerAdvance();

  const [search, setSearch] = useState("");
  const [situation, setSituation] = useState<SituationFilter>("todos");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [newOpen, setNewOpen] = useState(false);
  const [detail, setDetail] = useState<CustomerAdvance | null>(null);
  const [canceling, setCanceling] = useState<CustomerAdvance | null>(null);

  const accountName = useMemo(() => {
    const map = new Map<string, string>();
    accounts.forEach((a) => map.set(a.id, `${a.banco} • ${a.conta}`));
    return map;
  }, [accounts]);

  const summary = useMemo(() => summarizeAdvances(advances, usages), [advances, usages]);

  const detailUsages = useMemo(
    () => (detail ? usages.filter((u) => u.advance_id === detail.id) : []),
    [detail, usages],
  );
  const usageContext = useAdvanceUsageContext(detailUsages);

  const filtered = useMemo(() => {
    return advances.filter((a) => {
      if (!matchesAdvanceSearch(a, search)) return false;
      if (situation !== "todos" && situationOfAdvance(a, usages) !== situation) return false;
      const d = String(a.data_recebimento || "").slice(0, 10);
      if (from && d < from) return false;
      if (to && d > to) return false;
      return true;
    });
  }, [advances, usages, search, situation, from, to]);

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
    { label: "Total recebido", value: formatBRL(summary.totalRecebido), icon: Wallet, tone: "text-primary bg-primary/10" },
    { label: "Total compensado", value: formatBRL(summary.totalCompensado), icon: TrendingDown, tone: "text-sky-600 bg-sky-500/10" },
    { label: "Saldo disponível", value: formatBRL(summary.saldoDisponivel), icon: Coins, tone: "text-emerald-600 bg-emerald-500/10" },
    { label: "Clientes com crédito", value: String(summary.clientesComCredito), icon: Users, tone: "text-amber-600 bg-amber-500/10" },
  ];

  return (
    <div className="space-y-4">
      {/* Indicadores */}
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

      {/* Filtros */}
      <Card className="border-border/70">
        <CardContent className="space-y-3 p-3 sm:p-4">
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por cliente ou CPF/CNPJ…"
                className="pl-9"
              />
            </div>
            <Select value={situation} onValueChange={(v) => setSituation(v as SituationFilter)}>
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
            <Button onClick={() => setNewOpen(true)} className="shrink-0 gap-1.5">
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

      {/* Tabela */}
      <Card className="border-border/70">
        <CardContent className="p-0">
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
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-14 text-center">
              <Coins className="h-8 w-8 text-muted-foreground/50" />
              <p className="text-sm font-medium text-foreground">
                {advances.length === 0 ? "Nenhum adiantamento registrado" : "Nenhum adiantamento encontrado com os filtros"}
              </p>
              <p className="text-xs text-muted-foreground">
                {advances.length === 0
                  ? "Clique em “Novo adiantamento” para registrar o primeiro recebimento antecipado."
                  : "Ajuste a busca, a situação ou o período."}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Cliente</TableHead>
                    <TableHead>Recebimento</TableHead>
                    <TableHead>Pagamento / Banco</TableHead>
                    <TableHead className="text-right">Valor original</TableHead>
                    <TableHead className="text-right">Compensado</TableHead>
                    <TableHead className="text-right">Saldo</TableHead>
                    <TableHead>Situação</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((a) => {
                    const consumed = consumedOfAdvance(a.id, usages);
                    const balance = balanceOfAdvance(a, usages);
                    const sit = situationOfAdvance(a, usages);
                    const canceled = sit === "cancelado";
                    return (
                      <TableRow key={a.id} className={cn(canceled && "opacity-70")}>
                        <TableCell className="max-w-[240px]">
                          <p className={cn("truncate font-medium text-foreground", canceled && "line-through")}>
                            {a.cliente_nome}
                          </p>
                          <p className="text-xs text-muted-foreground">{formatDoc(a.cliente_doc)}</p>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-sm">{formatDateBr(a.data_recebimento)}</TableCell>
                        <TableCell>
                          <div className="flex flex-col gap-1">
                            <Badge variant="secondary" className="w-fit text-[11px]">
                              {paymentLabel(a.forma_pagamento)}
                            </Badge>
                            <span className="text-xs text-muted-foreground">
                              {a.bank_account_id ? accountName.get(a.bank_account_id) || "Conta bancária" : "Sem conta"}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-right text-sm font-medium">
                          {formatBRL(a.valor)}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-right text-sm text-muted-foreground">
                          {formatBRL(consumed)}
                        </TableCell>
                        <TableCell
                          className={cn(
                            "whitespace-nowrap text-right text-sm font-semibold",
                            canceled ? "text-muted-foreground line-through" : balance > 0 ? "text-emerald-600" : "text-muted-foreground",
                          )}
                        >
                          {formatBRL(balance)}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={sit === "com_saldo" ? "default" : sit === "cancelado" ? "destructive" : "secondary"}
                            className={cn(
                              "whitespace-nowrap text-[11px]",
                              sit === "com_saldo" && "bg-emerald-600 text-white hover:bg-emerald-600/90",
                              sit === "compensado" && "bg-sky-500/15 text-sky-700 hover:bg-sky-500/20 dark:text-sky-300",
                            )}
                          >
                            {SITUATION_LABEL[sit]}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              title="Ver utilização / Histórico de compensações"
                              onClick={() => setDetail(a)}
                            >
                              <History className="h-4 w-4" />
                            </Button>
                            {!canceled && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-destructive hover:bg-destructive/10 hover:text-destructive"
                                title="Cancelar adiantamento"
                                onClick={() => setCanceling(a)}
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
          )}
        </CardContent>
      </Card>

      <NewCustomerAdvanceDialog
        open={newOpen}
        onOpenChange={setNewOpen}
        companyId={companyId}
        companyName={companyName}
      />

      <CustomerAdvanceUsagesSheet
        advance={detail}
        usages={usages}
        context={usageContext.data}
        companyName={companyName}
        accountLabel={
          detail?.bank_account_id ? accountName.get(detail.bank_account_id) || "Conta bancária" : "Sem conta"
        }
        onOpenChange={(open) => !open && setDetail(null)}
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
