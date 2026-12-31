import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Plus, Wallet, ReceiptText } from "lucide-react";
import { cn } from "@/lib/utils";
import type { PayrollTableEmployee } from "./types";
import { PayrollCommissionBreakdownDialog } from "./PayrollCommissionBreakdownDialog";

const formatCurrency = (value: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(value) || 0);

interface Props {
  employee: PayrollTableEmployee;
  entry: any;
  isDark: boolean;
  companyId?: string;
  selectedMonth: string;
  layout?: "mobile" | "desktop";
  onInputChange: (employeeId: string, field: string, value: any) => void;
  onOpenEmployee: (employee: PayrollTableEmployee) => void;
}

export function PayrollEmployeeDetails({
  employee: emp,
  entry,
  isDark,
  companyId,
  selectedMonth,
  layout = "desktop",
  onInputChange,
  onOpenEmployee,
}: Props) {
  const [forceDesconto, setForceDesconto] = useState(false);
  const [showBreakdown, setShowBreakdown] = useState(false);

  const inputCls = cn(
    "h-9 text-sm text-right tabular-nums rounded-lg",
    isDark && "bg-white/5 border-white/10 text-white",
  );
  const textInputCls = cn(
    "h-9 text-sm rounded-lg",
    isDark && "bg-white/5 border-white/10 text-white",
  );
  const labelCls = cn(
    "text-[10px] font-semibold uppercase tracking-wide",
    isDark ? "text-white/50" : "text-slate-500",
  );
  const valueCls = cn(
    "h-9 flex items-center justify-end text-sm font-semibold tabular-nums",
    isDark ? "text-white/80" : "text-slate-700",
  );
  const gridCls =
    layout === "mobile"
      ? "grid grid-cols-2 gap-3"
      : "grid grid-cols-2 lg:grid-cols-4 gap-3";

  // Só exibe o que o funcionário realmente tem (cadastro ou lançamento do mês)
  const hasSalario = Number(emp.salario_base) > 0 || Number(entry.salario_fixo) > 0;
  const hasComissao = !!emp.is_seller || Number(entry.comissao) > 0;
  const hasKpi =
    Number(entry.kpi_valor) > 0 ||
    Number(entry.kpi_alcancado) > 0 ||
    (hasComissao && Number(entry.kpi_porcentagem_alvo) > 0);
  const hasDiaria =
    !!emp.tem_diaria || Number(entry.diaria_dias) > 0 || Number(entry.diaria_total) > 0;
  const hasDesconto =
    forceDesconto || Number(entry.desconto) > 0 || !!String(entry.desconto_descricao || "").trim();
  const hasVt = Number(entry.vale_transporte) > 0 || Number(emp.transport_allowance) > 0;
  const hasVa = Number(entry.vale_alimentacao) > 0 || Number(emp.food_allowance) > 0;

  const hasFirstRow = hasSalario || hasComissao || hasDesconto;
  const hasSecondRow = hasDiaria || hasVt || hasVa;

  return (
    <div className="space-y-3">
      {/* Salário, comissão e descontos */}
      {hasFirstRow && (
        <div className={gridCls}>
          {hasSalario && (
            <div className="space-y-1">
              <label className={labelCls}>Salário fixo</label>
              <Input
                type="number"
                inputMode="decimal"
                value={entry.salario_fixo}
                onChange={(e) => onInputChange(emp.id, "salario_fixo", e.target.value)}
                className={inputCls}
                aria-label={`Salário fixo de ${emp.nome}`}
              />
            </div>
          )}
          {hasComissao && (
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <label className={labelCls}>Comissão</label>
                {companyId && (
                  <button
                    type="button"
                    onClick={() => setShowBreakdown(true)}
                    className={cn(
                      "inline-flex items-center gap-1 text-[11px] font-semibold rounded-md px-1.5 py-0.5 transition-colors",
                      isDark
                        ? "text-blue-400 hover:bg-blue-500/15"
                        : "text-blue-700 hover:bg-blue-50",
                    )}
                    title="Ver de onde vem a comissão deste funcionário"
                  >
                    <ReceiptText className="h-3.5 w-3.5" />
                    Detalhamento
                  </button>
                )}
              </div>
              <Input
                type="number"
                inputMode="decimal"
                value={entry.comissao}
                onChange={(e) => onInputChange(emp.id, "comissao", e.target.value)}
                className={inputCls}
                placeholder="0,00"
                aria-label={`Comissão de ${emp.nome}`}
              />
            </div>
          )}
          {hasDesconto && (
            <>
              <div className="space-y-1">
                <label className={labelCls}>Descontos</label>
                <Input
                  type="number"
                  inputMode="decimal"
                  value={entry.desconto}
                  onChange={(e) => onInputChange(emp.id, "desconto", e.target.value)}
                  className={cn(inputCls, "text-destructive", isDark && "bg-red-500/5 border-red-500/20")}
                  placeholder="0,00"
                  aria-label={`Desconto de ${emp.nome}`}
                />
              </div>
              <div className="space-y-1">
                <label className={labelCls}>Motivo do desconto</label>
                <Input
                  value={entry.desconto_descricao || ""}
                  onChange={(e) => onInputChange(emp.id, "desconto_descricao", e.target.value)}
                  className={textInputCls}
                  placeholder="Ex: Atrasos"
                  aria-label={`Motivo do desconto de ${emp.nome}`}
                />
              </div>
            </>
          )}
        </div>
      )}

      {/* KPI / Metas */}
      {hasKpi && (
        <div
          className={cn(
            "rounded-xl border p-3 space-y-2",
            isDark ? "border-white/10 bg-white/[0.02]" : "border-slate-100 bg-slate-50/70",
          )}
        >
          <p
            className={cn(
              "text-[11px] font-semibold uppercase tracking-wide",
              isDark ? "text-blue-400" : "text-primary",
            )}
          >
            KPI / Metas · {selectedMonth.split("-").reverse().join("/")}
          </p>
          <div className="grid grid-cols-3 gap-2 items-end">
            <div className="space-y-1">
              <label className={labelCls}>Meta %</label>
              <Input
                type="number"
                inputMode="decimal"
                value={entry.kpi_porcentagem_alvo}
                onChange={(e) => onInputChange(emp.id, "kpi_porcentagem_alvo", e.target.value)}
                className={cn(inputCls, "text-center")}
                aria-label={`Meta KPI de ${emp.nome}`}
              />
            </div>
            <div className="space-y-1">
              <label className={labelCls}>Alcançado %</label>
              <Input
                type="number"
                inputMode="decimal"
                value={entry.kpi_alcancado}
                onChange={(e) => onInputChange(emp.id, "kpi_alcancado", e.target.value)}
                className={cn(
                  inputCls,
                  "text-center font-bold text-blue-600",
                  isDark && "bg-blue-500/10 border-blue-500/20 text-blue-400",
                )}
                aria-label={`KPI alcançado de ${emp.nome}`}
              />
            </div>
            <div className="space-y-1 text-right">
              <label className={labelCls}>Valor da meta</label>
              <p className={valueCls}>{formatCurrency(entry.kpi_valor)}</p>
            </div>
          </div>
        </div>
      )}

      {/* Diárias e benefícios */}
      {hasSecondRow && (
        <div className={gridCls}>
          {hasDiaria && (
            <>
              <div className="space-y-1">
                <label className={labelCls}>
                  Diárias (dias)
                  {emp.tem_diaria ? ` · ${formatCurrency(Number(emp.valor_diaria) || 0)}` : ""}
                </label>
                <Input
                  type="number"
                  inputMode="numeric"
                  min="0"
                  step="1"
                  value={entry.diaria_dias ?? 0}
                  onChange={(e) => onInputChange(emp.id, "diaria_dias", e.target.value)}
                  className={cn(inputCls, "text-center")}
                  aria-label={`Dias de diária de ${emp.nome}`}
                />
              </div>
              <div className="space-y-1 text-right">
                <label className={labelCls}>Valor das diárias</label>
                <p className={valueCls}>{formatCurrency(entry.diaria_total ?? 0)}</p>
              </div>
            </>
          )}
          {hasVt && (
            <div className="space-y-1">
              <label className={labelCls}>Vale transporte</label>
              <Input
                type="number"
                inputMode="decimal"
                value={entry.vale_transporte}
                onChange={(e) => onInputChange(emp.id, "vale_transporte", e.target.value)}
                className={inputCls}
                aria-label={`Vale transporte de ${emp.nome}`}
              />
            </div>
          )}
          {hasVa && (
            <div className="space-y-1">
              <label className={labelCls}>Vale alimentação</label>
              <Input
                type="number"
                inputMode="decimal"
                value={entry.vale_alimentacao}
                onChange={(e) => onInputChange(emp.id, "vale_alimentacao", e.target.value)}
                className={inputCls}
                aria-label={`Vale alimentação de ${emp.nome}`}
              />
            </div>
          )}
        </div>
      )}

      {/* Total + ações */}
      <div
        className={cn(
          "flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3 py-2.5",
          isDark ? "border-blue-500/20 bg-blue-500/10" : "border-blue-100 bg-blue-50/70",
        )}
      >
        <div>
          <p className={labelCls}>Total a receber</p>
          <p
            className={cn(
              "text-lg font-bold tabular-nums",
              isDark ? "text-blue-400" : "text-blue-700",
            )}
          >
            {formatCurrency(entry.total)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {!hasDesconto && (
            <Button
              variant="ghost"
              size="sm"
              className="h-9 rounded-lg gap-1.5"
              onClick={() => setForceDesconto(true)}
            >
              <Plus className="h-4 w-4" />
              Desconto
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            className="h-9 rounded-lg gap-1.5"
            onClick={() => onOpenEmployee(emp)}
          >
            <Wallet className="h-4 w-4" />
            Pagamentos
          </Button>
        </div>
      </div>

      {companyId && (
        <PayrollCommissionBreakdownDialog
          open={showBreakdown}
          onOpenChange={setShowBreakdown}
          companyId={companyId}
          employee={emp}
          month={selectedMonth}
          entryCommission={Number(entry.comissao) || 0}
          isDark={isDark}
        />
      )}
    </div>
  );
}
