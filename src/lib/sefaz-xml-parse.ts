// Leitura dos XMLs capturados pelo robô (NF-e, NFC-e, CT-e, MDF-e) para gravar em sefaz_central_documents.

export interface ParsedSefazXml {
  access_key: string | null;
  document_key: string;
  invoice_number: string | null;
  series: string | null;
  model: string | null;
  issued_at: string | null;
  issuer_name: string | null;
  issuer_document: string | null;
  receiver_name: string | null;
  receiver_document: string | null;
  operation: "ENTRADA" | "SAIDA" | "OUTRO";
  purpose: string | null;
  status: string;
  total: number;
  items: Array<{ code?: string; name?: string; ncm?: string; cfop?: string; unit?: string; quantity?: number; unit_price?: number; total?: number }>;
  competencia: string | null;
}

const txt = (el: Element | null | undefined, tag: string): string | null => {
  if (!el) return null;
  const nodes = el.getElementsByTagName(tag);
  const v = nodes.length ? nodes[0].textContent : null;
  return v && v.trim() ? v.trim() : null;
};
const num = (v: string | null): number => {
  if (!v) return 0;
  const n = Number(v.replace(",", "."));
  return Number.isFinite(n) ? n : 0;
};
const digits = (v: string | null) => (v ?? "").replace(/\D/g, "");
const ymd = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null);
const competenciaOf = (date: string | null) => (date ? `${date.slice(5, 7)}${date.slice(0, 4)}` : null);

/** Extrai os dados de um XML de documento fiscal. Devolve null quando não é um XML fiscal reconhecido. */
export function parseSefazXml(xmlText: string, filename: string, companyCnpj?: string | null): ParsedSefazXml | null {
  if (!xmlText || typeof DOMParser === "undefined") return null;
  let doc: Document;
  try { doc = new DOMParser().parseFromString(xmlText, "application/xml"); } catch { return null; }
  if (doc.getElementsByTagName("parsererror").length) return null;

  const inf = doc.getElementsByTagName("infNFe")[0] || doc.getElementsByTagName("infCte")[0]
    || doc.getElementsByTagName("infMDFe")[0] || doc.getElementsByTagName("infEvento")[0];
  if (!inf) return null;

  const rawId = inf.getAttribute("Id") ?? "";
  const keyMatch = rawId.match(/(\d{44})/);
  const access_key = keyMatch ? keyMatch[1] : null;
  const ide = inf.getElementsByTagName("ide")[0] ?? null;
  const emit = inf.getElementsByTagName("emit")[0] ?? null;
  const dest = inf.getElementsByTagName("dest")[0] ?? inf.getElementsByTagName("toma")[0] ?? null;

  const model = txt(ide, "mod") ?? (access_key ? access_key.slice(20, 22) : null);
  const issued = ymd(txt(ide, "dhEmi") ?? txt(ide, "dEmi") ?? txt(ide, "dhEvento") ?? txt(ide, "dhRecbto"));
  const issuerDoc = digits(txt(emit, "CNPJ") ?? txt(emit, "CPF"));
  const receiverDoc = digits(txt(dest, "CNPJ") ?? txt(dest, "CPF"));
  const company = digits(companyCnpj);

  let operation: ParsedSefazXml["operation"] = "OUTRO";
  if (company && issuerDoc) operation = issuerDoc === company ? "SAIDA" : receiverDoc === company ? "ENTRADA" : "OUTRO";

  const total = num(txt(inf, "vNF")) || num(txt(inf, "vTPrest")) || num(txt(inf, "vCarga")) || num(txt(inf, "vProd"));
  const items: ParsedSefazXml["items"] = [];
  const dets = inf.getElementsByTagName("det");
  for (let i = 0; i < dets.length; i++) {
    const prod = dets[i].getElementsByTagName("prod")[0];
    if (!prod) continue;
    items.push({
      code: txt(prod, "cProd") ?? undefined,
      name: txt(prod, "xProd") ?? undefined,
      ncm: txt(prod, "NCM") ?? undefined,
      cfop: txt(prod, "CFOP") ?? undefined,
      unit: txt(prod, "uCom") ?? undefined,
      quantity: num(txt(prod, "qCom")),
      unit_price: num(txt(prod, "vUnCom")),
      total: num(txt(prod, "vProd")),
    });
  }

  const cStat = txt(doc.documentElement, "cStat");
  const status = cStat === "100" || cStat === "150" ? "autorizada" : cStat === "101" || cStat === "151" ? "cancelada" : "autorizada";
  const invoiceNumber = txt(ide, "nNF") ?? txt(ide, "nCT") ?? txt(ide, "nMDF") ?? txt(ide, "nProt") ?? null;

  return {
    access_key,
    document_key: access_key || filename,
    invoice_number: invoiceNumber,
    series: txt(ide, "serie"),
    model,
    issued_at: issued,
    issuer_name: txt(emit, "xNome"),
    issuer_document: issuerDoc || null,
    receiver_name: txt(dest, "xNome"),
    receiver_document: receiverDoc || null,
    operation,
    purpose: txt(ide, "finNFe"),
    status,
    total,
    items,
    competencia: competenciaOf(issued),
  };
}
