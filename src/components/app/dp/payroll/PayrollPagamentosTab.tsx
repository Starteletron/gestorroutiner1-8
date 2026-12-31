import { useEffect, useId, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { salaryPaymentError, salaryPaymentSummary } from "@/lib/payroll-payments";
import { resolveStorageUrl } from "@/lib/storage-urls";
import type { PayrollEntryRow, PayrollPaymentRow } from "./types";
import type { BankAccountRow } from "./usePayrollEmployeeDetail";

const money = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(v) || 0);
const dayLabel = (v: string | null) => (v ? v.split("-").reverse().join("/") : "Data não informada");

interface Props {
  companyId: string;
  employeeId: string;
  entries: PayrollEntryRow[];
  payments: PayrollPaymentRow[];
  bankAccounts: BankAccountRow[];
  profiles: Record<string, string>;
  canPay: boolean;
  dirty: boolean;
  theme: any;
  dayStart: string;
  dayEnd: string;
  daysValid: boolean;
  openSignal?: number;
}

export function PayrollPagamentosTab({
  entries,
  payments,
  bankAccounts,
  profiles,
  canPay,
  dirty,
  theme,
  dayStart,
  dayEnd,
  daysValid,
  openSignal = 0,
}: Props) {
  const uid = useId();
  const client = useQueryClient();
  const [entryId, setEntryId] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(new Date().toLocaleDateString("en-CA"));
  const [method, setMethod] = useState("");
  const [note, setNote] = useState("");
  const operation = useRef<{ signature: string; id: string } | null>(null);

  useEffect(() => {
    if (!openSignal || !canPay || dirty) return;
    const next = entries.find(
      (e) => salaryPaymentSummary(e.id, Number(e.total) || 0, payments).balance > 0,
    );
    if (!next) return;
    const s = salaryPaymentSummary(next.id, Number(next.total) || 0, payments);
    setEntryId(next.id);
    setAmount(s.balance.toFixed(2));
  }, [openSignal, canPay, dirty, entries, payments]);

  const selected = entries.find((e) => e.id === entryId);
  const balance = selected ? salaryPaymentSummary(selected.id, Number(selected.total) || 0, payments).balance : 0;

  const payment = useMutation({
    mutationFn: async () => {
      if (!canPay || dirty)
        throw new Error("Salve as alterações da folha e confira suas permissões antes de pagar.");
      if (!selected) throw new Error("Escolha uma folha salva.");
      const errorMessage = salaryPaymentError(amount, balance, date, method);
      if (errorMessage) throw new Error(errorMessage);
      const signature = JSON.stringify([entryId, amount, date, method, note]);
      if (operation.current?.signature !== signature)
        operation.current = { signature, id: crypto.randomUUID() };
      const { error } = await supabase.rpc("record_payroll_payment", {
        p_entry_id: entryId,
        p_amount: Number(amount),
        p_date: date,
        p_method: method,
        p_note: note,
        p_operation_id: operation.current.id,
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      operation.current = null;
      setEntryId("");
      setAmount("");
      setNote("");
      await client.invalidateQueries({
        predicate: (q) =>
          ["payroll-payment-detail", "payroll-entries"].includes(String(q.queryKey[0])) ||
          /financ|transact|payable|contas.*pagar|advances/.test(String(q.queryKey[0])),
      });
      toast.success("Pagamento registrado com sucesso!");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const visiblePayments = daysValid
    ? payments.filter((p) => {
        if (!p.data_pagamento) return false;
        if (dayStart && p.data_pagamento < dayStart) return false;
        if (dayEnd && p.data_pagamento > dayEnd) return false;
        return true;
      })
    : payments;

  const bankName = (id?: string | null) => {
    if (!id) return null;
    const b = bankAccounts.find((x) => x.id === id);
    return b ? `${b.banco} · ${b.conta}` : null;
  };

  const viewReceipt = async (path: string) => {
    const url = await resolveStorageUrl(path, "company-documents");
    if (!/^https?:\/\//i.test(url)) {
      toast.error("Não foi possível abrir o comprovante.");
      return;
    }
    window.open(url, "_blank", "noopener,noreferrer");
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-semibold">Pagamentos realizados</h3>
        {canPay && !dirty && entries.some((e) => salaryPaymentSummary(e.id, Number(e.total) || 0, payments).balance > 0) && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              const next = entries.find(
                (e) => salaryPaymentSummary(e.id, Number(e.total) || 0, payments).balance > 0,
              );
              if (!next) return;
              const s = salaryPaymentSummary(next.id, Number(next.total) || 0, payments);
              setEntryId(next.id);
              setAmount(s.balance.toFixed(2));
            }}
          >
            <Plus className="h-4 w-4 mr-1" /> Registrar pagamento
          </Button>
        )}
      </div>

      {dirty && (
        <p className={cn("text-sm", theme.warningText)}>
          Há alterações não salvas. Salve a folha antes de registrar pagamentos.
        </p>
      )}

      {selected && canPay && !dirty && (
        <form
          className={cn("border rounded-lg p-4 space-y-3", theme.border)}
          onSubmit={(e) => {
            e.preventDefault();
            if (!payment.isPending) payment.mutate();
          }}
        >
          <h3 className="font-semibold">Novo pagamento — {selected.ano_mes.split("-").reverse().join("/")}</h3>
          <p className="text-sm">Saldo disponível: {money(balance)}</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor={`${uid}-amount`}>Valor do pagamento (R$)</Label>
              <Input
                id={`${uid}-amount`}
                type="number"
                min="0.01"
                max={balance}
                step="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className={theme.selectClass}
              />
            </div>
            <div>
              <Label htmlFor={`${uid}-date`}>Data do pagamento</Label>
              <Input
                id={`${uid}-date`}
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className={theme.selectClass}
              />
            </div>
          </div>
          <div>
            <Label htmlFor={`${uid}-method`}>Forma de pagamento</Label>
            <select
              id={`${uid}-method`}
              required
              value={method}
              onChange={(e) => setMethod(e.target.value)}
              className={cn("flex h-10 w-full border rounded-md px-3 text-sm", theme.selectClass)}
            >
              <option value="">Selecione</option>
              {["PIX", "Dinheiro", "Transferência", "Depósito", "Cheque", "Outros"].map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </div>
          <div>
            <Label htmlFor={`${uid}-note`}>Observação</Label>
            <Input
              id={`${uid}-note`}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className={theme.selectClass}
            />
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <Button
              type="submit"
              disabled={payment.isPending || balance <= 0}
              className="h-11 sm:h-10 rounded-xl sm:rounded-md"
            >
              {payment.isPending ? "Registrando..." : "Confirmar pagamento"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={payment.isPending}
              onClick={() => setEntryId("")}
              className="h-11 sm:h-10 rounded-xl sm:rounded-md"
            >
              Cancelar
            </Button>
          </div>
        </form>
      )}

      {daysValid && (
        <p className="text-sm">
          Pago nas datas filtradas:{" "}
          <strong data-testid="salary-paid-filtered">
            {money(visiblePayments.reduce((sum, p) => sum + Number(p.valor), 0))}
          </strong>
        </p>
      )}
      {!visiblePayments.length ? (
        <p className={cn("text-sm", theme.textSecondary)}>
          Nenhum pagamento registrado neste período.
        </p>
      ) : (
        <div className="space-y-2">
          {visiblePayments.map((p) => {
            const entry = entries.find((e) => e.id === p.payroll_entry_id);
            const bank = bankName(p.bank_account_id);
            const who = p.created_by ? profiles[String(p.created_by)] : null;
            return (
              <div key={p.id} className={cn("border rounded-lg p-3 space-y-1", theme.border)}>
                <div className="flex justify-between gap-2 text-sm">
                  <span>{dayLabel(p.data_pagamento)}</span>
                  <strong className="tabular-nums">{money(p.valor)}</strong>
                </div>
                <p className={cn("text-xs", theme.textSecondary)}>
                  Competência {entry ? entry.ano_mes.split("-").reverse().join("/") : "—"} ·{" "}
                  {p.forma_pagamento || "Forma não informada"}
                  {bank ? ` · ${bank}` : ""}
                  {who ? ` · Lançado por ${who}` : ""}
                </p>
                <div className="flex items-center gap-2">
                  <Badge className={p.status === "pago" ? theme.badgePaid : theme.badgePending}>
                    {p.status === "pago" ? "Pago" : p.status}
                  </Badge>
                  {p.observacao && <span className="text-sm">{p.observacao}</span>}
                </div>
                {p.comprovante_url && (
                  <Button variant="link" size="sm" onClick={() => viewReceipt(p.comprovante_url!)}>
                    Ver comprovante
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
