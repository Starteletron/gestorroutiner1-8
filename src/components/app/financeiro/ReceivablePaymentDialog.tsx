import { useEffect, useId, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Paperclip, HandCoins } from "lucide-react";
import { useLavaJatoPaymentMethods } from "@/hooks/useLavaJatoApp";
import { toDbPaymentMethod } from "@/lib/payment-methods";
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

  useEffect(() => {
    if (target) {
      setValor(String(target.saldo.toFixed(2)));
      setData(today());
      setObs("");
      setFile(null);
      setErro(null);
      setForma(disponiveis[0]?.value || "dinheiro");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target?.id]);

  const vencido = !!target?.due && target.due < today();

  const confirmar = async () => {
    if (!target) return;
    const problema = receiptError(valor, target.saldo, data, forma);
    setErro(problema);
    if (problema) return;
    const numero = Number(String(valor).trim().replace(",", "."));
    try {
      if (sale) {
        await registerSale.mutateAsync({
          sale, valor: numero, data, formaPagamento: forma, formasList: disponiveis as any, comprovante: file, observacao: obs || null,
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

            <Button className="w-full" onClick={confirmar} disabled={pending}>
              {pending ? "Registrando..." : "Confirmar recebimento"}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default ReceivablePaymentDialog;
