import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

interface TaxDocument {
  id: string;
  competence_id: string;
  tax_id: string;
  guia_url: string | null;
  guia_nome: string | null;
  valor_apurado: number | null;
  observacao: string | null;
  pago: boolean | null;
  data_pagamento: string | null;
  comprovante_url: string | null;
  sem_imposto?: boolean | null;
  client_informed_payment?: boolean | null;
}

export interface OverdueTaxItem {
  competenceId: string;
  competenceAnoMes: string;
  taxId: string;
  doc: TaxDocument;
}

interface CompanyTax {
  tax_id: string;
  tax_catalog: {
    periodicidade: string;
    is_declaracao?: boolean | null;
  };
}

type CompetenceRow = { id: string; ano_mes: string };

async function fetchPreviousCompetences(companyId: string): Promise<CompetenceRow[]> {
  const result = await supabase
    .from("competences")
    .select("id, ano_mes")
    .eq("company_id", companyId);
  
  return (result.data || []) as CompetenceRow[];
}

async function fetchTaxDocuments(
  companyId: string,
  competenceIds: string[],
  taxIds: string[]
): Promise<TaxDocument[]> {
  if (competenceIds.length === 0 || taxIds.length === 0) return [];
  
  const result = await supabase
    .from("company_tax_documents")
    .select("*")
    .eq("company_id", companyId)
    .in("competence_id", competenceIds)
    .in("tax_id", taxIds);
  
  return (result.data || []) as TaxDocument[];
}

/**
 * Hook to fetch overdue taxes from previous months that haven't been paid
 */
export function useOverdueTaxes(
  companyId: string,
  currentAnoMes: string | undefined,
  companyTaxes: CompanyTax[] | undefined
) {
  return useQuery({
    queryKey: ["overdue-monthly-taxes", companyId, currentAnoMes],
    queryFn: async (): Promise<OverdueTaxItem[]> => {
      if (!currentAnoMes || !companyTaxes) return [];
      
      // Get all competences for this company
      const allCompetences = await fetchPreviousCompetences(companyId);
      
      // Filter manually for previous months
      const previousCompetences = allCompetences
        .filter(c => c.ano_mes < currentAnoMes)
        .sort((a, b) => b.ano_mes.localeCompare(a.ano_mes));
      
      if (previousCompetences.length === 0) return [];
      
      // Get monthly taxes (not annual)
      const monthlyTaxIds = companyTaxes
        .filter(ct => ct.tax_catalog.periodicidade !== "anual" && !ct.tax_catalog.is_declaracao)
        .map(ct => ct.tax_id);
      
      if (monthlyTaxIds.length === 0) return [];
      
      const competenceIds = previousCompetences.map(c => c.id);
      
      // Get all tax documents from previous competences
      const allDocs = await fetchTaxDocuments(companyId, competenceIds, monthlyTaxIds);
      
      const overdueItems: OverdueTaxItem[] = [];
      
      // Check each previous competence for unpaid taxes
      for (const prevComp of previousCompetences) {
        for (const taxId of monthlyTaxIds) {
          const doc = allDocs.find(
            (d) => d.competence_id === prevComp.id && d.tax_id === taxId
          );
          
          // Only include if there's a document with a guia but not paid and not sem_imposto
          // (we only want to show taxes that have been "worked on" but not resolved)
          if (doc && doc.guia_url && !doc.pago && !doc.sem_imposto && !doc.client_informed_payment) {
            overdueItems.push({
              competenceId: prevComp.id,
              competenceAnoMes: prevComp.ano_mes,
              taxId,
              doc,
            });
          }
        }
      }
      
      return overdueItems;
    },
    enabled: !!currentAnoMes && !!companyTaxes,
  });
}
