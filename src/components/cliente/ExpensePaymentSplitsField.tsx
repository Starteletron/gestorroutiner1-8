import { Plus, Trash2, Split, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  EXPENSE_PAYMENT_METHODS,
  brl,
  type ExpensePaymentRow,
} from "@/lib/expense-payment-splits";

interface Props {
  /** Valor total da despesa/lançamento (em reais). */
  total: number;
  rows: ExpensePaymentRow[];
  onChange: (rows: ExpensePaymentRow[]) => void;
  dark?: boolean;
  label?: string;
  /** Texto de ajuda exibido abaixo do campo. */
  hint?: string;
  className?: string;
}

/**
 * Campo de forma de pagamento com suporte a várias formas na mesma despesa.
 * Ex.: R$ 30,00 em dinheiro + R$ 50,00 no PIX + R$ 20,00 no cartão.
 */
export default function ExpensePaymentSplitsField({
  total,
  rows,
  onChange,
  dark,
  label = "Forma de pagamento",
  hint,
  className,
}: Props) {
  const list = rows.length ? rows : [{ method: "", amount: "" }];
  const multi = list.length > 1;

  const update = (index: number, patch: Partial<ExpensePaymentRow>) => {
    onChange(list.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  };

  const addRow = () => {
    const used = new Set(list.map((r) => r.method).filter(Boolean));
    const next = EXPENSE_PAYMENT_METHODS.find((m) => !used.has(m.value))?.value
      || EXPENSE_PAYMENT_METHODS[0]?.value
      || "dinheiro";
    const currentTotal = list.reduce((sum, r) => sum + (Number(String(r.amount).replace(",", ".")) || 0), 0);
    const rest = Math.max(0, Number((total - currentTotal).toFixed(2)));
    // Ao dividir pela primeira vez, a primeira forma já recebe o total para o usuário só ajustar.
    if (list.length === 1) {
      const firstMethod = list[0].method || EXPENSE_PAYMENT_METHODS.find((m) => m.value !== next)?.value || next;
      const firstAmount = String(list[0].amount || "").trim() ? list[0].amount : (total > 0 ? String(total) : "");
      onChange([{ method: firstMethod, amount: firstAmount }, { method: next, amount: "" }]);
      return;
    }
    onChange([...list, { method: next, amount: rest > 0 ? String(rest) : "" }]);
  };

  const removeRow = (index: number) => {
    const next = list.filter((_, i) => i !== index);
    onChange(next.length ? next : [{ method: list[0]?.method || "", amount: "" }]);
  };

  const informado = list.reduce((sum, r) => sum + (Number(String(r.amount).replace(",", ".")) || 0), 0);
  const restante = Number((total - informado).toFixed(2));

  const inputCls = cn(
    "h-11 rounded-xl bg-white text-sm shadow-sm border-slate-200",
    dark && "bg-[#0f172a] border-white/10 text-white",
  );
  const labelCls = cn(
    "text-xs font-bold uppercase tracking-wider text-slate-500 ml-1",
    dark && "text-slate-400",
  );

  return (
    <div className={cn("space-y-2", className)}>
      <div className="flex items-center justify-between gap-2">
        <Label className={labelCls}>{label}</Label>
        {!multi && (
          <button
            type="button"
            onClick={addRow}
            className={cn(
              "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors",
              dark
                ? "border-blue-400/30 bg-blue-500/10 text-blue-300 hover:bg-blue-500/20"
                : "border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100",
            )}
          >
            <Split className="h-3 w-3" /> Dividir em mais de uma forma
          </button>
        )}
      </div>

      <div className="space-y-2">
        {list.map((row, index) => (
          <div key={index} className="flex items-start gap-2">
            <div className="flex-1 min-w-0">
              <Select value={row.method || undefined} onValueChange={(v) => update(index, { method: v })}>
                <SelectTrigger className={inputCls}>
                  <SelectValue placeholder="Selecione a forma de pagamento" />
                </SelectTrigger>
                <SelectContent className={cn("rounded-xl", dark && "dark bg-[#111111] border-white/10 text-white")}>
                  {EXPENSE_PAYMENT_METHODS.map((m) => (
                    <SelectItem key={m.value} value={m.value}>
                      {m.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {multi && (
              <div className="relative w-32 shrink-0">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-400">R$</span>
                <Input
                  inputMode="decimal"
                  value={row.amount}
                  onChange={(e) => update(index, { amount: e.target.value.replace(/[^\d.,]/g, "") })}
                  placeholder="0,00"
                  className={cn(inputCls, "pl-9 font-semibold")}
                />
              </div>
            )}

            {multi && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => removeRow(index)}
                className="h-11 w-9 shrink-0 text-slate-400 hover:text-rose-600"
                aria-label="Remover forma de pagamento"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            )}
          </div>
        ))}
      </div>

      {multi && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-white/10 dark:bg-white/5">
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-600 dark:text-slate-300">
              <Wallet className="h-3.5 w-3.5" /> Total da despesa: <strong>{brl(total)}</strong>
            </span>
            <span
              className={cn(
                "font-semibold",
                Math.abs(restante) < 0.01
                  ? "text-emerald-600 dark:text-emerald-400"
                  : restante > 0
                    ? "text-amber-600 dark:text-amber-400"
                    : "text-rose-600 dark:text-rose-400",
              )}
            >
              {Math.abs(restante) < 0.01
                ? "Valores conferidos"
                : restante > 0
                  ? `Falta distribuir ${brl(restante)}`
                  : `Excedeu ${brl(Math.abs(restante))}`}
            </span>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={addRow}
            className="h-9 rounded-xl text-xs font-semibold"
          >
            <Plus className="mr-1 h-3.5 w-3.5" /> Adicionar outra forma de pagamento
          </Button>
        </div>
      )}

      {hint && <p className="text-[11px] text-slate-500 dark:text-slate-400 ml-1">{hint}</p>}
    </div>
  );
}
