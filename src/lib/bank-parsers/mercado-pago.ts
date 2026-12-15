export interface MercadoPagoHeader {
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

export interface MercadoPagoTransaction {
  data: string;
  descricao: string;
  codigo: string;
  valor: number;
  saldo: number;
}

export interface MercadoPagoParseResult {
  header: MercadoPagoHeader;
  transactions: MercadoPagoTransaction[];
}

function parseBRNumber(raw: string): number {
  const cleaned = raw.replace(/R\$\s*/g, "").replace(/\./g, "").replace(",", ".").trim();
  return parseFloat(cleaned);
}

/**
 * Convert dd-mm-yyyy to dd/mm/yyyy for consistency with the rest of the app.
 */
function normalizeDateFormat(d: string): string {
  return d.replace(/-/g, "/");
}

/**
 * Parse extracted text from a Mercado Pago bank statement PDF.
 */
export function parseMercadoPagoStatement(text: string): MercadoPagoParseResult | null {
  let t = text.replace(/\r\n/g, " ").replace(/\n/g, " ").replace(/\s+/g, " ").trim();

  // 1) Detect Mercado Pago statement
  if (!/EXTRATO\s+DE\s+CONTA/i.test(t)) return null;

  // 2) Extract owner name — appears right after "EXTRATO DE CONTA"
  const nameMatch = t.match(/EXTRATO\s+DE\s+CONTA\s+(.+?)\s+CPF\/CNPJ/i);
  const nomeProprietario = nameMatch?.[1]?.trim() ?? "";

  // 3) Extract CPF/CNPJ
  const docMatch = t.match(/CPF\/CNPJ:\s*([\d.\/\-]+)/i);
  const cpfCnpj = docMatch?.[1]?.trim() ?? "";

  // 4) Extract Agência and Conta
  const agenciaMatch = t.match(/Ag[eê]ncia:\s*(\S+)/i);
  const agencia = agenciaMatch?.[1]?.trim() ?? "";

  const contaMatch = t.match(/Conta:\s*(\S+)/i);
  const conta = contaMatch?.[1]?.trim() ?? "";

  // 5) Extract period (dd-mm-yyyy al dd-mm-yyyy)
  const periodMatch = t.match(/(\d{2}-\d{2}-\d{4})\s+a[l]?\s+(\d{2}-\d{2}-\d{4})/i);
  const dataInicial = periodMatch ? normalizeDateFormat(periodMatch[1]) : "";
  const dataFinal = periodMatch ? normalizeDateFormat(periodMatch[2]) : "";

  // 6) Extract saldo inicial
  const saldoMatch = t.match(/Saldo\s+inicial:\s*R\$\s*([\d.,\-]+)/i);
  const saldoInicial = saldoMatch ? parseBRNumber(saldoMatch[1]) : 0;

  // 7) Extract entradas and saidas
  const entradasMatch = t.match(/Entradas:\s*R\$\s*([\d.,\-]+)/i);
  const entradas = entradasMatch ? parseBRNumber(entradasMatch[1]) : 0;

  const saidasMatch = t.match(/Sa[ií]das:\s*R\$\s*([\d.,\-]+)/i);
  const saidas = saidasMatch ? parseBRNumber(saidasMatch[1]) : 0;

  const header: MercadoPagoHeader = {
    nomeProprietario,
    cpfCnpj,
    agencia,
    conta,
    dataInicial,
    dataFinal,
    saldoInicial,
    entradas,
    saidas,
  };

  // 8) Extract transactions after "DETALHE DOS MOVIMENTOS"
  const detalheIdx = t.search(/DETALHE\s+DOS\s+MOVIMENTOS/i);
  if (detalheIdx === -1) return { header, transactions: [] };

  // Skip past the header line "Data Descrição ID da operação Valor Saldo"
  let afterDetalhe = t.substring(detalheIdx);
  afterDetalhe = afterDetalhe.replace(/DETALHE\s+DOS\s+MOVIMENTOS\s+Data\s+Descri[çc][ãa]o\s+ID\s+da\s+opera[çc][ãa]o\s+Valor\s+Saldo/i, "").trim();

  // Remove footer/page elements that may interfere
  afterDetalhe = afterDetalhe.replace(/P[áa]gina\s+\d+\s+de\s+\d+/gi, " ");
  afterDetalhe = afterDetalhe.replace(/EXTRATO\s+DE\s+CONTA/gi, " ");
  afterDetalhe = afterDetalhe.replace(/\s+/g, " ").trim();

  const transactions: MercadoPagoTransaction[] = [];

  // Pattern: date(dd-mm-yyyy) description code(digits) value(R$ X,XX) balance(R$ X,XX)
  const brNum = "-?\\d{1,3}(?:\\.\\d{3})*,\\d{2}";
  const txRegex = new RegExp(
    `(\\d{2}-\\d{2}-\\d{4})\\s+(.+?)\\s+(\\d{6,20})\\s+R\\$\\s*(${brNum})\\s+R\\$\\s*(${brNum})`,
    "g"
  );

  let match: RegExpExecArray | null;
  while ((match = txRegex.exec(afterDetalhe)) !== null) {
    const data = normalizeDateFormat(match[1]);
    const descricao = match[2].trim();
    const codigo = match[3];
    const valor = parseBRNumber(match[4]);
    const saldo = parseBRNumber(match[5]);

    // Skip summary lines
    if (
      descricao.toUpperCase().includes("SALDO") ||
      descricao.toUpperCase().includes("TOTAL")
    ) {
      continue;
    }

    transactions.push({ data, descricao, codigo, valor, saldo });
  }

  return { header, transactions };
}
