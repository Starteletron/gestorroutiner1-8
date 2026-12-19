import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { fetchAllPages } from "@/hooks/useOfficeCompanies";
import { docModelLabel } from "@/lib/central-rules";
import {
  competenciaYmd, competenciasBetween, countsAsMovement, issuedKind, manualKind, mergeInvoiceRows, monthRange, sefazKind, type InvoiceRow,
} from "@/lib/fiscal-movement";

const ymd = (iso?: string | null) =>
  iso ? new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date(iso)) : null;

/** Todas as notas da empresa (compra, venda e serviço) emitidas entre dois meses (AAAA-MM). */
export function useFiscalInvoiceHistory(companyId: string, fromMonth: string, toMonth: string) {
  const ok = /^\d{4}-\d{2}$/.test(fromMonth) && /^\d{4}-\d{2}$/.test(toMonth);
  return useQuery({
    queryKey: ["fiscal-invoice-history", companyId, fromMonth, toMonth],
    enabled: !!companyId && ok,
    queryFn: async () => {
      const r = monthRange(fromMonth, toMonth);
      const s = new Date(r.start).toISOString(), e = new Date(r.end).toISOString();
      const comps = competenciasBetween(fromMonth, toMonth);
      const db = supabase as any;
      const [sefaz, inbound, issued, manual] = await Promise.all([
        // Notas capturadas pelo robô na Central SEFAZ: pela data de emissão ou pela competência.
        fetchAllPages<any>((from, to) =>
          db.from("sefaz_central_documents")
            .select("id, access_key, xml_path, invoice_number, model, issued_at, issuer_name, receiver_name, operation, status, total, competencia, created_at")
            .eq("company_id", companyId)
            .or(`and(issued_at.gte.${r.startDate},issued_at.lt.${r.endExclusive}),competencia.in.(${comps.join(",")})`)
            .order("id").range(from, to)),
        fetchAllPages<any>((from, to) =>
          db.from("inbound_invoices").select("id, access_key, numero, emitente_nome, emissao, valor_total, status, pdf_url")
            .eq("company_id", companyId).gte("emissao", s).lt("emissao", e).order("id").range(from, to)),
        fetchAllPages<any>((from, to) =>
          db.from("fiscal_invoices").select("id, access_key, invoice_type, invoice_number, receiver_name, amount, issued_on, authorized_at, pdf_url")
            .eq("company_id", companyId).eq("status", "authorized").is("canceled_at", null).is("cancel_justification", null)
            .or(`and(issued_on.gte.${s},issued_on.lt.${e}),and(issued_on.is.null,authorized_at.gte.${s},authorized_at.lt.${e})`)
            .order("id").range(from, to)),
        fetchAllPages<any>((from, to) =>
          db.from("company_unsolicited_invoices").select("id, descricao, numero_nota, valor_total, arquivo_url, data_emissao, tipo_fiscal, tipo_operacao")
            .eq("company_id", companyId).gte("data_emissao", r.startDate).lt("data_emissao", r.endExclusive).order("id").range(from, to)),
      ]);
      const rows: InvoiceRow[] = [
        ...sefaz.filter((d) => countsAsMovement(d.status)).map((d): InvoiceRow => ({
          id: `sefaz-${d.id}`, source: "sefaz", kind: sefazKind(d.operation),
          date: d.issued_at ?? competenciaYmd(d.competencia) ?? d.created_at ?? null, number: d.invoice_number,
          doc: docModelLabel(d.model), party: d.operation === "ENTRADA" ? d.issuer_name : d.receiver_name, key: d.access_key,
          value: Number(d.total ?? 0), file: d.xml_path, status: d.status ?? null,
        })),
        ...inbound.filter((d) => countsAsMovement(d.status)).map((d): InvoiceRow => ({
          id: `rec-${d.id}`, source: "recebida", kind: "compras", date: ymd(d.emissao), number: d.numero, doc: "NF-e",
          party: d.emitente_nome, key: d.access_key, value: Number(d.valor_total ?? 0), file: d.pdf_url, status: d.status ?? null,
        })),
        ...issued.map((d): InvoiceRow => ({
          id: `emi-${d.id}`, source: "emitida", kind: issuedKind(d.invoice_type), date: ymd(d.issued_on ?? d.authorized_at),
          number: d.invoice_number, doc: d.invoice_type === "serviceInvoice" ? "NFS-e" : "NF-e", party: d.receiver_name,
          key: d.access_key, value: Number(d.amount ?? 0), file: d.pdf_url, status: "authorized",
        })),
        ...manual.map((d): InvoiceRow => ({
          id: `anx-${d.id}`, source: "anexada", kind: manualKind(d.tipo_fiscal, d.tipo_operacao), date: d.data_emissao,
          number: d.numero_nota, doc: "Anexo", party: d.descricao, key: null, value: Number(d.valor_total ?? 0), file: d.arquivo_url,
        })),
      ];
      return mergeInvoiceRows(rows);
    },
  });
}
