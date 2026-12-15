export interface BradescoHeader {
  agencia: string;
  conta: string;
  dataInicial: string;
  dataFinal: string;
  saldoAnterior: number;
  nomeEmpresa: string;
  cnpj: string;
  nomeUsuario: string;
}

export interface BradescoTransaction {
  data: string;
  descricao: string;
  codigo: string;
  valor: number;
  saldo: number;
}

export interface BradescoParseResult {
  header: BradescoHeader;
  transactions: BradescoTransaction[];
}

function parseBRNumber(raw: string): number {
  const cleaned = raw.replace(/\./g, "").replace(",", ".");
  return parseFloat(cleaned);
}

/**
 * Derive the year from a full date context (dd/mm/yyyy) for short dates (dd/mm).
 */
function resolveShortDate(shortDate: string, contextFullDate: string): string {
  const year = contextFullDate.split("/")[2] ?? new Date().getFullYear().toString();
  return `${shortDate}/${year}`;
}

/**
 * Parse extracted text from a Bradesco bank statement PDF.
 */
export function parseBradescoStatement(text: string): BradescoParseResult | null {
  let t = text.replace(/\r\n/g, " ").replace(/\n/g, " ").replace(/\s+/g, " ").trim();

  // 1) Extract header info from first occurrence of "CC:"
  const ccMatch = t.match(
    /CC:\s*(\d{2}\/\d{2}\/\d{4})\s+(\d{2}\/\d{2}\/\d{4})\s+(\d{4})\s+([\d]+-[\d]+)/i
  );

  // 2) Extract company name — appears after "Extrato Mensal / Por Período" (first occurrence)
  const empresaMatch = t.match(/Extrato\s+Mensal\s*\/\s*Por\s+Per[ií]odo\s+(.+?)\s*\|\s*CNPJ/i);
  const nomeEmpresa = empresaMatch?.[1]?.trim() ?? "";

  // 3) Extract CNPJ
  const cnpjMatch = t.match(/CNPJ:\s*([\d.\/\-]+)/i);
  const cnpj = cnpjMatch?.[1]?.trim() ?? "";

  // 4) Extract user name
  const userMatch = t.match(/Nome\s+do\s+usu[aá]rio:\s*(.+?)(?:\s+Data\s+da\s+opera)/i);
  const nomeUsuario = userMatch?.[1]?.trim() ?? "";

  const header: BradescoHeader = {
    dataInicial: ccMatch?.[1] ?? "",
    dataFinal: ccMatch?.[2] ?? "",
    agencia: ccMatch?.[3] ?? "",
    conta: ccMatch?.[4] ?? "",
    saldoAnterior: 0,
    nomeEmpresa,
    cnpj,
    nomeUsuario,
  };

  // 5) Extract SALDO ANTERIOR
  const saldoMatch = t.match(/SALDO\s+ANTERIOR\s+([\d.,\-]+)/i);
  if (saldoMatch) {
    header.saldoAnterior = parseBRNumber(saldoMatch[1]);
  }

  // 6) Strip ALL page headers so they don't interfere with transaction parsing
  //    Pattern: "Folha X/Y Extrato Mensal / Por Periodo ... Data da operação: DD/MM/YYYY - HHhMM"
  t = t.replace(
    /Folha\s+\d+\/\d+\s+Extrato\s+Mensal\s*\/\s*Por\s+Per[ií]odo\s+.+?Data\s+da\s+opera[çc][ãa]o:\s*\d{2}\/\d{2}\/\d{4}\s*-\s*\d{2}h\d{2}/gi,
    " "
  );
  // Also strip CC: header lines that repeat on each page
  t = t.replace(
    /CC:\s*\d{2}\/\d{2}\/\d{4}\s+\d{2}\/\d{2}\/\d{4}\s+\d{4}\s+[\d]+-[\d]+/gi,
    " "
  );
  // Merge space-split digit pairs that form codes (e.g. "12 16" → "1216")
  // Only when they appear right before a BR-format monetary value
  t = t.replace(/(\s)(\d{2})\s+(\d{2})(\s+-?\d{1,3}(?:\.\d{3})*,\d{2})/g, "$1$2$3$4");
  // Clean up extra whitespace after stripping
  t = t.replace(/\s+/g, " ").trim();

  // 7) Extract transactions from after SALDO ANTERIOR
  const saldoIdx = t.search(/SALDO\s+ANTERIOR\s+[\d.,\-]+/i);
  if (saldoIdx === -1) return null;

  const afterSaldo = t
    .substring(saldoIdx)
    .replace(/SALDO\s+ANTERIOR\s+[\d.,\-]+/i, "")
    .trim();

  const transactions: BradescoTransaction[] = [];
  let currentDate = "";

  // Use strict BR monetary format to avoid matching plain numbers as values
  const brNum = "-?\\d{1,3}(?:\\.\\d{3})*,\\d{2}";
  const txRegex = new RegExp(
    `(?:(\\d{2}\\/\\d{2}\\/\\d{4})\\s+)?(.+?)\\s+(\\d{2,10})\\s+(${brNum})\\s+(${brNum})`,
    "g"
  );

  let match: RegExpExecArray | null;
  while ((match = txRegex.exec(afterSaldo)) !== null) {
    if (match[1]) {
      currentDate = match[1];
    }
    if (!currentDate) continue;

    let descricao = match[2].trim();
    const codigo = match[3];
    const valor = parseBRNumber(match[4]);
    const saldo = parseBRNumber(match[5]);

    // If description starts with a full date (dd/mm/yyyy), it means the regex
    // missed it as the transaction date — extract and use it
    const leadingDateMatch = descricao.match(/^(\d{2}\/\d{2}\/\d{4})\s+(.+)$/);
    if (leadingDateMatch) {
      currentDate = leadingDateMatch[1];
      descricao = leadingDateMatch[2].trim();
    }

    // Skip page headers / footers / saldo lines
    if (
      descricao.toUpperCase().includes("SALDO DO DIA") ||
      descricao.toUpperCase().includes("S A L D O") ||
      descricao.toUpperCase().includes("EXTRATO MENSAL")
    ) {
      continue;
    }

    // Check for trailing short date (dd/mm) in description → use as real tx date
    let txDate = currentDate;
    const shortDateMatch = descricao.match(/\s+(\d{2}\/\d{2})\s*$/);
    if (shortDateMatch) {
      txDate = resolveShortDate(shortDateMatch[1], currentDate);
      descricao = descricao.replace(/\s+\d{2}\/\d{2}\s*$/, "").trim();
    }

    transactions.push({
      data: txDate,
      descricao,
      codigo,
      valor,
      saldo,
    });
  }

  return { header, transactions };
}
