import { useEffect, useId, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Paperclip, HandCoins, Plus, Trash2, CreditCard, Wallet } from "lucide-react";
import { useLavaJatoPaymentMethods } from "@/hooks/useLavaJatoApp";
import { toDbPaymentMethod, validatePaymentSplits } from "@/lib/payment-methods";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SaleReceivable, useRegisterReceivablePayment } from "@/hooks/useSaleReceivables";
import { ManualReceivable, useRegisterManualReceipt } from "@/hooks/useManualReceivables";
import { receiptError } from "@/lib/receivables";
import { cn } from "@/lib/utils";

const brl = (v: number) => (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

interface Props {
  /** Venda a prazo */
  sale?: SaleReceivable | null;
  /** Título lançado direto no financeiro (contrato, planilha, assinatura) */
  title?: ManualReceivable | null;
  onClose: () => void;
}

const ReceivablePaymentDialog = ({ sale = null, title = null, onClose }: Props) => {
  const uid = useId();
  const companyId = sale?.company_id || title?.company_id || "";
  const { data: formas = [] } = useLavaJatoPaymentMethods(companyId);
  // O adiantamento do cliente tem controle próprio de saldo; não é baixado por aqui.
  const disponiveis = (formas as any[]).filter(
    (f: any) => toDbPaymentMethod(f.value) !== "fiado" && !/adiantamento/i.test(`${f.value} ${f.label}`),
  );
  const registerSale = useRegisterReceivablePayment();
  const registerManual = useRegisterManualReceipt();
  const pending = registerSale.isPending || registerManual.isPending;

  const target = sale
    ? { id: sale.id, cliente: sale.cliente, total: sale.total, pago: sale.pago, saldo: sale.saldo, due: sale.due_date, detalhe: null as string | null }
    : title
      ? { id: title.id, cliente: title.cliente, total: title.valor + title.pago, pago: title.pago, saldo: title.valor, due: title.data_vencimento, detalhe: title.descricao }
      : null;

  const [valor, setValor] = useState("");
  const [data, setData] = useState(today());
  const [forma, setForma] = useState("dinheiro");
  const [obs, setObs] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [dividir, setDividir] = useState(false);
  const [splits, setSplits] = useState<Array<{ method: string; amount: string }>>([]);

  useEffect(() => {
    if (target) {
      setValor(String(target.saldo.toFixed(2)));
      setData(today());
      setObs("");
      setFile(null);
      setErro(null);
      setForma(disponiveis[0]?.value || "dinheiro");
      setDividir(false);
      setSplits([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target?.id]);

  const vencido = !!target?.due && target.due < today();
  const valorNum = Number(String(valor).trim().replace(",", ".")) || 0;
  const splitTotal = splits.reduce((sum, item) => sum + (Number(String(item.amount).replace(",", ".")) || 0), 0);
  const splitRestante = Number((valorNum - splitTotal).toFixed(2));
  const podeDividir = !!sale && disponiveis.length >= 2;

  const enableSplit = () => {
    setSplits((current) => {
      if (current.length >= 2) return current;
      return [
        { method: disponiveis[0]?.value || "dinheiro", amount: valorNum > 0 ? valorNum.toFixed(2) : "" },
        { method: disponiveis[1]?.value || disponiveis[0]?.value || "dinheiro", amount: "" },
      ];
    });
    setDividir(true);
  };

  const updateSplitAmount = (index: number, value: string) => {
    setSplits((current) => {
      const next = current.map((item, itemIndex) => (itemIndex === index ? { ...item, amount: value } : item));
      if (next.length === 2) {
        const typed = Number(String(value).replace(",", ".")) || 0;
        const rest = Number((valorNum - typed).toFixed(2));
        const other = index === 0 ? 1 : 0;
        if (rest > 0) next[other] = { ...next[other], amount: rest.toFixed(2) };
      }
      return next;
    });
  };

  const confirmar = async () => {
    if (!target) return;
    const problema = receiptError(valor, target.saldo, data, forma);
    setErro(problema);
    if (problema) return;
    const numero = Number(String(valor).trim().replace(",", "."));
    let parsedSplits: { method: string; amount: number }[] | null = null;
    if (dividir && sale) {
      const parsed = splits.map((item) => ({ method: item.method, amount: Number(String(item.amount).replace(",", ".")) || 0 }));
      const splitProblem = validatePaymentSplits(parsed, numero);
      if (splitProblem) {
        setErro(splitProblem);
        return;
      }
      parsedSplits = parsed;
    }
    try {
      if (sale) {
        await registerSale.mutateAsync({
          sale, valor: numero, data, formaPagamento: parsedSplits ? parsedSplits[0]?.method || forma : forma, formasList: disponiveis as any, comprovante: file, observacao: obs || null, splits: parsedSplits,
        });
      } else if (title) {
        await registerManual.mutateAsync({ title, valor: numero, data, forma, observacao: obs || null });
      }
      onClose();
    } catch {
      // O aviso do erro já foi mostrado; o diálogo fica aberto para tentar de novo.
    }
  };

  return (
    <Dialog open={!!target} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <HandCoins className="h-4 w-4" /> Registrar recebimento
          </DialogTitle>
          <DialogDescription>Informe o valor total ou parcial que o cliente pagou.</DialogDescription>
        </DialogHeader>
        {target && (
          <div className="space-y-3 text-sm">
            <div className="rounded-lg border p-3 space-y-1">
              <p className="font-medium">{target.cliente}</p>
              {target.detalhe && <p className="text-xs text-muted-foreground">{target.detalhe}</p>}
              <p className="text-xs text-muted-foreground">
                Total {brl(target.total)} · Recebido {brl(target.pago)} · Saldo{" "}
                <strong className="text-amber-500">{brl(target.saldo)}</strong>
              </p>
              {target.due && (
                <p className={cn("text-xs", vencido ? "text-destructive" : "text-muted-foreground")}>
                  Vencimento {new Date(`${target.due}T12:00:00`).toLocaleDateString("pt-BR")}
                  {vencido ? " — em atraso" : ""}
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1.5">
                <Label htmlFor={`${uid}-valor`}>Valor recebido</Label>
                <Input id={`${uid}-valor`} inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor={`${uid}-data`}>Data do recebimento</Label>
                <Input id={`${uid}-data`} type="date" value={data} onChange={(e) => setData(e.target.value)} />
              </div>
            </div>

            {podeDividir && (
              <div className="grid grid-cols-2 gap-1 rounded-lg border p-1" role="group" aria-label="Tipo de pagamento">
                <button
                  type="button"
                  aria-pressed={!dividir}
                  onClick={() => setDividir(false)}
                  className={cn(
                    "flex items-center justify-center gap-1.5 rounded-md px-2 py-2 text-xs font-medium transition-colors",
                    !dividir ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:bg-accent",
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
                    dividir ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:bg-accent",
                  )}
                >
                  <CreditCard className="h-3.5 w-3.5" /> Dividir pagamento
                </button>
              </div>
            )}

            {!dividir && (
              <div className="space-y-1.5" role="group" aria-label="Forma de pagamento">
                <p className="text-sm font-medium leading-none">Forma de pagamento</p>
                <div className="grid grid-cols-2 gap-2">
                  {disponiveis.map((f: any) => (
                    <Button
                      key={f.value}
                      type="button"
                      variant="outline"
                      size="sm"
                      aria-pressed={forma === f.value}
                      className={cn(forma === f.value && "ring-2 ring-primary border-primary")}
                      onClick={() => setForma(f.value)}
                    >
                      {f.label}
                    </Button>
                  ))}
                </div>
              </div>
            )}

            {dividir && (
              <div className="space-y-3 rounded-lg border p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-medium">Formas do pagamento dividido</p>
                  <span className="text-xs text-muted-foreground">Total {brl(valorNum)}</span>
                </div>
                {splits.map((split, index) => (
                  <div key={index} className="grid grid-cols-[minmax(0,1fr)_100px_36px] items-end gap-2">
                    <div className="space-y-1.5">
                      <Label className="text-xs">Forma {index + 1}</Label>
                      <Select
                        value={split.method}
                        onValueChange={(method) => setSplits((current) => current.map((item, itemIndex) => (itemIndex === index ? { ...item, method } : item)))}
                      >
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {disponiveis.map((f: any) => <SelectItem key={f.value} value={f.value}>{f.label}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs">Valor</Label>
                      <Input
                        type="number"
                        inputMode="decimal"
                        min="0.01"
                        step="0.01"
                        value={split.amount}
                        onChange={(event) => updateSplitAmount(index, event.target.value)}
                        placeholder="0,00"
                      />
                    </div>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      disabled={splits.length <= 2}
                      onClick={() => setSplits((current) => current.filter((_, itemIndex) => itemIndex !== index))}
                      aria-label={`Remover forma ${index + 1}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
                {splits.length < 10 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="w-full gap-2"
                    onClick={() => setSplits((current) => [...current, { method: disponiveis.find((f: any) => !current.some((split) => split.method === f.value))?.value || disponiveis[0]?.value || "dinheiro", amount: "" }])}
                  >
                    <Plus className="h-4 w-4" /> Adicionar forma
                  </Button>
                )}
                <div className="flex items-center justify-between border-t pt-3 text-sm">
                  <span className="text-muted-foreground">Total informado: <strong className="text-foreground">{brl(splitTotal)}</strong></span>
                  <span className={cn("font-semibold", Math.abs(splitRestante) <= 0.009 ? "text-emerald-600" : "text-destructive")}>
                    {Math.abs(splitRestante) <= 0.009 ? "Valor completo" : splitRestante > 0 ? `Falta ${brl(splitRestante)}` : `Excedeu ${brl(Math.abs(splitRestante))}`}
                  </span>
                </div>
              </div>
            )}

            {sale && (
              <div className="space-y-1.5">
                <Label htmlFor={`${uid}-arquivo`} className="flex items-center gap-1.5"><Paperclip className="h-3.5 w-3.5" /> Comprovante (opcional)</Label>
                <Input id={`${uid}-arquivo`} type="file" accept="image/*,application/pdf" onChange={(e) => setFile(e.target.files?.[0] || null)} />
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor={`${uid}-obs`}>Observação</Label>
              <Textarea id={`${uid}-obs`} rows={2} value={obs} onChange={(e) => setObs(e.target.value)} />
            </div>

            {erro && <p role="alert" className="text-xs text-destructive">{erro}</p>}

            <Button className="w-full" onClick={confirmar} disabled={pending || (dividir && Math.abs(splitRestante) > 0.009)}>
              {pending ? "Registrando..." : dividir ? "Confirmar pagamento dividido" : "Confirmar recebimento"}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default ReceivablePaymentDialog;
