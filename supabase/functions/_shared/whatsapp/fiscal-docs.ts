// Resolves fiscal guides (tax / installment) server-side: ownership, open status
// and a fresh signed URL for the real PDF. Never trusts URLs sent by the browser.
import { SupabaseClient } from "npm:@supabase/supabase-js@2";

export type FiscalSourceType = "tax" | "installment";

export interface FiscalDoc {
  sourceType: FiscalSourceType;
  sourceId: string;
  companyId: string;
  competenceId: string | null;
  label: string;
  dueDate: string | null;
  valor: number | null;
  open: boolean;
  closedReason: string | null;
  filePath: string | null;
  fileName: string | null;
}

const BUCKETS = ["installment-files", "company-documents", "fiscal-documents", "dp-documents"];

/** Turns a stored path or Supabase storage URL (public or signed) into a fresh signed URL. */
export async function signStoredFile(db: SupabaseClient, stored: string | null, seconds = 60 * 60 * 24): Promise<string | null> {
  if (!stored) return null;
  let bucket: string | null = null;
  let key = stored.trim();
  const m = key.match(/\/storage\/v1\/object\/(?:sign|public|authenticated)\/([^/]+)\/([^?]+)/);
  if (m) { bucket = m[1]; key = decodeURIComponent(m[2]); }
  else if (/^https?:\/\//i.test(key)) return key; // external URL
  key = key.replace(/^\/+/, "");
  const candidates = bucket ? [bucket] : BUCKETS;
  for (const b of candidates) {
    const k = key.startsWith(`${b}/`) ? key.slice(b.length + 1) : key;
    const { data } = await db.storage.from(b).createSignedUrl(k, seconds);
    if (data?.signedUrl) return data.signedUrl;
  }
  return null;
}

export async function loadFiscalDoc(db: SupabaseClient, sourceType: FiscalSourceType, sourceId: string): Promise<FiscalDoc | null> {
  if (sourceType === "tax") {
    const { data: d } = await db.from("company_tax_documents")
      .select("id, company_id, competence_id, tax_id, guia_url, guia_nome, valor_apurado, pago, sem_imposto, data_vencimento")
      .eq("id", sourceId).maybeSingle();
    if (!d) return null;
    const { data: t } = await db.from("tax_catalog").select("nome").eq("id", d.tax_id).maybeSingle();
    const closed = d.pago ? "Guia já paga" : d.sem_imposto ? "Competência sem imposto" : !d.guia_url ? "Guia sem PDF" : null;
    return {
      sourceType, sourceId, companyId: d.company_id, competenceId: d.competence_id,
      label: t?.nome || "Imposto", dueDate: d.data_vencimento, valor: d.valor_apurado,
      open: !closed, closedReason: closed, filePath: d.guia_url, fileName: d.guia_nome || `${t?.nome || "guia"}.pdf`,
    };
  }
  const { data: d } = await db.from("installment_documents")
    .select("id, installment_id, competence_id, nome, arquivo_url, pago, valor, data_vencimento")
    .eq("id", sourceId).maybeSingle();
  if (!d) return null;
  const { data: inst } = await db.from("company_installments").select("company_id, descricao, status").eq("id", d.installment_id).maybeSingle();
  if (!inst) return null;
  const cancelled = !["ativo", "em_atraso"].includes(String(inst.status || "").toLowerCase());
  const closed = d.pago ? "Parcela já paga" : cancelled ? "Parcelamento encerrado/cancelado" : !d.arquivo_url ? "Guia sem PDF" : null;
  return {
    sourceType, sourceId, companyId: inst.company_id, competenceId: d.competence_id,
    label: `Parcelamento ${inst.descricao || ""}`.trim(), dueDate: d.data_vencimento, valor: d.valor,
    open: !closed, closedReason: closed, filePath: d.arquivo_url, fileName: d.nome || "parcela.pdf",
  };
}

export function ensurePdfName(name: string) {
  return /\.pdf$/i.test(name) ? name : `${name}.pdf`;
}
