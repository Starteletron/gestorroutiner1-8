import { useEffect, useMemo, useRef, useState } from "react";
import { Plus, Trash2, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ContractCustomersPicker, type ContractCustomerOption } from "@/components/cliente/ContractCustomersPicker";
import {
  ContractItemCombobox,
  type ContractItemKind,
  type ContractItemOption,
} from "@/components/cliente/ContractItemCombobox";
import { toast } from "sonner";

const db = supabase as any;

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

interface ContractItemDraft {
  key: string;
  item_type: ContractItemKind;
  product_id: string | null;
  service_catalog_id: string | null;
  item_name: string;
  unit: string | null;
  quantity: number;
  unit_price: number;
}

interface ContractFormState {
  contract_type: string;
  contract_number: string;
  title: string;
  counterparty_name: string;
  counterparty_document: string;
  responsible_name: string;
  start_date: string;
  end_date: string;
  auto_renew: boolean;
  status: string;
  payment_term_days: number;
  expected_payment_method: string;
  payment_condition: string;
  installments: number;
  notes: string;
  customer_ids: string[];
}

const emptyForm = (): ContractFormState => ({
  contract_type: "venda",
  contract_number: "",
  title: "",
  counterparty_name: "",
  counterparty_document: "",
  responsible_name: "",
  start_date: new Date().toLocaleDateString("en-CA"),
  end_date: "",
  auto_renew: false,
  status: "ativo",
  payment_term_days: 30,
  expected_payment_method: "",
  payment_condition: "",
  installments: 1,
  notes: "",
  customer_ids: [],
});

interface ContractFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contractId?: string | null;
  onSaved?: () => void;
}

export function ContractFormDialog({ open, onOpenChange, contractId, onSaved }: ContractFormDialogProps) {
  const { selectedCompany } = useClient();
  const companyId = selectedCompany?.id;
  const [form, setForm] = useState<ContractFormState>(emptyForm);
  const [items, setItems] = useState<ContractItemDraft[]>([]);
  const [customers, setCustomers] = useState<ContractCustomerOption[]>([]);
  const [catalog, setCatalog] = useState<ContractItemOption[]>([]);
  const [itemKind, setItemKind] = useState<ContractItemKind>("servico");
  const [itemChoice, setItemChoice] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const addButtonRef = useRef<HTMLButtonElement | null>(null);

  // Carrega clientes e catálogo da empresa ao abrir.
  useEffect(() => {
    if (!open || !companyId) return;
    let cancelled = false;
    (async () => {
      const [cust, svc, prod] = await Promise.all([
        db.from("pdv_customers").select("id, nome, cpf_cnpj").eq("company_id", companyId).order("nome"),
        db.from("service_catalog").select("id, name, unit, default_price").eq("company_id", companyId).eq("active", true),
        db.from("products").select("id, name, unit, price, service_catalog_id").eq("company_id", companyId).eq("active", true),
      ]);
      if (cancelled) return;
      setCustomers(
        ((cust.data || []) as any[]).map((c) => ({ id: c.id, name: c.nome || "Sem nome", document: c.cpf_cnpj })),
      );
      const svcItems: ContractItemOption[] = ((svc.data || []) as any[]).map((s) => ({
        id: s.id,
        name: s.name,
        kind: "servico",
        unit: s.unit,
        price: s.default_price,
      }));
      const prodItems: ContractItemOption[] = ((prod.data || []) as any[])
        .filter((p) => !p.service_catalog_id)
        .map((p) => ({ id: p.id, name: p.name, kind: "produto", unit: p.unit, price: p.price }));
      setCatalog([...svcItems, ...prodItems]);
    })();
    return () => {
      cancelled = true;
    };
  }, [open, companyId]);

  // Carrega contrato existente para edição.
  useEffect(() => {
    if (!open) return;
    setItemChoice("");
    if (!contractId) {
      setForm(emptyForm());
      setItems([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    (async () => {
      const [c, links, its] = await Promise.all([
        db.from("company_commercial_contracts").select("*").eq("id", contractId).maybeSingle(),
        db.from("company_commercial_contract_customers").select("customer_id").eq("contract_id", contractId),
        db.from("company_commercial_contract_items").select("*").eq("contract_id", contractId),
      ]);
      if (cancelled) return;
      const row = c.data || {};
      setForm({
        ...emptyForm(),
        contract_type: row.contract_type || "venda",
        contract_number: row.contract_number || "",
        title: row.title || "",
        counterparty_name: row.counterparty_name || "",
        counterparty_document: row.counterparty_document || "",
        responsible_name: row.responsible_name || "",
        start_date: row.start_date || "",
        end_date: row.end_date || "",
        auto_renew: !!row.auto_renew,
        status: row.status || "ativo",
        payment_term_days: row.payment_term_days ?? 30,
        expected_payment_method: row.expected_payment_method || "",
        payment_condition: row.payment_condition || "",
        installments: row.installments ?? 1,
        notes: row.notes || "",
        customer_ids: ((links.data || []) as any[]).map((l) => l.customer_id),
      });
      setItems(
        ((its.data || []) as any[]).map((i) => ({
          key: i.id,
          item_type: i.item_type === "produto" ? "produto" : "servico",
          product_id: i.product_id,
          service_catalog_id: i.service_catalog_id,
          item_name: i.item_name,
          unit: i.unit,
          quantity: Number(i.quantity) || 1,
          unit_price: Number(i.unit_price) || 0,
        })),
      );
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [open, contractId]);

  const subtotal = useMemo(
    () => items.reduce((sum, i) => sum + (Number(i.quantity) || 0) * (Number(i.unit_price) || 0), 0),
    [items],
  );

  const addItem = () => {
    const chosen = catalog.find((x) => x.kind === itemKind && x.id === itemChoice);
    if (!chosen) return;
    setItems((prev) => [
      ...prev,
      {
        key: `${chosen.id}-${Date.now()}`,
        item_type: itemKind,
        product_id: itemKind === "produto" ? chosen.id : null,
        service_catalog_id: itemKind === "servico" ? chosen.id : null,
        item_name: chosen.name,
        unit: chosen.unit || null,
        quantity: 1,
        unit_price: Number(chosen.price) || 0,
      },
    ]);
    setItemChoice("");
  };

  const updateItem = (key: string, patch: Partial<ContractItemDraft>) =>
    setItems((prev) => prev.map((i) => (i.key === key ? { ...i, ...patch } : i)));

  const handleSave = async () => {
    if (!companyId) return;
    if (!form.title.trim()) {
      toast.error("Informe o título do contrato.");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        company_id: companyId,
        contract_type: form.contract_type,
        contract_number: form.contract_number || null,
        title: form.title.trim(),
        counterparty_name: form.counterparty_name || null,
        counterparty_document: form.counterparty_document || null,
        responsible_name: form.responsible_name || null,
        start_date: form.start_date || null,
        end_date: form.end_date || null,
        auto_renew: form.auto_renew,
        status: form.status,
        payment_term_days: Number(form.payment_term_days) || 0,
        expected_payment_method: form.expected_payment_method || null,
        payment_condition: form.payment_condition || null,
        installments: Number(form.installments) || 1,
        notes: form.notes || null,
        subtotal,
        total: subtotal,
      };
      let id = contractId || null;
      if (id) {
        const { error } = await db.from("company_commercial_contracts").update(payload).eq("id", id);
        if (error) throw error;
      } else {
        const { data, error } = await db.from("company_commercial_contracts").insert(payload).select("id").single();
        if (error) throw error;
        id = data.id;
      }
      // Clientes relacionados
      await db.from("company_commercial_contract_customers").delete().eq("contract_id", id);
      if (form.customer_ids.length) {
        const { error } = await db.from("company_commercial_contract_customers").insert(
          form.customer_ids.map((cid) => ({ contract_id: id, company_id: companyId, customer_id: cid })),
        );
        if (error) throw error;
      }
      // Itens
      await db.from("company_commercial_contract_items").delete().eq("contract_id", id);
      if (items.length) {
        const { error } = await db.from("company_commercial_contract_items").insert(
          items.map((i) => ({
            contract_id: id,
            company_id: companyId,
            item_type: i.item_type,
            product_id: i.product_id,
            service_catalog_id: i.service_catalog_id,
            item_name: i.item_name,
            unit: i.unit,
            quantity: i.quantity,
            unit_price: i.unit_price,
            total: (Number(i.quantity) || 0) * (Number(i.unit_price) || 0),
          })),
        );
        if (error) throw error;
      }
      toast.success(contractId ? "Contrato atualizado." : "Contrato criado.");
      onSaved?.();
      onOpenChange(false);
    } catch (e: any) {
      toast.error(e?.message || "Não foi possível salvar o contrato.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{contractId ? "Editar contrato" : "Novo contrato"}</DialogTitle>
          <DialogDescription>Preencha os dados do contrato, clientes e itens contemplados.</DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
        ) : (
          <div className="space-y-4">
            <div className="grid gap-3 md:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Tipo</Label>
                <Select value={form.contract_type} onValueChange={(v) => setForm((f) => ({ ...f, contract_type: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="venda">Venda</SelectItem>
                    <SelectItem value="compra">Compra</SelectItem>
                    <SelectItem value="convenio">Convênio</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Número</Label>
                <Input value={form.contract_number} onChange={(e) => setForm((f) => ({ ...f, contract_number: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label>Situação</Label>
                <Select value={form.status} onValueChange={(v) => setForm((f) => ({ ...f, status: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ativo">Ativo</SelectItem>
                    <SelectItem value="suspenso">Suspenso</SelectItem>
                    <SelectItem value="encerrado">Encerrado</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5 md:col-span-3">
                <Label>Título</Label>
                <Input value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label>Início</Label>
                <Input type="date" value={form.start_date} onChange={(e) => setForm((f) => ({ ...f, start_date: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label>Fim</Label>
                <Input type="date" value={form.end_date} onChange={(e) => setForm((f) => ({ ...f, end_date: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label>Prazo (dias)</Label>
                <Input type="number" value={form.payment_term_days} onChange={(e) => setForm((f) => ({ ...f, payment_term_days: Number(e.target.value) }))} />
              </div>
            </div>

            {form.contract_type !== "compra" && (
              <div className="space-y-1.5">
                <Label>Clientes relacionados</Label>
                <ContractCustomersPicker
                  customers={customers}
                  selectedIds={form.customer_ids}
                  onChange={(ids) => setForm((f) => ({ ...f, customer_ids: ids }))}
                  resetKey={open}
                />
              </div>
            )}

            <div className="space-y-2">
              <Label>Produtos e serviços contemplados</Label>
              <div className="grid gap-2 sm:grid-cols-[140px_1fr_auto]">
                <Select
                  value={itemKind}
                  onValueChange={(v) => {
                    setItemKind(v === "produto" ? "produto" : "servico");
                    setItemChoice("");
                  }}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="servico">Serviço</SelectItem>
                    <SelectItem value="produto">Produto</SelectItem>
                  </SelectContent>
                </Select>
                <ContractItemCombobox
                  items={catalog}
                  value={itemChoice}
                  onChange={setItemChoice}
                  kind={itemKind}
                  addButtonRef={addButtonRef}
                />
                <Button ref={addButtonRef} type="button" variant="secondary" onClick={addItem} disabled={!itemChoice}>
                  <Plus className="mr-1 h-4 w-4" /> Adicionar
                </Button>
              </div>

              {items.length > 0 && (
                <div className="space-y-1.5 rounded-lg border p-2">
                  {items.map((i) => (
                    <div key={i.key} className="flex items-center gap-2 text-sm">
                      <span className="min-w-0 flex-1 truncate font-medium">{i.item_name}</span>
                      <Input
                        type="number"
                        className="h-8 w-20"
                        value={i.quantity}
                        onChange={(e) => updateItem(i.key, { quantity: Number(e.target.value) })}
                      />
                      <Input
                        type="number"
                        className="h-8 w-28"
                        value={i.unit_price}
                        onChange={(e) => updateItem(i.key, { unit_price: Number(e.target.value) })}
                      />
                      <span className="w-24 text-right text-xs font-semibold">{brl(i.quantity * i.unit_price)}</span>
                      <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={() => setItems((p) => p.filter((x) => x.key !== i.key))}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  ))}
                  <div className="flex justify-end border-t pt-2 text-sm font-semibold">Total: {brl(subtotal)}</div>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>Observações</Label>
              <Textarea value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} rows={2} />
            </div>
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button type="button" onClick={handleSave} disabled={saving || loading}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Salvar contrato
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default ContractFormDialog;
