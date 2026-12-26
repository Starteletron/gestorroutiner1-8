import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Camera, Paperclip, X, CalendarClock, Loader2, Plus, Trash2, CreditCard, Wallet, FileSignature } from "lucide-react";
import { useLavaJatoContractNames } from "@/hooks/useLavaJatoContracts";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { PaymentMethodOption, toDbPaymentMethod, validatePaymentSplits } from "@/lib/payment-methods";
import { LavaJatoOrder } from "@/hooks/useLavaJato";
import { supabase } from "@/integrations/supabase/client";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { z } from "zod";
import { paymentMethodsForOrder } from "@/lib/lavajato-rules";

export interface LavaJatoPaymentSplitInput {
  method: string;
  amount: number;
}

interface Props {
  order: LavaJatoOrder;
  formas: PaymentMethodOption[];
  /** registrarPagamento.mutateAsync */
  onConfirm: (args: {
    order: LavaJatoOrder;
    formaPagamento: string;
    formaLabel: string;
    comprovante: File | null;
    fiadoVencimento: string | null;
    contractId: string | null;
    entradaValor: number | null;
    entradaForma: string | null;
    entradaFormaLabel: string | null;
    splits: LavaJatoPaymentSplitInput[] | null;
  }) => Promise<any>;
  onDone?: () => void;
  dark?: boolean;
}

const brl = (v: number) => (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export default function LavaJatoPaymentForm({ order, formas: allFormas, onConfirm, onDone, dark }: Props) {
  const formas = paymentMethodsForOrder(allFormas, order.forma_pagamento_prevista);
  const splitMethods = formas.filter((item) => toDbPaymentMethod(item.value) !== "fiado");
  const [forma, setForma] = useState<string>(formas.find((f) => f.value === order.forma_pagamento_prevista)?.value || formas[0]?.value || "dinheiro");
  const [vencimento, setVencimento] = useState("");
  const [contractId, setContractId] = useState(order.contract_id || "sem_contrato");
  const { data: contractNames = {} } = useLavaJatoContractNames(order.company_id, !!order.contract_id);
  const [temEntrada, setTemEntrada] = useState(false);
  const [entrada, setEntrada] = useState("");
  const [entradaForma, setEntradaForma] = useState<string>(
    formas.find((f) => toDbPaymentMethod(f.value) !== "fiado")?.value || "dinheiro",
  );
  const [file, setFile] = useState<File | null>(null);
  const [dividir, setDividir] = useState(false);
  const [splits, setSplits] = useState<Array<{ method: string; amount: string }>>(() => [
    { method: splitMethods[0]?.value || "dinheiro", amount: "" },
    { method: splitMethods[1]?.value || splitMethods[0]?.value || "dinheiro", amount: "" },
  ]);
  const [saving, setSaving] = useState(false);
  const camRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const selected = formas.find((f) => f.value === forma);
  const isFiado = toDbPaymentMethod(forma) === "fiado";
  const splitGeraReceita = splits.some((item) => splitMethods.find((m) => m.value === item.method)?.gera_receita !== false);
  const geraReceita = dividir && !isFiado ? splitGeraReceita : selected?.gera_receita !== false;
  const total = Number(order.total) || 0;
  const entradaNum = Number(String(entrada).replace(",", ".")) || 0;
  const saldo = Number((total - (isFiado && temEntrada ? entradaNum : 0)).toFixed(2));
  const splitTotal = splits.reduce((sum, item) => sum + (Number(item.amount.replace(",", ".")) || 0), 0);
  const splitRemaining = Number((total - splitTotal).toFixed(2));
  const { data: contracts = [], isSuccess: contractsLoaded } = useQuery({
    queryKey: ["lavajato-customer-contracts", order.company_id, order.customer_id],
    enabled: isFiado && !!order.customer_id,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("company_commercial_contract_customers")
        .select("contract:company_commercial_contracts!inner(id,contract_number,title,payment_term_days,payment_condition,expected_payment_method,status,contract_type,start_date,end_date)")
        .eq("company_id", order.company_id)
        .eq("customer_id", order.customer_id);
      if (error) throw error;
      const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
      return (data || []).map((row: any) => row.contract).filter((contract: any) => contract?.status === "ativo" && contract.contract_type !== "compra" && contract.start_date <= today && (!contract.end_date || contract.end_date >= today));
    },
  });

  useEffect(() => {
    if (contractId === "sem_contrato") return;
    const contract = contracts.find((item: any) => item.id === contractId);
    // Contrato escolhido na entrada que deixou de valer (encerrado/vencido) não segue para a cobrança.
    if (!contract) { if (contractsLoaded) setContractId("sem_contrato"); return; }
    const due = new Date();
    due.setDate(due.getDate() + Number(contract.payment_term_days || 0));
    setVencimento(due.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }));
  }, [contractId, contracts, contractsLoaded]);

  const confirmar = async () => {
    let parsedSplits: LavaJatoPaymentSplitInput[] | null = null;
    if (dividir && !isFiado) {
      const result = z.array(z.object({
        method: z.string().trim().min(1).max(100),
        amount: z.coerce.number().positive().max(999999999.99),
      })).min(2).max(10).safeParse(splits.map((item) => ({ method: item.method, amount: item.amount.replace(",", ".") })));
      if (!result.success) return toast.error("Informe pelo menos duas formas com valores válidos.");
      const parsed = result.data.map((item) => ({ method: String(item.method), amount: Number(item.amount) }));
      const problem = validatePaymentSplits(parsed, total);
      if (problem) return toast.error(problem);
      parsedSplits = parsed;
    }
    if (isFiado && temEntrada) {
      if (entradaNum <= 0) return toast.error("Informe o valor recebido agora.");
      if (entradaNum > total + 0.009) return toast.error("A entrada não pode ser maior que o total.");
    }
    setSaving(true);
    try {
      const entradaOption = formas.find((f) => f.value === entradaForma);
      await onConfirm({
        order,
        formaPagamento: parsedSplits ? parsedSplits[0]?.method || forma : forma,
        formaLabel: parsedSplits ? splitOptionLabel(parsedSplits[0]?.method || forma) : selected?.label || forma,
        comprovante: file,
        fiadoVencimento: isFiado ? vencimento : null,
        contractId: isFiado && contractId !== "sem_contrato" ? contractId : null,
        entradaValor: isFiado && temEntrada ? entradaNum : null,
        entradaForma: isFiado && temEntrada ? entradaForma : null,
        entradaFormaLabel: isFiado && temEntrada ? entradaOption?.label || entradaForma : null,
        splits: parsedSplits,
      });
      onDone?.();
    } catch (error: any) {
      toast.error(error?.message || "Não foi possível registrar o pagamento.");
    } finally {
      setSaving(false);
    }
  };

  const inputCls = dark ? "bg-white/5 border-white/15 text-white" : "";
  const updateSplitAmount = (index: number, value: string) => {
    setSplits((current) => {
      const next = current.map((item, itemIndex) => (itemIndex === index ? { ...item, amount: value } : item));
      // Com duas formas, a outra parte é completada automaticamente com o restante do total.
      if (next.length === 2) {
        const typed = Number(String(value).replace(",", ".")) || 0;
        const rest = Number((total - typed).toFixed(2));
        const other = index === 0 ? 1 : 0;
        if (rest > 0) next[other] = { ...next[other], amount: rest.toFixed(2) };
      }
      return next;
    });
  };
  const enableSplit = () => {
    setSplits((current) => {
      if (current.length >= 2 && current.every((item) => (Number(String(item.amount).replace(",", ".")) || 0) > 0)) return current;
      const half = Number((total / 2).toFixed(2));
      const rest = Number((total - half).toFixed(2));
      return [
        { method: splitMethods[0]?.value || "dinheiro", amount: total > 0 ? half.toFixed(2) : "" },
        { method: splitMethods[1]?.value || splitMethods[0]?.value || "dinheiro", amount: total > 0 ? rest.toFixed(2) : "" },
      ];
    });
    setDividir(true);
  };
  const splitOptionLabel = (value: string) => splitMethods.find((item) => item.value === value)?.label || value;
  return (
    <div className="space-y-4">
      {order.forma_pagamento_prevista_label && <p className="text-xs text-muted-foreground">Previsto na entrada: {order.forma_pagamento_prevista_label}</p>}
      {(order.contract_id || order.contract_name) && (
        <p className="flex items-start gap-1.5 text-xs">
          <FileSignature className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
          <span className="text-muted-foreground">Contrato em uso:</span>
          <Badge variant="outline" className="max-w-full whitespace-normal break-words border-primary/30 bg-primary/10 text-left text-[10px] font-medium leading-tight text-primary" title={(order.contract_id ? contractNames[order.contract_id] : null) || order.contract_name || "Contrato vinculado"}>
            {(order.contract_id ? contractNames[order.contract_id] : null) || order.contract_name || "Contrato vinculado"}
          </Badge>
        </p>
      )}
      {!isFiado && splitMethods.length >= 2 && (
        <div className={cn("grid grid-cols-2 gap-1 rounded-lg border p-1", dark && "border-white/15 bg-white/[0.03]")} role="group" aria-label="Tipo de pagamento">
          <button
            type="button"
            aria-pressed={!dividir}
            onClick={() => setDividir(false)}
            className={cn(
              "flex items-center justify-center gap-1.5 rounded-md px-2 py-2 text-xs font-medium transition-colors",
              !dividir
                ? dark ? "bg-white/15 text-white" : "bg-primary text-primary-foreground shadow-sm"
                : dark ? "text-slate-300 hover:bg-white/10" : "text-muted-foreground hover:bg-accent",
            )}
          >
            <Wallet className="h-3.5 w-3.5" /> Forma única
          </button>
          <button
            type="button"
            aria-pressed={dividir}
            onClick={enableSplit}
            className={cn(
              "flex items-center justify-center gap-1.5 rounded-md px-2 py-2 text-xs font-medium transition-colors",
              dividir
                ? dark ? "bg-white/15 text-white" : "bg-primary text-primary-foreground shadow-sm"
                : dark ? "text-slate-300 hover:bg-white/10" : "text-muted-foreground hover:bg-accent",
            )}
          >
            <CreditCard className="h-3.5 w-3.5" /> Dividir pagamento
          </button>
        </div>
      )}
      {!isFiado && splitMethods.length < 2 && (
        <p className="text-xs text-muted-foreground">Ative pelo menos duas formas de pagamento nas configurações para dividir o pagamento.</p>
      )}
      {!dividir && (
        <div className="space-y-1.5">
          <Label className={dark ? "text-slate-300 text-xs" : ""}>Forma de pagamento</Label>
          <Select value={forma} onValueChange={(value) => {
            setForma(value);
            if (toDbPaymentMethod(value) === "fiado") setDividir(false);
          }}>
            <SelectTrigger aria-label="Forma de pagamento" className={cn("w-full", inputCls)}><SelectValue /></SelectTrigger>
            <SelectContent>
              {formas.map((f) => <SelectItem key={f.value} value={f.value}>{f.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      )}

      {!isFiado && !dividir && !geraReceita && (
        <p className="text-sm text-muted-foreground">O serviço será registrado sem entrada no caixa.</p>
      )}

      {!isFiado && dividir && (
        <div className={cn("space-y-3 rounded-lg border p-3", dark && "border-white/15 bg-white/[0.03]")}>
          <div className="flex items-center justify-between gap-2">
            <p className={cn("text-sm font-medium", dark ? "text-slate-200" : "")}>Formas do pagamento dividido</p>
            <span className={cn("text-xs", dark ? "text-slate-400" : "text-muted-foreground")}>Total {brl(total)}</span>
          </div>
          {splits.map((split, index) => (
            <div key={index} className="grid grid-cols-[minmax(0,1fr)_110px_36px] items-end gap-2">
              <div className="space-y-1.5">
                <Label className={dark ? "text-xs text-slate-300" : ""}>Forma {index + 1}</Label>
                <Select value={split.method} onValueChange={(method) => setSplits((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, method } : item))}>
                  <SelectTrigger className={inputCls}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {splitMethods.map((item) => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className={dark ? "text-xs text-slate-300" : ""}>Valor</Label>
                <Input
                  type="number"
                  inputMode="decimal"
                  min="0.01"
                  max={total}
                  step="0.01"
                  value={split.amount}
                  onChange={(event) => updateSplitAmount(index, event.target.value)}
                  className={inputCls}
                  placeholder="0,00"
                />
              </div>
              <Button type="button" size="icon" variant="ghost" disabled={splits.length <= 2} onClick={() => setSplits((current) => current.filter((_, itemIndex) => itemIndex !== index))} aria-label={`Remover forma ${index + 1}`}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
          {splits.length < 10 && (
            <Button type="button" size="sm" variant="outline" className="w-full gap-2" onClick={() => setSplits((current) => [...current, { method: splitMethods.find((item) => !current.some((split) => split.method === item.value))?.value || splitMethods[0]?.value || "dinheiro", amount: "" }])}>
              <Plus className="h-4 w-4" /> Adicionar forma
            </Button>
          )}
          <div className="flex flex-wrap gap-1.5">
            {splits.filter((split) => (Number(String(split.amount).replace(",", ".")) || 0) > 0).map((split, index) => (
              <span key={index} className={cn("rounded-full border px-2 py-0.5 text-[11px]", dark ? "border-white/15 text-slate-200" : "bg-muted text-foreground")}>
                {splitOptionLabel(split.method)} · {brl(Number(String(split.amount).replace(",", ".")) || 0)}
              </span>
            ))}
          </div>
          <div className="flex items-center justify-between border-t pt-3 text-sm">
            <span className="text-muted-foreground">Total informado: <strong className="text-foreground">{brl(splitTotal)}</strong></span>
            <span className={cn("font-semibold", Math.abs(splitRemaining) <= 0.009 ? "text-emerald-600" : "text-destructive")}>
              {Math.abs(splitRemaining) <= 0.009 ? "Valor completo" : splitRemaining > 0 ? `Falta ${brl(splitRemaining)}` : `Excedeu ${brl(Math.abs(splitRemaining))}`}
            </span>
          </div>
        </div>
      )}

      {isFiado && (
        <div className="space-y-3">
          {order.customer_id && (
            <div className="space-y-1.5">
              <Label className={cn("flex items-center gap-1.5", dark && "text-slate-300 text-xs")}>Contrato do cliente</Label>
              <Select value={contractId} onValueChange={setContractId}>
                <SelectTrigger className={inputCls}><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="sem_contrato">Sem contrato</SelectItem>
                  {contracts.map((contract: any) => <SelectItem key={contract.id} value={contract.id}>{contract.contract_number} · {contract.title}</SelectItem>)}
                </SelectContent>
              </Select>
              {contractId !== "sem_contrato" && <p className={cn("text-xs", dark ? "text-slate-400" : "text-muted-foreground")}>{contracts.find((item: any) => item.id === contractId)?.payment_condition || "Vencimento calculado pelo prazo do contrato."}</p>}
            </div>
          )}
          <div className="space-y-1.5">
            <Label className={cn("flex items-center gap-1.5", dark && "text-slate-300 text-xs")}>
               <CalendarClock className="h-3.5 w-3.5" /> Previsão de pagamento
            </Label>
            <Input
              type="date"
              value={vencimento}
              onChange={(e) => setVencimento(e.target.value)}
              className={inputCls}
            />
             {!vencimento && contractId === "sem_contrato" && <p className={cn("text-xs", dark ? "text-slate-400" : "text-muted-foreground")}>Sem data, a venda ficará como receita pendente no Financeiro.</p>}
          </div>

          <div className={cn("rounded-lg border p-3 space-y-3", dark && "border-white/15 bg-white/[0.03]")}>
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                className="h-4 w-4 accent-primary"
                checked={temEntrada}
                onChange={(e) => setTemEntrada(e.target.checked)}
              />
              <span className={dark ? "text-slate-200" : ""}>Recebeu parte agora?</span>
            </label>

            {temEntrada && (
              <div className="space-y-2">
                <div className="space-y-1.5">
                  <Label className={dark ? "text-slate-300 text-xs" : ""}>Valor recebido agora</Label>
                  <Input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    max={total}
                    value={entrada}
                    onChange={(e) => setEntrada(e.target.value)}
                    placeholder={brl(total)}
                    className={inputCls}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className={dark ? "text-slate-300 text-xs" : ""}>Forma da entrada</Label>
                  <Select value={entradaForma} onValueChange={setEntradaForma}>
                    <SelectTrigger className={cn("w-full", inputCls)}><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {formas
                        .filter((f) => toDbPaymentMethod(f.value) !== "fiado")
                        .map((f) => <SelectItem key={f.value} value={f.value}>{f.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            )}

            <p className={cn("text-xs", dark ? "text-amber-300/80" : "text-muted-foreground")}>
              Saldo a receber: <strong>{brl(saldo)}</strong> — ficará em Contas a Receber para baixa.
            </p>
          </div>
        </div>
      )}

        <div className="flex items-center gap-2 flex-wrap">
          <Label className={cn(dark ? "text-slate-300 text-xs" : "", "text-xs")}>Comprovante</Label>
          {file ? (
            <span className={cn("flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs min-w-0 flex-1", dark && "border-white/15 text-slate-200")}>
              <Paperclip className="h-3 w-3 shrink-0" />
              <span className="truncate">{file.name}</span>
              <button type="button" onClick={() => setFile(null)} className="shrink-0 opacity-60 hover:opacity-100" aria-label="Remover comprovante">
                <X className="h-3 w-3" />
              </button>
            </span>
          ) : (
            <div className="flex items-center gap-1">
              <button
                type="button"
                className={cn("inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs text-muted-foreground hover:text-foreground hover:bg-accent transition-colors", dark && "text-slate-400 hover:text-white hover:bg-white/10")}
                onClick={() => camRef.current?.click()}
              >
                <Camera className="h-3.5 w-3.5" /> Foto
              </button>
              <button
                type="button"
                className={cn("inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs text-muted-foreground hover:text-foreground hover:bg-accent transition-colors", dark && "text-slate-400 hover:text-white hover:bg-white/10")}
                onClick={() => fileRef.current?.click()}
              >
                <Paperclip className="h-3.5 w-3.5" /> Anexar
              </button>
            </div>
          )}
        </div>
        <input
          ref={camRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => setFile(e.target.files?.[0] || null)}
        />
        <input
          ref={fileRef}
          type="file"
          accept="image/*,application/pdf"
          className="hidden"
          onChange={(e) => setFile(e.target.files?.[0] || null)}
        />
        {!file && geraReceita && (
          <p className={cn("text-xs", dark ? "text-amber-300/80" : "text-muted-foreground")}>
            Sem comprovante a venda é registrada normalmente e o comprovante fica pendente no sistema.
          </p>
        )}


      <Button className="w-full" disabled={saving || (dividir && !isFiado && Math.abs(splitRemaining) > 0.009)} onClick={confirmar}>
        {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
         {dividir && !isFiado
           ? "Confirmar pagamento dividido"
           : isFiado
          ? saldo > 0.009
            ? `Registrar fiado — ${brl(saldo)} a receber`
            : "Registrar pagamento (quitado)"
           : !geraReceita
             ? "Registrar serviço sem receita"
             : file
            ? "Confirmar pagamento"
            : "Confirmar (comprovante pendente)"}
      </Button>
    </div>
  );
}
