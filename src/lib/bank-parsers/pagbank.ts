export interface PagBankHeader {
  nomeProprietario: string;
  cpfCnpj: string;
  agencia: string;
  conta: string;
  dataInicial: string;
  dataFinal: string;
  saldoInicial: number;
  entradas: number;
  saidas: number;
}

export interface PagBankTransaction {
  data: string;
  descricao: string;
  codigo: string;
  valor: number;
  saldo: number;
}

export interface PagBankParseResult {
  header: PagBankHeader;
  transactions: PagBankTransaction[];
}

function parseBRNumber(raw: string): number {
  return parseFloat(raw.replace(/R\$\s*/g, "").replace(/\./g, "").replace(",", ".").trim());
}

/** Detect a PagBank / PagSeguro statement */
export function isPagBank(text: string): boolean {
  const t = text.replace(/\s+/g, " ");
  return /PagSeguro|PagBank/i.test(t) && /Extrato\s+da\s+conta/i.test(t);
}

/**
 * Parse extracted text from a PagBank (PagSeguro) bank statement PDF.
 *
 * Layout example:
 *   Extrato da conta Emitido em: 20/07/2026 às 14:16
 *   Periodo: 01/06/2026 a 30/06/2026
 *   NOME  CNPJ: 00.000.000/0001-00
 *   290 - PagSeguro Internet S/A  Agência 0001  Conta 25971496-2
 *   Data Descrição Valor
 *   02/06/2026 Vendas - Disponivel CREDITO MASTERCARD R$ 103,72
 *   Saldo do dia 02/06/2026 R$ 461,31
 */
export function parsePagBankStatement(text: string): PagBankParseResult | null {
  let t = text.replace(/\r\n/g, " ").replace(/\n/g, " ").replace(/\s+/g, " ").trim();

  if (!isPagBank(t)) return null;

  // Period
  const periodMatch = t.match(/Per[ií]odo:?\s*(\d{2}\/\d{2}\/\d{4})\s*a\s*(\d{2}\/\d{2}\/\d{4})/i);
  const dataInicial = periodMatch?.[1] ?? "";
  const dataFinal = periodMatch?.[2] ?? "";

  // Document
  const docMatch = t.match(/(?:CNPJ|CPF)\s*:?\s*([\d.\/\-]{11,20})/i);
  const cpfCnpj = docMatch?.[1]?.trim() ?? "";

  // Owner name — text between period line and CNPJ/CPF label
  let nomeProprietario = "";
  const nameMatch = t.match(/(\d{2}\/\d{2}\/\d{4})\s+([^:]+?)\s+(?:CNPJ|CPF)\s*:/i);
  if (nameMatch) {
    nomeProprietario = nameMatch[2]
      .replace(/^\s*a\s+\d{2}\/\d{2}\/\d{4}/i, "")
      .replace(/^[\d.\-\/\s]+/, "")
      .trim();
  }

  const agencia = t.match(/Ag[eê]ncia\s*:?\s*([\d-]+)/i)?.[1] ?? "";
  const conta = t.match(/Conta\s*:?\s*([\d][\d-]*)/i)?.[1] ?? "";

  // Drop the account header block: start right at the first transactions table header
  const tableHeaderMatch = t.match(/(?:Descri[çc][ãa]o\s+Data\s+Valor|Data\s+Descri[çc][ãa]o\s+Valor)/i);
  let body = (tableHeaderMatch && tableHeaderMatch.index !== undefined
    ? t.slice(tableHeaderMatch.index)
    : t.replace(/^.*?Conta\s*:?\s*[\d-]+/i, " "))
    .replace(/---\s*P[áa]gina\s*\d+\s*---/gi, " ")
    .replace(/P[áa]gina\s+\d+\s+de\s+\d+/gi, " ")
    .replace(/Descri[çc][ãa]o\s+Data\s+Valor/gi, " ")
    .replace(/Data\s+Descri[çc][ãa]o\s+Valor/gi, " ");

  // Start after the account/header block when possible
  const brNum = "\\d{1,3}(?:\\.\\d{3})*,\\d{2}";

  // Capture daily balances: "Saldo do dia 02/06/2026 R$ 461,31"
  const saldoDia = new Map<string, number>();
  const saldoRegex = new RegExp(`Saldo\\s+do\\s+dia\\s+(\\d{2}\\/\\d{2}\\/\\d{4})\\s+(-?)R\\$\\s*(${brNum})`, "gi");
  let sm: RegExpExecArray | null;
  while ((sm = saldoRegex.exec(body)) !== null) {
    saldoDia.set(sm[1], (sm[2] === "-" ? -1 : 1) * parseBRNumber(sm[3]));
  }
  // Remove them so they don't pollute descriptions
  body = body.replace(saldoRegex, " ").replace(/\s+/g, " ").trim();

  const region = body;

  const transactions: PagBankTransaction[] = [];
  const txRegex = new RegExp(
    `(\\d{2}\\/\\d{2}\\/\\d{4})\\s+(.+?)\\s+(-?)R\\$\\s*(${brNum})(?=\\s|$)`,
    "g"
  );

  let match: RegExpExecArray | null;
  while ((match = txRegex.exec(region)) !== null) {
    const data = match[1];
    const descricao = match[2].replace(/\s+/g, " ").trim();
    const valor = (match[3] === "-" ? -1 : 1) * parseBRNumber(match[4]);

    if (!descricao) continue;
    const upper = descricao.toUpperCase();
    if (upper.includes("SALDO DO DIA") || upper.startsWith("SALDO")) continue;
    if (/EMITIDO EM|PER[IÍ]ODO|EXTRATO DA CONTA/i.test(descricao)) continue;
    if (descricao.length > 200) continue;

    transactions.push({
      data,
      descricao,
      codigo: "",
      valor,
      saldo: saldoDia.get(data) ?? 0,
    });
  }

  const entradas = transactions.filter(x => x.valor > 0).reduce((s, x) => s + x.valor, 0);
  const saidas = transactions.filter(x => x.valor < 0).reduce((s, x) => s + Math.abs(x.valor), 0);

  const header: PagBankHeader = {
    nomeProprietario,
    cpfCnpj,
    agencia,
    conta,
    dataInicial,
    dataFinal,
    saldoInicial: 0,
    entradas,
    saidas,
  };

  return { header, transactions };
}
