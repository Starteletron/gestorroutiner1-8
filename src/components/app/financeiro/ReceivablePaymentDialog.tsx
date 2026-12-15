import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Paperclip, HandCoins } from "lucide-react";
import { useLavaJatoPaymentMethods } from "@/hooks/useLavaJatoApp";
import { toDbPaymentMethod } from "@/lib/payment-methods";
import { SaleReceivable, useRegisterReceivablePayment } from "@/hooks/useSaleReceivables";
import { cn } from "@/lib/utils";

const brl = (v: number) => (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

interface Props {
  sale: SaleReceivable | null;
  onClose: () => void;
}

const ReceivablePaymentDialog = ({ sale, onClose }: Props) => {
  const { data: formas = [] } = useLavaJatoPaymentMethods(sale?.company_id || "");
  const disponiveis = (formas as any[]).filter((f: any) => toDbPaymentMethod(f.value) !== "fiado");
  const register = useRegisterReceivablePayment();

  const [valor, setValor] = useState("");
  const [data, setData] = useState(today());
  const [forma, setForma] = useState("dinheiro");
  const [obs, setObs] = useState("");
  const [file, setFile] = useState<File | null>(null);

  useEffect(() => {
    if (sale) {
      setValor(String(sale.saldo.toFixed(2)));
      setData(today());
      setObs("");
      setFile(null);
      setForma(disponiveis[0]?.value || "dinheiro");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sale?.id]);

  const confirmar = async () => {
    if (!sale) return;
    await register.mutateAsync({
      sale,
      valor: Number(String(valor).replace(",", ".")) || 0,
      data,
      formaPagamento: forma,
      formasList: disponiveis as any,
      comprovante: file,
      observacao: obs || null,
    });
    onClose();
  };

  return (
    <Dialog open={!!sale} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <HandCoins className="h-4 w-4" /> Registrar recebimento
          </DialogTitle>
        </DialogHeader>
        {sale && (
          <div className="space-y-3 text-sm">
            <div className="rounded-lg border p-3 space-y-1">
              <p className="font-medium">{sale.cliente}</p>
              <p className="text-xs text-muted-foreground">
                Total {brl(sale.total)} · Recebido {brl(sale.pago)} · Saldo{" "}
                <strong className="text-amber-500">{brl(sale.saldo)}</strong>
              </p>
              {sale.due_date && (
                <p className={cn("text-xs", sale.vencido ? "text-destructive" : "text-muted-foreground")}>
                  Vencimento {new Date(`${sale.due_date}T12:00:00`).toLocaleDateString("pt-BR")}
                  {sale.vencido ? " — em atraso" : ""}
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1.5">
                <Label>Valor recebido</Label>
                <Input type="number" step="0.01" min="0" max={sale.saldo} value={valor} onChange={(e) => setValor(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Data</Label>
                <Input type="date" value={data} onChange={(e) => setData(e.target.value)} />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Forma de pagamento</Label>
              <div className="grid grid-cols-2 gap-2">
                {disponiveis.map((f: any) => (
                  <Button
                    key={f.value}
                    type="button"
                    variant="outline"
                    size="sm"
                    className={cn(forma === f.value && "ring-2 ring-primary border-primary")}
                    onClick={() => setForma(f.value)}
                  >
                    {f.label}
                  </Button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="flex items-center gap-1.5"><Paperclip className="h-3.5 w-3.5" /> Comprovante (opcional)</Label>
              <Input type="file" accept="image/*,application/pdf" onChange={(e) => setFile(e.target.files?.[0] || null)} />
            </div>

            <div className="space-y-1.5">
              <Label>Observação</Label>
              <Textarea rows={2} value={obs} onChange={(e) => setObs(e.target.value)} />
            </div>

            <Button className="w-full" onClick={confirmar} disabled={register.isPending}>
              {register.isPending ? "Registrando..." : "Confirmar recebimento"}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default ReceivablePaymentDialog;
