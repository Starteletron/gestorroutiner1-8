import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useClient } from "@/contexts/ClientContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loader2, Wallet, Printer, FileDown, FileSpreadsheet, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { validDailyRange } from "@/lib/payroll-activity";
import { PayrollEmployeeActivity } from "./PayrollEmployeeActivity";
import { usePayrollEmployeeDetail } from "./payroll/usePayrollEmployeeDetail";
import { PayrollSummaryTab } from "./payroll/PayrollSummaryTab";
import { PayrollDiariasTab } from "./payroll/PayrollDiariasTab";
import { PayrollPagamentosTab } from "./payroll/PayrollPagamentosTab";
import { PayrollHistoricoTab } from "./payroll/PayrollHistoricoTab";
import { exportPayrollPdf, exportPayrollXlsx, printPayroll } from "./payroll/payroll-export";

type TabKey = "resumo" | "lavagens" | "diarias" | "pagamentos" | "historico";

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: "resumo", label: "Resumo" },
  { key: "lavagens", label: "Lavagens e Comissões" },
  { key: "diarias", label: "Diárias" },
  { key: "pagamentos", label: "Pagamentos" },
  { key: "historico", label: "Histórico" },
];

export function PayrollPaymentSheet({
  companyId,
  employee,
  month,
  dirty,
  onClose,
}: {
  companyId: string;
  employee: { id: string; nome: string; cargo?: string | null; departamento?: string | null; status?: string | null };
  month: string;
  dirty: boolean;
  onClose: () => void;
}) {
  const { isDark, theme } = useClientThemeClasses();
  const { memberWriteModules, permissionsLoading } = useClient();
  const canPay =
    !permissionsLoading &&
    (memberWriteModules === null ||
      memberWriteModules.some((m) => ["rh_salarios", "financeiro_contas_a_pagar"].includes(m)));
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState<TabKey>("resumo");
  const [openSignal, setOpenSignal] = useState(0);

  const start = params.get("salarios_inicio") || month;
  const end = params.get("salarios_fim") || month;
  const dayStart = params.get("salarios_dia_inicio") || "";
  const dayEnd = params.get("salarios_dia_fim") || "";
  const daysValid = validDailyRange(dayStart, dayEnd);
  const valid =
    /^\d{4}-(0[1-9]|1[0-2])$/.test(start) &&
    /^\d{4}-(0[1-9]|1[0-2])$/.test(end) &&
    start <= end;

  const setFilter = (key: string, value: string) =>
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set(key, value);
      return next;
    });
  const clearDays = () =>
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete("salarios_dia_inicio");
      next.delete("salarios_dia_fim");
      return next;
    });

  const query = usePayrollEmployeeDetail(companyId, employee.id, start, end, valid);
  const detail = query.data;
  const entries = detail?.entries || [];
  const payments = detail?.payments || [];
  const weekly = detail?.weekly || [];
  const bonuses = detail?.bonuses || [];
  const periodLabel = `${start.split("-").reverse().join("/")} a ${end.split("-").reverse().join("/")}`;

  const situacao = useMemo(() => {
    if (!entries.length) return "Pendente";
    let total = 0;
    let paid = 0;
    entries.forEach((e) => {
      total += Number(e.total) || 0;
    });
    payments.forEach((p) => {
      paid += Number(p.valor) || 0;
    });
    if (total <= 0) return "Pendente";
    if (paid >= total - 0.005) return "Quitado";
    return paid > 0 ? "Parcial" : "Pendente";
  }, [entries, payments]);

  const handlePrint = () => {
    if (!printPayroll(employee.nome, entries, payments, periodLabel)) {
      toast.error("Não foi possível abrir a janela de impressão. Verifique o bloqueador de pop-ups.");
    }
  };
  const handlePdf = () => {
    if (!entries.length) {
      toast.info("Nenhuma folha salva no período para exportar.");
      return;
    }
    exportPayrollPdf(employee.nome, entries, payments, periodLabel);
  };
  const handleXlsx = () => {
    if (!entries.length) {
      toast.info("Nenhuma folha salva no período para exportar.");
      return;
    }
    exportPayrollXlsx(employee.nome, entries, payments, periodLabel);
  };
  const handleRegister = () => {
    if (dirty) {
      toast.error("Salve as alterações da folha antes de registrar pagamentos.");
      return;
    }
    if (!canPay) {
      toast.error("Você não tem permissão para registrar pagamentos.");
      return;
    }
    setTab("pagamentos");
    setOpenSignal((n) => n + 1);
  };

  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent
        className={cn(
          "w-full sm:max-w-2xl lg:max-w-3xl p-0 flex flex-col gap-0 overflow-hidden",
          isDark && "dark",
          theme.pageBg,
          theme.textPrimary,
        )}
      >
        <SheetHeader className="px-5 pt-5 pb-4 border-b space-y-2 text-left shrink-0">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <SheetTitle className={cn("flex items-center gap-2 text-lg", theme.textPrimary)}>
                <Wallet className="h-5 w-5 shrink-0" />
                <span className="truncate">{employee.nome}</span>
              </SheetTitle>
              <SheetDescription asChild>
                <div className={cn("mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs", theme.textSecondary)}>
                  <span>{employee.cargo || "Cargo não informado"}</span>
                  <span>·</span>
                  <span>{employee.departamento || "Geral"}</span>
                  <span>·</span>
                  <Badge
                    className={cn(
                      "text-[10px] px-1.5 py-0",
                      employee.status === "inativo" ? theme.badgePending : theme.badgePaid,
                    )}
                  >
                    {employee.status === "inativo" ? "Inativo" : "Ativo"}
                  </Badge>
                  <span>·</span>
                  <Badge className={cn("text-[10px] px-1.5 py-0", situacao === "Quitado" ? theme.badgePaid : theme.badgePending)}>
                    {situacao}
                  </Badge>
                </div>
              </SheetDescription>
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 shrink-0"
              onClick={onClose}
              aria-label="Fechar painel"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
          <div
            role="tablist"
            aria-label="Seções do funcionário"
            className="flex gap-1 overflow-x-auto pb-1 -mx-1 px-1"
          >
            {TABS.map((t) => (
              <button
                key={t.key}
                role="tab"
                type="button"
                aria-selected={tab === t.key}
                onClick={() => setTab(t.key)}
                className={cn(
                  "whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                  tab === t.key
                    ? isDark
                      ? "bg-blue-500/20 text-blue-300"
                      : "bg-primary text-primary-foreground"
                    : cn(theme.textSecondary, isDark ? "hover:bg-white/5" : "hover:bg-slate-200/60"),
                )}
              >
                {t.label}
              </button>
            ))}
          </div>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {!valid ? (
            <p role="alert" className="text-destructive text-sm">
              Informe um período válido, com o início anterior ou igual ao fim.
            </p>
          ) : query.isPending ? (
            <p role="status" className="flex gap-2 text-sm">
              <Loader2 className="h-4 w-4 animate-spin" /> Carregando dados do funcionário...
            </p>
          ) : query.isError ? (
            <div role="alert" className="space-y-2 text-sm">
              <p>Não foi possível carregar os dados do funcionário.</p>
              {query.error instanceof Error && query.error.message && (
                <p className={cn("text-xs", theme.textSecondary)}>{query.error.message}</p>
              )}
              <Button variant="outline" size="sm" onClick={() => query.refetch()}>
                Tentar novamente
              </Button>
            </div>
          ) : (
            <>
              {tab === "resumo" && (
                <PayrollSummaryTab
                  entries={entries}
                  payments={payments}
                  weekly={weekly}
                  filters={{ start, end, dayStart, dayEnd, setFilter, clearDays }}
                  valid={valid}
                  daysValid={daysValid}
                  theme={theme}
                  dirty={dirty}
                />
              )}
              {tab === "lavagens" && (
                <PayrollEmployeeActivity
                  key={`${employee.id}-${start}-${end}`}
                  companyId={companyId}
                  employeeId={employee.id}
                  start={start}
                  end={end}
                  dayStart={dayStart}
                  dayEnd={dayEnd}
                />
              )}
              {tab === "diarias" && <PayrollDiariasTab entries={entries} weekly={weekly} theme={theme} />}
              {tab === "pagamentos" && (
                <PayrollPagamentosTab
                  companyId={companyId}
                  employeeId={employee.id}
                  entries={entries}
                  payments={payments}
                  bankAccounts={detail?.bankAccounts || []}
                  profiles={detail?.profiles || {}}
                  canPay={canPay}
                  dirty={dirty}
                  theme={theme}
                  dayStart={dayStart}
                  dayEnd={dayEnd}
                  daysValid={daysValid}
                  openSignal={openSignal}
                />
              )}
              {tab === "historico" && (
                <PayrollHistoricoTab
                  entries={entries}
                  payments={payments}
                  weekly={weekly}
                  bonuses={bonuses}
                  theme={theme}
                  dayStart={dayStart}
                  dayEnd={dayEnd}
                  daysValid={daysValid}
                />
              )}
            </>
          )}
        </div>

        <div
          className={cn(
            "shrink-0 border-t px-4 py-3 flex flex-wrap items-center gap-2",
            theme.border,
            isDark ? "bg-[#0a0a0a]" : "bg-[#f0f1f3]",
          )}
        >
          <Button variant="outline" size="sm" onClick={handlePrint} className="gap-1.5">
            <Printer className="h-4 w-4" /> Imprimir folha
          </Button>
          <Button variant="outline" size="sm" onClick={handlePdf} className="gap-1.5">
            <FileDown className="h-4 w-4" /> Exportar PDF
          </Button>
          <Button variant="outline" size="sm" onClick={handleXlsx} className="gap-1.5">
            <FileSpreadsheet className="h-4 w-4" /> Exportar Excel
          </Button>
          <Button
            size="sm"
            onClick={handleRegister}
            disabled={!canPay || dirty || !entries.length}
            className="gap-1.5 ml-auto"
            title={
              dirty
                ? "Salve a folha antes de registrar pagamentos"
                : !canPay
                  ? "Sem permissão para registrar pagamentos"
                  : "Registrar pagamento"
            }
          >
            <Plus className="h-4 w-4" /> Registrar pagamento
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
