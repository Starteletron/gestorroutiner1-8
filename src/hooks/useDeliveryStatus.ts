import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";

export type DeliveryStatusKey =
  | "pendente"
  | "a_caminho"
  | "entregue"
  | "cancelada";

export interface DeliveryStatusInfo {
  key: DeliveryStatusKey;
  label: string;
  color: string;
}

/**
 * Normalizes any legacy/raw value stored in pdv_deliveries.status
 * into one of the four real lifecycle states.
 */
export const normalizeDeliveryStatus = (raw?: string | null): DeliveryStatusKey => {
  const s = (raw || "").toLowerCase();
  const map: Record<string, DeliveryStatusKey> = {
    // pending / created
    venda: "pendente",
    pendente: "pendente",
    aguardando_pagamento: "pendente",
    venda_confirmada: "pendente",
    confirmado: "pendente",
    nf_emitida: "pendente",
    processando: "pendente",
    em_separacao: "pendente",
    // on the way / ready
    a_caminho: "a_caminho",
    em_rota: "a_caminho",
    em_transito: "a_caminho",
    enviado: "a_caminho",
    pronto_retirada: "a_caminho",
    // done
    entregue: "entregue",
    retirado: "entregue",
    finalizado: "entregue",
    // cancelled
    cancelada: "cancelada",
    cancelado: "cancelada",
  };
  return map[s] || "pendente";
};

export const getDeliveryStatusInfo = (
  raw: string | null | undefined,
  isRetirada: boolean
): DeliveryStatusInfo => {
  const key = normalizeDeliveryStatus(raw);
  const labels: Record<DeliveryStatusKey, string> = {
    pendente: "Aguardando saída",
    a_caminho: isRetirada ? "Pronto para retirada" : "A caminho",
    entregue: isRetirada ? "Retirado" : "Entregue",
    cancelada: "Cancelado",
  };
  const colors: Record<DeliveryStatusKey, string> = {
    pendente: "#f59e0b",
    a_caminho: "#3b82f6",
    entregue: "#22c55e",
    cancelada: "#ef4444",
  };
  return { key, label: labels[key], color: colors[key] };
};

export const useDeliveryHistory = (deliveryId?: string | null) =>
  useQuery({
    queryKey: ["pdv-delivery-history", deliveryId],
    queryFn: async () => {
      if (!deliveryId) return [];
      const { data, error } = await supabase
        .from("pdv_delivery_history")
        .select("id, status, observacao, created_at")
        .eq("delivery_id", deliveryId)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data || [];
    },
    enabled: !!deliveryId,
  });

interface UpdateArgs {
  deliveryId: string;
  saleId?: string | null;
  status: DeliveryStatusKey;
  observacao?: string | null;
}

/**
 * Advances a delivery to a new lifecycle status:
 * updates pdv_deliveries, records history and deducts stock on dispatch
 * (same rules used by the PDV Entregas screen).
 */
export const useUpdateDeliveryStatus = () => {
  const { selectedCompany } = useClient();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ deliveryId, saleId, status, observacao }: UpdateArgs) => {
      const updates: Record<string, unknown> = { status };
      if (status === "entregue") updates.data_entregue = new Date().toISOString();

      const { error } = await supabase
        .from("pdv_deliveries")
        .update(updates as never)
        .eq("id", deliveryId);
      if (error) throw error;

      // Leaving the warehouse deducts stock
      if (status === "a_caminho" && saleId && selectedCompany?.id) {
        const { data: saleItems, error: itemsError } = await supabase
          .from("sale_items")
          .select("product_id, quantity, products(is_service)")
          .eq("sale_id", saleId);
        if (itemsError) throw itemsError;

        const movements = (saleItems || [])
          .filter((item: any) => item.product_id && !item.products?.is_service)
          .map((item: any) => ({
            company_id: selectedCompany.id,
            product_id: item.product_id,
            type: "venda" as const,
            quantity: -Number(item.quantity || 0),
            reference_id: saleId,
            created_by: user?.id,
          }));

        if (movements.length > 0) {
          const { error: stockError } = await supabase
            .from("stock_movements")
            .insert(movements as never);
          if (stockError) throw stockError;
        }
      }

      if (status === "cancelada" && saleId) {
        await supabase.from("sales").update({ status: "cancelada" } as never).eq("id", saleId);
      }

      await supabase.from("pdv_delivery_history").insert({
        delivery_id: deliveryId,
        status,
        observacao: observacao || null,
        created_by: user?.id,
      } as never);

      return status;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["logistica-deliveries"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-deliveries"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-delivery-history"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-products"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-products-stock"] });
      toast.success("Etapa atualizada!");
    },
    onError: (err: any) => {
      toast.error("Erro ao atualizar etapa: " + (err?.message || ""));
    },
  });
};
