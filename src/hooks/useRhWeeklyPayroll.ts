import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { RhEmployee, RhLavaOrder, RhSale, RhSalesperson, RhWeeklyPayment } from "@/lib/rh-payroll";

const PAGE = 500;

const fetchAll = async <T,>(build: (from: number, to: number) => any): Promise<T[]> => {
  const rows: T[] = [];
  for (let page = 0; ; page++) {
    const { data, error } = await build(page * PAGE, page * PAGE + PAGE - 1);
    if (error) throw error;
    rows.push(...((data || []) as T[]));
    if (!data || data.length < PAGE) break;
  }
  return rows;
};

export const useRhWeeklyPayrollData = (companyId: string | undefined, weekStart: string, weekEnd: string) => {
  const employeesQuery = useQuery({
    queryKey: ["rh-weekly-employees", companyId],
    enabled: !!companyId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("employees")
        .select("id, nome, cargo, departamento, is_seller, tem_diaria, valor_diaria, diaria_presenca_modo, user_id, status")
        .eq("company_id", companyId!)
        .eq("status", "ativo")
        .order("nome");
      if (error) throw error;
      return (data || []) as unknown as RhEmployee[];
    },
  });

  const salespeopleQuery = useQuery({
    queryKey: ["rh-weekly-salespeople", companyId],
    enabled: !!companyId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_salespeople")
        .select("id, nome, comissao_percentual, user_id, ativo")
        .eq("company_id", companyId!)
        .eq("ativo", true)
        .order("nome");
      if (error) throw error;
      return (data || []) as unknown as RhSalesperson[];
    },
  });

  const salesQuery = useQuery({
    queryKey: ["rh-weekly-sales", companyId, weekStart, weekEnd],
    enabled: !!companyId,
    queryFn: async () => {
      const startIso = `${weekStart}T00:00:00-03:00`;
      const endDate = new Date(`${weekEnd}T00:00:00-03:00`);
      endDate.setDate(endDate.getDate() + 1);
      const endIso = endDate.toISOString();
      return fetchAll<RhSale>((from, to) =>
        (supabase as any)
          .from("sales")
          .select("id, total, comissao_valor, salesperson_id, sold_by, status, created_at, customer_name")
          .eq("company_id", companyId!)
          .gte("created_at", startIso)
          .lt("created_at", endIso)
          .order("created_at")
          .order("id")
          .range(from, to)
      );
    },
  });

  const lavaQuery = useQuery({
    queryKey: ["rh-weekly-lava", companyId, weekStart, weekEnd],
    enabled: !!companyId,
    queryFn: async () => {
      const startIso = `${weekStart}T00:00:00-03:00`;
      const endDate = new Date(`${weekEnd}T00:00:00-03:00`);
      endDate.setDate(endDate.getDate() + 1);
      const endIso = endDate.toISOString();
      return fetchAll<RhLavaOrder>((from, to) =>
        (supabase as any)
          .from("lavajato_orders")
          .select("id, fim_at, washer_employee_id, washer_name, washer_commission_amount, lavajato_order_items(tipo, executor_employee_id, executor_name, executor_commission_amount)")
          .eq("company_id", companyId!)
          .in("status", ["aguardando_retirada", "finalizada"])
          .gte("fim_at", startIso)
          .lt("fim_at", endIso)
          .order("fim_at")
          .order("id")
          .range(from, to)
      );
    },
  });

  const paymentsQuery = useQuery({
    queryKey: ["rh-weekly-payments", companyId, weekStart],
    enabled: !!companyId,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("rh_weekly_payments")
        .select("*")
        .eq("company_id", companyId!)
        .eq("week_start", weekStart);
      if (error) throw error;
      return (data || []) as RhWeeklyPayment[];
    },
  });

  return {
    employees: employeesQuery.data || [],
    salespeople: salespeopleQuery.data || [],
    sales: salesQuery.data || [],
    lavaOrders: lavaQuery.data || [],
    payments: paymentsQuery.data || [],
    isLoading:
      employeesQuery.isLoading ||
      salespeopleQuery.isLoading ||
      salesQuery.isLoading ||
      lavaQuery.isLoading ||
      paymentsQuery.isLoading,
  };
};
