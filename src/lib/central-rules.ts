// Regras de apresentação da Central SEFAZ e da Central de Mensagens.

export type Tone = "success" | "warning" | "danger" | "info" | "neutral";
export const TONE_CLASS: Record<Tone, string> = {
  success: "border-transparent bg-success/15 text-success",
  warning: "border-transparent bg-warning/15 text-warning",
  danger: "border-transparent bg-destructive/15 text-destructive",
  info: "border-transparent bg-info/15 text-info",
  neutral: "border-transparent bg-muted text-muted-foreground",
};

const TZ = "America/Sao_Paulo";
export const todayBrasilia = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
export const daysAgoBrasilia = (days: number) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(Date.now() - days * 86400000));
export const dateTimeBR = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString("pt-BR", { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";
export const dateBR = (ymd?: string | null) => {
  if (!ymd) return "—";
  const [y, m, d] = ymd.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
};
/** Início e fim do dia em Brasília, para filtrar datas gravadas em UTC. */
export const dayStartUtc = (ymd: string) => `${ymd}T00:00:00-03:00`;
export const dayEndUtc = (ymd: string) => `${ymd}T23:59:59.999-03:00`;
export const money = (v?: number | string | null) =>
  Number(v ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const cnpjBR = (v?: string | null) => {
  const d = (v ?? "").replace(/\D/g, "");
  return d.length === 14 ? d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5") : v || "—";
};
export const phoneBR = (v?: string | null) => {
  const d = (v ?? "").replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "");
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return v || "—";
};
export const norm = (s?: string | null) => (s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

// ---------- Central SEFAZ ----------

/** A SEFAZ grava a competência como MMAAAA (ex.: 122026). */
export const competenciaLabel = (c?: string | null) => (c && /^\d{6}$/.test(c) ? `${c.slice(0, 2)}/${c.slice(2)}` : c || "—");
/**
 * Converte o mês do filtro (AAAA-MM) para o formato gravado (MMAAAA).
 * O robô da Central SEFAZ (API FastAPI) espera a competência como MM/AAAA (ex.: "12/2026"):
 * quando recebia "122026" ele fatiava a string como "12/0261" e recusava o campo.
 */
export const monthToCompetencia = (ym?: string | null) => (ym && /^\d{4}-\d{2}$/.test(ym) ? `${ym.slice(5)}${ym.slice(0, 4)}` : null);
/**
 * Competência no formato que o robô da Central SEFAZ aceita: MM/AAAA (ex.: "11/2026").
 * O robô recebia "112026" e fatiava errado ("Valor recebido: '12/0261'").
 */
export const competenciaParaRobo = (c?: string | null) => competenciaApi(c);
/** Competência no formato MM/AAAA a partir do mês do filtro (AAAA-MM). */
export const monthToCompetenciaRobo = (ym?: string | null) => competenciaParaRobo(monthToCompetencia(ym));
/** Competência no formato aceito pelo robô da API Central SEFAZ: MM/AAAA (ex.: "12/2026"). */
export const competenciaApi = (c?: string | null) => {
  if (!c) return null;
  const d = c.replace(/\D/g, "");
  if (d.length === 6) return `${d.slice(0, 2)}/${d.slice(2)}`;
  if (d.length === 8) return `${d.slice(4, 6)}/${d.slice(0, 4)}`;
  return null;
};
/** Competência no formato gravado no banco (MMAAAA) a partir de MM/AAAA, MMAAAA ou AAAA-MM. */
export const competenciaStorage = (c?: string | null) => {
  if (!c) return null;
  const d = c.replace(/\D/g, "");
  if (d.length === 6) return d;
  if (d.length === 8) return `${d.slice(4, 6)}${d.slice(0, 4)}`;
  return null;
};
/** Competência no formato aceito pelo robô (MM/AAAA) a partir de MMAAAA, MM/AAAA ou AAAA-MM. */
export const competenciaRobot = (c?: string | null) => competenciaApi(competenciaStorage(c));

/**
 * Erro interno do robô da Central SEFAZ ao interpretar a competência
 * (ex.: "O campo não aceitou a competência 112026. Valor recebido: '12/0261'.").
 * A competência enviada está correta (MMAAAA); o robô é que fatia a string errado em um dos caminhos.
 */
export const isCompetenciaRobotError = (msg?: string | null) =>
  !!msg && /não aceitou a competência\s+\d{6}\.\s*Valor recebido:/i.test(msg);

/**
 * Corrige o erro do robô "O campo não aceitou a competência 112026. Valor recebido: '12/0261'".
 * A mensagem é reescrita para o usuário entender que o problema é do robô, não do cadastro.
 */
export function normalizeSyncError(msg?: string | null): string | null {
  if (!msg) return msg ?? null;
  const m = msg.match(/não aceitou a competência\s+(\d{6})\.\s*Valor recebido:\s*'([^']*)'/i);
  if (!m) return msg;
  const comp = m[1];
  const mm = comp.slice(0, 2);
  const aaaa = comp.slice(2);
  return `O robô da SEFAZ não conseguiu ler a competência ${mm}/${aaaa} por um erro interno. O sistema reenvia a sincronização automaticamente; se o erro persistir, solicite novamente.`;
}

export const docModelLabel = (m?: string | null) => (m === "55" ? "NF-e" : m === "65" ? "NFC-e" : m || "—");
export const docPurposeLabel = (p?: string | null) =>
  ({ "1": "Normal", "2": "Complementar", "3": "Ajuste", "4": "Devolução" } as Record<string, string>)[p ?? ""] ?? "—";
export const operationLabel = (o?: string | null) => (o === "ENTRADA" ? "Entrada" : o === "SAIDA" ? "Saída" : o || "—");

export function runStatusInfo(status?: string | null): { label: string; tone: Tone } {
  switch (status) {
    case "completed": return { label: "Concluída", tone: "success" };
    case "sem_dados": return { label: "Sem documentos", tone: "neutral" };
    case "failed": return { label: "Falhou", tone: "danger" };
    case "running": return { label: "Em andamento", tone: "info" };
    case "queued": case "pending": return { label: "Na fila", tone: "warning" };
    case "cancelled": return { label: "Cancelada", tone: "neutral" };
    case "interrupted": return { label: "Interrompida", tone: "warning" };
    default: return { label: status || "—", tone: "neutral" };
  }
}

/** Estados em que a execução ainda pode mudar (fila ou robô trabalhando). */
export const isRunPending = (status?: string | null) => status === "queued" || status === "pending" || status === "running";
/** Estados finais devolvidos pela API. */
export const isRunFinished = (status?: string | null) =>
  status === "completed" || status === "sem_dados" || status === "failed" || status === "cancelled" || status === "interrupted";
/** O cancelamento só é oferecido enquanto a consulta está na fila ou em andamento. */
export const canCancelRun = (status?: string | null) => isRunPending(status);

export interface SefazDocLike {
  operation?: string | null; total?: number | string | null; invoice_number?: string | null; access_key?: string | null;
  issuer_name?: string | null; issuer_document?: string | null; receiver_name?: string | null; receiver_document?: string | null;
  model?: string | null;
}

export function documentTotals(docs: SefazDocLike[]) {
  let entradas = 0, saidas = 0, nEntradas = 0, nSaidas = 0;
  for (const d of docs) {
    const v = Number(d.total ?? 0);
    if (d.operation === "ENTRADA") { entradas += v; nEntradas++; }
    else if (d.operation === "SAIDA") { saidas += v; nSaidas++; }
  }
  return { count: docs.length, entradas, saidas, nEntradas, nSaidas };
}

export function filterDocuments<T extends SefazDocLike>(docs: T[], f: { operation?: string; model?: string; q?: string }) {
  const q = norm(f.q).trim();
  const qDigits = q.replace(/\D/g, "");
  return docs.filter((d) => {
    if (f.operation && d.operation !== f.operation) return false;
    if (f.model && d.model !== f.model) return false;
    if (!q) return true;
    const text = norm(`${d.invoice_number} ${d.issuer_name} ${d.receiver_name}`);
    if (text.includes(q)) return true;
    const digits = `${d.access_key ?? ""} ${d.issuer_document ?? ""} ${d.receiver_document ?? ""}`.replace(/[^\d ]/g, "");
    return qDigits.length >= 3 && digits.includes(qDigits);
  });
}

// ---------- Central de Mensagens ----------

export function messageStatusInfo(status?: string | null): { label: string; tone: Tone } {
  switch (status) {
    case "read": return { label: "Lida", tone: "success" };
    case "delivered": return { label: "Entregue", tone: "success" };
    case "sent": return { label: "Enviada", tone: "info" };
    case "pending": return { label: "Enviando", tone: "warning" };
    case "manual_pending": return { label: "Envio manual pendente", tone: "warning" };
    case "failed": return { label: "Falhou", tone: "danger" };
    default: return { label: status || "—", tone: "neutral" };
  }
}

export type MessageOrigin = "honorarios" | "guia" | "parcelamento" | "aviso" | "outros";
export const ORIGIN_LABEL: Record<MessageOrigin, string> = {
  honorarios: "Cobrança de honorários", guia: "Guia de imposto", parcelamento: "Parcelamento",
  aviso: "Aviso de pendência", outros: "Outras mensagens",
};
export function messageOrigin(documentRef?: string | null, content?: string | null): MessageOrigin {
  const ref = documentRef ?? "";
  if (ref.startsWith("cobranca:")) return "honorarios";
  if (ref.startsWith("tax:")) return "guia";
  if (ref.startsWith("installment:")) return "parcelamento";
  if ((content ?? "").includes("Lembrete de pendência")) return "aviso";
  return "outros";
}

export interface MessageLike { status?: string | null; message_type?: string | null; content?: string | null }

export function messageTotals(list: MessageLike[]) {
  const t = { total: list.length, delivered: 0, read: 0, failed: 0, waiting: 0 };
  for (const m of list) {
    if (m.status === "read") { t.read++; t.delivered++; }
    else if (m.status === "delivered") t.delivered++;
    else if (m.status === "failed") t.failed++;
    else t.waiting++;
  }
  return t;
}

/** Só mensagens de texto que não chegaram podem ser reenviadas daqui; PDFs são reenviados pela própria guia. */
export const canResend = (m: MessageLike) =>
  (m.status === "failed" || m.status === "manual_pending") && m.message_type === "text" && !!m.content?.trim();

export const TEMPLATE_CATEGORIES: { value: string; label: string }[] = [
  { value: "cobranca_antes", label: "Cobrança antes do vencimento" },
  { value: "cobranca_depois", label: "Cobrança após o vencimento" },
  { value: "aniversario", label: "Aniversário" },
  { value: "reativacao_boas_vindas", label: "Boas-vindas e reativação" },
  { value: "promocao", label: "Promoção" },
  { value: "outro", label: "Outro" },
];
export const templateCategoryLabel = (v?: string | null) => TEMPLATE_CATEGORIES.find((c) => c.value === v)?.label ?? v ?? "—";

/** Variáveis {{assim}} usadas no texto, sem repetir e na ordem em que aparecem. */
export function templateVariables(content?: string | null): string[] {
  const out: string[] = [];
  for (const m of (content ?? "").matchAll(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g)) if (!out.includes(m[1])) out.push(m[1]);
  return out;
}
/** Troca as variáveis preenchidas; as que ficaram vazias continuam visíveis para não sumirem do texto. */
export function fillTemplate(content: string, values: Record<string, string | undefined>) {
  return content.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (all, k) => (values[k]?.trim() ? values[k]!.trim() : all));
}

export const EMAIL_SCOPE_LABEL: Record<string, string> = {
  fiscal: "Impostos e guias", dp: "Departamento pessoal", parcelamento: "Parcelamentos", pendencias: "Pendências",
};

// ---------- Central SEFAZ: consulta manual pelo robô ----------

export type SefazConsulta = "ENTRADA" | "SAIDA";
/** Tipos aceitos pelo modelo RobotRequest da API Central SEFAZ (NFS-e não faz parte desse modelo). */
export type SefazDocumento = "NFE" | "NFCE" | "CTE" | "MDFE" | "BPE" | "NFCOM" | "NF3E";
export const SEFAZ_DOCUMENTO_LABEL: Record<SefazDocumento, string> = {
  NFE: "NF-e (modelo 55)", NFCE: "NFC-e (modelo 65)", CTE: "CT-e (conhecimento de transporte)",
  MDFE: "MDF-e (manifesto de carga)", BPE: "BP-e (bilhete de passagem)", NFCOM: "NFCom (comunicação)", NF3E: "NF3-e (energia elétrica)",
};
export type SefazFormato = "ZIP" | "XLSX" | "EXCEL";
export const SEFAZ_FORMATO_LABEL: Record<SefazFormato, string> = {
  ZIP: "ZIP (pacote de XMLs)", XLSX: "Planilha XLSX", EXCEL: "Planilha Excel",
};

export interface SefazQueryForm {
  companyId: string; cnpj?: string | null; month: string; consultas: SefazConsulta[]; documento: SefazDocumento; formato?: SefazFormato;
}
export interface SefazQueryRequest {
  company_id: string; cnpj: string; competencia: string; consulta: SefazConsulta; documento: SefazDocumento; formato: SefazFormato;
}

/** Confere o pedido antes de acionar o robô; devolve a mensagem do que falta, ou null. `today` em AAAA-MM-DD. */
export function sefazQueryError(f: SefazQueryForm, today = todayBrasilia()): string | null {
  if (!f.companyId) return "Escolha a empresa.";
  if ((f.cnpj ?? "").replace(/\D/g, "").length !== 14) return "Esta empresa está sem CNPJ válido na Central SEFAZ.";
  if (!monthToCompetencia(f.month)) return "Escolha o mês da consulta.";
  if (f.month > today.slice(0, 7)) return "O mês escolhido ainda não começou.";
  if (!f.consultas.length) return "Marque Entrada, Saída ou as duas.";
  return null;
}

/** Um pedido por operação (entrada/saída), nos mesmos campos gravados em sefaz_central_runs. */
export function sefazQueryRequests(f: SefazQueryForm): SefazQueryRequest[] {
  const competencia = monthToCompetencia(f.month);
  if (!competencia) return [];
  const cnpj = (f.cnpj ?? "").replace(/\D/g, "");
  const formato: SefazFormato = f.formato ?? "ZIP";
  return (["ENTRADA", "SAIDA"] as SefazConsulta[])
    .filter((c) => f.consultas.includes(c))
    .map((consulta) => ({ company_id: f.companyId, cnpj, competencia, consulta, documento: f.documento, formato }));
}
