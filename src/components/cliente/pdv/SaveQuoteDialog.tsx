import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useAuth } from "@/contexts/AuthContext";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Loader2, FileText } from "lucide-react";
import { defaultValidityDate, formatMoney, type QuoteItemDraft } from "@/lib/quotes";

interface CustomerInfo {
  id?: string | null;
  name?: string | null;
  phone?: string | null;
  email?: string | null;
  document?: string | null;
  address?: string | null;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: QuoteItemDraft[];
  customer?: CustomerInfo | null;
  discount?: number;
  paymentMethod?: string | null;
  quoteId?: string | null;
  /** Dados da cotação carregada no PDV (modo edição) — usados para pré-preencher. */
  initialQuote?: Record<string, any> | null;
  /** Quando true, salvar atualiza a cotação existente em vez de criar uma nova. */
  editMode?: boolean;
  onSaved?: (quoteId: string) => void;
}


const PAYMENT_LABELS: Record<string, string> = {
  dinheiro: "Dinheiro",
  pix: "PIX",
  debito: "Cartão de Débito",
  credito: "Cartão de Crédito",
  boleto: "Boleto",
  transferencia: "Transferência",
  prazo: "A prazo",
};

const emptyForm = {
  customer_name: "",
  customer_document: "",
  customer_phone: "",
  customer_email: "",
  customer_address: "",
  customer_contact: "",
  payment_method: "",
  payment_terms: "",
  delivery_time: "",
  delivery_place: "",
  delivery_method: "",
  incoterm: "",
  warranty: "",
  validity_date: defaultValidityDate(15),
  freight: 0,
  other_expenses: 0,
  notes: "",
  extra_info: "",
};

const SaveQuoteDialog = ({
  open,
  onOpenChange,
  items,
  customer,
  discount = 0,
  paymentMethod,
  quoteId,
  initialQuote,
  editMode = false,
  onSaved,
}: Props) => {
  const { selectedCompany } = useClient();
  const { profile } = useAuth();
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ ...emptyForm });

  /** Configurações padrão de cotação da empresa (validade, garantia, observações). */
  const { data: quoteSettings } = useQuery({
    queryKey: ["quote-pdf-settings", selectedCompany?.id],
    enabled: !!selectedCompany?.id && open,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data } = await (supabase as any)
        .from("quote_pdf_settings")
        .select("commercial_terms, warranty_text, default_validity_days, default_notes")
        .eq("company_id", selectedCompany!.id)
        .maybeSingle();
      return data;
    },
  });

  /** Cadastro completo do cliente selecionado no PDV. */
  const { data: customerRecord } = useQuery({
    queryKey: ["quote-customer", customer?.id],
    enabled: !!customer?.id && open,
    staleTime: 60 * 1000,
    queryFn: async () => {
      const { data } = await (supabase as any)
        .from("pdv_customers")
        .select(
          "id, nome, razao, cpf_cnpj, telefone, email, responsavel, endereco_rua, endereco_numero, endereco_bairro, endereco_cidade, endereco_uf, endereco_cep",
        )
        .eq("id", customer!.id)
        .maybeSingle();
      return data;
    },
  });

  /** Monta o endereço a partir dos campos do cadastro do cliente. */
  const buildAddress = (c: any) => {
    if (!c) return customer?.address || "";
    return [
      [c.endereco_rua, c.endereco_numero].filter(Boolean).join(", "),
      c.endereco_bairro,
      [c.endereco_cidade, c.endereco_uf].filter(Boolean).join(" - "),
      c.endereco_cep,
    ]
      .filter(Boolean)
      .join(" · ");
  };

  /** Pré-preenche o formulário sempre que o diálogo é aberto (ou o cliente muda). */
  useEffect(() => {
    if (!open) return;
    const c: any = customerRecord;
    const q: any = initialQuote || {};

    setForm({
      ...emptyForm,
      customer_name: q.customer_name || c?.nome || c?.razao || customer?.name || "",
      customer_document: q.customer_document || c?.cpf_cnpj || customer?.document || "",
      customer_phone: q.customer_phone || c?.telefone || customer?.phone || "",
      customer_email: q.customer_email || c?.email || customer?.email || "",
      customer_contact: q.customer_contact || c?.responsavel || "",
      customer_address: q.customer_address || buildAddress(c),
      payment_method:
        q.payment_method || (paymentMethod ? PAYMENT_LABELS[paymentMethod] || paymentMethod : ""),
      payment_terms: q.payment_terms || (quoteSettings as any)?.commercial_terms || "",
      delivery_time: q.delivery_time || "",
      delivery_place: q.delivery_place || "",
      delivery_method: q.delivery_method || "",
      incoterm: q.incoterm || "",
      warranty: q.warranty || (quoteSettings as any)?.warranty_text || "",
      notes: q.notes || (quoteSettings as any)?.default_notes || "",
      extra_info: q.extra_info || "",
      freight: Number(q.freight || 0),
      other_expenses: Number(q.other_expenses || 0),
      validity_date:
        q.validity_date || defaultValidityDate((quoteSettings as any)?.default_validity_days || 15),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, customerRecord, quoteSettings, customer?.id, paymentMethod, initialQuote]);


  const subtotal = items.reduce((s, i) => s + i.total, 0);
  const total = subtotal - Number(discount || 0) + Number(form.freight || 0) + Number(form.other_expenses || 0);

  const handleSave = async () => {
    if (!selectedCompany?.id) return;
    if (items.length === 0) {
      toast({ title: "Adicione produtos antes de salvar a cotação", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      // Sempre que houver uma cotação carregada, atualizamos a mesma cotação —
      // salvar nunca deve gerar uma cópia/segunda cotação.
      const isEdit = !!quoteId;
      let quoteNumber = (initialQuote as any)?.quote_number || null;
      if (!isEdit) {
        const { data: num, error: numErr } = await (supabase as any).rpc("next_quote_number", {
          _company_id: selectedCompany.id,
        });
        if (numErr) throw numErr;
        quoteNumber = num;
      }

      const payload: any = {
        company_id: selectedCompany.id,
        customer_id: customer?.id || null,
        customer_name: form.customer_name || null,
        customer_document: form.customer_document || null,
        customer_email: form.customer_email || null,
        customer_phone: form.customer_phone || null,
        customer_address: form.customer_address || null,
        customer_contact: form.customer_contact || null,
        salesperson_id: profile?.id || null,
        salesperson_name: profile?.full_name || null,
        subtotal,
        discount: Number(discount || 0),
        freight: Number(form.freight || 0),
        other_expenses: Number(form.other_expenses || 0),
        total,
        payment_method: form.payment_method || null,
        payment_terms: form.payment_terms || null,
        delivery_time: form.delivery_time || null,
        delivery_place: form.delivery_place || null,
        delivery_method: form.delivery_method || null,
        incoterm: form.incoterm || null,
        warranty: form.warranty || null,
        validity_date: form.validity_date || null,
        notes: form.notes || null,
        extra_info: form.extra_info || null,
      };

      let quote: any;
      if (isEdit) {
        const { data, error } = await (supabase as any)
          .from("quotes")
          .update(payload)
          .eq("id", quoteId)
          .select()
          .single();
        if (error) throw error;
        quote = data;
        await (supabase as any).from("quote_items").delete().eq("quote_id", quoteId);
      } else {
        const { data, error } = await (supabase as any)
          .from("quotes")
          .insert({ ...payload, quote_number: quoteNumber, status: "rascunho", created_by: profile?.id || null })
          .select()
          .single();
        if (error) throw error;
        quote = data;
      }

      // Fallback: resolve a unidade de origem (matriz/filial) direto do cadastro
      // do produto quando o item não trouxe a origem do PDV.
      const missingIds = Array.from(
        new Set(items.filter((i) => i.product_id && !i.origin?.company_name).map((i) => i.product_id as string)),
      );
      const resolvedOrigin = new Map<string, { company_id: string; company_name: string; branch_name: string | null; warehouse_id: string | null }>();
      if (missingIds.length) {
        const { data: prods } = await (supabase as any)
          .from("products")
          .select("id, company_id, warehouse_id")
          .in("id", missingIds);
        const compIds = Array.from(new Set((prods || []).map((p: any) => p.company_id).filter(Boolean)));
        const { data: comps } = compIds.length
          ? await (supabase as any).from("companies").select("id, razao_social, nome_fantasia, matriz_id").in("id", compIds)
          : { data: [] };
        const compMap = new Map((comps || []).map((c: any) => [c.id, c]));
        (prods || []).forEach((p: any) => {
          const c: any = compMap.get(p.company_id);
          if (!c) return;
          const name = c.nome_fantasia || c.razao_social;
          resolvedOrigin.set(p.id, {
            company_id: p.company_id,
            company_name: name,
            branch_name: c.matriz_id ? name : null,
            warehouse_id: p.warehouse_id || null,
          });
        });
      }

      const itemRows = items.map((it, index) => {
        const isService = !!it.is_service || !!it.service_catalog_id;
        const fb = !isService && it.product_id ? resolvedOrigin.get(it.product_id) : null;
        return {

        quote_id: quote.id,
        product_id: isService ? null : it.product_id,
        service_catalog_id: isService ? it.service_catalog_id || null : null,
        product_name: it.product_name || (isService ? "Serviço" : "Item"),
        product_code: it.product_code,
        sku: it.sku,
        ncm: isService ? null : it.ncm,
        unit: it.unit,
        description: it.description || (isService ? "Serviço" : null),
        quantity: it.quantity,
        unit_price: it.unit_price,
        original_price: it.original_price,
        cost: it.cost,
        discount: it.discount,
        total: it.total,
        notes: it.notes,
        serial_numbers: it.serial_numbers?.length ? it.serial_numbers : null,
        source_company_id: it.origin?.company_id || fb?.company_id || null,
        source_company_name: it.origin?.company_name || fb?.company_name || null,
        source_branch_name: it.origin?.branch_name || fb?.branch_name || null,
        source_warehouse_id: it.origin?.warehouse_id || fb?.warehouse_id || null,
        source_warehouse_name: it.origin?.warehouse_name || null,
        source_location: it.origin?.location || null,
        source_available_qty: it.origin?.available_qty ?? null,
        position: index,
        };
      });

      const { error: itemsErr } = await (supabase as any).from("quote_items").insert(itemRows);
      if (itemsErr) throw itemsErr;

      await (supabase as any).from("quote_history").insert({
        quote_id: quote.id,
        action: isEdit ? "edicao" : "criada",
        new_value: `${quote.quote_number} · ${formatMoney(total)}`,
        user_id: profile?.id || null,
        user_name: profile?.full_name || null,
      });

      toast({
        title: isEdit ? "Cotação atualizada" : "Cotação salva",
        description: `${quote.quote_number} — ${formatMoney(total)}`,
      });
      onSaved?.(quote.id);

      onOpenChange(false);
    } catch (e: any) {
      toast({ title: "Erro ao salvar cotação", description: e.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const inputCls =
    "h-9 bg-white/5 border-white/10 text-white placeholder:text-white/30 focus-visible:ring-[#e85d3a]/40";

  const field = (key: keyof typeof form, label: string, type = "text") => (
    <div className="space-y-1.5">
      <Label className="text-[11px] uppercase tracking-wide text-white/50">{label}</Label>
      <Input
        type={type}
        className={inputCls}
        value={String(form[key] ?? "")}
        onChange={(e) =>
          setForm({ ...form, [key]: type === "number" ? parseFloat(e.target.value) || 0 : e.target.value })
        }
      />
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="font-pdv-body max-w-3xl max-h-[85vh] overflow-y-auto border-white/10 bg-[#0b0b0b] text-white">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-white">
            <FileText className="h-4 w-4 text-[#e85d3a]" /> {editMode && quoteId ? `Editar cotação ${(initialQuote as any)?.quote_number || ""}` : "Salvar cotação"}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-5">
          <section className="grid gap-3 sm:grid-cols-3">
            {field("customer_name", "Cliente")}
            {field("customer_document", "CPF / CNPJ")}
            {field("customer_phone", "Telefone")}
            {field("customer_email", "E-mail")}
            {field("customer_contact", "Contato")}
            {field("validity_date", "Validade da proposta", "date")}
          </section>

          <section className="grid gap-3 sm:grid-cols-3">
            {field("payment_method", "Forma de pagamento")}
            {field("payment_terms", "Condição de pagamento")}
            {field("delivery_time", "Prazo de entrega")}
            {field("delivery_place", "Local de entrega")}
            <div className="space-y-1.5">
              <Label className="text-[11px] uppercase tracking-wide text-white/50">Forma de entrega</Label>
              <Select
                value={form.delivery_method || undefined}
                onValueChange={(value) => setForm({ ...form, delivery_method: value })}
              >
                <SelectTrigger className={inputCls}>
                  <SelectValue placeholder="Selecione" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Por conta do vendedor (CIF)">Por conta do vendedor (CIF)</SelectItem>
                  <SelectItem value="Por conta do comprador (FOB)">Por conta do comprador (FOB)</SelectItem>
                  <SelectItem value="Retirada pelo comprador">Retirada pelo comprador</SelectItem>
                  <SelectItem value="A combinar">A combinar</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {field("incoterm", "INCOTERM / Local (ex.: EXW São Luís/MA)")}
            {field("freight", "Frete (R$)", "number")}
            {field("other_expenses", "Outras despesas (R$)", "number")}
          </section>

          <section className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-[11px] uppercase tracking-wide text-white/50">Endereço</Label>
              <Textarea
                rows={2}
                className={inputCls + " h-auto"}
                value={form.customer_address}
                onChange={(e) => setForm({ ...form, customer_address: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-[11px] uppercase tracking-wide text-white/50">Garantia</Label>
              <Textarea
                rows={2}
                className={inputCls + " h-auto"}
                value={form.warranty}
                onChange={(e) => setForm({ ...form, warranty: e.target.value })}
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label className="text-[11px] uppercase tracking-wide text-white/50">Observações</Label>
              <Textarea
                rows={2}
                className={inputCls + " h-auto"}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </div>
          </section>

          <div className="rounded-lg border border-white/10 bg-white/5 p-3 text-sm">
            <div className="flex justify-between">
              <span className="text-white/50">Itens</span>
              <span>{items.length}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-white/50">Subtotal</span>
              <span>{formatMoney(subtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-white/50">Desconto</span>
              <span>- {formatMoney(discount)}</span>
            </div>
            <div className="mt-1 flex justify-between border-t border-white/10 pt-1 text-base font-bold">
              <span>Total</span>
              <span className="text-emerald-400">{formatMoney(total)}</span>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              className="border-white/15 bg-transparent text-white hover:bg-white/10 hover:text-white"
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button onClick={handleSave} disabled={saving} className="bg-[#e85d3a] text-white hover:bg-[#d24f2e]">
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {editMode && quoteId ? "Atualizar cotação" : "Salvar cotação"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default SaveQuoteDialog;
