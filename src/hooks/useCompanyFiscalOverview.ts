import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { format, parseISO } from "date-fns";
import type { ExtendedPendency } from "@/components/app/fiscal/PendenciesDashboard";
import {
  installmentDueDate,
  installmentDocumentCompetence,
  resolveInstallmentPaymentStatus,
} from "@/lib/installment-status";

const sel = (s: string): string => s;

// Pendências mudam a partir de outras telas (DP, área do cliente): sempre busca dados atuais ao abrir/voltar à tela.
const LIVE_QUERY = { staleTime: 0, refetchOnMount: "always" as const, refetchOnWindowFocus: true };

interface TaxCatalog {
  id: string;
  nome: string;
  codigo: string | null;
  tipo: string | null;
  periodicidade: string | null;
  is_declaracao: boolean | null;
  vencimento_padrao: number | null;
}

interface CompanyTaxRow {
  tax_id: string;
  vencimento_especifico: number | null;
  tax_catalog: TaxCatalog | null;
}

interface TaxDocRow {
  id: string;
  competence_id: string;
  tax_id: string;
  guia_url: string | null;
  valor_apurado: number | null;
  observacao: string | null;
  pago: boolean | null;
  data_pagamento: string | null;
  comprovante_url: string | null;
  sem_imposto: boolean | null;
  client_informed_payment: boolean | null;
}

interface DpTaxTaskRow {
  id: string;
  titulo: string;
  observacao: string | null;
  competence_id: string;
  concluido_em: string | null;
  competences: { ano_mes: string } | null;
}

interface InstallmentRow {
  id: string;
  descricao: string;
  orgao: string | null;
  tipo: string | null;
  total_parcelas: number;
  parcelas_pagas: number | null;
  valor_parcela: number;
  dia_vencimento: number | null;
  data_inicio: string;
  status: string;
  numero_processo: string | null;
  created_at: string;
}

interface InstallmentPaymentRow {
  id: string;
  installment_id: string;
  numero_parcela: number;
  valor: number | null;
  data_vencimento: string | null;
  data_pagamento: string | null;
  status: string | null;
  comprovante_url: string | null;
}

interface InstallmentDocRow {
  id: string;
  installment_id: string;
  competence_id: string;
  arquivo_url: string | null;
  comprovante_url: string | null;
  pago: boolean | null;
  data_pagamento: string | null;
  data_vencimento: string | null;
  competencia_ref: string | null;
  client_informed_payment: boolean | null;
  competence?: { ano_mes: string | null } | null;
  updated_at: string | null;
}

interface PendencyRow {
  id: string;
  tipo_pendencia: string;
  orgao: string;
  competencia: string;
  tributo: string;
  valor: number;
  situacao: string;
  observacoes: string | null;
  numero_nota: string | null;
  valor_nota: number | null;
  pode_parcelar: boolean | null;
  arquivo_url: string | null;
  comprovante_url: string | null;
  client_informed_payment: boolean | null;
  data_pagamento: string | null;
  data_vencimento: string | null;
  created_at: string;
}

function orgaoFromTaxTipo(tipo?: string | null) {
  const t = (tipo || "").toLowerCase();
  if (t === "estadual") return "estado";
  if (t === "municipal") return "prefeitura";
  return "receita_federal";
}

function toISODate(d: Date) {
  return format(d, "yyyy-MM-dd");
}

const LEGACY_MONTHS: Record<string, string> = {
  jan: "01", fev: "02", mar: "03", abr: "04", mai: "05", jun: "06",
  jul: "07", ago: "08", set: "09", out: "10", nov: "11", dez: "12",
};

function normalizeCompetence(value?: string | null) {
  if (!value) return "";
  const isoMatch = value.match(/^(\d{4})-(\d{2})/);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}`;
  const legacyMatch = value.trim().toLowerCase().match(/^([a-zç]{3})\/(\d{2})$/);
  const month = legacyMatch ? LEGACY_MONTHS[legacyMatch[1]] : undefined;
  return legacyMatch && month ? `20${legacyMatch[2]}-${month}` : value;
}

export interface FiscalOverviewOptions {
  /** "yyyy" to filter by year, or "all" */
  year?: string;
}

export function useCompanyFiscalOverview(
  companyId: string | undefined,
  options: FiscalOverviewOptions = {}
) {
  const year = options.year ?? "all";

  const { data: pendencies, isLoading: loadingPendencies } = useQuery({
    queryKey: ["fiscal-pendencies", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("fiscal_pendencies")
        .select(sel("*"))
        .eq("company_id", companyId!)
        .order("created_at", { ascending: false })
        .returns<PendencyRow[]>();
      if (error) throw error;
      return data || [];
    },
    enabled: !!companyId,
    ...LIVE_QUERY,
  });

  const { data: competences } = useQuery({
    queryKey: ["fiscal-overview-competences", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("competences")
        .select(sel("id, ano_mes"))
        .eq("company_id", companyId!)
        .returns<{ id: string; ano_mes: string }[]>();
      if (error) throw error;
      return data || [];
    },
    enabled: !!companyId,
    ...LIVE_QUERY,
  });

  const { data: companyTaxes } = useQuery({
    queryKey: ["fiscal-overview-company-taxes", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_taxes")
        .select(
          sel(
            "tax_id, vencimento_especifico, tax_catalog:tax_id (id, nome, codigo, tipo, periodicidade, is_declaracao, vencimento_padrao)"
          )
        )
        .eq("company_id", companyId!)
        .eq("habilitado", true)
        .returns<CompanyTaxRow[]>();
      if (error) throw error;
      return data || [];
    },
    enabled: !!companyId,
    ...LIVE_QUERY,
  });

  // Catálogo de impostos de folha: permite exibir guias do DP mesmo sem o imposto habilitado
  const { data: folhaCatalog } = useQuery({
    queryKey: ["fiscal-overview-folha-catalog"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tax_catalog")
        .select("id, nome, codigo, tipo, periodicidade, is_declaracao, vencimento_padrao")
        .eq("tipo", "folha");
      if (error) throw error;
      return (data || []) as any[];
    },
    staleTime: 10 * 60 * 1000,
  });

  const { data: taxDocs } = useQuery({
    queryKey: ["fiscal-overview-tax-docs", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_tax_documents")
        .select(sel("*"))
        .eq("company_id", companyId!)
        .returns<TaxDocRow[]>();
      if (error) throw error;
      return data || [];
    },
    enabled: !!companyId,
    ...LIVE_QUERY,
  });

  const { data: dpTaxTasks } = useQuery({
    queryKey: ["fiscal-overview-dp-tax-tasks", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("competence_tasks")
        .select(sel("id, titulo, observacao, competence_id, concluido_em, competences(ano_mes)"))
        .eq("company_id", companyId!)
        .eq("departamento", "dp")
        .not("observacao", "is", null)
        .returns<DpTaxTaskRow[]>();
      if (error) throw error;
      return data || [];
    },
    enabled: !!companyId,
    ...LIVE_QUERY,
  });

  const { data: installments } = useQuery({
    queryKey: ["fiscal-overview-installments", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_installments")
        .select(sel("*"))
        .eq("company_id", companyId!)
        .returns<InstallmentRow[]>();
      if (error) throw error;
      return data || [];
    },
    enabled: !!companyId,
    ...LIVE_QUERY,
  });

  const installmentIds = (installments || []).map((i) => i.id);

  const { data: installmentPayments } = useQuery({
    queryKey: ["fiscal-overview-installment-payments", companyId, installmentIds.length],
    queryFn: async () => {
      if (installmentIds.length === 0) return [];
      const { data, error } = await supabase
        .from("installment_payments")
        .select(sel("*"))
        .in("installment_id", installmentIds)
        .returns<InstallmentPaymentRow[]>();
      if (error) throw error;
      return data || [];
    },
    enabled: !!companyId && installmentIds.length > 0,
    ...LIVE_QUERY,
  });

  const { data: installmentDocs } = useQuery({
    queryKey: ["fiscal-overview-installment-docs", companyId, installmentIds.length],
    queryFn: async () => {
      if (installmentIds.length === 0) return [];
      const { data, error } = await supabase
        .from("installment_documents")
        .select(sel("id, installment_id, competence_id, arquivo_url, comprovante_url, pago, client_informed_payment, data_pagamento, data_vencimento, competencia_ref, updated_at, competence:competences(ano_mes)"))
        .in("installment_id", installmentIds)
        .order("updated_at", { ascending: false })
        .returns<InstallmentDocRow[]>();
      if (error) throw error;
      return data || [];
    },
    enabled: !!companyId && installmentIds.length > 0,
    ...LIVE_QUERY,
  });


  const items = useMemo<ExtendedPendency[]>(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const result: ExtendedPendency[] = [];

    // 1) Manual pendencies
    for (const p of pendencies || []) {
      const informed = p.situacao !== "pago" && !!p.client_informed_payment;
      const due = p.data_vencimento ? parseISO(p.data_vencimento) : null;
      if (due) due.setHours(0, 0, 0, 0);
      const dateDrivenStatus = due && ["em_aberto", "a_vencer"].includes(p.situacao)
        ? (due < today ? "em_aberto" : "a_vencer")
        : p.situacao;
      result.push({
        ...p,
        situacao: informed ? "informado" : dateDrivenStatus,
        origem: "manual",
        dueDate: p.data_vencimento,
        pago: p.situacao === "pago",
        clientInformedPayment: informed,
        dataPagamento: p.data_pagamento,
        comprovanteUrl: p.comprovante_url,
        isOverdueInstallment: false,
        isOverdueTax: false,
      });
    }

    // 2) Taxes
    const compById = new Map((competences || []).map((c) => [c.id, c.ano_mes]));
    const taxById = new Map((companyTaxes || []).map((ct) => [ct.tax_id, ct]));
    const catalogById = new Map((folhaCatalog || []).map((c) => [c.id, c]));
    const normalized = (value: string) =>
      value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const documentKeys = new Set(
      (taxDocs || []).map((doc) => `${doc.tax_id}|${doc.competence_id}`)
    );

    const syntheticTaxDocs: TaxDocRow[] = [];
    for (const task of dpTaxTasks || []) {
      const title = normalized(task.titulo || "");
      if (title.includes("relatorio") || title.includes("demonstrativo") || title.includes("demostrativo")) continue;

      const matchesCatalog = (catalog: any) => {
        if (!catalog) return false;
        const label = normalized(`${catalog.codigo || ""} ${catalog.nome || ""} ${catalog.tipo || ""}`);
        if (label.includes("fgts") && title.includes("fgts")) return true;
        if (label.includes("inss") && (title.includes("inss") || title.includes("dctf") || title.includes("gps"))) return true;
        if (label.includes("irrf") && title.includes("irrf")) return true;
        return normalized(catalog.nome || "").length >= 3 && title.includes(normalized(catalog.nome || ""));
      };
      let companyTax = (companyTaxes || []).find((candidate) => matchesCatalog(candidate.tax_catalog));
      if (!companyTax) {
        const exact = (folhaCatalog || []).find((c) => normalized(c.nome || "") === title);
        const cat = exact || (folhaCatalog || []).find((c) => matchesCatalog(c));
        if (cat) companyTax = { tax_id: cat.id, vencimento_especifico: null, tax_catalog: cat } as CompanyTaxRow;
      }
      if (!companyTax || documentKeys.has(`${companyTax.tax_id}|${task.competence_id}`)) continue;

      let attachment: { fileName?: string; fileUrl?: string; storagePath?: string } | null = null;
      try {
        attachment = JSON.parse(task.observacao || "null");
      } catch {
        attachment = null;
      }
      const guiaUrl = attachment?.storagePath || attachment?.fileUrl;
      if (!guiaUrl) continue;

      syntheticTaxDocs.push({
        id: `task-${task.id}`,
        competence_id: task.competence_id,
        tax_id: companyTax.tax_id,
        guia_url: guiaUrl,
        valor_apurado: null,
        observacao: null,
        pago: false,
        data_pagamento: null,
        comprovante_url: null,
        sem_imposto: false,
        client_informed_payment: false,
      });
    }

    for (const doc of [...(taxDocs || []), ...syntheticTaxDocs]) {
      let ct = taxById.get(doc.tax_id);
      if (!ct) {
        // Guias anexadas pelo DP para impostos não habilitados na empresa
        const cat = catalogById.get(doc.tax_id);
        if (!cat) continue;
        ct = { tax_id: cat.id, vencimento_especifico: null, tax_catalog: cat } as CompanyTaxRow;
      }
      const anoMes = (doc as any).competencia_ref || compById.get(doc.competence_id);
      if (!anoMes) continue;

      const catalog = ct.tax_catalog;
      const dueDay = ct.vencimento_especifico || catalog?.vencimento_padrao || 20;
      const [y, m] = anoMes.split("-").map(Number);
      let dueMonth = m;
      if ((catalog?.periodicidade || "mensal") === "trimestral") {
        dueMonth = Math.ceil(m / 3) * 3;
      }
      // Impostos de folha (FGTS/INSS/IRRF) da competência X vencem no mês seguinte
      if (catalog?.tipo === "folha") dueMonth += 1;
      const due = (doc as any).data_vencimento
        ? new Date(`${(doc as any).data_vencimento}T00:00:00`)
        : new Date(y, dueMonth - 1, dueDay);
      due.setHours(0, 0, 0, 0);

      const pago = !!doc.pago;
      const clientInformedPayment = !pago && !!doc.client_informed_payment;
      const situacao = doc.sem_imposto
        ? "sem_imposto"
        : pago
          ? "pago"
          : clientInformedPayment
            ? "informado"
            : due < today
              ? "em_aberto"
              : "a_vencer";
      const taxName = catalog?.nome || "Imposto";

      result.push({
        id: `tax-${doc.id}`,
        tipo_pendencia: "fiscal",
        orgao: orgaoFromTaxTipo(catalog?.tipo),
        competencia: anoMes,
        tributo: taxName,
        valor: Number(doc.valor_apurado || 0),
        situacao,
        observacoes: doc.observacao,
        numero_nota: null,
        valor_nota: null,
        pode_parcelar: true,
        arquivo_url: doc.guia_url,
        created_at: anoMes,
        origem: "imposto",
        dueDate: toISODate(due),
        pago,
        clientInformedPayment,
        semImposto: !!doc.sem_imposto,
        dataPagamento: doc.data_pagamento,
        comprovanteUrl: doc.comprovante_url,
        isOverdueInstallment: false,
        isOverdueTax: true,
        taxInfo: {
          taxId: doc.tax_id,
          taxName,
          competenceId: doc.competence_id,
          competenceAnoMes: anoMes,
          docId: doc.id,
          guiaUrl: doc.guia_url,
        },
      });
    }

    // 3) Installments
    const paymentsByInstallment = new Map<string, InstallmentPaymentRow[]>();
    for (const pay of installmentPayments || []) {
      const list = paymentsByInstallment.get(pay.installment_id) || [];
      list.push(pay);
      paymentsByInstallment.set(pay.installment_id, list);
    }

    // Guias anexadas por parcelamento + competência (yyyy-MM)
    const docByInstallmentComp = new Map<string, InstallmentDocRow>();
    for (const doc of installmentDocs || []) {
      const anoMes = installmentDocumentCompetence(doc) || compById.get(doc.competence_id);
      if (!anoMes) continue;
      const key = `${doc.installment_id}|${anoMes}`;
      if (!docByInstallmentComp.has(key)) docByInstallmentComp.set(key, doc);
    }

    for (const inst of installments || []) {
      const orgao = (inst.orgao || "outros").toLowerCase();
      const baseTributo = `Parcelamento ${inst.tipo || ""}`.trim();
      const registered = paymentsByInstallment.get(inst.id) || [];

      const pushItem = (args: {
        parcelaNum: number;
        valor: number;
        due: Date | null;
        pago: boolean;
        informado?: boolean;
        dataPagamento: string | null;
        comprovante: string | null;
        paymentId?: string | null;
      }) => {
        const { parcelaNum, valor, due, pago, informado = false, dataPagamento, comprovante, paymentId } = args;
        const anoMes = due ? format(due, "yyyy-MM") : inst.data_inicio.slice(0, 7);
        const doc = docByInstallmentComp.get(`${inst.id}|${anoMes}`);
        const guiaUrl = doc?.arquivo_url || null;
        const comprovanteUrl = comprovante || doc?.comprovante_url || null;
        const situacao = pago ? "pago" : informado ? "informado" : due && due < today ? "em_aberto" : "a_vencer";
        result.push({
          id: `installment-${inst.id}-${parcelaNum}`,
          tipo_pendencia: "fiscal",
          orgao,
          competencia: anoMes,
          tributo: baseTributo || "Parcelamento",
          valor: Number(valor || 0),
          situacao,
          observacoes: `${inst.descricao} - Parcela ${parcelaNum}/${inst.total_parcelas}`,
          numero_nota: inst.numero_processo,
          valor_nota: null,
          pode_parcelar: false,
          arquivo_url: guiaUrl || comprovanteUrl,
          created_at: inst.created_at,
          origem: "parcelamento",
          dueDate: due ? toISODate(due) : null,
          pago,
          clientInformedPayment: informado,
          dataPagamento: dataPagamento || doc?.data_pagamento || null,
          comprovanteUrl,
          isOverdueInstallment: true,
          isOverdueTax: false,
          installmentInfo: {
            installmentId: inst.id,
            parcelaNum,
            totalParcelas: inst.total_parcelas,
            descricao: inst.descricao,
            guiaUrl,
            orgao: inst.orgao,
            numeroProcesso: inst.numero_processo,
            paymentId: paymentId || null,
            documentId: doc?.id || null,
            competenceId: doc?.competence_id || null,
          },
        });
      };


      const start = parseISO(inst.data_inicio);
      const startYear = start.getFullYear();
      const startMonth = start.getMonth();
      const dueDay = inst.dia_vencimento || start.getDate() || 10;
      const paidCount = inst.parcelas_pagas || 0;

      const monthsElapsed =
        (today.getFullYear() - startYear) * 12 + (today.getMonth() - startMonth);
      const lastParcela = Math.min(inst.total_parcelas, Math.max(monthsElapsed + 1, paidCount));

      for (let n = 1; n <= lastParcela; n++) {
        const competence = format(new Date(startYear, startMonth + (n - 1), 1), "yyyy-MM");
        const payment = registered.find((item) => item.numero_parcela === n);
        const doc = docByInstallmentComp.get(`${inst.id}|${competence}`);
        const due = doc?.data_vencimento
          ? parseISO(doc.data_vencimento)
          : payment?.data_vencimento
            ? parseISO(payment.data_vencimento)
            : installmentDueDate(inst.data_inicio, n, dueDay);
        due.setHours(0, 0, 0, 0);
        const status = resolveInstallmentPaymentStatus({
          payment,
          document: doc,
          paidByCounter: !payment && !doc && n <= paidCount,
        });
        pushItem({
          parcelaNum: n,
          valor: payment?.valor ?? inst.valor_parcela,
          due,
          ...status,
          dataPagamento: payment?.data_pagamento || doc?.data_pagamento || null,
          comprovante: payment?.comprovante_url || doc?.comprovante_url || null,
          paymentId: payment?.id || null,
        });
      }
    }

    // Year filter
    const filtered =
      year === "all"
        ? result
        : result.filter((r) => (r.dueDate || normalizeCompetence(r.competencia)).startsWith(year));

    return filtered.sort((a, b) =>
      (b.dueDate || normalizeCompetence(b.competencia)).localeCompare(a.dueDate || normalizeCompetence(a.competencia))
    );
  }, [pendencies, competences, companyTaxes, taxDocs, dpTaxTasks, installments, installmentPayments, installmentDocs, year]);

  const availableYears = useMemo(() => {
    const years = new Set<string>();
    years.add(String(new Date().getFullYear()));
    for (const c of competences || []) years.add(c.ano_mes.slice(0, 4));
    for (const p of pendencies || []) {
      const normalized = p.data_vencimento || normalizeCompetence(p.competencia);
      if (/^\d{4}/.test(normalized)) years.add(normalized.slice(0, 4));
    }
    for (const i of installments || []) years.add(i.data_inicio.slice(0, 4));
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [competences, pendencies, installments]);

  return { items, availableYears, isLoading: loadingPendencies };
}
