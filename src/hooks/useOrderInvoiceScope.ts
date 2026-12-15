import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type OrderKind = "sale" | "store_order";

export interface OrderInvoiceAllocation {
  id: string;
  order_kind: OrderKind;
  order_key: string;
  item_id: string;
  issuer_company_id: string;
  issuer_company_name: string | null;
  quantity: number;
  amount: number;
  invoice_number: string | null;
  invoice_url: string | null;
  invoice_status: string | null;
  fiscal_invoice_id: string | null;
  created_at: string;
}

/** Notas já emitidas/anexadas para os itens de um pedido (atendimento parcial). */
export function useOrderInvoiceAllocations(orderKind: OrderKind, orderKey?: string | null) {
  return useQuery({
    queryKey: ["order-invoice-allocations", orderKind, orderKey],
    enabled: !!orderKey,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("order_invoice_allocations")
        .select("*")
        .eq("order_kind", orderKind)
        .eq("order_key", orderKey)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data || []) as OrderInvoiceAllocation[];
    },
  });
}

export interface IssuerCompany {
  id: string;
  nome: string;
  cnpj: string | null;
  is_matriz: boolean;
}

/** Matriz + filiais que podem emitir a nota do pedido. */
export function useIssuerCompanies(companyId?: string | null) {
  return useQuery({
    queryKey: ["issuer-companies", companyId],
    enabled: !!companyId,
    queryFn: async () => {
      const { data: branchIds } = await (supabase as any).rpc("get_company_branches", {
        p_company_id: companyId,
      });
      const ids = Array.from(
        new Set([
          String(companyId),
          ...((branchIds || []) as any[]).map((b: any) => String(b?.company_id ?? b?.id ?? b)),
        ]),
      ).filter(Boolean);
      const { data, error } = await supabase
        .from("companies")
        .select("id, nome_fantasia, razao_social, cnpj, matriz_id")
        .in("id", ids);
      if (error) throw error;
      return ((data || []) as any[]).map((c: any) => ({
        id: String(c.id),
        nome: c.nome_fantasia || c.razao_social || "Empresa",
        cnpj: c.cnpj ?? null,
        is_matriz: !c.matriz_id,
      })) as IssuerCompany[];
    },
  });
}

export interface OrderScopeItem {
  item_id: string;
  quantity: number;
  amount: number;
}

export interface OrderInvoiceScope {
  issuerCompanyId: string;
  issuerCompanyName: string;
  items: OrderScopeItem[];
}

/** Registra manualmente (nota anexada) quais itens foram faturados. */
export async function saveManualAllocations(params: {
  companyId: string;
  orderKind: OrderKind;
  orderKey: string;
  scope: OrderInvoiceScope;
  invoiceNumber: string;
  invoiceUrl?: string | null;
}) {
  const rows = params.scope.items
    .filter((i) => i.quantity > 0)
    .map((i) => ({
      company_id: params.companyId,
      issuer_company_id: params.scope.issuerCompanyId,
      issuer_company_name: params.scope.issuerCompanyName,
      order_kind: params.orderKind,
      order_key: params.orderKey,
      item_id: i.item_id,
      quantity: i.quantity,
      amount: i.amount,
      invoice_number: params.invoiceNumber,
      invoice_url: params.invoiceUrl ?? null,
      invoice_status: "manual",
    }));
  if (rows.length === 0) return;
  const { error } = await (supabase as any).from("order_invoice_allocations").insert(rows);
  if (error) throw error;
}
