import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { differenceInDays, isPast, parseISO, startOfDay } from "date-fns";
import { useMemo } from "react";

export interface TaxPendency {
  recordId: string;
  taxId: string;
  taxName: string;
  dueDate: Date;
  isOverdue: boolean;
  isExpiringSoon: boolean; // next 5 days
  daysOverdue: number;
  daysUntilDue: number;
  anoMes: string;
  amount: number;
}

export function useClientTaxPendencies(companyId: string | undefined, year: string) {
  // 1. Fetch company taxes
  const { data: companyTaxes } = useQuery({
    queryKey: ["client-taxes-config", companyId],
    queryFn: async () => {
      if (!companyId) return [];
      const { data, error } = await supabase
        .from("company_taxes")
        .select("*, tax_catalog(*)")
        .eq("company_id", companyId)
        .eq("habilitado", true);
      if (error) throw error;
      return data;
    },
    enabled: !!companyId,
  });

  // 2. Fetch tax documents
  const { data: taxDocs } = useQuery({
    queryKey: ["client-tax-docs-pendencies", companyId, year],
    queryFn: async () => {
      if (!companyId) return [];
      
      const { data: docs, error: docsError } = await supabase
        .from("company_tax_documents")
        .select("*, competences(ano_mes)")
        .eq("company_id", companyId);
      
      if (docsError) throw docsError;
      
      // Filter by year manually to ensure we catch all
      return docs.filter(doc => {
        const anoMes = (doc as any).competencia_ref || doc.competences?.ano_mes || doc.created_at;
        return anoMes?.startsWith(year);
      });
    },
    enabled: !!companyId,
  });

  const pendencies = useMemo(() => {
    if (!taxDocs || !companyTaxes) return [];

    const today = startOfDay(new Date());

    return taxDocs
      .filter(doc => !doc.pago && !doc.sem_imposto && !doc.client_informed_payment)
      .map(doc => {
        const config = companyTaxes.find(ct => ct.tax_id === doc.tax_id);
        if (!config) return null;

        const catalog = config.tax_catalog;
        const dueDay = config.vencimento_especifico || catalog?.vencimento_padrao || 20;
        const periodicidade = catalog?.periodicidade || 'mensal';
        const anoMes = (doc as any).competencia_ref || doc.competences?.ano_mes;

        if (!anoMes) return null;

        const [y, m] = anoMes.split("-").map(Number);
        let dueMonth = m;
        let dueYear = y;

        if (periodicidade === 'trimestral') {
          dueMonth = Math.ceil(m / 3) * 3;
        }

        const dueDate = doc.data_vencimento
          ? startOfDay(new Date(`${doc.data_vencimento}T00:00:00`))
          : startOfDay(new Date(dueYear, dueMonth - 1, dueDay));
        const isOverdue = isPast(dueDate) && dueDate < today;
        const daysDiff = differenceInDays(dueDate, today);

        return {
          recordId: doc.id,
          taxId: doc.tax_id,
          taxName: catalog?.nome || "Imposto",
          dueDate,
          isOverdue,
          isExpiringSoon: !isOverdue && daysDiff <= 5 && daysDiff >= 0,
          daysOverdue: isOverdue ? Math.abs(daysDiff) : 0,
          daysUntilDue: !isOverdue ? daysDiff : 0,
          anoMes,
          amount: Number((doc as any).valor_apurado) || 0,
        };
      })
      .filter(Boolean) as TaxPendency[];
  }, [taxDocs, companyTaxes]);

  const stats = useMemo(() => {
    const overdue = pendencies.filter(p => p.isOverdue);
    const expiringSoon = pendencies.filter(p => p.isExpiringSoon);
    
    return {
      totalPending: pendencies.length,
      overdueCount: overdue.length,
      expiringSoonCount: expiringSoon.length,
      hasOverdue: overdue.length > 0,
      hasExpiringSoon: expiringSoon.length > 0,
    };
  }, [pendencies]);

  const paidCount = useMemo(() => (taxDocs || []).filter(doc => doc.pago || doc.client_informed_payment).length, [taxDocs]);

  return { pendencies, stats, paidCount };
}
