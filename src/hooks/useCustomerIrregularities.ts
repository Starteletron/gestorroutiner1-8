import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  findCustomerIrregularities,
  type CustomerIrregularity,
  type IrregularityCustomer,
  type IrregularityOrder,
  type IrregularityVehicle,
} from "@/lib/customer-irregularities";

const db = supabase as any;

/**
 * Cruza o cadastro de clientes com os veículos e lavagens do Lava-Jato para
 * apontar irregularidades (placas sem cliente, "cliente desconhecido",
 * telefone/documento inválido, duplicidades etc.).
 */
export function useCustomerIrregularities(
  companyId?: string | null,
  customers: IrregularityCustomer[] = [],
  includeLavaJato = true,
) {
  const vehiclesQuery = useQuery({
    queryKey: ["customer-irregularities-vehicles", companyId],
    enabled: !!companyId && includeLavaJato,
    retry: false,
    queryFn: async () => {
      const { data, error } = await db
        .from("lavajato_vehicles")
        .select("id, placa, customer_id, marca, modelo, ativo")
        .eq("company_id", companyId);
      if (error) return [] as IrregularityVehicle[];
      return (data || []) as IrregularityVehicle[];
    },
  });

  const ordersQuery = useQuery({
    queryKey: ["customer-irregularities-orders", companyId],
    enabled: !!companyId && includeLavaJato,
    retry: false,
    queryFn: async () => {
      const { data, error } = await db
        .from("lavajato_orders")
        .select("id, numero, placa, customer_id, cliente_nome, status, entrada_at")
        .eq("company_id", companyId)
        .order("entrada_at", { ascending: false })
        .limit(500);
      if (error) return [] as IrregularityOrder[];
      return (data || []) as IrregularityOrder[];
    },
  });

  const irregularities: CustomerIrregularity[] = useMemo(
    () =>
      findCustomerIrregularities({
        customers,
        vehicles: includeLavaJato ? vehiclesQuery.data || [] : [],
        orders: includeLavaJato ? ordersQuery.data || [] : [],
      }),
    [customers, vehiclesQuery.data, ordersQuery.data, includeLavaJato],
  );

  return {
    irregularities,
    isLoading: vehiclesQuery.isLoading || ordersQuery.isLoading,
  };
}
