import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { DollarSign } from "lucide-react";

const formatPrice = (v: number) =>
  (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const FORMAS = [
  { value: "pix", label: "PIX" },
  { value: "dinheiro", label: "Dinheiro" },
  { value: "transferencia", label: "Transferência / TED" },
  { value: "boleto", label: "Boleto" },
  { value: "cartao_credito", label: "Cartão de crédito" },
  { value: "cartao_debito", label: "Cartão de débito" },
  { value: "cheque", label: "Cheque" },
  { value: "outro", label: "Outro" },
];

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  purchase: any | null;
  alreadyPaid: number;
}

/**
 * Registra pagamentos de notas de COMPRA.
 * - Pagamento vira despesa "paga" no financeiro (origem compra_nf).
 * - Saldo em aberto é mantido como despesa "pendente" (Contas a Pagar).
 */
const PurchasePaymentDialog = ({ open, onOpenChange, purchase, alreadyPaid }: Props) => {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const total = Number(purchase?.total || 0);
  const restante = Math.max(0, total - Number(alreadyPaid || 0));

  const [valor, setValor] = useState<string>("");
  const [dataPagamento, setDataPagamento] = useState<string>("");
  const [forma, setForma] = useState<string>("pix");
  const [categoriaId, setCategoriaId] = useState<string>("none");
  const [contaId, setContaId] = useState<string>("none");
  const [beneficiario, setBeneficiario] = useState<string>("");
  const [documento, setDocumento] = useState<string>("");
  const [observacao, setObservacao] = useState<string>("");
  const [lancarFinanceiro, setLancarFinanceiro] = useState(true);

  useEffect(() => {
    if (open && purchase) {
      setValor(restante ? restante.toFixed(2) : "");
      setDataPagamento(new Date().toISOString().slice(0, 10));
      setForma("pix");
      setCategoriaId("none");
      setContaId("none");
      setBeneficiario(purchase.supplier_name || "");
      setDocumento(purchase.invoice_number || "");
      setObservacao("");
      setLancarFinanceiro(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, purchase?.id]);

  const { data: categorias = [] } = useQuery({
    queryKey: ["financial-categories-despesa"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("financial_categories")
        .select("id, nome, tipo, ativo")
        .eq("ativo", true)
        .order("nome");
      if (error) throw error;
      return (data || []).filter((c: any) => !c.tipo || c.tipo === "despesa" || c.tipo === "ambos");
    },
    enabled: open,
  });

  const { data: contas = [] } = useQuery({
    queryKey: ["company-bank-accounts", purchase?.company_id],
    queryFn: async () => {
      if (!purchase?.company_id) return [];
      const { data, error } = await supabase
        .from("company_bank_accounts")
        .select("id, banco, agencia, conta, ativo")
        .eq("company_id", purchase.company_id)
        .eq("ativo", true);
      if (error) throw error;
      return data || [];
    },
    enabled: open && !!purchase?.company_id,
  });

  const valorNum = useMemo(() => Number(String(valor).replace(",", ".")) || 0, [valor]);
  const novoRestante = Math.max(0, restante - valorNum);

  const mutation = useMutation({
    mutationFn: async () => {
      if (!purchase) throw new Error("Compra inválida");
      if (valorNum <= 0) throw new Error("Informe um valor de pagamento válido");
      if (valorNum > restante + 0.001) throw new Error("Valor maior que o saldo em aberto da nota");
      if (!dataPagamento) throw new Error("Informe a data do pagamento");

      const conta = (contas as any[]).find((c) => c.id === contaId);
      const contaLabel = conta ? `${conta.banco} ${conta.agencia || ""}/${conta.conta || ""}`.trim() : "";
      const formaLabel = FORMAS.find((f) => f.value === forma)?.label || forma;

      const descricao = `Pagamento NF Compra ${purchase.invoice_number || "s/n"}${beneficiario ? ` — ${beneficiario}` : ""}`;

      const { error: fErr } = await supabase.from("company_financial_transactions").insert({
        company_id: purchase.company_id,
        tipo: "despesa",
        origem: "compra_nf",
        natureza_contabil: "operacional",
        categoria_id: categoriaId !== "none" ? categoriaId : null,
        bank_account_id: contaId !== "none" ? contaId : null,
        descricao,
        valor: valorNum,
        data_vencimento: dataPagamento,
        data_pagamento: dataPagamento,
        competencia: dataPagamento.slice(0, 7),
        status: "pago",
        numero_nota: purchase.invoice_number || null,
        observacao: [documento ? `Doc: ${documento}` : "", contaLabel ? `Conta: ${contaLabel}` : "", `Forma: ${formaLabel}`, observacao]
          .filter(Boolean)
          .join(" • "),
        reference_id: purchase.id,
        reference_type: "purchase",
        created_by: user?.id || null,
      } as any);
      if (fErr) throw fErr;

      // Atualiza / limpa o saldo em Contas a Pagar
      const { data: pendentes } = await supabase
        .from("company_financial_transactions")
        .select("id, valor, status")
        .eq("company_id", purchase.company_id)
        .eq("origem", "compra_nf")
        .eq("reference_id", purchase.id)
        .eq("reference_type", "purchase")
        .in("status", ["pendente", "atrasado"]);

      if (novoRestante <= 0.009) {
        if (pendentes && pendentes.length > 0) {
          await supabase
            .from("company_financial_transactions")
            .delete()
            .in("id", pendentes.map((p: any) => p.id));
        }
      } else if (lancarFinanceiro) {
        if (pendentes && pendentes.length > 0) {
          await supabase
            .from("company_financial_transactions")
            .update({ valor: novoRestante })
            .eq("id", pendentes[0].id);
          if (pendentes.length > 1) {
            await supabase
              .from("company_financial_transactions")
              .delete()
              .in("id", pendentes.slice(1).map((p: any) => p.id));
          }
        } else {
          await supabase.from("company_financial_transactions").insert({
            company_id: purchase.company_id,
            tipo: "despesa",
            origem: "compra_nf",
            natureza_contabil: "operacional",
            descricao: `NF Compra ${purchase.invoice_number || "s/n"}${beneficiario ? ` — ${beneficiario}` : ""} (saldo)`,
            valor: novoRestante,
            data_vencimento: dataPagamento,
            competencia: dataPagamento.slice(0, 7),
            status: "pendente",
            numero_nota: purchase.invoice_number || null,
            reference_id: purchase.id,
            reference_type: "purchase",
            created_by: user?.id || null,
          } as any);
        }
      }
    },
    onSuccess: () => {
      toast.success("Pagamento registrado no financeiro");
      queryClient.invalidateQueries({ queryKey: ["purchase-payments"] });
      queryClient.invalidateQueries({ queryKey: ["purchases"] });
      queryClient.invalidateQueries({ queryKey: ["all-transactions-cp"] });
      queryClient.invalidateQueries({ queryKey: ["financial-transactions"] });
      queryClient.invalidateQueries({ queryKey: ["client-financial-transactions"] });
      queryClient.invalidateQueries({ queryKey: ["fiscal-invoices"] });
      onOpenChange(false);
    },
    onError: (err: any) => toast.error(err.message),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <DollarSign className="h-4 w-4 text-emerald-500" />
            Registrar pagamento da compra
          </DialogTitle>
          <DialogDescription>
            NF {purchase?.invoice_number || "s/n"} • Total {formatPrice(total)} • Já pago {formatPrice(alreadyPaid)} • Em aberto{" "}
            <span className="font-semibold text-foreground">{formatPrice(restante)}</span>
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label>Valor pago *</Label>
            <Input type="number" step="0.01" min="0" value={valor} onChange={(e) => setValor(e.target.value)} placeholder="0,00" />
            <p className="text-[11px] text-muted-foreground">
              Restará {formatPrice(novoRestante)} {novoRestante <= 0 ? "(quitada)" : "(parcial)"}
            </p>
          </div>
          <div className="space-y-1.5">
            <Label>Data do pagamento *</Label>
            <Input type="date" value={dataPagamento} onChange={(e) => setDataPagamento(e.target.value)} />
          </div>

          <div className="space-y-1.5">
            <Label>Forma de pagamento</Label>
            <Select value={forma} onValueChange={setForma}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {FORMAS.map((f) => (
                  <SelectItem key={f.value} value={f.value}>{f.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Categoria financeira</Label>
            <Select value={categoriaId} onValueChange={setCategoriaId}>
              <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Sem categoria</SelectItem>
                {(categorias as any[]).map((c) => (
                  <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Fornecedor / beneficiário</Label>
            <Input value={beneficiario} onChange={(e) => setBeneficiario(e.target.value)} placeholder="Nome do fornecedor" />
          </div>

          <div className="space-y-1.5">
            <Label>Conta de pagamento</Label>
            <Select value={contaId} onValueChange={setContaId}>
              <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Não informar</SelectItem>
                {(contas as any[]).map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.banco} {c.agencia ? `• Ag ${c.agencia}` : ""} {c.conta ? `• CC ${c.conta}` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5 col-span-2">
            <Label>Documento / referência</Label>
            <Input value={documento} onChange={(e) => setDocumento(e.target.value)} placeholder="Nº NF, boleto, comprovante..." />
          </div>

          <div className="space-y-1.5 col-span-2">
            <Label>Observações</Label>
            <Textarea rows={2} value={observacao} onChange={(e) => setObservacao(e.target.value)} placeholder="Informações adicionais do pagamento" />
          </div>

          <div className="col-span-2 flex items-center gap-2 rounded-md border p-2.5">
            <Checkbox id="lanc-cp" checked={lancarFinanceiro} onCheckedChange={(v) => setLancarFinanceiro(!!v)} />
            <Label htmlFor="lanc-cp" className="text-xs font-normal cursor-pointer">
              Manter saldo restante em Contas a Pagar
            </Label>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={() => mutation.mutate()} disabled={mutation.isPending} className="bg-emerald-600 hover:bg-emerald-700 text-white">
            {mutation.isPending ? "Salvando..." : "Confirmar pagamento"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default PurchasePaymentDialog;
