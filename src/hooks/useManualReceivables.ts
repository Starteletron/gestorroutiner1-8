import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { PARTIAL_SUFFIX, manualReceiptPlan, money, partialKey } from "@/lib/receivables";
import { contractForServices } from "@/lib/receivable-contracts";
import { readReceivableContracts } from "./receivable-contract-data";

const db = supabase as any;

/** Títulos a receber lançados direto no financeiro (contratos, planilha, assinaturas). */
export const MANUAL_RECEIVABLE_TYPES = ["conta_receber", "assinatura_cliente"];

const TITLE_COLUMNS =
  "id, company_id, origem, categoria_id, descricao, valor, data_vencimento, data_servico, competencia, status, reference_type, reference_id, subscription_id, customer_id, contract_id, service_catalog_id, descricao_servico, numero_nota, nf_status, emitir_nf, forma_pagamento, observacao, pagador_nome, pagador_documento, natureza_contabil, cost_center_id, created_at";

export interface ManualReceivable {
  id: string;
  company_id: string;
  origem: string;
  categoria_id: string | null;
  descricao: string;
  /** Saldo em aberto do título */
  valor: number;
  /** Soma dos recebimentos parciais já feitos */
  pago: number;
  data_vencimento: string | null;
  data_servico: string | null;
  competencia: string | null;
  status: string;
  reference_type: string | null;
  reference_id: string | null;
  subscription_id: string | null;
  customer_id: string | null;
  contract_id: string | null;
  service_catalog_id: string | null;
  descricao_servico: string | null;
  numero_nota: string | null;
  nf_status: string | null;
  forma_pagamento: string | null;
  observacao: string | null;
  natureza_contabil: string | null;
  cost_center_id: string | null;
  cliente: string;
  customer_document: string | null;
  customer_phone: string | null;
  contract: { id: string; contract_number: string; title: string } | null;
}

export interface ReceivedReceipt {
  id: string;
  kind: "sale" | "manual";
  company_id: string;
  cliente: string;
  descricao: string;
  valor: number;
  data: string;
  forma: string | null;
  comprovante_url: string | null;
  observacao: string | null;
  contractId: string | null;
}

const PAGE = 1000;

/** Lê todas as páginas com ordem estável, para o limite de linhas não cortar títulos. */
async function readAll(build: (from: number, to: number) => any): Promise<any[]> {
  const out: any[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await build(from, from + PAGE - 1);
    if (error) throw error;
    out.push(...(data || []));
    if (!data || data.length < PAGE) return out;
  }
}

async function readByIds(table: string, columns: string, ids: string[]): Promise<any[]> {
  const out: any[] = [];
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await db.from(table).select(columns).in("id", ids.slice(i, i + 100));
    if (error) throw error;
    out.push(...(data || []));
  }
  return out;
}

const unique = (values: any[]) => [...new Set(values.filter(Boolean))] as string[];

const clientFromNote = (note: string | null) => {
  const match = String(note || "").match(/^Cliente:\s*(.+)$/m);
  return match ? match[1].trim() : null;
};

export const useManualReceivables = (companyIds: string[]) =>
  useQuery({
    queryKey: ["manual-receivables", companyIds.join(",")],
    enabled: companyIds.length > 0,
    queryFn: async (): Promise<ManualReceivable[]> => {
      const [titles, partials] = await Promise.all([
        readAll((from, to) =>
          db.from("company_financial_transactions").select(TITLE_COLUMNS)
            .in("company_id", companyIds).eq("tipo", "receita")
            .in("reference_type", MANUAL_RECEIVABLE_TYPES).in("status", ["pendente", "atrasado"])
            .order("data_vencimento", { ascending: true }).order("id", { ascending: true }).range(from, to)),
        readAll((from, to) =>
          db.from("company_financial_transactions").select("id, company_id, reference_type, descricao, data_vencimento, valor")
            .in("company_id", companyIds).eq("tipo", "receita").eq("status", "pago")
            .in("reference_type", MANUAL_RECEIVABLE_TYPES).like("descricao", `%${PARTIAL_SUFFIX}`)
            .order("id", { ascending: true }).range(from, to)),
      ]);
      const [customers, contracts] = await Promise.all([
        readByIds("pdv_customers", "id, nome, cpf_cnpj, telefone", unique(titles.map((t) => t.customer_id))),
        readByIds("company_commercial_contracts", "id, contract_number, title", unique(titles.map((t) => t.contract_id))),
      ]);
      const paidByKey: Record<string, number> = {};
      partials.forEach((p) => {
        const key = partialKey(p);
        paidByKey[key] = (paidByKey[key] || 0) + Number(p.valor || 0);
      });
      return titles.map((t) => {
        const customer = customers.find((c) => c.id === t.customer_id);
        return {
          ...t,
          valor: money(t.valor),
          pago: money(paidByKey[partialKey(t)] || 0),
          cliente: customer?.nome || t.pagador_nome || clientFromNote(t.observacao) || "Sem cliente identificado",
          customer_document: customer?.cpf_cnpj || t.pagador_documento || null,
          customer_phone: customer?.telefone || null,
          contract: contracts.find((c) => c.id === t.contract_id) || null,
        } as ManualReceivable;
      });
    },
  });

/** Recebimentos (baixas) feitos no período, de vendas a prazo e de títulos lançados à mão. */
export const useReceivedReceipts = (companyIds: string[], de: string, ate: string) =>
  useQuery({
    queryKey: ["received-receipts", companyIds.join(","), de, ate],
    enabled: companyIds.length > 0,
    queryFn: async (): Promise<ReceivedReceipt[]> => {
      const range = (query: any) => {
        let q = query;
        if (de) q = q.gte("data_pagamento", de);
        if (ate) q = q.lte("data_pagamento", ate);
        return q;
      };
      const [salePayments, manual] = await Promise.all([
        readAll((from, to) =>
          range(db.from("sale_receivable_payments")
            .select("id, company_id, sale_id, valor, data_pagamento, forma_pagamento, comprovante_url, observacao")
            .in("company_id", companyIds))
            .order("data_pagamento", { ascending: false }).order("id", { ascending: true }).range(from, to)),
        readAll((from, to) =>
          range(db.from("company_financial_transactions")
            .select("id, company_id, descricao, valor, data_pagamento, forma_pagamento, comprovante_url, observacao, customer_id, contract_id, pagador_nome")
            .in("company_id", companyIds).eq("tipo", "receita").eq("status", "pago")
            .in("reference_type", MANUAL_RECEIVABLE_TYPES))
            .order("data_pagamento", { ascending: false }).order("id", { ascending: true }).range(from, to)),
      ]);
      const [sales, customers] = await Promise.all([
        readByIds("sales", "id, company_id, branch_id, customer_name, sale_number, contract_id, is_service_sale", unique(salePayments.map((p) => p.sale_id))),
        readByIds("pdv_customers", "id, nome", unique(manual.map((t) => t.customer_id))),
      ]);
      const saleItems: any[] = [];
      const linkedOrders: any[] = [];
      const linkedExecutions: any[] = [];
      const saleIds = unique(sales.map((s) => s.id));
      for (let i = 0; i < saleIds.length; i += 100) {
        const ids = saleIds.slice(i, i + 100);
        const [items, orders, executions] = await Promise.all([
          readAll((from, to) => db.from("sale_items").select("id, sale_id, service_catalog_id").in("sale_id", ids).order("id").range(from, to)),
          readAll((from, to) => db.from("lavajato_orders").select("id, sale_id, contract_id").in("sale_id", ids).order("id").range(from, to)),
          readAll((from, to) => db.from("company_contract_executions").select("id, sale_id, contract_id").in("sale_id", ids).order("id").range(from, to)),
        ]);
        saleItems.push(...items);
        linkedOrders.push(...orders);
        linkedExecutions.push(...executions);
      }
      const catalog = sales.length ? await readReceivableContracts(companyIds) : { contracts: [], items: [] };
      sales.forEach((sale) => {
        sale.contract_id ||= linkedExecutions.find((e) => e.sale_id === sale.id)?.contract_id
          || linkedOrders.find((o) => o.sale_id === sale.id)?.contract_id;
        if (sale.contract_id) return;
        const companyContracts = new Set(catalog.contracts.filter((c) => c.company_id === sale.company_id).map((c) => c.id));
        sale.contract_id = contractForServices(saleItems.filter((item) => item.sale_id === sale.id).map((item) => item.service_catalog_id),
          catalog.items.filter((item) => companyContracts.has(item.contract_id)));
      });
      const list: ReceivedReceipt[] = [
        ...salePayments.map((p) => {
          const sale = sales.find((s) => s.id === p.sale_id);
          return {
            id: p.id, kind: "sale" as const, company_id: sale?.branch_id || p.company_id,
            cliente: sale?.customer_name || "Sem cliente identificado",
            descricao: `${sale?.is_service_sale ? "Serviço" : "Venda"} a prazo${sale?.sale_number ? ` #${sale.sale_number}` : ""}`,
            valor: money(p.valor), data: p.data_pagamento, forma: p.forma_pagamento,
            comprovante_url: p.comprovante_url, observacao: p.observacao, contractId: sale?.contract_id || null,
          };
        }),
        ...manual.map((t) => ({
          id: t.id, kind: "manual" as const, company_id: t.company_id,
          cliente: customers.find((c) => c.id === t.customer_id)?.nome || t.pagador_nome || clientFromNote(t.observacao) || "Sem cliente identificado",
          descricao: t.descricao, valor: money(t.valor), data: t.data_pagamento, forma: t.forma_pagamento,
          comprovante_url: t.comprovante_url, observacao: t.observacao, contractId: t.contract_id || null,
        })),
      ];
      return list.sort((a, b) => String(b.data).localeCompare(String(a.data)));
    },
  });

const RECEIVABLE_QUERIES = [
  "manual-receivables", "received-receipts", "sale-receivables", "company-financial-transactions",
  "financial-transactions", "lavajato-orders", "sales", "financeiro-pdv-sales",
];

export interface ManualReceiptInput {
  title: ManualReceivable;
  valor: number;
  data: string;
  forma: string;
  observacao?: string | null;
}

/**
 * Baixa de um título lançado à mão. Total: o próprio título passa a recebido.
 * Parcial: a parte recebida vira um lançamento recebido e o título segue aberto com o restante,
 * no formato que o estorno do banco (reverse_receivable_payment) sabe desfazer.
 */
export const useRegisterManualReceipt = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ title, valor, data, forma, observacao }: ManualReceiptInput) => {
      const plan = manualReceiptPlan(title.valor, valor);
      const note = String(observacao || "").trim();
      const changed = "Este título foi alterado por outra pessoa. Atualize a página e tente de novo.";
      const stillOpen = (query: any) => query.eq("id", title.id).in("status", ["pendente", "atrasado"]).eq("valor", title.valor);

      if (plan.full) {
        const { data: rows, error } = await stillOpen(
          db.from("company_financial_transactions").update({
            status: "pago",
            data_pagamento: data,
            forma_pagamento: forma,
            observacao: note ? [title.observacao, `Recebimento: ${note}`].filter(Boolean).join("\n") : title.observacao,
          }),
        ).select("id");
        if (error) throw error;
        if (!rows?.length) throw new Error(changed);
        return;
      }

      const { data: created, error: insertError } = await db
        .from("company_financial_transactions")
        .insert({
          company_id: title.company_id,
          tipo: "receita",
          origem: title.origem,
          categoria_id: title.categoria_id,
          descricao: `${title.descricao}${PARTIAL_SUFFIX}`,
          valor: money(valor),
          data_vencimento: title.data_vencimento,
          data_pagamento: data,
          competencia: title.competencia,
          status: "pago",
          reference_type: title.reference_type,
          reference_id: title.reference_id,
          subscription_id: title.subscription_id,
          customer_id: title.customer_id,
          contract_id: title.contract_id,
          service_catalog_id: title.service_catalog_id,
          descricao_servico: title.descricao_servico,
          data_servico: title.data_servico,
          numero_nota: title.numero_nota,
          natureza_contabil: title.natureza_contabil || "operacional",
          cost_center_id: title.cost_center_id,
          forma_pagamento: forma,
          observacao: note || null,
        })
        .select("id")
        .single();
      if (insertError) throw insertError;

      const { data: rows, error } = await stillOpen(
        db.from("company_financial_transactions").update({ valor: plan.remaining }),
      ).select("id");
      if (error || !rows?.length) {
        await db.from("company_financial_transactions").delete().eq("id", created.id);
        throw error || new Error(changed);
      }
    },
    onSuccess: () => {
      toast.success("Recebimento registrado");
      RECEIVABLE_QUERIES.forEach((key) => qc.invalidateQueries({ queryKey: [key] }));
    },
    onError: (e: any) => toast.error(e?.message || "Erro ao registrar recebimento"),
  });
};

/** Estorna uma baixa pelo controle do banco, que devolve o saldo ao título. */
export const useReverseReceipt = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (receipt: Pick<ReceivedReceipt, "id" | "kind">) => {
      const { error } = await db.rpc("reverse_receivable_payment", { p_kind: receipt.kind, p_payment_id: receipt.id });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Recebimento estornado");
      RECEIVABLE_QUERIES.forEach((key) => qc.invalidateQueries({ queryKey: [key] }));
    },
    onError: (e: any) => toast.error(e?.message || "Erro ao estornar recebimento"),
  });
};
