import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { addDays, format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useAuth } from "@/contexts/AuthContext";
import { useClientTheme } from "@/contexts/ClientThemeContext";
import { createReceitaFromSale } from "@/lib/sales-to-financeiro";
import { getSignedUrl } from "@/lib/storage-urls";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Briefcase, Check, ChevronRight, CircleDollarSign, FileSignature, Loader2,
  Package, Pause, Play, Plus, Search, Users, X,
} from "lucide-react";

const db = supabase as any;
type ContractType = "compra" | "venda" | "convenio";
type ContractStatus = "rascunho" | "ativo" | "suspenso" | "encerrado" | "cancelado";
type CatalogItem = { id: string; name: string; price: number; unit: string; kind: "produto" | "servico" };
type ContractItem = {
  id?: string; item_type: "produto" | "servico"; product_id: string | null; service_catalog_id: string | null;
  item_name: string; unit: string; quantity: number; unit_price: number; discount: number; surcharge: number;
  total: number; executed_quantity: number; notes?: string | null;
};
type Contract = {
  id: string; company_id: string; contract_number: string; title: string; contract_type: ContractType;
  counterparty_type: "cliente" | "fornecedor"; customer_id: string | null; counterparty_name: string;
  counterparty_document: string | null; responsible_name: string | null; start_date: string; end_date: string | null;
  auto_renew: boolean; status: ContractStatus; payment_term_days: number; expected_payment_method: string | null;
  payment_condition: string | null; installments: number; subtotal: number; discount: number; surcharge: number;
  total: number; notes: string | null; document_path: string | null; document_name: string | null;
  created_at: string; items: ContractItem[]; executions: any[]; history: any[];
  customer_links: Array<{ id: string; customer_id: string; customer?: { id: string; nome: string; cpf_cnpj: string | null } | null }>;
};

type FormItem = ContractItem & { key: string };
type ContractForm = {
  contract_number: string; title: string; contract_type: ContractType; customer_ids: string[];
  counterparty_name: string; counterparty_document: string; responsible_name: string; start_date: string;
  end_date: string; auto_renew: boolean; status: ContractStatus; payment_term_days: number;
  expected_payment_method: string; payment_condition: string; installments: number; notes: string; items: FormItem[];
};

const contractSchema = z.object({
  contract_number: z.string().trim().min(1, "Informe o número.").max(60),
  title: z.string().trim().min(2, "Informe o título.").max(160),
  contract_type: z.enum(["compra", "venda", "convenio"]),
  counterparty_name: z.string().trim().min(2, "Informe o cliente ou fornecedor.").max(180),
  start_date: z.string().min(1, "Informe o início."),
  end_date: z.string().optional(),
  payment_term_days: z.coerce.number().int().min(0).max(3650),
  installments: z.coerce.number().int().min(1).max(120),
  notes: z.string().max(3000).optional(),
}).refine((v) => !v.end_date || v.end_date >= v.start_date, { message: "O fim deve ser posterior ao início.", path: ["end_date"] });

const money = (value: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value || 0);
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
const typeLabel: Record<ContractType, string> = { compra: "Compra", venda: "Venda", convenio: "Convênio" };
const statusLabel: Record<ContractStatus, string> = { rascunho: "Rascunho", ativo: "Ativo", suspenso: "Suspenso", encerrado: "Encerrado", cancelado: "Cancelado" };
const statusTone: Record<ContractStatus, string> = {
  rascunho: "bg-muted text-muted-foreground", ativo: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  suspenso: "bg-amber-500/15 text-amber-700 dark:text-amber-300", encerrado: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  cancelado: "bg-destructive/10 text-destructive",
};

const emptyForm = (): ContractForm => ({
  contract_number: `CTR-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`, title: "", contract_type: "venda",
  customer_ids: [], counterparty_name: "", counterparty_document: "", responsible_name: "", start_date: today(),
  end_date: "", auto_renew: false, status: "rascunho", payment_term_days: 30, expected_payment_method: "boleto",
  payment_condition: "", installments: 1, notes: "", items: [],
});

export default function ClienteContratos() {
  const { selectedCompany, loading: clientLoading } = useClient();
  const { user } = useAuth();
  const { isDark } = useClientTheme();
  const qc = useQueryClient();
  const companyId = selectedCompany?.id;
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("todos");
  const [statusFilter, setStatusFilter] = useState("todos");
  const [formOpen, setFormOpen] = useState(false);
  const [detail, setDetail] = useState<Contract | null>(null);
  const [editing, setEditing] = useState<Contract | null>(null);
  const [form, setForm] = useState<ContractForm>(emptyForm());
  const [documentFile, setDocumentFile] = useState<File | null>(null);
  const [itemKind, setItemKind] = useState<"produto" | "servico">("servico");
  const [itemChoice, setItemChoice] = useState("");
  const [executionOpen, setExecutionOpen] = useState(false);
  const [executionDate, setExecutionDate] = useState(today());
  const [executionDue, setExecutionDue] = useState(today());
  const [executionDescription, setExecutionDescription] = useState("");
  const [executionCustomerId, setExecutionCustomerId] = useState("");
  const [executionItems, setExecutionItems] = useState<Record<string, { quantity: number; unit_price: number; discount: number; surcharge: number }>>({});

  const { data: contracts = [], isLoading } = useQuery({
    queryKey: ["client-commercial-contracts", companyId],
    enabled: !!companyId,
    queryFn: async (): Promise<Contract[]> => {
      const { data, error } = await db.from("company_commercial_contracts")
        .select("*, items:company_commercial_contract_items(*), executions:company_contract_executions(*), history:company_contract_history(*), customer_links:company_commercial_contract_customers(id,customer_id,customer:pdv_customers(id,nome,cpf_cnpj))")
        .eq("company_id", companyId).order("created_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },
  });

  const { data: customers = [] } = useQuery({
    queryKey: ["contract-customers", companyId], enabled: !!companyId,
    queryFn: async () => {
      const { data, error } = await db.from("pdv_customers").select("id,nome,cpf_cnpj").eq("company_id", companyId).eq("ativo", true).order("nome");
      if (error) throw error; return data || [];
    },
  });
  const { data: catalog = [] } = useQuery({
    queryKey: ["contract-catalog", companyId], enabled: !!companyId,
    queryFn: async (): Promise<CatalogItem[]> => {
      const [products, services] = await Promise.all([
        db.from("products").select("id,name,price,unit").eq("company_id", companyId).eq("active", true).eq("is_service", false).order("name"),
        db.from("service_catalog").select("id,name,default_price,unit").eq("company_id", companyId).eq("active", true).order("name"),
      ]);
      if (products.error) throw products.error; if (services.error) throw services.error;
      return [
        ...(products.data || []).map((x: any) => ({ id: x.id, name: x.name, price: Number(x.price || 0), unit: x.unit || "UN", kind: "produto" as const })),
        ...(services.data || []).map((x: any) => ({ id: x.id, name: x.name, price: Number(x.default_price || 0), unit: x.unit || "UN", kind: "servico" as const })),
      ];
    },
  });

  const filtered = useMemo(() => contracts.filter((c) => {
    const term = search.trim().toLocaleLowerCase("pt-BR");
    const matchesText = !term || [c.contract_number, c.title, c.counterparty_name, c.counterparty_document].some((v) => v?.toLocaleLowerCase("pt-BR").includes(term));
    return matchesText && (typeFilter === "todos" || c.contract_type === typeFilter) && (statusFilter === "todos" || c.status === statusFilter);
  }), [contracts, search, typeFilter, statusFilter]);

  const formTotals = useMemo(() => form.items.reduce((acc, item) => ({
    subtotal: acc.subtotal + item.quantity * item.unit_price,
    discount: acc.discount + item.discount,
    surcharge: acc.surcharge + item.surcharge,
    total: acc.total + item.quantity * item.unit_price - item.discount + item.surcharge,
  }), { subtotal: 0, discount: 0, surcharge: 0, total: 0 }), [form.items]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!companyId || !user?.id) throw new Error("Selecione uma empresa e entre novamente.");
      const parsed = contractSchema.safeParse(form);
      if (!parsed.success) throw new Error(parsed.error.issues[0]?.message || "Revise os dados do contrato.");
      if (!form.items.length) throw new Error("Adicione ao menos um produto ou serviço.");
      if (form.items.some((i) => i.quantity <= 0 || i.unit_price < 0 || i.discount < 0 || i.surcharge < 0 || i.total < 0)) throw new Error("Revise quantidades, preços, descontos e acréscimos.");
       if (form.contract_type !== "compra" && !form.customer_ids.length) throw new Error("Selecione ao menos um cliente para contratos de venda ou convênio.");

       const firstCustomer = customers.find((customer: any) => customer.id === form.customer_ids[0]);

      const payload = {
        company_id: companyId, contract_number: form.contract_number.trim(), title: form.title.trim(), contract_type: form.contract_type,
         counterparty_type: form.contract_type === "compra" ? "fornecedor" : "cliente", customer_id: form.contract_type === "compra" ? null : form.customer_ids[0] || null,
         counterparty_name: form.contract_type === "compra" ? form.counterparty_name.trim() : (firstCustomer?.nome || form.counterparty_name.trim()), counterparty_document: form.contract_type === "compra" ? form.counterparty_document.trim() || null : firstCustomer?.cpf_cnpj || null,
        responsible_name: form.responsible_name.trim() || null, start_date: form.start_date, end_date: form.end_date || null,
        auto_renew: form.auto_renew, status: form.status, payment_term_days: Number(form.payment_term_days),
        expected_payment_method: form.expected_payment_method || null, payment_condition: form.payment_condition.trim() || null,
        installments: Number(form.installments), notes: form.notes.trim() || null, ...formTotals, created_by: user.id,
      };
      const result = editing
        ? await db.from("company_commercial_contracts").update(payload).eq("id", editing.id).eq("company_id", companyId).select("id,document_path").single()
        : await db.from("company_commercial_contracts").insert(payload).select("id,document_path").single();
      if (result.error) throw result.error;
      const contractId = result.data.id as string;
       if (editing) {
         const { error: linkDeleteError } = await db.from("company_commercial_contract_customers").delete().eq("contract_id", contractId).eq("company_id", companyId);
         if (linkDeleteError) throw linkDeleteError;
       }
       if (form.contract_type !== "compra") {
         const { error: linkError } = await db.from("company_commercial_contract_customers").insert(
           form.customer_ids.map((customerId) => ({ contract_id: contractId, company_id: companyId, customer_id: customerId, created_by: user.id })),
         );
         if (linkError) throw linkError;
       }
      if (editing) {
        const { error } = await db.from("company_commercial_contract_items").delete().eq("contract_id", contractId).eq("company_id", companyId);
        if (error) throw error;
      }
      const rows = form.items.map((item) => ({
        contract_id: contractId, company_id: companyId, item_type: item.item_type, product_id: item.product_id,
        service_catalog_id: item.service_catalog_id, item_name: item.item_name, unit: item.unit, quantity: item.quantity,
        unit_price: item.unit_price, discount: item.discount, surcharge: item.surcharge,
        total: Number((item.quantity * item.unit_price - item.discount + item.surcharge).toFixed(2)), notes: item.notes || null,
        executed_quantity: item.executed_quantity || 0,
      }));
      const { error: itemError } = await db.from("company_commercial_contract_items").insert(rows);
      if (itemError) throw itemError;
      let documentPath = editing?.document_path || null;
      if (documentFile) {
        if (!["application/pdf", "image/jpeg", "image/png", "image/webp"].includes(documentFile.type)) throw new Error("Envie um PDF ou uma imagem válida.");
        if (documentFile.size > 20 * 1024 * 1024) throw new Error("O documento deve ter no máximo 20 MB.");
        const ext = (documentFile.name.split(".").pop() || "pdf").replace(/[^a-z0-9]/gi, "").toLowerCase();
        documentPath = `${companyId}/${contractId}/${Date.now()}.${ext}`;
        const { error: uploadError } = await supabase.storage.from("contract-documents").upload(documentPath, documentFile, { contentType: documentFile.type, upsert: false });
        if (uploadError) throw uploadError;
        const { error: docError } = await db.from("company_commercial_contracts").update({ document_path: documentPath, document_name: documentFile.name, document_mime_type: documentFile.type }).eq("id", contractId);
        if (docError) throw docError;
      }
      await db.from("company_contract_history").insert({ contract_id: contractId, company_id: companyId, action: editing ? "contrato_atualizado" : "contrato_criado", description: editing ? "Contrato atualizado" : "Contrato criado", metadata: { document_path: documentPath }, created_by: user.id });
      return contractId;
    },
    onSuccess: () => { toast.success(editing ? "Contrato atualizado" : "Contrato criado"); closeForm(); qc.invalidateQueries({ queryKey: ["client-commercial-contracts", companyId] }); },
    onError: (error: any) => toast.error(error?.message || "Não foi possível salvar o contrato."),
  });

  const executionMutation = useMutation({
    mutationFn: async () => {
       if (!detail || !companyId) throw new Error("Contrato não selecionado.");
       if (!executionCustomerId) throw new Error("Selecione o cliente deste atendimento.");
      const selected = detail.items.filter((i) => Number(executionItems[i.id || ""]?.quantity || 0) > 0).map((i) => ({
        contract_item_id: i.id, quantity: Number(executionItems[i.id || ""].quantity), unit_price: Number(executionItems[i.id || ""].unit_price),
        discount: Number(executionItems[i.id || ""].discount || 0), surcharge: Number(executionItems[i.id || ""].surcharge || 0),
      }));
      if (!selected.length) throw new Error("Informe a quantidade executada em ao menos um item.");
      const operationKey = crypto.randomUUID();
      const { data, error } = await db.rpc("register_contract_execution", {
        p_contract_id: detail.id, p_operation_key: operationKey, p_performed_at: executionDate, p_due_date: executionDue,
        p_description: executionDescription.trim(), p_payment_method: detail.expected_payment_method || "boleto",
         p_installments: detail.installments || 1, p_items: selected, p_customer_id: executionCustomerId,
      });
      if (error) throw error;
      const result = Array.isArray(data) ? data[0] : data;
      if (!result?.sale_id) throw new Error("A venda não foi criada.");
      try {
        await createReceitaFromSale({ companyId, saleId: result.sale_id, valor: Number(result.total), descricao: `Contrato ${detail.contract_number} — ${detail.counterparty_name}`, data: executionDue, pago: false, natureza: detail.items.some((i) => i.item_type === "produto") ? "mercadoria" : "servico" });
      } catch {
        toast.warning("A venda foi registrada, mas o lançamento financeiro precisa ser sincronizado.");
      }
      return result;
    },
    onSuccess: (result) => { toast.success(`Atendimento registrado na venda #${result.sale_number}`); setExecutionOpen(false); setDetail(null); qc.invalidateQueries({ queryKey: ["client-commercial-contracts", companyId] }); qc.invalidateQueries({ queryKey: ["sale-receivables"] }); qc.invalidateQueries({ queryKey: ["company-financial-transactions"] }); },
    onError: (error: any) => toast.error(error?.message || "Não foi possível registrar o atendimento."),
  });

  const statusMutation = useMutation({
    mutationFn: async ({ contract, status }: { contract: Contract; status: ContractStatus }) => {
      const { error } = await db.from("company_commercial_contracts").update({ status }).eq("id", contract.id).eq("company_id", companyId);
      if (error) throw error;
      await db.from("company_contract_history").insert({ contract_id: contract.id, company_id: companyId, action: "status_alterado", description: `Situação alterada para ${statusLabel[status]}`, metadata: { status }, created_by: user?.id });
    },
    onSuccess: () => { toast.success("Situação atualizada"); setDetail(null); qc.invalidateQueries({ queryKey: ["client-commercial-contracts", companyId] }); },
    onError: (error: any) => toast.error(error?.message || "Não foi possível atualizar."),
  });

  function closeForm() { setFormOpen(false); setEditing(null); setForm(emptyForm()); setDocumentFile(null); setItemChoice(""); }
  function openEdit(contract: Contract) {
    setEditing(contract); setForm({
      contract_number: contract.contract_number, title: contract.title, contract_type: contract.contract_type,
       customer_ids: contract.customer_links?.map((link) => link.customer_id) || (contract.customer_id ? [contract.customer_id] : []), counterparty_name: contract.counterparty_name, counterparty_document: contract.counterparty_document || "",
      responsible_name: contract.responsible_name || "", start_date: contract.start_date, end_date: contract.end_date || "", auto_renew: contract.auto_renew,
      status: contract.status, payment_term_days: contract.payment_term_days, expected_payment_method: contract.expected_payment_method || "boleto",
      payment_condition: contract.payment_condition || "", installments: contract.installments, notes: contract.notes || "",
      items: contract.items.map((i) => ({ ...i, key: i.id || crypto.randomUUID() })),
    }); setDetail(null); setDocumentFile(null); setFormOpen(true);
  }
   function toggleCustomer(id: string) {
     setForm((current) => {
       const selected = current.customer_ids.includes(id)
         ? current.customer_ids.filter((customerId) => customerId !== id)
         : [...current.customer_ids, id];
       const first = customers.find((customer: any) => customer.id === selected[0]);
       return { ...current, customer_ids: selected, counterparty_name: first?.nome || "", counterparty_document: first?.cpf_cnpj || "" };
     });
  }
  function addItem() {
    const selected = catalog.find((x) => x.kind === itemKind && x.id === itemChoice); if (!selected) return;
    if (form.items.some((i) => (itemKind === "produto" ? i.product_id : i.service_catalog_id) === selected.id)) return toast.error("Este item já está no contrato.");
    setForm((f) => ({ ...f, items: [...f.items, { key: crypto.randomUUID(), item_type: itemKind, product_id: itemKind === "produto" ? selected.id : null, service_catalog_id: itemKind === "servico" ? selected.id : null, item_name: selected.name, unit: selected.unit, quantity: 1, unit_price: selected.price, discount: 0, surcharge: 0, total: selected.price, executed_quantity: 0 }] })); setItemChoice("");
  }
  function patchItem(key: string, patch: Partial<FormItem>) { setForm((f) => ({ ...f, items: f.items.map((i) => i.key === key ? { ...i, ...patch } : i) })); }
  function beginExecution(contract: Contract) {
    const values: typeof executionItems = {}; contract.items.forEach((i) => { if (i.id) values[i.id] = { quantity: 0, unit_price: Number(i.unit_price), discount: 0, surcharge: 0 }; });
     const performed = today(); setDetail(contract); setExecutionCustomerId(contract.customer_links?.[0]?.customer_id || contract.customer_id || ""); setExecutionDate(performed); setExecutionDue(format(addDays(parseISO(performed), contract.payment_term_days || 0), "yyyy-MM-dd")); setExecutionDescription(""); setExecutionItems(values); setExecutionOpen(true);
  }
  async function viewDocument(contract: Contract) {
    if (!contract.document_path) return; const url = await getSignedUrl("contract-documents", contract.document_path); if (!url) return toast.error("Não foi possível abrir o documento."); window.open(url, "_blank", "noopener,noreferrer");
  }

  if (clientLoading || isLoading) return <div className="flex min-h-[50vh] items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;
  if (!companyId) return <div className="p-6 text-muted-foreground">Selecione uma empresa para gerenciar os contratos.</div>;

  return (
    <div className={cn("mobile-native-page min-h-full space-y-5 p-3 text-foreground md:p-6", isDark && "dark")}>
      <header className="flex items-start justify-between gap-3">
        <div><div className="flex items-center gap-2"><FileSignature className="h-5 w-5 text-primary" /><h1 className="text-xl font-bold sm:text-2xl">Contratos</h1></div><p className="mt-1 text-sm text-muted-foreground">Compras, vendas e convênios com cobrança após a execução.</p></div>
        <Button onClick={() => { setForm(emptyForm()); setEditing(null); setFormOpen(true); }} size="sm"><Plus className="mr-1.5 h-4 w-4" />Novo</Button>
      </header>

      <div className="grid gap-2 sm:grid-cols-[1fr_180px_180px]">
        <div className="relative"><Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" /><Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar contrato ou cliente" className="pl-9" /></div>
        <Select value={typeFilter} onValueChange={setTypeFilter}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="todos">Todos os tipos</SelectItem><SelectItem value="venda">Venda</SelectItem><SelectItem value="convenio">Convênio</SelectItem><SelectItem value="compra">Compra</SelectItem></SelectContent></Select>
        <Select value={statusFilter} onValueChange={setStatusFilter}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="todos">Todas as situações</SelectItem>{Object.entries(statusLabel).map(([v,l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent></Select>
      </div>

      <div className="flex items-center justify-between text-sm text-muted-foreground"><span>{filtered.length} contrato{filtered.length === 1 ? "" : "s"}</span><span>{money(filtered.reduce((s,c) => s + Number(c.total || 0), 0))} contratados</span></div>
      <div className="grid gap-3 lg:grid-cols-2">
        {filtered.map((contract) => {
          const executed = (contract.executions || []).reduce((s: number, e: any) => s + Number(e.total || 0), 0);
          const upcoming = contract.executions?.filter((e:any) => e.due_date >= today()).sort((a:any,b:any) => a.due_date.localeCompare(b.due_date))[0];
          return <article key={contract.id} className="rounded-lg border bg-card p-4 shadow-sm transition-colors hover:border-primary/40">
            <button className="w-full text-left" onClick={() => setDetail(contract)}>
              <div className="flex items-start justify-between gap-3"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><span className="text-xs font-medium text-primary">{contract.contract_number}</span><Badge variant="secondary" className={statusTone[contract.status]}>{statusLabel[contract.status]}</Badge><Badge variant="outline">{typeLabel[contract.contract_type]}</Badge></div><h2 className="mt-2 truncate font-semibold">{contract.title}</h2><p className="truncate text-sm text-muted-foreground">{contract.counterparty_name}</p></div><ChevronRight className="mt-1 h-5 w-5 shrink-0 text-muted-foreground" /></div>
              <div className="mt-4 grid grid-cols-3 gap-3 border-t pt-3 text-sm"><div><p className="text-xs text-muted-foreground">Contratado</p><p className="font-semibold">{money(contract.total)}</p></div><div><p className="text-xs text-muted-foreground">Executado</p><p className="font-semibold">{money(executed)}</p></div><div><p className="text-xs text-muted-foreground">Próx. cobrança</p><p className="font-semibold">{upcoming ? format(parseISO(upcoming.due_date), "dd/MM/yy") : "—"}</p></div></div>
            </button>
          </article>;
        })}
        {!filtered.length && <div className="col-span-full py-16 text-center"><FileSignature className="mx-auto h-10 w-10 text-muted-foreground/50" /><p className="mt-3 font-medium">Nenhum contrato encontrado</p><p className="text-sm text-muted-foreground">Cadastre o primeiro contrato ou altere os filtros.</p></div>}
      </div>

      <Dialog open={formOpen} onOpenChange={(open) => !open && closeForm()}>
        <DialogContent className="max-h-[92vh] max-w-5xl overflow-y-auto p-0">
          <DialogHeader className="sticky top-0 z-10 border-b bg-background px-5 py-4"><DialogTitle>{editing ? "Editar contrato" : "Novo contrato"}</DialogTitle></DialogHeader>
          <div className="space-y-6 px-5 py-4">
            <section><h3 className="mb-3 text-sm font-semibold">Identificação</h3><div className="grid gap-3 md:grid-cols-3">
              <Field label="Número"><Input maxLength={60} value={form.contract_number} onChange={(e) => setForm({...form, contract_number:e.target.value})} /></Field>
               <Field label="Tipo"><Select value={form.contract_type} onValueChange={(v:ContractType) => setForm({...form, contract_type:v, customer_ids:v === "compra" ? [] : form.customer_ids, counterparty_name:v === "compra" ? "" : form.counterparty_name})}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="venda">Venda</SelectItem><SelectItem value="convenio">Convênio</SelectItem><SelectItem value="compra">Compra</SelectItem></SelectContent></Select></Field>
              <Field label="Situação"><Select value={form.status} onValueChange={(v:ContractStatus) => setForm({...form,status:v})}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{Object.entries(statusLabel).map(([v,l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent></Select></Field>
              <div className="md:col-span-2"><Field label="Título"><Input maxLength={160} value={form.title} onChange={(e) => setForm({...form,title:e.target.value})} /></Field></div>
              <Field label="Responsável"><Input maxLength={120} value={form.responsible_name} onChange={(e) => setForm({...form,responsible_name:e.target.value})} /></Field>
               {form.contract_type !== "compra" ? <div className="md:col-span-3"><Field label="Clientes relacionados"><div className="max-h-48 space-y-1 overflow-y-auto rounded-md border p-2">{customers.map((customer:any) => { const selected=form.customer_ids.includes(customer.id); return <Button key={customer.id} type="button" variant="ghost" className="h-auto w-full justify-start gap-2 px-2 py-2 text-left" onClick={() => toggleCustomer(customer.id)}><span className={cn("flex h-5 w-5 shrink-0 items-center justify-center rounded border", selected && "border-primary bg-primary text-primary-foreground")}>{selected && <Check className="h-3.5 w-3.5" />}</span><span className="min-w-0"><span className="block truncate text-sm font-medium">{customer.nome}</span>{customer.cpf_cnpj && <span className="block text-xs text-muted-foreground">{customer.cpf_cnpj}</span>}</span></Button>; })}{!customers.length && <p className="p-2 text-sm text-muted-foreground">Nenhum cliente cadastrado.</p>}</div><p className="text-xs text-muted-foreground">{form.customer_ids.length} cliente{form.customer_ids.length === 1 ? "" : "s"} selecionado{form.customer_ids.length === 1 ? "" : "s"}</p></Field></div> : <><div className="md:col-span-2"><Field label="Fornecedor"><Input maxLength={180} value={form.counterparty_name} onChange={(e) => setForm({...form,counterparty_name:e.target.value})} /></Field></div><Field label="CPF/CNPJ"><Input maxLength={24} value={form.counterparty_document} onChange={(e) => setForm({...form,counterparty_document:e.target.value})} /></Field></>}
            </div></section>
            <section><h3 className="mb-3 text-sm font-semibold">Vigência e cobrança</h3><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><Field label="Início"><Input type="date" value={form.start_date} onChange={(e) => setForm({...form,start_date:e.target.value})} /></Field><Field label="Término"><Input type="date" value={form.end_date} onChange={(e) => setForm({...form,end_date:e.target.value})} /></Field><Field label="Prazo após execução (dias)"><Input type="number" min="0" max="3650" value={form.payment_term_days} onChange={(e) => setForm({...form,payment_term_days:Number(e.target.value)})} /></Field><Field label="Parcelas"><Input type="number" min="1" max="120" value={form.installments} onChange={(e) => setForm({...form,installments:Number(e.target.value)})} /></Field><Field label="Forma prevista"><Select value={form.expected_payment_method} onValueChange={(v) => setForm({...form,expected_payment_method:v})}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="boleto">Boleto</SelectItem><SelectItem value="pix">Pix</SelectItem><SelectItem value="transferencia">Transferência</SelectItem><SelectItem value="fiado">A prazo</SelectItem><SelectItem value="outros">Outros</SelectItem></SelectContent></Select></Field><div className="sm:col-span-2 lg:col-span-3"><Field label="Condição de pagamento"><Input maxLength={300} value={form.payment_condition} onChange={(e) => setForm({...form,payment_condition:e.target.value})} placeholder="Ex.: 30 dias após cada atendimento" /></Field></div></div></section>
            <section><div className="mb-3 flex items-center justify-between"><h3 className="text-sm font-semibold">Produtos e serviços</h3><span className="text-sm font-semibold">{money(formTotals.total)}</span></div><div className="grid gap-2 sm:grid-cols-[140px_1fr_auto]"><Select value={itemKind} onValueChange={(v:"produto"|"servico") => {setItemKind(v);setItemChoice("");}}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="servico">Serviço</SelectItem><SelectItem value="produto">Produto</SelectItem></SelectContent></Select><Select value={itemChoice} onValueChange={setItemChoice}><SelectTrigger><SelectValue placeholder={`Selecione um ${itemKind}`} /></SelectTrigger><SelectContent>{catalog.filter((x) => x.kind === itemKind).map((x) => <SelectItem key={x.id} value={x.id}>{x.name} · {money(x.price)}</SelectItem>)}</SelectContent></Select><Button type="button" variant="secondary" onClick={addItem}><Plus className="mr-1 h-4 w-4" />Adicionar</Button></div>
              <div className="mt-3 space-y-2">{form.items.map((item) => <div key={item.key} className="rounded-lg border bg-muted/25 p-3"><div className="flex items-center justify-between gap-2"><div className="flex min-w-0 items-center gap-2">{item.item_type === "servico" ? <Briefcase className="h-4 w-4 text-primary" /> : <Package className="h-4 w-4 text-primary" />}<span className="truncate text-sm font-medium">{item.item_name}</span></div><Button type="button" size="icon" variant="ghost" onClick={() => setForm((f) => ({...f,items:f.items.filter((x) => x.key !== item.key)}))}><X className="h-4 w-4" /></Button></div><div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5"><MiniNumber label="Quantidade" value={item.quantity} onChange={(v) => patchItem(item.key,{quantity:v})} step="0.001" /><MiniNumber label="Valor unitário" value={item.unit_price} onChange={(v) => patchItem(item.key,{unit_price:v})} /><MiniNumber label="Desconto" value={item.discount} onChange={(v) => patchItem(item.key,{discount:v})} /><MiniNumber label="Acréscimo" value={item.surcharge} onChange={(v) => patchItem(item.key,{surcharge:v})} /><div><Label className="text-xs">Total</Label><div className="mt-2 text-sm font-semibold">{money(item.quantity*item.unit_price-item.discount+item.surcharge)}</div></div></div></div>)}</div>
            </section>
            <section className="grid gap-3 sm:grid-cols-2"><Field label="Documento assinado (PDF ou imagem, até 20 MB)"><Input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={(e) => setDocumentFile(e.target.files?.[0] || null)} /></Field><Field label="Observações"><Textarea maxLength={3000} rows={3} value={form.notes} onChange={(e) => setForm({...form,notes:e.target.value})} /></Field></section>
          </div>
          <DialogFooter className="sticky bottom-0 border-t bg-background px-5 py-4"><Button variant="outline" onClick={closeForm}>Cancelar</Button><Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}>{saveMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Salvar contrato</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!detail && !executionOpen} onOpenChange={(open) => !open && setDetail(null)}>
        <DialogContent className="max-h-[92vh] max-w-4xl overflow-y-auto"><DialogHeader><DialogTitle>{detail?.title}</DialogTitle></DialogHeader>{detail && <Tabs defaultValue="resumo"><TabsList className="w-full justify-start overflow-x-auto"><TabsTrigger value="resumo">Resumo</TabsTrigger><TabsTrigger value="clientes">Clientes</TabsTrigger><TabsTrigger value="itens">Itens</TabsTrigger><TabsTrigger value="execucoes">Atendimentos</TabsTrigger><TabsTrigger value="historico">Histórico</TabsTrigger></TabsList><TabsContent value="resumo" className="space-y-4"><div className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4"><Info label="Número" value={detail.contract_number}/><Info label="Tipo" value={typeLabel[detail.contract_type]}/><Info label="Situação" value={statusLabel[detail.status]}/><Info label="Total" value={money(detail.total)}/><Info label="Clientes" value={detail.contract_type === "compra" ? detail.counterparty_name : String(detail.customer_links?.length || 0)}/><Info label="Início" value={format(parseISO(detail.start_date),"dd/MM/yyyy")}/><Info label="Término" value={detail.end_date ? format(parseISO(detail.end_date),"dd/MM/yyyy") : "Indeterminado"}/><Info label="Pagamento" value={`${detail.payment_term_days} dia(s) após execução`}/></div>{detail.notes && <p className="rounded-md bg-muted/40 p-3 text-sm">{detail.notes}</p>}<div className="flex flex-wrap gap-2">{detail.document_path && <Button variant="outline" onClick={() => viewDocument(detail)}><FileSignature className="mr-2 h-4 w-4" />Ver contrato</Button>}<Button variant="outline" onClick={() => openEdit(detail)}>Editar</Button>{detail.status === "ativo" ? <Button variant="outline" onClick={() => statusMutation.mutate({contract:detail,status:"suspenso"})}><Pause className="mr-2 h-4 w-4" />Suspender</Button> : detail.status === "suspenso" && <Button variant="outline" onClick={() => statusMutation.mutate({contract:detail,status:"ativo"})}><Play className="mr-2 h-4 w-4" />Reativar</Button>}<Button variant="outline" onClick={() => statusMutation.mutate({contract:detail,status:"encerrado"})}>Encerrar</Button></div></TabsContent><TabsContent value="clientes" className="space-y-2">{detail.customer_links?.map((link) => <div key={link.id} className="flex items-center gap-3 rounded-lg border p-3"><Users className="h-4 w-4 text-primary"/><div><p className="text-sm font-medium">{link.customer?.nome || "Cliente"}</p>{link.customer?.cpf_cnpj && <p className="text-xs text-muted-foreground">{link.customer.cpf_cnpj}</p>}</div></div>)}{!detail.customer_links?.length && <p className="py-8 text-center text-sm text-muted-foreground">Nenhum cliente relacionado.</p>}</TabsContent><TabsContent value="itens" className="space-y-2">{detail.items.map((i) => <div key={i.id} className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm"><div><p className="font-medium">{i.item_name}</p><p className="text-muted-foreground">{i.executed_quantity} de {i.quantity} {i.unit} executados</p></div><span className="font-semibold">{money(i.total)}</span></div>)}</TabsContent><TabsContent value="execucoes" className="space-y-2">{detail.executions?.map((e:any) => { const linked=detail.customer_links?.find((link)=>link.customer_id===e.customer_id); return <div key={e.id} className="flex items-center justify-between rounded-lg border p-3 text-sm"><div><p className="font-medium">{e.description || "Atendimento/venda"}</p><p className="text-muted-foreground">{linked?.customer?.nome ? `${linked.customer.nome} · ` : ""}Realizado em {format(parseISO(e.performed_at),"dd/MM/yyyy")} · vence {format(parseISO(e.due_date),"dd/MM/yyyy")}</p></div><span className="font-semibold">{money(e.total)}</span></div>; })}{!detail.executions?.length && <p className="py-8 text-center text-sm text-muted-foreground">Nenhum atendimento registrado.</p>}</TabsContent><TabsContent value="historico" className="space-y-3">{detail.history?.sort((a:any,b:any) => b.created_at.localeCompare(a.created_at)).map((h:any) => <div key={h.id} className="border-l-2 border-primary/30 pl-3 text-sm"><p className="font-medium">{h.description}</p><p className="text-xs text-muted-foreground">{format(parseISO(h.created_at),"dd/MM/yyyy 'às' HH:mm",{locale:ptBR})}</p></div>)}</TabsContent></Tabs>}<DialogFooter>{detail?.status === "ativo" && detail.contract_type !== "compra" && <Button onClick={() => beginExecution(detail)}><CircleDollarSign className="mr-2 h-4 w-4" />Registrar atendimento/venda</Button>}</DialogFooter></DialogContent>
      </Dialog>

      <Dialog open={executionOpen} onOpenChange={(open) => { setExecutionOpen(open); if (!open) setDetail(null); }}><DialogContent className="max-h-[92vh] max-w-3xl overflow-y-auto"><DialogHeader><DialogTitle>Registrar atendimento/venda</DialogTitle></DialogHeader>{detail && <div className="space-y-4"><div className="grid gap-3 sm:grid-cols-2"><Field label="Cliente"><Select value={executionCustomerId} onValueChange={setExecutionCustomerId}><SelectTrigger><SelectValue placeholder="Selecione o cliente" /></SelectTrigger><SelectContent>{detail.customer_links?.map((link)=><SelectItem key={link.customer_id} value={link.customer_id}>{link.customer?.nome || "Cliente"}</SelectItem>)}</SelectContent></Select></Field><Field label="Data da execução"><Input type="date" value={executionDate} onChange={(e) => { const d=e.target.value; setExecutionDate(d); setExecutionDue(format(addDays(parseISO(d),detail.payment_term_days||0),"yyyy-MM-dd")); }} /></Field><Field label="Vencimento"><Input type="date" min={executionDate} value={executionDue} onChange={(e) => setExecutionDue(e.target.value)} /></Field><Field label="Parcelas"><Input value={detail.installments} disabled /></Field></div><Field label="Descrição"><Input maxLength={300} value={executionDescription} onChange={(e) => setExecutionDescription(e.target.value)} placeholder="Ex.: atendimento de setembro" /></Field><div className="space-y-2">{detail.items.map((item) => { const remaining=Number(item.quantity)-Number(item.executed_quantity); const val=executionItems[item.id || ""] || {quantity:0,unit_price:Number(item.unit_price),discount:0,surcharge:0}; return <div key={item.id} className="rounded-lg border p-3"><div className="flex justify-between gap-2 text-sm"><span className="font-medium">{item.item_name}</span><span className="text-muted-foreground">Saldo: {remaining} {item.unit}</span></div><div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4"><MiniNumber label="Quantidade" value={val.quantity} max={remaining} onChange={(v) => setExecutionItems({...executionItems,[item.id || ""]:{...val,quantity:v}})} step="0.001"/><MiniNumber label="Valor unitário" value={val.unit_price} onChange={(v) => setExecutionItems({...executionItems,[item.id || ""]:{...val,unit_price:v}})}/><MiniNumber label="Desconto" value={val.discount} onChange={(v) => setExecutionItems({...executionItems,[item.id || ""]:{...val,discount:v}})}/><MiniNumber label="Acréscimo" value={val.surcharge} onChange={(v) => setExecutionItems({...executionItems,[item.id || ""]:{...val,surcharge:v}})}/></div></div>})}</div></div>}<DialogFooter><Button variant="outline" onClick={() => {setExecutionOpen(false);setDetail(null);}}>Cancelar</Button><Button onClick={() => executionMutation.mutate()} disabled={executionMutation.isPending}>{executionMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Gerar conta a receber</Button></DialogFooter></DialogContent></Dialog>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) { return <div className="space-y-1.5"><Label>{label}</Label>{children}</div>; }
function MiniNumber({ label, value, onChange, max, step="0.01" }: { label:string; value:number; onChange:(v:number)=>void; max?:number; step?:string }) { return <Field label={label}><Input type="number" min="0" max={max} step={step} value={value} onChange={(e)=>onChange(Number(e.target.value))}/></Field>; }
function Info({ label, value }: { label:string; value:string }) { return <div><p className="text-xs text-muted-foreground">{label}</p><p className="font-medium">{value}</p></div>; }
