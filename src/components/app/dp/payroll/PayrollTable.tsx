import { Fragment, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { salaryPaymentSummary } from "@/lib/payroll-payments";
import type { PayrollPaymentRow, PayrollTableEmployee } from "./types";
import { PayrollEmployeeDetails } from "./PayrollEmployeeDetails";

export type { PayrollTableEmployee };

const formatCurrency = (value: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(value) || 0);

interface Props {
  employees: PayrollTableEmployee[];
  entriesByEmployee: Record<string, any>;
  payments: PayrollPaymentRow[];
  isDark: boolean;
  companyId?: string;
  selectedMonth: string;
  onInputChange: (employeeId: string, field: string, value: any) => void;
  onOpenEmployee: (employee: PayrollTableEmployee) => void;
}

const thBase = "text-[11px] font-semibold uppercase tracking-wide whitespace-nowrap";

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

export function PayrollTable({
  employees,
  entriesByEmployee,
  payments,
  isDark,
  companyId,
  selectedMonth,
  onInputChange,
  onOpenEmployee,
}: Props) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const toggle = (id: string) => setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));

  const borderR = isDark ? "border-white/10" : "border-slate-200";

  const situacaoBadge = (situacao: string) =>
    cn(
      "text-[10px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap border",
      situacao === "Quitado"
        ? isDark
          ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
          : "bg-emerald-50 text-emerald-700 border-emerald-200"
        : situacao === "Parcial"
          ? isDark
            ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
            : "bg-amber-50 text-amber-700 border-amber-200"
          : isDark
            ? "bg-red-500/15 text-red-400 border-red-500/30"
            : "bg-red-50 text-red-700 border-red-200",
    );

  const summaryOf = (emp: PayrollTableEmployee, entry: any) =>
    entry.id
      ? salaryPaymentSummary(entry.id, Number(entry.total) || 0, payments)
      : { paid: 0, balance: Number(entry.total) || 0, status: "Pendente" };

  const moneyCell = (value: number, extra?: string) => (
    <span className={cn("text-sm tabular-nums", extra, isDark ? "text-white/80" : "text-slate-700")}>
      {formatCurrency(value)}
    </span>
  );

  return (
    <>
      {/* ===== Celular: cards horizontais compactos e expansíveis ===== */}
      <div className="md:hidden space-y-2">
        {employees.map((emp) => {
          const entry = entriesByEmployee[emp.id];
          if (!entry) return null;
          const situacao = summaryOf(emp, entry).status;
          const open = !!expanded[emp.id];
          return (
            <div
              key={emp.id}
              className={cn(
                "rounded-xl border overflow-hidden transition-colors",
                isDark ? "border-white/10 bg-[#0a0a0a]" : "border-slate-200 bg-white",
              )}
            >
              <button
                type="button"
                onClick={() => toggle(emp.id)}
                aria-expanded={open}
                className={cn(
                  "w-full text-left px-3 py-2.5 flex items-start gap-2.5 transition-colors",
                  isDark ? "active:bg-white/5" : "active:bg-slate-50",
                )}
              >
                <div
                  className={cn(
                    "h-9 w-9 shrink-0 rounded-full flex items-center justify-center text-xs font-bold",
                    isDark ? "bg-blue-500/15 text-blue-300" : "bg-blue-50 text-blue-700",
                  )}
                >
                  {initials(emp.nome) || "?"}
                </div>
                <div className="min-w-0 flex-1">
                  <p
                    className={cn(
                      "font-semibold text-sm leading-tight truncate",
                      isDark ? "text-white" : "text-slate-900",
                    )}
                  >
                    {emp.nome}
                  </p>
                  <p
                    className={cn(
                      "text-[11px] truncate mt-0.5",
                      isDark ? "text-white/45" : "text-slate-500",
                    )}
                  >
                    {emp.cargo || emp.departamento || "Geral"}
                    {emp.cargo && emp.departamento ? ` · ${emp.departamento}` : ""}
                  </p>
                  <div className="flex items-center justify-between gap-2 mt-1.5">
                    <span
                      data-testid={`payroll-total-${emp.id}`}
                      className={cn(
                        "text-base font-bold tabular-nums",
                        isDark ? "text-blue-400" : "text-blue-700",
                      )}
                    >
                      {formatCurrency(entry.total)}
                    </span>
                    <Badge className={situacaoBadge(situacao)}>{situacao}</Badge>
                  </div>
                </div>
                <ChevronDown
                  className={cn(
                    "h-4 w-4 shrink-0 mt-1 transition-transform",
                    open && "rotate-180",
                    isDark ? "text-white/50" : "text-slate-400",
                  )}
                />
              </button>
              {open && (
                <div
                  className={cn(
                    "border-t px-3 py-3",
                    isDark ? "border-white/10 bg-white/[0.02]" : "border-slate-100 bg-slate-50/60",
                  )}
                >
                  <PayrollEmployeeDetails
                    employee={emp}
                    entry={entry}
                    isDark={isDark}
                    companyId={companyId}
                    selectedMonth={selectedMonth}
                    layout="mobile"
                    onInputChange={onInputChange}
                    onOpenEmployee={onOpenEmployee}
                  />
                </div>
              )}
            </div>
          );
        })}
        {!employees.length && (
          <div
            className={cn(
              "rounded-xl border border-dashed p-6 text-center text-sm",
              isDark ? "border-white/10 text-white/50" : "border-slate-200 text-slate-500",
            )}
          >
            Nenhum colaborador encontrado para o filtro informado.
          </div>
        )}
      </div>

      {/* ===== Tablet / Desktop: tabela compacta com expansão ===== */}
      <div
        className={cn(
          "hidden md:block rounded-xl border overflow-auto max-h-[calc(100vh-300px)]",
          isDark ? "border-white/10 bg-[#050505]" : "border-slate-200 bg-white",
        )}
      >
        <table className="w-full text-sm border-separate border-spacing-0">
          <thead
            className={cn(
              "sticky top-0 z-20",
              isDark ? "bg-[#0a0a0a] text-white/70" : "bg-slate-50 text-slate-600",
            )}
          >
            <tr>
              <th className={cn(thBase, "text-left px-3 py-2.5 min-w-[180px]")}>Funcionário</th>
              <th className={cn(thBase, "text-right px-3 py-2.5")}>Salário fixo</th>
              <th className={cn(thBase, "text-right px-3 py-2.5 hidden lg:table-cell")}>Comissão</th>
              <th className={cn(thBase, "text-right px-3 py-2.5")}>Diárias</th>
              <th className={cn(thBase, "text-right px-3 py-2.5 hidden lg:table-cell")}>Descontos</th>
              <th className={cn(thBase, "text-right px-3 py-2.5")}>Total</th>
              <th className={cn(thBase, "text-left px-3 py-2.5")}>Situação</th>
              <th className={cn(thBase, "text-center px-2 py-2.5 w-10")}>
                <span className="sr-only">Ações</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {employees.map((emp) => {
              const entry = entriesByEmployee[emp.id];
              if (!entry) return null;
              const situacao = summaryOf(emp, entry).status;
              const open = !!expanded[emp.id];
              return (
                <Fragment key={emp.id}>
                  <tr
                    onClick={() => toggle(emp.id)}
                    className={cn(
                      "border-t cursor-pointer transition-colors",
                      borderR,
                      isDark ? "hover:bg-white/[0.03]" : "hover:bg-slate-50",
                      open && (isDark ? "bg-white/[0.04]" : "bg-blue-50/40"),
                    )}
                  >
                    <td className={cn("px-3 py-2 border-t", borderR)}>
                      <div className="flex items-center gap-2.5">
                        <div
                          className={cn(
                            "h-8 w-8 shrink-0 rounded-full flex items-center justify-center text-[11px] font-bold",
                            isDark ? "bg-blue-500/15 text-blue-300" : "bg-blue-50 text-blue-700",
                          )}
                        >
                          {initials(emp.nome) || "?"}
                        </div>
                        <div className="min-w-0">
                          <p
                            className={cn(
                              "font-semibold text-sm leading-tight truncate max-w-[220px]",
                              isDark ? "text-white" : "text-slate-900",
                            )}
                          >
                            {emp.nome}
                          </p>
                          <p
                            className={cn(
                              "text-[11px] truncate max-w-[220px]",
                              isDark ? "text-white/45" : "text-slate-500",
                            )}
                          >
                            {emp.cargo || emp.departamento || "Geral"}
                            {emp.cargo && emp.departamento ? ` · ${emp.departamento}` : ""}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className={cn("px-3 py-2 border-t text-right", borderR)}>
                      {moneyCell(Number(entry.salario_fixo) || 0)}
                    </td>
                    <td className={cn("px-3 py-2 border-t text-right hidden lg:table-cell", borderR)}>
                      {moneyCell(Number(entry.comissao) || 0)}
                    </td>
                    <td className={cn("px-3 py-2 border-t text-right", borderR)}>
                      {moneyCell(Number(entry.diaria_total) || 0)}
                    </td>
                    <td className={cn("px-3 py-2 border-t text-right hidden lg:table-cell", borderR)}>
                      <span
                        className={cn(
                          "text-sm tabular-nums",
                          Number(entry.desconto) > 0
                            ? "text-red-600 font-medium"
                            : isDark
                              ? "text-white/80"
                              : "text-slate-700",
                        )}
                      >
                        {formatCurrency(Number(entry.desconto) || 0)}
                      </span>
                    </td>
                    <td
                      className={cn(
                        "px-3 py-2 border-t text-right",
                        borderR,
                        isDark ? "bg-blue-500/10" : "bg-blue-50/60",
                      )}
                    >
                      <span
                        data-testid={`payroll-total-${emp.id}`}
                        className={cn(
                          "text-sm font-bold tabular-nums",
                          isDark ? "text-blue-400" : "text-blue-700",
                        )}
                      >
                        {formatCurrency(entry.total)}
                      </span>
                    </td>
                    <td className={cn("px-3 py-2 border-t", borderR)}>
                      <Badge className={situacaoBadge(situacao)}>{situacao}</Badge>
                    </td>
                    <td className={cn("px-2 py-2 border-t text-center", borderR)}>
                      <ChevronDown
                        className={cn(
                          "h-4 w-4 mx-auto transition-transform",
                          open && "rotate-180",
                          isDark ? "text-white/50" : "text-slate-400",
                        )}
                      />
                    </td>
                  </tr>
                  {open && (
                    <tr className={cn("border-t", borderR)}>
                      <td
                        colSpan={8}
                        className={cn(
                          "px-3 py-3 border-t",
                          borderR,
                          isDark ? "bg-white/[0.02]" : "bg-slate-50/70",
                        )}
                      >
                        <PayrollEmployeeDetails
                          employee={emp}
                          entry={entry}
                          isDark={isDark}
                          companyId={companyId}
                          selectedMonth={selectedMonth}
                          layout="desktop"
                          onInputChange={onInputChange}
                          onOpenEmployee={onOpenEmployee}
                        />
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
            {!employees.length && (
              <tr>
                <td
                  colSpan={8}
                  className={cn(
                    "px-4 py-8 text-center text-sm",
                    isDark ? "text-white/50" : "text-slate-500",
                  )}
                >
                  Nenhum colaborador encontrado para o filtro informado.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
