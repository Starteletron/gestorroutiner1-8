import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { activePaymentMethods, normalizePaymentMethod, paymentMethodLabel, toDbPaymentMethod } from "@/lib/payment-methods";
import { createReceitaFromSale, registerSalePayment } from "@/lib/sales-to-financeiro";
import { normalizeLavaJatoItems, fetchItemPriceLookups } from "@/lib/lavajato-item-values";
import { decorateLavaJatoItems, distributeWasherCommissionToItems, orderDisplayValue } from "@/lib/lavajato-item-display";

export type LavaJatoStatus =
  | "aguardando"
  | "em_lavagem"
  | "pausada"
  | "aguardando_retirada"
  | "finalizada"
  | "cancelada";

export const LAVAJATO_STATUS: { key: LavaJatoStatus; label: string; color: string }[] = [
  { key: "aguardando", label: "Aguardando", color: "bg-amber-500" },
  { key: "em_lavagem", label: "Em lavagem", color: "bg-blue-500" },
  { key: "pausada", label: "Pausada", color: "bg-orange-500" },
  { key: "aguardando_retirada", label: "Aguardando retirada", color: "bg-violet-500" },
  { key: "finalizada", label: "Finalizada", color: "bg-emerald-600" },
];

export const normalizePlaca = (p: string) => (p || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
export const formatPlaca = (p: string) => {
  const n = normalizePlaca(p);
  if (n.length === 7) return `${n.slice(0, 3)}-${n.slice(3)}`;
  return n;
};

const db = supabase as any;

/* ------------------------------- Cadastros ------------------------------- */

export const useLavaJatoVehicles = (companyId?: string) =>
  useQuery({
    queryKey: ["lavajato-vehicles", companyId],
    enabled: !!companyId,
    queryFn: async () => {
      const { data, error } = await db
        .from("lavajato_vehicles")
        .select("*, customer:pdv_customers(id, nome, cpf_cnpj, telefone, email, endereco_rua, endereco_numero, endereco_complemento, endereco_bairro, endereco_cidade, endereco_uf, endereco_cep, observacoes)")
        .eq("company_id", companyId)
        .order("created_at", { ascending: false });
      if (error) {
        // Fallback sem embed caso a FK não esteja exposta
        const plain = await db
          .from("lavajato_vehicles")
          .select("*")
          .eq("company_id", companyId)
          .order("created_at", { ascending: false });
        if (plain.error) throw plain.error;
        const rows = (plain.data || []) as any[];
        const ids = [...new Set(rows.map((r) => r.customer_id).filter(Boolean))];
        let customers: any[] = [];
        if (ids.length) {
          const { data: cs } = await db.from("pdv_customers").select("id, nome, cpf_cnpj, telefone, email, endereco_rua, endereco_numero, endereco_complemento, endereco_bairro, endereco_cidade, endereco_uf, endereco_cep, observacoes").in("id", ids);
          customers = cs || [];
        }
        return rows.map((r) => ({ ...r, customer: customers.find((c) => c.id === r.customer_id) || null }));
      }
      return data as any[];
    },
  });

export const useLavaJatoDrivers = (companyId?: string) =>
  useQuery({
    queryKey: ["lavajato-drivers", companyId],
    enabled: !!companyId,
    queryFn: async () => {
      const { data, error } = await db
        .from("lavajato_drivers")
        .select("*")
        .eq("company_id", companyId)
        .order("nome");
      if (error) throw error;
      return data as any[];
    },
  });

// Itens importados do Catálogo de Serviços sempre usam o preço/nome atual do catálogo,
// evitando divergência entre o aplicativo e o catálogo comercial.
const syncWithCatalog = async (rows: any[]) => {
  const ids = Array.from(new Set(rows.map((r) => r.service_catalog_id).filter(Boolean)));
  if (!ids.length) return rows;
  const { data } = await db.from("service_catalog").select("id, name, default_price").in("id", ids);
  const byId = Object.fromEntries((data || []).map((c: any) => [c.id, c]));
  return rows.map((r) => {
    const c = r.service_catalog_id ? byId[r.service_catalog_id] : null;
    return c ? { ...r, nome: c.name || r.nome, preco: Number(c.default_price ?? r.preco ?? 0) } : r;
  });
};

const syncServiceCatalogToLavaJato = async (companyId: string) => {
  const [{ data: catalog, error: catalogError }, { data: current, error: currentError }] = await Promise.all([
    db
      .from("service_catalog")
      .select("id, name, default_price, default_description, estimated_minutes")
      .eq("company_id", companyId)
      .order("name"),
    db
      .from("lavajato_services")
      .select("id, service_catalog_id, nome, descricao, preco, tempo_estimado_min, ativo")
      .eq("company_id", companyId),
  ]);
  if (catalogError) throw catalogError;
  if (currentError) throw currentError;

  const byCatalogId = new Map<string, any>((current || []).filter((s: any) => s.service_catalog_id).map((s: any) => [s.service_catalog_id, s] as [string, any]));
  for (const item of catalog || []) {
    const payload = {
      nome: item.name,
      descricao: item.default_description ?? null,
      preco: Number(item.default_price ?? 0),
      tempo_estimado_min: item.estimated_minutes ?? null,
      ativo: true,
    };
    const existing = byCatalogId.get(item.id);
    if (existing) {
      const changed =
        existing.nome !== payload.nome ||
        existing.descricao !== payload.descricao ||
        Number(existing.preco ?? 0) !== payload.preco ||
        (existing.tempo_estimado_min ?? null) !== payload.tempo_estimado_min ||
        existing.ativo !== true;
      if (changed) {
        const { error } = await db.from("lavajato_services").update(payload).eq("id", existing.id);
        if (error) throw error;
      }
    } else {
      const { error } = await db.from("lavajato_services").insert({
        ...payload,
        company_id: companyId,
        service_catalog_id: item.id,
      });
      if (error) throw error;
    }
  }
};

export const useLavaJatoServices = (companyId?: string) => {
  const qc = useQueryClient();
  // Várias telas usam esta lista ao mesmo tempo: cada uma precisa do seu próprio canal,
  // porque reaproveitar um canal já inscrito derruba a tela inteira.
  const instanceId = useRef(Math.random().toString(36).slice(2)).current;

  useEffect(() => {
    if (!companyId) return;
    const channel = supabase.channel(`lavajato-services-catalog-${companyId}-${instanceId}`);
    channel
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "service_catalog", filter: `company_id=eq.${companyId}` },
        () => qc.invalidateQueries({ queryKey: ["lavajato-services", companyId] }),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "lavajato_services", filter: `company_id=eq.${companyId}` },
        () => qc.invalidateQueries({ queryKey: ["lavajato-services", companyId] }),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [companyId, qc]);

  return useQuery({
    queryKey: ["lavajato-services", companyId],
    enabled: !!companyId,
    queryFn: async () => {
      if (!companyId) return [];
      // Nome/preço vêm do catálogo na leitura (syncWithCatalog); não recriamos
      // nem reativamos serviços aqui para respeitar desativações/exclusões.
      const { data, error } = await db
        .from("lavajato_services")
        .select("*")
        .eq("company_id", companyId)
        .order("nome");
      if (error) throw error;
      return syncWithCatalog(data as any[]);
    },
  });
};

export const useLavaJatoAddons = (companyId?: string) =>
  useQuery({
    queryKey: ["lavajato-addons", companyId],
    enabled: !!companyId,
    queryFn: async () => {
      const { data, error } = await db
        .from("lavajato_addons")
        .select("*")
        .eq("company_id", companyId)
        .order("nome");
      if (error) throw error;
      return syncWithCatalog(data as any[]);
    },
  });


export const useLavaJatoCrud = (table: string, companyId?: string, queryKey?: string) => {
  const qc = useQueryClient();
  const invalidate = () => qc.invalidateQueries({ queryKey: [queryKey || table, companyId] });

  const save = useMutation({
    mutationFn: async (values: any) => {
      if (!companyId) throw new Error("Empresa não selecionada");
      const { id, ...rest } = values;
      if (id) {
        const { error } = await db.from(table).update(rest).eq("id", id);
        if (error) throw error;
        return id;
      }
      const { data, error } = await db
        .from(table)
        .insert({ ...rest, company_id: companyId })
        .select("id")
        .single();
      if (error) throw error;
      return data.id as string;
    },
    onSuccess: () => {
      invalidate();
      toast.success("Registro salvo!");
    },
    onError: (e: any) => toast.error(e?.message || "Erro ao salvar"),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await db.from(table).delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      toast.success("Registro excluído");
    },
    onError: (e: any) => toast.error(e?.message || "Erro ao excluir"),
  });

  return { save, remove };
};

/* --------------------------------- Ordens -------------------------------- */

export interface LavaJatoOrder {
  id: string;
  company_id: string;
  numero: number;
  vehicle_id: string | null;
  customer_id: string | null;
  cliente_nome: string | null;
  placa: string | null;
  driver_id: string | null;
  status: LavaJatoStatus;
  entrada_at: string;
  inicio_at: string | null;
  fim_at: string | null;
  saida_at: string | null;
  pausa_at: string | null;
  tempo_pausa_seg: number;
  quilometragem: number | null;
  combustivel: string | null;
  observacoes: string | null;
  desconto_tipo: string;
  desconto_valor: number;
  subtotal: number;
  total: number;
  revenue_generating: boolean;
  forma_pagamento: string | null;
  forma_pagamento_codigo?: string | null;
  comprovante_url?: string | null;
  comprovante_path?: string | null;
  comprovante_status?: "pendente" | "anexado" | "nao_aplicavel" | null;
  fiado_vencimento?: string | null;
  /** Vínculo real da operação com um contrato. Só existe quando a lavagem foi aberta por contrato. */
  contract_id?: string | null;
  /** Número do contrato vinculado (preenchido em useLavaJatoOrders). */
  contract_number?: string | null;
  /** Título/contraparte do contrato vinculado. */
  contract_title?: string | null;
  /** Rótulo pronto "número · título" do contrato em uso. */
  contract_name?: string | null;
  /** Nome do contratante (company_commercial_contracts.counterparty_name). */
  contract_counterparty_name?: string | null;
  /** Documento (CNPJ/CPF) do contratante. */
  contract_counterparty_document?: string | null;
  /** Situação do contrato (ativo/encerrado/...). */
  contract_status?: string | null;
  contract_start_date?: string | null;
  contract_end_date?: string | null;
  valor_pago?: number | null;
  pagamento_status?: "pendente" | "parcial" | "pago" | null;
  pago: boolean;
  sale_id: string | null;
  forma_pagamento_prevista?: string | null;
  forma_pagamento_prevista_label?: string | null;
  washer_employee_id?: string | null;
  washer_name?: string | null;
  washer_commission_percent?: number | null;
  washer_commission_amount?: number | null;
  commission_by_type?: boolean;
  checklist?: { itens?: Array<{ id: string; descricao: string; checked: boolean }> } | null;
  fotos_antes?: string[] | null;
  fotos_depois?: string[] | null;
  payment_splits?: Array<{ method: string; label: string; amount: number; revenue_generating: boolean }> | null;
  lavajato_order_items?: any[];
}

export const useLavaJatoOrders = (
  companyId?: string,
  opts?: { statuses?: LavaJatoStatus[]; from?: string; to?: string },
) => {
  const qc = useQueryClient();
  const queryKey = ["lavajato-orders", companyId, opts?.statuses?.join(",") || "all", opts?.from, opts?.to];

  const instanceId = useRef(Math.random().toString(36).slice(2)).current;

  useEffect(() => {
    if (!companyId) return;
    const channel = supabase.channel(`lavajato-orders-${companyId}-${instanceId}`);
    const changed = () => qc.invalidateQueries({ queryKey: ["lavajato-orders", companyId] });
    for (const table of ["lavajato_orders", "lavajato_order_items"]) {
      for (const event of ["INSERT", "UPDATE"] as const) {
        channel.on("postgres_changes", { event, schema: "public", table, filter: `company_id=eq.${companyId}` }, changed);
      }
    }
    channel.subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [companyId, qc, instanceId]);


  return useQuery({
    queryKey,
    enabled: !!companyId,
    queryFn: async () => {
      // Page through the complete result: the API's default 1000-row limit must not hide older commissions/history.
      const rows: LavaJatoOrder[] = [];
      const pageSize = 500;
      for (let offset = 0; ; offset += pageSize) {
        let q = db.from("lavajato_orders").select("*, lavajato_order_items(*)")
          .eq("company_id", companyId).order("entrada_at", { ascending: false }).order("id", { ascending: false });
        if (opts?.statuses?.length) q = q.in("status", opts.statuses);
        if (opts?.from) q = q.gte("entrada_at", opts.from);
        if (opts?.to) q = q.lte("entrada_at", opts.to);
        const { data, error } = await q.range(offset, offset + pageSize - 1);
        if (error) throw error;
        rows.push(...(data || []));
        if (!data || data.length < pageSize) break;
      }
      // Identifica, em cada lavagem, se é de contrato e qual contrato está em uso.
      // Usa SOMENTE o vínculo real da operação (lavajato_orders.contract_id): lavagem avulsa
      // não recebe contrato, mesmo que o cliente tenha contrato cadastrado.
      // Contratos encerrados continuam resolvidos, preservando a identificação das lavagens
      // realizadas durante a vigência.
      const contractIds = Array.from(new Set(rows.map((r) => r.contract_id).filter(Boolean))) as string[];
      if (contractIds.length > 0) {
        const { data: contracts } = await db
          .from("company_commercial_contracts")
          .select("id, contract_number, title, counterparty_name, counterparty_document, status, start_date, end_date")
          .eq("company_id", companyId)
          .in("id", contractIds);
        const byId = new Map<string, any>((contracts || []).map((c: any) => [c.id, c]));
        for (const row of rows) {
          if (!row.contract_id) continue;
          const c = byId.get(row.contract_id);
          if (!c) continue;
          row.contract_number = c.contract_number ?? null;
          row.contract_title = c.title ?? null;
          row.contract_name = [c.contract_number, c.title].filter(Boolean).join(" · ") || null;
          row.contract_counterparty_name = c.counterparty_name ?? null;
          row.contract_counterparty_document = c.counterparty_document ?? null;
          row.contract_status = c.status ?? null;
          row.contract_start_date = c.start_date ?? null;
          row.contract_end_date = c.end_date ?? null;
        }
      }
      // Valor real do serviço em cada item (total gravado, preço unitário × quantidade e, por
      // fim, o preço cadastrado do serviço/adicional). Também expõe `valor_servico`/`valor_total`/
      // `valor` para que qualquer tela de detalhamento nunca mostre R$ 0,00 tendo preço.
      const allItems = rows.flatMap((r: any) => (Array.isArray(r.lavajato_order_items) ? r.lavajato_order_items : []));
      const { servicePrices, addonPrices } = await fetchItemPriceLookups(db, allItems);
      for (const row of rows as any[]) {
        const normalized = normalizeLavaJatoItems(row.lavajato_order_items || [], servicePrices, addonPrices);
        // Garante em cada item o preço do serviço (nunca a comissão) e a comissão rateada do lavador.
        const withCommission = distributeWasherCommissionToItems(row, normalized);
        row.lavajato_order_items = decorateLavaJatoItems(withCommission);
        const valorServico = orderDisplayValue(row, row.lavajato_order_items);
        row.valor_servico = valorServico;
        row.valor_total = valorServico;
      }
      return rows;
    },
  });
};

const NOTIFY_STATUSES = ["aguardando", "em_lavagem", "pausada", "aguardando_retirada"];
/** Fire-and-forget WhatsApp notification; never blocks or fails the status change. */
export const notifyLavaJatoStatus = (orderId: string, status: string, enabled = true) => {
  if (!enabled) return;
  if (!NOTIFY_STATUSES.includes(status)) return;
  supabase.functions.invoke("lavajato-notify", { body: { order_id: orderId, status } }).catch(() => {});
};

export const logOrderEvent = async (
  companyId: string,
  orderId: string,
  tipo: string,
  descricao?: string,
  valorAnterior?: string | null,
  valorNovo?: string | null,
) => {
  const { data: userData } = await supabase.auth.getUser();
  await db.from("lavajato_order_events").insert({
    company_id: companyId,
    order_id: orderId,
    tipo,
    descricao: descricao || null,
    valor_anterior: valorAnterior || null,
    valor_novo: valorNovo || null,
    user_id: userData?.user?.id || null,
  });
};

export const useLavaJatoOrderEvents = (orderId?: string) =>
  useQuery({
    queryKey: ["lavajato-order-events", orderId],
    enabled: !!orderId,
    queryFn: async () => {
      const { data, error } = await db
        .from("lavajato_order_events")
        .select("*")
        .eq("order_id", orderId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as any[];
    },
  });

export const useOrderActions = (companyId?: string) => {
  const qc = useQueryClient();
  const invalidate = () => qc.invalidateQueries({ queryKey: ["lavajato-orders", companyId] });

  const update = async (order: LavaJatoOrder, patch: Record<string, any>, evento?: string, desc?: string) => {
    const { error } = await db.from("lavajato_orders").update(patch).eq("id", order.id);
    if (error) throw error;
    if (evento && companyId) await logOrderEvent(companyId, order.id, evento, desc);
    if (patch.status && patch.status !== order.status) notifyLavaJatoStatus(order.id, patch.status);
    invalidate();
  };

  const iniciar = useMutation({
    mutationFn: async ({ order, employeeId, addonExecutors = {}, notifyWhatsapp = true }: { order: LavaJatoOrder; employeeId: string; addonExecutors?: Record<string, string>; notifyWhatsapp?: boolean }) => {
      if (!employeeId) throw new Error("Selecione o lavador antes de iniciar.");
      const { data: startedAt, error } = await supabase.rpc("start_lavajato_washing", {
        p_order_id: order.id, p_employee_id: employeeId, p_addon_executors: addonExecutors,
      });
      if (error) throw error;
      notifyLavaJatoStatus(order.id, "em_lavagem", notifyWhatsapp);
      invalidate();
      const hora = new Date(startedAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
      return hora;
    },
    onError: (e: any) => toast.error(e?.message || "Erro"),
    onSuccess: (hora) => toast.success(`Lavagem iniciada às ${hora}`),
  });

  const pausar = useMutation({
    mutationFn: (order: LavaJatoOrder) =>
      update(order, { status: "pausada", pausa_at: new Date().toISOString() }, "pausa", "Lavagem pausada"),
    onError: (e: any) => toast.error(e?.message || "Erro"),
    onSuccess: () => toast.success("Lavagem pausada"),
  });

  const retomar = useMutation({
    mutationFn: (order: LavaJatoOrder) => {
      const extra = order.pausa_at
        ? Math.max(0, Math.round((Date.now() - new Date(order.pausa_at).getTime()) / 1000))
        : 0;
      return update(
        order,
        { status: "em_lavagem", pausa_at: null, tempo_pausa_seg: (order.tempo_pausa_seg || 0) + extra },
        "retomada",
        "Lavagem retomada",
      );
    },
    onError: (e: any) => toast.error(e?.message || "Erro"),
    onSuccess: () => toast.success("Lavagem retomada"),
  });

  const finalizar = useMutation({
    mutationFn: (order: LavaJatoOrder) => {
      const fim = new Date().toISOString();
      const extraPausa = order.pausa_at
        ? Math.max(0, Math.round((Date.now() - new Date(order.pausa_at).getTime()) / 1000))
        : 0;
      const tempoPausa = (order.tempo_pausa_seg || 0) + extraPausa;
      const duracao = formatDuration(
        elapsedSeconds({ ...order, fim_at: fim, pausa_at: null, tempo_pausa_seg: tempoPausa }),
      );
      const hora = new Date(fim).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
      return update(
        order,
        { status: "aguardando_retirada", fim_at: fim, pausa_at: null, tempo_pausa_seg: tempoPausa },
        "fim",
        `Lavagem finalizada às ${hora} · duração ${duracao}`,
      ).then(() => duracao);
    },
    onError: (e: any) => toast.error(e?.message || "Erro"),
    onSuccess: (duracao) => toast.success(`Lavagem finalizada — duração ${duracao}`),
  });

  const trocarMotorista = useMutation({
    mutationFn: async ({ order, driverId, driverNome, anterior }: any) => {
      await update(order, { driver_id: driverId }, "troca_motorista", `Motorista alterado de ${anterior || "—"} para ${driverNome}`);
    },
    onError: (e: any) => toast.error(e?.message || "Erro"),
    onSuccess: () => toast.success("Motorista atualizado"),
  });

  const cancelar = useMutation({
    mutationFn: ({ order, motivo }: { order: LavaJatoOrder; motivo: string }) =>
      update(order, { status: "cancelada", cancelado_motivo: motivo }, "cancelamento", motivo),
    onError: (e: any) => toast.error(e?.message || "Erro"),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["sales"] });
      qc.invalidateQueries({ queryKey: ["financeiro-pdv-sales"] });
      qc.invalidateQueries({ queryKey: ["company-financial-transactions"] });
      qc.invalidateQueries({ queryKey: ["financial-transactions"] });
      qc.invalidateQueries({ queryKey: ["sale-receivables"] });
      toast.success("Ordem cancelada e cobrança removida");
    },
  });

  /** Registra a saída do veículo — exige lavagem finalizada e pagamento */
  const registrarSaida = useMutation({
    mutationFn: async (order: LavaJatoOrder) => {
      if (!["aguardando_retirada", "finalizada"].includes(order.status)) {
        throw new Error("O veículo ainda está na fila ou em lavagem.");
      }
      await update(order, { status: "finalizada", saida_at: new Date().toISOString() }, "saida", "Veículo entregue ao cliente");
    },
    onError: (e: any) => toast.error(e?.message || "Erro"),
    onSuccess: () => toast.success("Saída registrada"),
  });

  /** Gera a venda no financeiro central (sales / sale_items) */
  const registrarPagamento = useMutation({
    mutationFn: async ({
      order,
      formaPagamento,
      formaLabel,
      comprovante,
      fiadoVencimento,
      contractId,
      entradaValor,
      entradaForma,
      entradaFormaLabel,
      splits,
    }: {
      order: LavaJatoOrder;
      formaPagamento: string;
      formaLabel?: string;
      comprovante?: File | null;
      fiadoVencimento?: string | null;
      contractId?: string | null;
      /** Fiado: parte recebida no ato */
      entradaValor?: number | null;
      entradaForma?: string | null;
      entradaFormaLabel?: string | null;
      splits?: Array<{ method: string; amount: number }> | null;
    }) => {
      const metodo = toDbPaymentMethod(formaPagamento);
      if (metodo === "fiado" && order.forma_pagamento_prevista && order.forma_pagamento_prevista !== "fiado") {
        throw new Error("Esta lavagem não foi aberta como A Prazo. Registre o pagamento recebido.");
      }
      const metodoLabel = formaLabel?.trim() || paymentMethodLabel(metodo);
      if (!companyId) throw new Error("Empresa não selecionada");
      if (order.sale_id) throw new Error("Esta ordem já possui venda lançada.");
      if (order.status !== "aguardando_retirada" || !order.fim_at) {
        throw new Error("Finalize o serviço antes de gerar a conta a receber.");
      }
      if (metodo === "fiado" && contractId && !fiadoVencimento) {
        throw new Error("O contrato selecionado precisa de uma data prevista de recebimento.");
      }
      if (metodo === "fiado" && contractId) {
        if (!order.customer_id) throw new Error("Selecione um cliente para usar o contrato.");
        const { data: link, error: contractError } = await db
          .from("company_commercial_contract_customers")
          .select("contract:company_commercial_contracts!inner(id,status,contract_type,start_date,end_date)")
          .eq("contract_id", contractId)
          .eq("company_id", companyId)
          .eq("customer_id", order.customer_id)
          .maybeSingle();
        const contract = link?.contract;
        const currentDate = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
        if (contractError || !contract || contract.status !== "ativo" || contract.contract_type === "compra" || contract.start_date > currentDate || (contract.end_date && contract.end_date < currentDate)) {
          throw new Error("Este contrato não está disponível para o cliente selecionado.");
        }
      }

      // Resolve the company's current payment classification at checkout; never infer it
      // from the normalized database code (custom methods all become "outros").
      const { data: paymentSettings, error: settingsError } = await db
        .from("lavajato_settings")
        .select("formas_pagamento")
        .eq("company_id", companyId)
        .maybeSingle();
      if (settingsError) throw settingsError;
      const configuredMethods = activePaymentMethods(paymentSettings?.formas_pagamento);
      const chosenMethod = configuredMethods.find((option) => option.value === formaPagamento);
      if (!chosenMethod) throw new Error("Esta forma de pagamento não está mais disponível. Escolha outra.");
      const geraReceita = chosenMethod.gera_receita !== false;
      const chosenEntryMethod = configuredMethods.find((option) => option.value === (entradaForma || "dinheiro"));
      if (metodo === "fiado" && Number(entradaValor) > 0 && !chosenEntryMethod) {
        throw new Error("A forma da entrada não está mais disponível. Escolha outra.");
      }
      const entradaGeraReceita = chosenEntryMethod?.gera_receita !== false;
      const splitSnapshot = splits?.map((split) => {
        const option = configuredMethods.find((item) => item.value === split.method);
        if (!option || toDbPaymentMethod(option.value) === "fiado") {
          throw new Error("Uma das formas divididas não está mais disponível.");
        }
        const amount = Number(split.amount);
        if (!Number.isFinite(amount) || amount <= 0) throw new Error("Informe valores válidos para todas as formas.");
        return { method: option.value, label: option.label, amount: Number(amount.toFixed(2)), revenue_generating: option.gera_receita !== false };
      }) || null;
      if (splitSnapshot) {
        if (splitSnapshot.length < 2 || splitSnapshot.length > 10) throw new Error("Informe entre duas e dez formas de pagamento.");
        const splitTotal = splitSnapshot.reduce((sum, item) => sum + item.amount, 0);
        if (Math.abs(splitTotal - Number(order.total)) > 0.009) throw new Error("A soma das formas deve ser igual ao total do serviço.");
      }
      const splitLabel = splitSnapshot?.map((item) => `${item.label} ${item.amount.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}`).join(" + ") || null;
      const splitGeneratesRevenue = splitSnapshot ? splitSnapshot.some((item) => item.revenue_generating) : geraReceita;

      // Upload do comprovante (opcional) — sem comprovante a venda fica com comprovante pendente
      let comprovanteUrl: string | null = null;
      let comprovantePath: string | null = null;
      if (comprovante) {
        const ext = (comprovante.name.split(".").pop() || "jpg").toLowerCase();
        const path = `${companyId}/lavajato/${order.id}-${Date.now()}.${ext}`;
        const { error: upErr } = await supabase.storage
          .from("order-receipts")
          .upload(path, comprovante, { upsert: true, contentType: comprovante.type || "image/jpeg" });
        if (upErr) throw upErr;
        comprovantePath = path;
        comprovanteUrl = supabase.storage.from("order-receipts").getPublicUrl(path).data.publicUrl;
      }

      const { data: sale, error: saleErr } = await db
        .from("sales")
        .insert({
          company_id: companyId,
          customer_id: order.customer_id,
          customer_name: order.cliente_nome,
          contract_id: metodo === "fiado" ? contractId || null : null,
           payment_method: splitSnapshot ? "outros" : metodo,
           payment_splits: splitSnapshot,
            revenue_generating: splitGeneratesRevenue,
          subtotal: order.subtotal,
          discount: Number(order.total) < Number(order.subtotal) ? Number(order.subtotal) - Number(order.total) : 0,
          total: order.total,
          status: "concluida",
          due_date: metodo === "fiado" ? fiadoVencimento : null,
           payment_status: metodo === "fiado" ? "pendente" : "pago",
           amount_paid: metodo === "fiado" ? 0 : Number(order.total) || 0,
          tipo_venda: "lava-jato",
          is_service_sale: true,
          notes: `Lava-Jato — Ordem LAV-${String(order.numero).padStart(6, "0")} — Placa ${formatPlaca(order.placa || "")}`,
        })
        .select("id")
        .single();
      if (saleErr) throw saleErr;

      // Vincula os itens ao catálogo central de serviços (dados fiscais da NFS-e)
      const serviceIds = [
        ...new Set((order.lavajato_order_items || []).map((it: any) => it.service_id).filter(Boolean)),
      ];
      let catalogByService: Record<string, string | null> = {};
      if (serviceIds.length) {
        const { data: servs } = await db
          .from("lavajato_services")
          .select("id, service_catalog_id")
          .in("id", serviceIds);
        catalogByService = Object.fromEntries((servs || []).map((s: any) => [s.id, s.service_catalog_id || null]));
      }

      const items = (order.lavajato_order_items || []).map((it: any) => ({
        sale_id: sale.id,
        product_id: it.product_id || null,
        service_catalog_id: it.service_id ? catalogByService[it.service_id] || null : null,
        product_name: it.nome,
        quantity: Number(it.quantidade) || 1,
        unit_price: Number(it.preco_unitario) || 0,
        total: Number(it.total) || 0,
      }));
      if (items.length) {
        const { error: itErr } = await db.from("sale_items").insert(items);
        if (itErr) throw itErr;
      }

      const isFiadoPay = metodo === "fiado";
      const total = Number(order.total) || 0;
      const entrada = isFiadoPay ? Math.min(Math.max(Number(entradaValor) || 0, 0), total) : total;
      const quitado = !isFiadoPay || entrada >= total - 0.009;

       const comprovanteStatus = comprovanteUrl ? "anexado" : splitGeneratesRevenue ? "pendente" : "nao_aplicavel";
      await update(
        order,
        {
          pago: quitado,
          valor_pago: entrada,
          pagamento_status: quitado ? "pago" : entrada > 0 ? "parcial" : "pendente",
           forma_pagamento: splitLabel || metodoLabel,
           forma_pagamento_codigo: splitSnapshot ? "dividido" : formaPagamento,
           payment_splits: splitSnapshot,
            revenue_generating: splitGeneratesRevenue,
          sale_id: sale.id,
          comprovante_url: comprovanteUrl,
          comprovante_path: comprovantePath,
          comprovante_status: comprovanteStatus,
          fiado_vencimento: metodo === "fiado" ? fiadoVencimento : null,
          contract_id: metodo === "fiado" ? contractId || null : null,
        },
        "pagamento",
         `Pagamento em ${splitLabel || metodoLabel}${isFiadoPay && fiadoVencimento ? ` — a receber em ${new Date(`${fiadoVencimento}T12:00:00`).toLocaleDateString("pt-BR")}` : ""}${isFiadoPay && entrada > 0 ? ` — entrada de ${entrada.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}` : ""} — comprovante ${comprovanteStatus}`,
      );

       if (splitSnapshot) {
         const hoje = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
         for (const split of splitSnapshot) {
           const { data: payment, error: paymentError } = await db.from("sale_receivable_payments").insert({
             company_id: companyId,
             sale_id: sale.id,
             valor: split.amount,
             data_pagamento: hoje,
             forma_pagamento: toDbPaymentMethod(split.method),
             comprovante_url: comprovanteUrl,
             comprovante_path: comprovantePath,
             observacao: `Pagamento dividido · ${split.label}`,
           }).select("id").single();
           if (paymentError) throw paymentError;
           await registerSalePayment({
             companyId,
             saleId: sale.id,
             paymentId: payment.id,
             valor: split.amount,
             data: hoje,
             descricao: `Lava-Jato LAV-${String(order.numero).padStart(6, "0")} · ${split.label}`,
             formaLabel: split.label,
             natureza: "servico",
             comprovanteUrl,
             geraReceita: split.revenue_generating,
           });
         }
       }

      // Lançamento de receita no financeiro (pago à vista; fiado fica a receber)
       const isFiado = isFiadoPay && !quitado;
       const financeiroDate = fiadoVencimento || new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
      const servicosDesc = (order.lavajato_order_items || []).map((it: any) => it.nome).join(", ");
        if (!splitSnapshot && geraReceita && (isFiado ? total - entrada > 0.009 : true)) try {
         await createReceitaFromSale({
          companyId,
          saleId: sale.id,
          // The partial settlement below subtracts the entry from this original balance.
          valor: total,
          descricao: `Lava-Jato LAV-${String(order.numero).padStart(6, "0")}${order.placa ? ` · ${formatPlaca(order.placa)}` : ""}${order.cliente_nome ? ` · ${order.cliente_nome}` : ""}${servicosDesc ? ` — ${servicosDesc}` : ""}`,
           data: isFiado ? financeiroDate : new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }),
          pago: !isFiado,
          natureza: "servico",
          comprovanteUrl,
           observacao: isFiado && !fiadoVencimento && !contractId ? `Receita pendente sem previsão de recebimento · ${metodoLabel}` : `Pagamento em ${metodoLabel}`,
        });
       } catch (e: any) {
        console.error("[LavaJato] falha ao lançar receita no financeiro:", e);
        toast.warning("Venda registrada, mas o lançamento no financeiro falhou.");
      }

      // Fiado com entrada: registra a baixa parcial (vai para o financeiro como pago)
      if (isFiadoPay && entrada > 0) {
        try {
          const hoje = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
          const entradaLabel = entradaFormaLabel?.trim() || paymentMethodLabel(toDbPaymentMethod(entradaForma || "dinheiro"));
          const { data: baixa, error: baixaErr } = await db
            .from("sale_receivable_payments")
            .insert({
              company_id: companyId,
              sale_id: sale.id,
              valor: entrada,
              data_pagamento: hoje,
              forma_pagamento: toDbPaymentMethod(entradaForma || "dinheiro"),
              comprovante_url: comprovanteUrl,
              comprovante_path: comprovantePath,
              observacao: "Entrada recebida no ato (fiado)",
            })
            .select("id")
            .single();
          if (baixaErr) throw baixaErr;
           await registerSalePayment({
            companyId,
            saleId: sale.id,
            paymentId: baixa.id,
            valor: entrada,
            data: hoje,
            descricao: `Entrada Lava-Jato LAV-${String(order.numero).padStart(6, "0")}${order.cliente_nome ? ` · ${order.cliente_nome}` : ""}`,
            formaLabel: entradaLabel,
            natureza: "servico",
            comprovanteUrl,
             geraReceita: entradaGeraReceita,
          });
        } catch (e: any) {
          console.error("[LavaJato] falha ao registrar entrada do fiado:", e);
          toast.warning("Venda registrada, mas a entrada do fiado não foi lançada.");
        }
      }

        return { saleId: sale.id as string, comprovanteStatus, fiadoEmAberto: isFiadoPay && !quitado, geraReceita: splitGeneratesRevenue, dividido: !!splitSnapshot };

    },
    onSuccess: (res: any) => {
       if (res?.dividido) {
         toast.success("Pagamento dividido registrado");
       } else if (!res?.geraReceita && !res?.fiadoEmAberto) {
         toast.success("Serviço registrado sem lançamento de receita");
       } else if (res?.fiadoEmAberto) {
        toast.info("Venda fiada registrada — saldo enviado para Contas a Receber");
      } else if (res?.comprovanteStatus === "pendente") {
        toast.warning("Venda registrada — comprovante pendente de anexo");
      } else {
        toast.success("Pagamento registrado com comprovante anexado");
      }
      qc.invalidateQueries({ queryKey: ["sales"] });
      qc.invalidateQueries({ queryKey: ["financeiro-pdv-sales"] });
      qc.invalidateQueries({ queryKey: ["company-financial-transactions"] });
      qc.invalidateQueries({ queryKey: ["financial-transactions"] });
      qc.invalidateQueries({ queryKey: ["sale-receivables"] });
    },
    onError: (e: any) => toast.error(e?.message || "Erro ao registrar pagamento"),
  });

  /** Anexa (ou substitui) o comprovante de uma venda já registrada */
  const anexarComprovante = useMutation({
    mutationFn: async ({ order, file }: { order: LavaJatoOrder; file: File }) => {
      if (!companyId) throw new Error("Empresa não selecionada");
      const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
      const path = `${companyId}/lavajato/${order.id}-${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from("order-receipts")
        .upload(path, file, { upsert: true, contentType: file.type || "image/jpeg" });
      if (upErr) throw upErr;
      const url = supabase.storage.from("order-receipts").getPublicUrl(path).data.publicUrl;
      await update(
        order,
        { comprovante_url: url, comprovante_path: path, comprovante_status: "anexado" },
        "comprovante",
        "Comprovante de pagamento anexado",
      );
      return url;
    },
    onSuccess: () => toast.success("Comprovante anexado"),
    onError: (e: any) => toast.error(e?.message || "Erro ao anexar comprovante"),
  });

  return { iniciar, pausar, retomar, finalizar, trocarMotorista, cancelar, registrarSaida, registrarPagamento, anexarComprovante };
};

/** Exclui uma venda do Lava-Jato e todos os vínculos financeiros em uma única operação. */
export const useDeleteLavaJatoSale = (companyId?: string) => {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async (order: LavaJatoOrder) => {
      if (!companyId) throw new Error("Empresa não selecionada");
      if (order.company_id !== companyId) {
        throw new Error("Esta venda não pertence à empresa selecionada.");
      }

      const { error } = await db.rpc("delete_lavajato_sale", {
        _order_id: order.id,
        _company_id: companyId,
      });
      if (error) throw error;
      return order.id;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["lavajato-orders", companyId] });
      qc.invalidateQueries({ queryKey: ["sales"] });
      qc.invalidateQueries({ queryKey: ["financeiro-pdv-sales"] });
      qc.invalidateQueries({ queryKey: ["company-financial-transactions"] });
      qc.invalidateQueries({ queryKey: ["financial-transactions"] });
      qc.invalidateQueries({ queryKey: ["sale-receivables"] });
      qc.invalidateQueries({ queryKey: ["authorized-service-invoices", companyId] });
      toast.success("Venda excluída com sucesso");
    },
    onError: (error: any) => {
      toast.error(error?.message || "Não foi possível excluir a venda");
    },
  });
};

/** Cria a ordem de lavagem com seus itens */
export const useCreateOrder = (companyId?: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: {
      vehicle_id: string | null;
      customer_id: string | null;
      cliente_nome: string | null;
      placa: string;
      driver_id: string | null;
      contract_id?: string | null;
      forma_pagamento_prevista: string;
      forma_pagamento_prevista_label: string;
      revenue_generating?: boolean;
      quilometragem: number | null;
      combustivel: string | null;
      observacoes: string | null;
      desconto_tipo: string;
      desconto_valor: number;
      subtotal: number;
      total: number;
      items: { tipo: string; service_id?: string | null; addon_id?: string | null; product_id?: string | null; nome: string; quantidade: number; preco_unitario: number; total: number }[];
      enviar_whatsapp?: boolean;
    }) => {
      if (!companyId) throw new Error("Empresa não selecionada");
      const { items, enviar_whatsapp, ...order } = payload;
      if (!order.forma_pagamento_prevista?.trim()) throw new Error("Informe a forma de pagamento prevista.");
      if (order.contract_id && !order.customer_id) throw new Error("Selecione um cliente para usar o contrato.");
      if (order.contract_id && order.forma_pagamento_prevista !== "fiado") throw new Error("Lavagens por contrato são abertas como A Prazo.");
      const { data: userData } = await supabase.auth.getUser();
      const { data: created, error } = await db
        .from("lavajato_orders")
        .insert({ ...order, company_id: companyId, status: "aguardando", created_by: userData?.user?.id || null })
        .select("*")
        .single();
      if (error) throw error;

      if (items.length) {
        const { error: itErr } = await db
          .from("lavajato_order_items")
          .insert(items.map((i) => ({ ...i, order_id: created.id, company_id: companyId })));
        if (itErr) throw itErr;
      }
      await logOrderEvent(companyId, created.id, "abertura", "Ordem de lavagem criada");
      notifyLavaJatoStatus(created.id, "aguardando", enviar_whatsapp !== false);
      return created as LavaJatoOrder;
    },
    onSuccess: (o) => {
      qc.invalidateQueries({ queryKey: ["lavajato-orders", companyId] });
      toast.success(`Ordem LAV-${String(o.numero).padStart(6, "0")} criada!`);
    },
    onError: (e: any) => toast.error(e?.message || "Erro ao criar ordem"),
  });
};

/** Inclui, edita ou remove adicionais de uma ordem ativa e recalcula seus totais. */
export const useUpdateLavaJatoOrderAddons = (companyId?: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ orderId, addons }: {
      orderId: string;
      addons: { addon_id: string; product_id: string | null; nome: string; quantidade: number; preco_unitario: number }[];
    }) => {
      if (!companyId) throw new Error("Empresa não selecionada");
      const { data, error } = await db.rpc("update_lavajato_order_addons", {
        _order_id: orderId,
        _company_id: companyId,
        _addons: addons,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["lavajato-orders", companyId] });
      toast.success("Adicionais atualizados");
    },
    onError: (error: any) => toast.error(error?.message || "Não foi possível atualizar os adicionais"),
  });
};

/** Busca de clientes reaproveitando o cadastro central do PDV */
export const useLavaJatoCustomers = (companyId?: string) =>
  useQuery({
    queryKey: ["lavajato-customers", companyId],
    enabled: !!companyId,
    queryFn: async () => {
      const { data, error } = await db
        .from("pdv_customers")
        .select("id, nome, cpf_cnpj, telefone, email, endereco_rua, endereco_numero, endereco_complemento, endereco_bairro, endereco_cidade, endereco_uf, endereco_cep, observacoes, ativo")
        .eq("company_id", companyId)
        .eq("ativo", true)
        .order("nome")
        .limit(500);
      if (error) throw error;
      return data as any[];
    },
  });

export const formatOrderNumber = (n: number) => `LAV-${String(n).padStart(6, "0")}`;

export const elapsedSeconds = (order: LavaJatoOrder) => {
  if (!order.inicio_at) return 0;
  const end = order.fim_at ? new Date(order.fim_at).getTime() : Date.now();
  const pauseNow = order.pausa_at ? Date.now() - new Date(order.pausa_at).getTime() : 0;
  return Math.max(
    0,
    Math.round((end - new Date(order.inicio_at).getTime() - pauseNow) / 1000) - (order.tempo_pausa_seg || 0),
  );
};

export const formatDuration = (secs: number) => {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  return h > 0 ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}:${String(s).padStart(2, "0")}`;
};
