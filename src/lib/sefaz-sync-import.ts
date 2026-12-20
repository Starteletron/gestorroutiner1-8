// Importação dos XMLs baixados da API Central SEFAZ para sefaz_central_documents,
// com controle de duplicidade pela chave de acesso (idempotente).

import JSZip from "jszip";
import { supabase } from "@/integrations/supabase/client";
import { apiBlob } from "@/lib/sefaz-api/client";
import { parseSefazXml, type ParsedSefazXml } from "@/lib/sefaz-xml-parse";

export interface ImportOutcome {
  encontrados: number;
  importados: number;
  atualizados: number;
  existentes: number;
  duplicados: number;
  erros: number;
  itens: Array<{ access_key: string | null; filename: string; resultado: "importado" | "atualizado" | "existente" | "duplicado" | "erro"; mensagem?: string }>;
}

const digits = (v?: string | null) => (v ?? "").replace(/\D/g, "");

/** Baixa um arquivo (ZIP ou XML) da API e devolve os XMLs encontrados dentro dele. */
export async function fetchXmlsFromApi(cnpj: string, filename: string, competencia: string, consulta: string): Promise<Array<{ name: string; text: string }>> {
  const { blob } = await apiBlob(`/companies/${digits(cnpj)}/documents/download/${encodeURIComponent(filename)}`, {
    query: { competencia, consulta }, timeoutMs: 120_000,
  });
  const lower = filename.toLowerCase();
  if (lower.endsWith(".zip")) {
    const zip = await JSZip.loadAsync(blob);
    const out: Array<{ name: string; text: string }> = [];
    const entries = Object.values(zip.files).filter((f) => !f.dir && f.name.toLowerCase().endsWith(".xml"));
    for (const entry of entries) out.push({ name: entry.name, text: await entry.async("string") });
    return out;
  }
  if (lower.endsWith(".xml")) return [{ name: filename, text: await blob.text() }];
  return [];
}

/** Grava um XML já lido no banco, sem duplicar pela chave de acesso. */
export async function importParsedXml(
  companyId: string, _cnpj: string, parsed: ParsedSefazXml, filename: string, competencia: string, _operation: string,
): Promise<{ resultado: "importado" | "atualizado" | "existente" | "duplicado" | "erro"; mensagem?: string }> {
  const db = supabase as any;
  const key = parsed.access_key;
  if (key) {
    const { data: existing } = await db.from("sefaz_central_documents")
      .select("id, xml_path, total, status").eq("company_id", companyId).eq("access_key", key).maybeSingle();
    if (existing) {
      const changed = Number(existing.total ?? 0) !== Number(parsed.total ?? 0) || (existing.status ?? "") !== parsed.status;
      if (!changed) return { resultado: "existente" };
      const { error } = await db.from("sefaz_central_documents").update({
        total: parsed.total, status: parsed.status, items: parsed.items, updated_at: new Date().toISOString(),
      }).eq("id", existing.id);
      if (error) return { resultado: "duplicado", mensagem: error.message };
      return { resultado: "atualizado" };
    }
  }
  const { error } = await db.from("sefaz_central_documents").insert({
    company_id: companyId, document_key: parsed.document_key, access_key: key, filename,
    xml_path: null, invoice_number: parsed.invoice_number, series: parsed.series, model: parsed.model,
    issued_at: parsed.issued_at, issuer_name: parsed.issuer_name, issuer_document: parsed.issuer_document,
    receiver_name: parsed.receiver_name, receiver_document: parsed.receiver_document,
    operation: parsed.operation, purpose: parsed.purpose, status: parsed.status, total: parsed.total,
    items: parsed.items, source_filename: filename, competencia: parsed.competencia ?? competencia,
  });
  if (error) {
    if ((error as { code?: string }).code === "23505") return { resultado: "duplicado", mensagem: "Chave fiscal já cadastrada." };
    return { resultado: "erro", mensagem: error.message };
  }
  return { resultado: "importado" };
}

/** Importa todos os arquivos de uma execução do robô (uma competência/consulta). */
export async function importRunFiles(
  companyId: string, cnpj: string, competencia: string, consulta: string, filenames: string[],
): Promise<ImportOutcome> {
  const out: ImportOutcome = { encontrados: 0, importados: 0, atualizados: 0, existentes: 0, duplicados: 0, erros: 0, itens: [] };
  const seen = new Set<string>();
  for (const filename of filenames) {
    try {
      const xmls = await fetchXmlsFromApi(cnpj, filename, competencia, consulta);
      for (const x of xmls) {
        const parsed = parseSefazXml(x.text, x.name, cnpj);
        if (!parsed) { out.erros++; out.itens.push({ access_key: null, filename: x.name, resultado: "erro", mensagem: "XML não reconhecido." }); continue; }
        out.encontrados++;
        const dedupe = parsed.access_key ? `${parsed.access_key}` : `${x.name}`;
        if (seen.has(dedupe)) { out.duplicados++; out.itens.push({ access_key: parsed.access_key, filename: x.name, resultado: "duplicado", mensagem: "Repetido no mesmo lote." }); continue; }
        seen.add(dedupe);
        const res = await importParsedXml(companyId, cnpj, parsed, x.name, competencia, consulta);
        if (res.resultado === "importado") out.importados++;
        else if (res.resultado === "atualizado") out.atualizados++;
        else if (res.resultado === "existente") out.existentes++;
        else if (res.resultado === "duplicado") out.duplicados++;
        else out.erros++;
        out.itens.push({ access_key: parsed.access_key, filename: x.name, resultado: res.resultado as ImportOutcome["itens"][number]["resultado"], mensagem: res.mensagem });
      }
    } catch (e) {
      out.erros++;
      out.itens.push({ access_key: null, filename, resultado: "erro", mensagem: (e as Error)?.message || "Falha ao baixar o arquivo." });
    }
  }
  return out;
}
