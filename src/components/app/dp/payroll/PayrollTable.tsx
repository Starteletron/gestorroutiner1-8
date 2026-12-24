import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Info } from "lucide-react";
import { cn } from "@/lib/utils";
import { salaryPaymentSummary } from "@/lib/payroll-payments";
import type { PayrollPaymentRow } from "./types";

const formatCurrency = (value: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(value) || 0);

export interface PayrollTableEmployee {
  id: string;
  nome: string;
  cargo?: string | null;
  departamento?: string | null;
  status?: string | null;
  codigo_folha?: string | null;
  tem_diaria?: boolean | null;
  valor_diaria?: number | null;
}

interface Props {
  employees: PayrollTableEmployee[];
  entriesByEmployee: Record<string, any>;
  payments: PayrollPaymentRow[];
  isDark: boolean;
  selectedMonth: string;
  onInputChange: (employeeId: string, field: string, value: any) => void;
  onOpenEmployee: (employee: PayrollTableEmployee) => void;
}

const thBase = "text-[11px] font-semibold uppercase tracking-wide whitespace-nowrap";

export function PayrollTable({
  employees,
  entriesByEmployee,
  payments,
  isDark,
  selectedMonth,
  onInputChange,
  onOpenEmployee,
}: Props) {
  const inputCls = cn("h-8 text-sm", isDark && "bg-white/5 border-white/10 text-white");
  const borderR = isDark ? "border-white/10" : "border-slate-200";

  return (
    <div
      className={cn(
        "rounded-lg border overflow-auto max-h-[calc(100vh-300px)]",
        isDark ? "border-white/10 bg-[#050505]" : "border-slate-200 bg-white",
      )}
    >
      <table className="w-full text-sm border-separate border-spacing-0">
        <thead
          className={cn(
            "sticky top-0 z-20",
            isDark ? "bg-[#0a0a0a] text-white/70" : "bg-slate-100 text-slate-600",
          )}
        >
          <tr>
            <th className={cn(thBase, "text-left px-3 py-2 min-w-[70px]")}>Código</th>
            <th className={cn(thBase, "text-left px-3 py-2 min-w-[190px]")}>
              Departamento / Colaborador
            </th>
            <th className={cn(thBase, "text-right px-3 py-2 min-w-[110px]")}>Salário fixo</th>
            <th
              colSpan={3}
              className={cn(thBase, "text-center px-3 py-2 border-x", borderR)}
            >
              KPI / Metas · {selectedMonth.split("-").reverse().join("/")}
            </th>
            <th className={cn(thBase, "text-right px-3 py-2 min-w-[110px]")}>Comissão</th>
            <th colSpan={2} className={cn(thBase, "text-center px-3 py-2 border-x", borderR)}>
              Diárias
            </th>
            <th className={cn(thBase, "text-right px-3 py-2 min-w-[120px]")}>Descontos</th>
            <th colSpan={2} className={cn(thBase, "text-center px-3 py-2 border-x", borderR)}>
              Benefícios gerais
            </th>
            <th className={cn(thBase, "text-right px-3 py-2 min-w-[120px]")}>Total</th>
            <th className={cn(thBase, "text-left px-3 py-2 min-w-[110px]")}>
              Situação do pagamento
            </th>
          </tr>
          <tr
            className={cn(
              "text-[10px] uppercase",
              isDark
                ? "bg-white/[0.03] text-white/40"
                : "bg-slate-50 text-slate-500",
            )}
          >
            <th className={cn("border-t px-3 py-1", borderR)} />
            <th className={cn("border-t px-3 py-1", borderR)} />
            <th className={cn("border-t px-3 py-1", borderR)} />
            <th className={cn("border-t text-center px-2 py-1", borderR)}>Meta %</th>
            <th className={cn("border-t text-center px-2 py-1", borderR)}>Alcançado %</th>
            <th className={cn("border-t text-center px-2 py-1 border-r", borderR)}>Valor (R$)</th>
            <th className={cn("border-t px-3 py-1", borderR)} />
            <th className={cn("border-t text-center px-2 py-1", borderR)}>Dias</th>
            <th className={cn("border-t text-center px-2 py-1 border-r", borderR)}>Valor (R$)</th>
            <th className={cn("border-t px-3 py-1", borderR)} />
            <th className={cn("border-t text-center px-2 py-1", borderR)}>Vale transp.</th>
            <th className={cn("border-t text-center px-2 py-1 border-r", borderR)}>Alimentação</th>
            <th className={cn("border-t px-3 py-1", borderR)} />
            <th className={cn("border-t px-3 py-1", borderR)} />
          </tr>
        </thead>
        <tbody>
          {employees.map((emp) => {
            const entry = entriesByEmployee[emp.id];
            if (!entry) return null;
            const summary = entry.id
              ? salaryPaymentSummary(entry.id, Number(entry.total) || 0, payments)
              : { paid: 0, balance: Number(entry.total) || 0, status: "Pendente" };
            const situacao = summary.status;
            return (
              <tr
                key={emp.id}
                className={cn(
                  "border-t transition-colors",
                  borderR,
                  isDark ? "hover:bg-white/[0.03]" : "hover:bg-slate-50",
                )}
              >
                <td className={cn("px-3 py-2 border-t", borderR)}>
                  <span
                    className={cn(
                      "text-xs font-mono",
                      isDark ? "text-white/60" : "text-slate-500",
                    )}
                  >
                    {emp.codigo_folha || "—"}
                  </span>
                </td>
                <td className={cn("px-3 py-2 border-t", borderR)}>
                  <div className="flex flex-col">
                    <span
                      className={cn(
                        "text-[10px] font-bold uppercase tracking-tight",
                        isDark ? "text-blue-400" : "text-primary",
                      )}
                    >
                      {emp.departamento || "Geral"}
                    </span>
                    <button
                      type="button"
                      className={cn(
                        "font-medium text-sm whitespace-nowrap text-left underline decoration-dotted underline-offset-4 hover:text-primary",
                        isDark && "text-white",
                      )}
                      title="Abrir painel do funcionário"
                      onClick={() => onOpenEmployee(emp)}
                    >
                      {emp.nome}
                    </button>
                    {emp.cargo && (
                      <span className={cn("text-[11px]", isDark ? "text-white/40" : "text-slate-400")}>
                        {emp.cargo}
                      </span>
                    )}
                  </div>
                </td>
                <td className={cn("px-3 py-2 border-t", borderR)}>
                  <Input
                    type="number"
                    value={entry.salario_fixo}
                    onChange={(e) => onInputChange(emp.id, "salario_fixo", e.target.value)}
                    className={cn(inputCls, "w-24 text-right tabular-nums")}
                    aria-label={`Salário fixo de ${emp.nome}`}
                  />
                </td>
                <td className={cn("px-2 py-2 border-t", borderR)}>
                  <div className="flex items-center justify-end gap-1">
                    <Input
                      type="number"
                      value={entry.kpi_porcentagem_alvo}
                      onChange={(e) =>
                        onInputChange(emp.id, "kpi_porcentagem_alvo", e.target.value)
                      }
                      className={cn(inputCls, "w-14 text-center")}
                      aria-label={`Meta KPI de ${emp.nome}`}
                    />
                    <span className="text-xs text-muted-foreground">%</span>
                  </div>
                </td>
                <td className={cn("px-2 py-2 border-t", borderR)}>
                  <div className="flex items-center justify-end gap-1 text-blue-500 font-medium">
                    <Input
                      type="number"
                      value={entry.kpi_alcancado}
                      onChange={(e) => onInputChange(emp.id, "kpi_alcancado", e.target.value)}
                      className={cn(
                        inputCls,
                        "w-14 text-center font-bold",
                        isDark && "bg-blue-500/10 border-blue-500/20 text-blue-400",
                      )}
                      aria-label={`KPI alcançado de ${emp.nome}`}
                    />
                    <span className="text-xs">%</span>
                  </div>
                </td>
                <td
                  className={cn(
                    "px-3 py-2 border-t border-r text-right tabular-nums",
                    borderR,
                    isDark ? "bg-white/[0.02]" : "bg-slate-50/60",
                  )}
                >
                  <span className={cn("text-sm font-semibold", isDark ? "text-white/80" : "")}>
                    {formatCurrency(entry.kpi_valor)}
                  </span>
                </td>
                <td className={cn("px-3 py-2 border-t", borderR)}>
                  <Input
                    type="number"
                    value={entry.comissao}
                    onChange={(e) => onInputChange(emp.id, "comissao", e.target.value)}
                    className={cn(inputCls, "w-24 text-right tabular-nums")}
                    placeholder="0,00"
                    aria-label={`Comissão de ${emp.nome}`}
                  />
                </td>
                <td className={cn("px-2 py-2 border-t", borderR)}>
                  <Input
                    type="number"
                    min="0"
                    step="1"
                    value={entry.diaria_dias ?? 0}
                    onChange={(e) => onInputChange(emp.id, "diaria_dias", e.target.value)}
                    className={cn(inputCls, "w-14 text-center")}
                    aria-label={`Dias de diária de ${emp.nome}`}
                    title={
                      emp.tem_diaria
                        ? `Diária de ${formatCurrency(Number(emp.valor_diaria) || 0)}`
                        : "Funcionário sem diária no cadastro"
                    }
                  />
                </td>
                <td
                  className={cn(
                    "px-3 py-2 border-t border-r text-right tabular-nums",
                    borderR,
                    isDark ? "bg-white/[0.02]" : "bg-slate-50/60",
                  )}
                >
                  <span className={cn("text-sm font-semibold", isDark ? "text-white/80" : "")}>
                    {formatCurrency(entry.diaria_total ?? 0)}
                  </span>
                </td>
                <td className={cn("px-3 py-2 border-t", borderR)}>
                  <div className="flex items-center justify-end gap-1">
                    <Input
                      type="number"
                      value={entry.desconto}
                      onChange={(e) => onInputChange(emp.id, "desconto", e.target.value)}
                      className={cn(
                        inputCls,
                        "w-20 text-right tabular-nums text-destructive",
                        isDark && "bg-red-500/5 border-red-500/20",
                      )}
                      placeholder="0,00"
                      aria-label={`Desconto de ${emp.nome}`}
                    />
                    <TooltipProvider>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button variant="ghost" size="icon" className="h-6 w-6 shrink-0">
                            <Info className="h-3 w-3 text-muted-foreground" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent className={cn(isDark && "bg-[#162440] border-white/10")}>
                          <div className="space-y-1">
                            <p className="text-xs font-semibold">Motivo do desconto</p>
                            <Input
                              className={cn(
                                "h-7 text-[10px] w-32",
                                isDark && "bg-white/5 border-white/10 text-white",
                              )}
                              value={entry.desconto_descricao || ""}
                              onChange={(e) =>
                                onInputChange(emp.id, "desconto_descricao", e.target.value)
                              }
                              placeholder="Ex: Atrasos"
                            />
                          </div>
                        </TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                  </div>
                </td>
                <td className={cn("px-2 py-2 border-t", borderR)}>
                  <Input
                    type="number"
                    value={entry.vale_transporte}
                    onChange={(e) => onInputChange(emp.id, "vale_transporte", e.target.value)}
                    className={cn(inputCls, "w-20 text-right tabular-nums")}
                    aria-label={`Vale transporte de ${emp.nome}`}
                  />
                </td>
                <td className={cn("px-2 py-2 border-t border-r", borderR)}>
                  <Input
                    type="number"
                    value={entry.vale_alimentacao}
                    onChange={(e) => onInputChange(emp.id, "vale_alimentacao", e.target.value)}
                    className={cn(inputCls, "w-20 text-right tabular-nums")}
                    aria-label={`Vale alimentação de ${emp.nome}`}
                  />
                </td>
                <td
                  className={cn(
                    "px-3 py-2 border-t text-right tabular-nums",
                    borderR,
                    isDark ? "bg-blue-500/10" : "bg-primary/5",
                  )}
                >
                  <span
                    data-testid={`payroll-total-${emp.id}`}
                    className={cn(
                      "text-sm font-bold",
                      isDark ? "text-blue-400" : "text-primary",
                    )}
                  >
                    {formatCurrency(entry.total)}
                  </span>
                </td>
                <td className={cn("px-3 py-2 border-t", borderR)}>
                  <Badge
                    className={cn(
                      "text-[10px] px-1.5 py-0 whitespace-nowrap",
                      situacao === "Quitado"
                        ? isDark
                          ? "bg-emerald-500/20 text-emerald-400 border-emerald-500/30"
                          : "bg-emerald-600 text-white"
                        : situacao === "Parcial"
                          ? isDark
                            ? "bg-amber-500/20 text-amber-300 border-amber-500/30"
                            : "bg-amber-500 text-white"
                          : isDark
                            ? "bg-white/10 text-white border-white/20"
                            : "bg-slate-900 text-white",
                    )}
                  >
                    {situacao}
                  </Badge>
                </td>
              </tr>
            );
          })}
          {!employees.length && (
            <tr>
              <td
                colSpan={14}
                className={cn("px-4 py-8 text-center text-sm", isDark ? "text-white/50" : "text-slate-500")}
              >
                Nenhum colaborador encontrado para o filtro informado.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
