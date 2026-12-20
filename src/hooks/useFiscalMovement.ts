import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { fetchAllPages } from "@/hooks/useOfficeCompanies";
import { monthToCompetencia } from "@/lib/central-rules";
import {
  countsAsMovement, issuedKind, manualKind, monthBounds, movementSummary, previousMonth, sefazKind, type MovementNote,
} from "@/lib/fiscal-movement";

/**
 * Notas fiscais da empresa na competência ANTERIOR à competência trabalhada (AAAA-MM),
 * contadas por tipo de movimentação. Ex.: competência 2026-12 → busca 2026-11;
 * competência 2027-01 → busca 2026-12.
 */
export function useFiscalMovement(companyId: string, competenciaTrabalhada: string) {
  const anoMes = previousMonth(competenciaTrabalhada);
  return useQuery({
    queryKey: ["fiscal-movement", companyId, anoMes],
    enabled: !!companyId && /^\d{4}-\d{2}$/.test(anoMes),
    queryFn: async () => {
      const { start, end } = monthBounds(anoMes);
      const s = new Date(start).toISOString(), e = new Date(end).toISOString();
      const startDate = start.slice(0, 10), endDate = end.slice(0, 10);
      const competencia = monthToCompetencia(anoMes);
      const db = supabase as any;
      const [sefaz, inbound, issued, manual] = await Promise.all([
        // Notas capturadas pelo robô na Central SEFAZ: pela data de emissão do documento
        // (competência de emissão); só cai para a competência gravada quando não há emissão.
        fetchAllPages<{ access_key: string | null; operation: string | null; status: string | null; total: number | null }>((from, to) =>
          db.from("sefaz_central_documents").select("access_key, operation, status, total")
            .eq("company_id", companyId)
            .or(`and(issued_at.gte.${startDate},issued_at.lt.${endDate}),and(issued_at.is.null,competencia.eq.${competencia})`)
            .order("id").range(from, to)),
        fetchAllPages<{ access_key: string | null; status: string | null; valor_total: number | null }>((from, to) =>
          db.from("inbound_invoices").select("access_key, status, valor_total")
            .eq("company_id", companyId).gte("emissao", s).lt("emissao", e).order("id").range(from, to)),
        fetchAllPages<{ access_key: string | null; invoice_type: string | null; amount: number | null }>((from, to) =>
          db.from("fiscal_invoices").select("access_key, invoice_type, amount")
            .eq("company_id", companyId).eq("status", "authorized").is("canceled_at", null).is("cancel_justification", null)
            .or(`and(issued_on.gte.${s},issued_on.lt.${e}),and(issued_on.is.null,authorized_at.gte.${s},authorized_at.lt.${e})`)
            .order("id").range(from, to)),
        fetchAllPages<{ tipo_fiscal: string | null; tipo_operacao: string | null; valor_total: number | null }>((from, to) =>
          db.from("company_unsolicited_invoices").select("tipo_fiscal, tipo_operacao, valor_total")
            .eq("company_id", companyId).eq("competencia", anoMes).order("id").range(from, to)),
      ]);
      const sefazValid = sefaz.filter((d) => countsAsMovement(d.status));
      const notes: MovementNote[] = [
        ...sefazValid.map((d) => ({ key: d.access_key, kind: sefazKind(d.operation), value: d.total })),
        // Notas recebidas de fornecedores (emitidas contra o CNPJ da empresa).
        ...inbound.filter((d) => countsAsMovement(d.status)).map((d) => ({ key: d.access_key, kind: "compras" as const, value: d.valor_total })),
        ...issued.map((d) => ({ key: d.access_key, kind: issuedKind(d.invoice_type), value: d.amount })),
        ...manual.map((d) => ({ key: null, kind: manualKind(d.tipo_fiscal, d.tipo_operacao), value: d.valor_total })),
      ];
      return { ...movementSummary(notes), sefazCount: sefazValid.length, anoMes, competenciaTrabalhada };
    },
  });
}
