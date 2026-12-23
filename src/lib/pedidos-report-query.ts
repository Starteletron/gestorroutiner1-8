/** Consulta os pedidos (PDV, loja online e Lava-Jato) de um período para o relatório. */
import { supabase } from "@/integrations/supabase/client";
import {
  buildLavajatoGroups,
  buildSaleGroups,
  groupOrders,
  mergeGroups,
  type KanbanOrderGroup,
} from "@/components/cliente/pedidos/pedidos-kanban-utils";

export interface PedidosReportQueryParams {
  companyIds: string[];
  /** Início do período em ISO (UTC). */
  startIso: string;
  /** Fim do período em ISO (UTC). */
  endIso: string;
}

const SALES_SELECT = `id, company_id, sale_number, customer_id, customer_name, customer_document,
  total, payment_method, parcelas, status, payment_status, pipeline_stage, notes, created_at, quote_id,
  tipo_venda, is_service_sale, fiscal_scenario_id, contract_id,
  spedy_invoice_status, spedy_invoice_number, spedy_invoice_pdf_url,
  nota_fiscal_url, nota_fiscal_numero, nota_fiscal_chave,
  sale_items(id, product_id, service_catalog_id, product_name, quantity, unit_price, discount, total, source_company_id),
  company_salespeople(nome),
  pdv_customers:customer_id(nome, telefone, email, cpf_cnpj)`;

const LAVAJATO_SELECT =
  "id, company_id, numero, status, total, placa, vehicle_id, cliente_nome, customer_id, forma_pagamento, forma_pagamento_prevista, pago, pagamento_status, observacoes, comprovante_url, entrada_at, created_at, sale_id, contract_id, nota_fiscal_numero, nota_fiscal_url, nota_fiscal_chave, lavajato_order_items(id, tipo, nome, quantidade, preco_unitario, total)";

const STORE_SELECT =
  "id, order_number, produto_nome, quantidade, preco_unitario, preco_total, product_id, created_at, customer_id, forma_entrega, forma_pagamento, status, company_id, comprovante_url, nota_fiscal_url, nota_fiscal_numero, observacao, pdv_customers(nome, telefone, email, cpf_cnpj)";

interface ContractInfo {
  company_id: string | null;
  company_name: string | null;
  contract_number: string | null;
  title: string | null;
  counterparty_name: string | null;
  counterparty_document: string | null;
  customer_id: string | null;
  status: string | null;
}

const enrichWithContract = (
  row: any,
  contractIdsByCustomer: Record<string, string[]>,
  contractInfoById: Record<string, ContractInfo>,
) => {
  let contractId: string | null = row?.contract_id || null;
  if (!contractId && row?.customer_id) {
    const linked = contractIdsByCustomer[row.customer_id];
    if (linked && linked.length > 0) {
      contractId =
        linked.find((id) => contractInfoById[id]?.status === "ativo") ||
        linked.find((id) => contractInfoById[id]) ||
        null;
    }
  }
  const info = contractId ? contractInfoById[contractId] : null;
  if (!info) return row;
  return {
    ...row,
    contract_id: contractId,
    contract_number: info.contract_number,
    contract_title: info.title,
    contract_company_id: info.company_id,
    contract_company_name: info.company_name,
    contract_counterparty_name: info.counterparty_name,
    contract_counterparty_document: info.counterparty_document,
    contract_customer_id: info.customer_id,
  };
};

/** Busca os pedidos do período e devolve os grupos já no formato do Kanban. */
export async function fetchPedidosReportGroups({
  companyIds,
  startIso,
  endIso,
}: PedidosReportQueryParams): Promise<KanbanOrderGroup[]> {
  if (companyIds.length === 0) return [];

  const [salesRes, storeRes, lavRes] = await Promise.all([
    supabase
      .from("sales")
      .select(SALES_SELECT)
      .in("company_id", companyIds)
      .gte("created_at", startIso)
      .lte("created_at", endIso)
      .order("created_at", { ascending: false })
      .limit(5000),
    supabase
      .from("store_orders")
      .select(STORE_SELECT)
      .in("company_id", companyIds)
      .gte("created_at", startIso)
      .lte("created_at", endIso)
      .order("created_at", { ascending: false })
      .limit(5000),
    supabase
      .from("lavajato_orders")
      .select(LAVAJATO_SELECT)
      .in("company_id", companyIds)
      .gte("created_at", startIso)
      .lte("created_at", endIso)
      .order("created_at", { ascending: false })
      .limit(5000),
  ]);

  if (salesRes.error) throw salesRes.error;
  if (storeRes.error) throw storeRes.error;
  if (lavRes.error) throw lavRes.error;

  const sales = (salesRes.data || []) as any[];
  const storeOrders = (storeRes.data || []) as any[];
  const lavajato = (lavRes.data || []) as any[];

  // Contratos comerciais vinculados (diretos ou pelo cadastro do cliente).
  const directContractIds = Array.from(
    new Set(
      [...sales.map((s: any) => s.contract_id), ...lavajato.map((o: any) => o.contract_id)].filter(
        Boolean,
      ) as string[],
    ),
  );
  const customerIdsWithoutContract = Array.from(
    new Set(
      [
        ...sales.filter((s: any) => !s.contract_id).map((s: any) => s.customer_id),
        ...lavajato.filter((o: any) => !o.contract_id).map((o: any) => o.customer_id),
      ].filter(Boolean) as string[],
    ),
  );
  const contractIdsByCustomer: Record<string, string[]> = {};
  if (customerIdsWithoutContract.length > 0) {
    const { data: links } = await supabase
      .from("company_commercial_contract_customers")
      .select("contract_id, customer_id")
      .in("customer_id", customerIdsWithoutContract);
    ((links || []) as any[]).forEach((l) => {
      if (!l.contract_id || !l.customer_id) return;
      if (!contractIdsByCustomer[l.customer_id]) contractIdsByCustomer[l.customer_id] = [];
      if (!contractIdsByCustomer[l.customer_id].includes(l.contract_id)) {
        contractIdsByCustomer[l.customer_id].push(l.contract_id);
      }
    });
  }
  const linkedContractIds = Array.from(new Set(Object.values(contractIdsByCustomer).flat()));
  const contractIds = Array.from(new Set([...directContractIds, ...linkedContractIds]));
  const contractInfoById: Record<string, ContractInfo> = {};
  if (contractIds.length > 0) {
    const { data: contracts } = await supabase
      .from("company_commercial_contracts")
      .select(
        "id, company_id, contract_number, title, counterparty_name, counterparty_document, customer_id, status",
      )
      .in("id", contractIds);
    const contractCompanyIds = Array.from(
      new Set(((contracts || []) as any[]).map((c) => c.company_id).filter(Boolean)),
    ) as string[];
    const companyNameById: Record<string, string> = {};
    if (contractCompanyIds.length > 0) {
      const { data: companies } = await supabase
        .from("companies")
        .select("id, nome_fantasia, razao_social")
        .in("id", contractCompanyIds);
      ((companies || []) as any[]).forEach((co) => {
        companyNameById[co.id] = co.nome_fantasia || co.razao_social || "";
      });
    }
    ((contracts || []) as any[]).forEach((c) => {
      contractInfoById[c.id] = {
        company_id: c.company_id || null,
        company_name: companyNameById[c.company_id] || null,
        contract_number: c.contract_number || null,
        title: c.title || null,
        counterparty_name: c.counterparty_name || null,
        counterparty_document: c.counterparty_document || null,
        customer_id: c.customer_id || null,
        status: c.status || null,
      };
    });
  }

  const salesEnriched = sales.map((s: any) =>
    enrichWithContract(s, contractIdsByCustomer, contractInfoById),
  );
  const lavEnriched = lavajato.map((o: any) =>
    enrichWithContract(o, contractIdsByCustomer, contractInfoById),
  );
  const lavBySaleEnriched: Record<string, any> = {};
  lavEnriched.forEach((o: any) => {
    if (o.sale_id) lavBySaleEnriched[o.sale_id] = o;
  });

  const saleGroups = buildSaleGroups(salesEnriched, lavBySaleEnriched);
  const linkedSaleIds = new Set(salesEnriched.map((s: any) => s.id));
  const standaloneLav = lavEnriched.filter((o: any) => !o.sale_id || !linkedSaleIds.has(o.sale_id));
  const lavGroups = buildLavajatoGroups(standaloneLav);
  const storeGroups = groupOrders(storeOrders);

  return mergeGroups(storeGroups, saleGroups, lavGroups);
}
