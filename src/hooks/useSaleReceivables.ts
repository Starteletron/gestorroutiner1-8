import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { registerSalePayment } from "@/lib/sales-to-financeiro";
import { resolvePaymentLabel, toDbPaymentMethod, validatePaymentSplits } from "@/lib/payment-methods";
import { contractForServices } from "@/lib/receivable-contracts";
import { readReceivableContracts } from "./receivable-contract-data";

const db = supabase as any;

export interface SaleReceivablePayment {
  id: string;
  sale_id: string;
  valor: number;
  data_pagamento: string;
  forma_pagamento: string | null;
  comprovante_url: string | null;
  observacao: string | null;
}

export interface SaleReceivableItem {
  id: string;
  product_name: string;
  quantity: number;
  unit_price: number;
  total: number;
  discount: number | null;
  service_catalog_id: string | null;
}

export interface SaleReceivableContract {
  id: string;
  contract_number: string;
  title: string;
  contract_type: string;
  status: string;
  start_date: string;
  end_date: string | null;
  payment_term_days: number;
  expected_payment_method: string | null;
  payment_condition: string | null;
  installments: number;
  subtotal: number;
  discount: number;
  surcharge: number;
  total: number;
  responsible_name: string | null;
  notes: string | null;
  document_name: string | null;
}

export interface SaleReceivableExecution {
  id: string;
  operation_key: string;
  performed_at: string;
  due_date: string | null;
  description: string | null;
  subtotal: number;
  discount: number;
  surcharge: number;
  total: number;
  installments: number;
}

export interface SaleReceivable {
  id: string;
  company_id: string;
  /** Filial de origem da venda (quando a venda foi lançada pela filial). */
  branch_id: string | null;
  customer_id: string | null;
  cliente: string;
  created_at: string;
  due_date: string | null;
  total: number;
  pago: number;
  saldo: number;
  payment_status: string;
  is_service_sale: boolean;
  notes: string | null;
  payments: SaleReceivablePayment[];
  vencido: boolean;
  sale_number: number | null;
  payment_method: string | null;
  subtotal: number | null;
  discount: number | null;
  tipo_venda: string | null;
  customer_document: string | null;
  items: SaleReceivableItem[];
  order_numero: number | null;
  order_placa: string | null;
  contract_id: string | null;
  contract_execution_id: string | null;
  contract: SaleReceivableContract | null;
  contract_execution: SaleReceivableExecution | null;
  customer_phone: string | null;
  customer_email: string | null;
  company_name: string | null;
}

const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

/** Vendas fiadas (ou com saldo em aberto) e suas baixas de recebimento */
export const useSaleReceivables = (companyIds: string[]) => {
  const key = companyIds.join(",");
  return useQuery({
    queryKey: ["sale-receivables", key],
    enabled: companyIds.length > 0,
    queryFn: async (): Promise<SaleReceivable[]> => {
      const { data: sales, error } = await db
        .from("sales")
        .select("id, company_id, branch_id, customer_id, customer_name, customer_document, total, subtotal, discount, amount_paid, payment_status, payment_method, due_date, created_at, is_service_sale, notes, sale_number, tipo_venda, contract_id, contract_execution_id")
        .in("company_id", companyIds)
        .in("payment_status", ["pendente", "parcial"])
        .neq("status", "cancelada")
        .order("due_date", { ascending: true, nullsFirst: false });
      if (error) throw error;

      const ids = (sales || []).map((s: any) => s.id);
      let payments: any[] = [];
      let items: any[] = [];
      let orders: any[] = [];
      let contracts: any[] = [];
      let executions: any[] = [];
      let customers: any[] = [];
      let companies: any[] = [];
      if (ids.length) {
        const customerIds = [...new Set((sales || []).map((sale: any) => sale.customer_id).filter(Boolean))] as string[];
        const [paysRes, itemsRes, ordersRes, contractsRes, executionsRes, customersRes, companiesRes] = await Promise.all([
          db
            .from("sale_receivable_payments")
            .select("id, sale_id, valor, data_pagamento, forma_pagamento, comprovante_url, observacao")
            .in("sale_id", ids)
            .order("data_pagamento", { ascending: false }),
          db
            .from("sale_items")
            .select("id, sale_id, product_name, quantity, unit_price, total, discount, service_catalog_id")
            .in("sale_id", ids),
          db
            .from("lavajato_orders")
            .select("id, sale_id, numero, placa, contract_id")
            .in("sale_id", ids),
          readReceivableContracts(companyIds),
          db.from("company_contract_executions").select("id, sale_id, contract_id, operation_key, performed_at, due_date, description, subtotal, discount, surcharge, total, installments").in("sale_id", ids),
          customerIds.length
            ? db.from("pdv_customers").select("id, telefone, email").in("id", customerIds)
            : Promise.resolve({ data: [] }),
          db.from("companies").select("id, razao_social, nome_fantasia").in("id", companyIds),
        ]);
        payments = paysRes.data || [];
        items = itemsRes.data || [];
        orders = ordersRes.data || [];
        contracts = contractsRes.contracts;
        for (const sale of sales || []) {
          if (!sale.contract_id && !orders.some((o) => o.sale_id === sale.id && o.contract_id)
            && !executionsRes.data?.some((e: any) => e.sale_id === sale.id && e.contract_id)) {
            const saleItems = items.filter((item) => item.sale_id === sale.id);
            const companyContractIds = new Set(contracts.filter((c) => c.company_id === sale.company_id).map((c) => c.id));
            sale.contract_id = contractForServices(saleItems.map((item) => item.service_catalog_id),
              contractsRes.items.filter((item) => companyContractIds.has(item.contract_id)));
          }
        }
        executions = executionsRes.data || [];
        customers = customersRes.data || [];
        companies = companiesRes.data || [];
      }

      const hoje = today();
      return (sales || [])
        .map((s: any) => {
          const total = Number(s.total || 0);
          const pago = Number(s.amount_paid || 0);
          const order = orders.find((o) => o.sale_id === s.id);
          const execution = executions.find((entry) => entry.sale_id === s.id);
          const contractId = s.contract_id || execution?.contract_id || order?.contract_id || null;
          const customer = customers.find((entry) => entry.id === s.customer_id);
          const company = companies.find((entry) => entry.id === s.company_id);
          return {
            id: s.id,
            company_id: s.company_id,
            branch_id: s.branch_id || null,
            customer_id: s.customer_id,
            cliente: s.customer_name || "Sem cliente identificado",
            created_at: s.created_at,
            due_date: s.due_date,
            total,
            pago,
            saldo: Number((total - pago).toFixed(2)),
            payment_status: s.payment_status,
            is_service_sale: !!s.is_service_sale,
            notes: s.notes || null,
            payments: payments.filter((p) => p.sale_id === s.id),
            vencido: !!s.due_date && s.due_date < hoje,
            sale_number: s.sale_number ?? null,
            payment_method: s.payment_method || null,
            subtotal: s.subtotal ?? null,
            discount: s.discount ?? null,
            tipo_venda: s.tipo_venda || null,
            customer_document: s.customer_document || null,
            items: items.filter((i) => i.sale_id === s.id),
            order_numero: order?.numero ?? null,
            order_placa: order?.placa ?? null,
            contract_id: contractId,
            contract_execution_id: s.contract_execution_id || execution?.id || null,
            contract: contracts.find((entry) => entry.id === contractId) || null,
            contract_execution: execution || null,
            customer_phone: customer?.telefone || null,
            customer_email: customer?.email || null,
            company_name: company?.nome_fantasia || company?.razao_social || null,
          } as SaleReceivable;
        })
        .filter((s) => s.saldo > 0.009);
    },
  });
};

export interface RegisterReceivableInput {
  sale: SaleReceivable;
  valor: number;
  data: string;
  formaPagamento: string;
  formasList?: { value: string; label: string }[];
  comprovante?: File | null;
  observacao?: string | null;
  /** Rateio do recebimento em duas ou mais formas (a soma deve ser igual a `valor`). */
  splits?: { method: string; amount: number }[] | null;
}

/** Registra a baixa (parcial ou total) de uma venda fiada */
export const useRegisterReceivablePayment = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ sale, valor, data, formaPagamento, formasList, comprovante, observacao, splits }: RegisterReceivableInput) => {
      if (!(valor > 0)) throw new Error("Informe um valor maior que zero.");
      if (valor > sale.saldo + 0.009) throw new Error("O valor recebido é maior que o saldo em aberto.");

      const splitList = splits && splits.length ? splits : null;
      if (splitList) {
        const problem = validatePaymentSplits(splitList, valor);
        if (problem) throw new Error(problem);
      }

      let comprovanteUrl: string | null = null;
      let comprovantePath: string | null = null;
      if (comprovante) {
        const ext = (comprovante.name.split(".").pop() || "jpg").toLowerCase();
        const path = `${sale.company_id}/recebimentos/${sale.id}-${Date.now()}.${ext}`;
        const { error: upErr } = await supabase.storage
          .from("order-receipts")
          .upload(path, comprovante, { upsert: true, contentType: comprovante.type || "image/jpeg" });
        if (upErr) throw upErr;
        comprovantePath = path;
        comprovanteUrl = supabase.storage.from("order-receipts").getPublicUrl(path).data.publicUrl;
      }

      const dataRef = data || today();
      const parts = splitList || [{ method: formaPagamento, amount: valor }];
      let firstId: string | null = null;

      for (const part of parts) {
        const label = resolvePaymentLabel(part.method, formasList as any);
        const { data: created, error } = await db
          .from("sale_receivable_payments")
          .insert({
            company_id: sale.company_id,
            sale_id: sale.id,
            valor: part.amount,
            data_pagamento: dataRef,
            forma_pagamento: toDbPaymentMethod(part.method),
            comprovante_url: comprovanteUrl,
            comprovante_path: comprovantePath,
            observacao: splitList ? `Pagamento dividido · ${label}${observacao ? ` · ${observacao}` : ""}` : observacao || null,
          })
          .select("id")
          .single();
        if (error) throw error;
        if (!firstId) firstId = created.id as string;

        await registerSalePayment({
          companyId: sale.company_id,
          saleId: sale.id,
          paymentId: created.id,
          valor: part.amount,
          data: dataRef,
          descricao: `Recebimento — ${sale.cliente}${sale.notes ? ` · ${sale.notes}` : ""}${splitList ? ` · ${label}` : ""}`,
          formaLabel: label,
          natureza: sale.is_service_sale ? "servico" : "mercadoria",
          comprovanteUrl,
        });
      }

      // Reflete a quitação na ordem do Lava-Jato, se houver
      const { data: order } = await db
        .from("lavajato_orders")
        .select("id, total")
        .eq("sale_id", sale.id)
        .maybeSingle();
      if (order?.id) {
        const novoPago = Number((sale.pago + valor).toFixed(2));
        const quitado = novoPago >= sale.total - 0.009;
        await db
          .from("lavajato_orders")
          .update({
            valor_pago: novoPago,
            pagamento_status: quitado ? "pago" : "parcial",
            pago: quitado,
          })
          .eq("id", order.id);
      }

      return firstId as string;
    },
    onSuccess: () => {
      toast.success("Recebimento registrado");
      ["sale-receivables", "company-financial-transactions", "financial-transactions", "lavajato-orders", "sales", "financeiro-pdv-sales"].forEach(
        (k) => qc.invalidateQueries({ queryKey: [k] }),
      );
    },
    onError: (e: any) => toast.error(e?.message || "Erro ao registrar recebimento"),
  });
};
