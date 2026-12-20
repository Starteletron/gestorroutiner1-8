import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { fetchAllPages } from "@/hooks/useOfficeCompanies";
import { monthToCompetencia } from "@/lib/central-rules";
import { countsAsMovement, monthBounds } from "@/lib/fiscal-movement";
import { ultimos12Meses } from "@/lib/simulador/calculo";

export interface NotaSimulador {
  id: string;
  fonte: "sefaz" | "emitida" | "anexada";
  chave: string | null;
  numero: string | null;
  data: string | null;
  documento: string;
  natureza: "comercio" | "servicos";
  valor: number;
  status: string | null;
  contraparte: string | null;
}

export interface MesReceita {
  month: string;
  comercio: number;
  servicos: number;
  outras: number;
  notas: NotaSimulador[];
}

const ymd = (iso?: string | null) =>
  iso ? new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date(iso)) : null;

const docLabel = (model?: string | null) => (model === "65" ? "NFC-e" : model === "55" ? "NF-e" : model || "NF-e");

/**
 * Receitas da empresa por competência (AAAA-MM), segregadas em comércio e serviços,
 * a partir das notas fiscais já armazenadas (Central SEFAZ, notas emitidas e anexadas).
 * Notas de entrada/compra e canceladas não entram como receita própria.
 */
export function useSimuladorReceitas(companyId: string, competencia: string) {
  const meses = ultimos12Meses(competencia);
  const inicio = meses[0];
  const fim = competencia;
  const ok = !!companyId && /^\d{4}-\d{2}$/.test(competencia);

  return useQuery({
    queryKey: ["simulador-receitas", companyId, competencia],
    enabled: ok,
    queryFn: async () => {
      const db = supabase as any;
      const { start, end } = monthBounds(fim);
      const startIso = new Date(monthBounds(inicio).start).toISOString();
      const endIso = new Date(end).toISOString();
      const startDate = `${inicio}-01`;
      const endDate = end.slice(0, 10);
      const comps = [...meses, competencia].map((m) => monthToCompetencia(m) ?? "").filter(Boolean);

      const [sefaz, emitidas, anexadas] = await Promise.all([
        fetchAllPages<any>((from, to) =>
          db.from("sefaz_central_documents")
            .select("id, access_key, invoice_number, model, issued_at, issuer_name, receiver_name, operation, status, total, competencia")
            .eq("company_id", companyId)
            .eq("operation", "SAIDA")
            .or(`and(issued_at.gte.${startDate},issued_at.lt.${endDate}),and(issued_at.is.null,competencia.in.(${comps.join(",")}))`)
            .order("id").range(from, to)),
        fetchAllPages<any>((from, to) =>
          db.from("fiscal_invoices")
            .select("id, access_key, invoice_type, invoice_number, receiver_name, amount, issued_on, authorized_at, status")
            .eq("company_id", companyId).eq("status", "authorized").is("canceled_at", null).is("cancel_justification", null)
            .or(`and(issued_on.gte.${startIso},issued_on.lt.${endIso}),and(issued_on.is.null,authorized_at.gte.${startIso},authorized_at.lt.${endIso})`)
            .order("id").range(from, to)),
        fetchAllPages<any>((from, to) =>
          db.from("company_unsolicited_invoices")
            .select("id, descricao, numero_nota, valor_total, data_emissao, tipo_fiscal, tipo_operacao")
            .eq("company_id", companyId).eq("tipo_operacao", "saida")
            .gte("data_emissao", startDate).lt("data_emissao", endDate).order("id").range(from, to)),
      ]);

      const notas: NotaSimulador[] = [];
      for (const d of sefaz) {
        if (!countsAsMovement(d.status)) continue;
        const data = d.issued_at ?? null;
        const mes = data ? data.slice(0, 7) : (d.competencia && /^\d{6}$/.test(d.competencia) ? `${d.competencia.slice(2)}-${d.competencia.slice(0, 2)}` : null);
        if (!mes) continue;
        notas.push({
          id: `sefaz-${d.id}`, fonte: "sefaz", chave: d.access_key, numero: d.invoice_number, data,
          documento: docLabel(d.model), natureza: "comercio", valor: Number(d.total ?? 0),
          status: d.status ?? null, contraparte: d.receiver_name ?? null,
        });
      }
      for (const d of emitidas) {
        const data = ymd(d.issued_on ?? d.authorized_at);
        const mes = data?.slice(0, 7);
        if (!mes) continue;
        const servico = d.invoice_type === "serviceInvoice";
        notas.push({
          id: `emi-${d.id}`, fonte: "emitida", chave: d.access_key, numero: d.invoice_number, data,
          documento: servico ? "NFS-e" : "NF-e", natureza: servico ? "servicos" : "comercio",
          valor: Number(d.amount ?? 0), status: "authorized", contraparte: d.receiver_name ?? null,
        });
      }
      for (const d of anexadas) {
        const data = d.data_emissao ?? null;
        if (!data) continue;
        notas.push({
          id: `anx-${d.id}`, fonte: "anexada", chave: null, numero: d.numero_nota, data,
          documento: "Anexo", natureza: d.tipo_fiscal === "servico" ? "servicos" : "comercio",
          valor: Number(d.valor_total ?? 0), status: "autorizada", contraparte: d.descricao ?? null,
        });
      }

      // Deduplica pela chave de acesso (vale a primeira fonte) e agrupa por mês.
      const vistos = new Set<string>();
      const porMes = new Map<string, MesReceita>();
      for (const m of [...meses, competencia]) porMes.set(m, { month: m, comercio: 0, servicos: 0, outras: 0, notas: [] });
      for (const n of notas) {
        const chave = (n.chave ?? "").replace(/\D/g, "");
        if (chave.length === 44) {
          if (vistos.has(chave)) continue;
          vistos.add(chave);
        }
        const mes = (n.data ?? "").slice(0, 7);
        const bucket = porMes.get(mes);
        if (!bucket) continue;
        bucket[n.natureza] += n.valor;
        bucket.notas.push(n);
      }
      const lista = [...porMes.values()].map((m) => ({
        ...m,
        comercio: Math.round(m.comercio * 100) / 100,
        servicos: Math.round(m.servicos * 100) / 100,
      }));
      return { meses: lista, notas };
    },
  });
}
