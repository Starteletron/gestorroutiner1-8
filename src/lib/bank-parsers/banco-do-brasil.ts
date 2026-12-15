export interface BBHeader {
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

export interface BBTransaction {
  data: string;
  descricao: string;
  codigo: string;
  valor: number;
  saldo: number;
}

export interface BBParseResult {
  header: BBHeader;
  transactions: BBTransaction[];
}

function parseBRNumber(raw: string): number {
  return parseFloat(raw.replace(/R\$\s*/g, "").replace(/\./g, "").replace(",", ".").trim());
}

/** Detecta um extrato do Banco do Brasil */
export function isBancoDoBrasil(text: string): boolean {
  const t = text.replace(/\s+/g, " ");
  return (
    /Extrato\s+de\s+Conta\s+Corrente/i.test(t) &&
    (/BB\s+Rende\s+F[áa]cil/i.test(t) ||
      /Dia\s+Lote\s+Documento\s+Hist[óo]rico\s+Valor/i.test(t) ||
      /Banco\s+do\s+Brasil/i.test(t))
  );
}

const VALOR = "-?\\d{1,3}(?:\\.\\d{3})*,\\d{2}";

/**
 * Parse do texto extraído de um extrato de conta corrente do Banco do Brasil.
 * Formato de cada lançamento: VALOR (+|-) DD/MM/AAAA LOTE [DOCUMENTO] HISTÓRICO
 */
/**
 * Layout "Dia Documento Valor Lote Histórico":
 * DD/MM/AAAA VALOR (+|-) LOTE [DOCUMENTO] HISTÓRICO
 */
function parseDateFirstLayout(text: string): BBParseResult | null {
  const raw = text.replace(/\s+/g, " ");
  const clienteMatch = raw.match(/Cliente:?\s+(.+?)\s+Ag[êe]ncia:/i);
  const agenciaMatch = raw.match(/Ag[êe]ncia:\s*([\w-]+)/i);
  const contaMatch = raw.match(/Conta:\s*([\w-]+)/i);
  const cpfCnpjMatch = raw.match(/(?:CNPJ|CPF)[:\s]*([\d./-]{11,20})/i);

  let t = raw
    .replace(/---\s*P[áa]gina\s*\d+\s*---/gi, " ")
    .replace(/Extrato\s+de\s+Conta\s+Corrente\s+Cliente:?.*?Lan[çc]amentos\s+Dia\s+Documento\s+Valor\s+Lote\s+Hist[óo]rico/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

  const re = new RegExp(
    `(\\d{2}\\/\\d{2}\\/\\d{4})\\s+(${VALOR})\\s*\\(([+-])\\)\\s*(.*?)(?=\\d{2}\\/\\d{2}\\/\\d{4}\\s+${VALOR}\\s*\\([+-]\\)|$)`,
    "g"
  );

  let saldoInicial = 0;
  let saldo = 0;
  let entradas = 0;
  let saidas = 0;
  let dataInicial = "";
  let dataFinal = "";
  let found = false;
  const transactions: BBTransaction[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(t)) !== null) {
    found = true;
    const valorAbs = parseBRNumber(m[2]);
    const data = m[1];
    let resto = (m[4] || "").trim();
    if (/Saldo\s+Anterior/i.test(resto)) {
      saldoInicial = m[3] === "-" ? -valorAbs : valorAbs;
      saldo = saldoInicial;
      continue;
    }
    if (/^(\d{3,6}\s+)?Saldo\s+do\s+dia/i.test(resto)) continue;
    if (/^(\d{3,6}\s+)?S\s+A\s+L\s+D\s+O/i.test(resto)) continue;
    resto = resto.replace(/\s*S\s+A\s+L\s+D\s+O.*$/i, "").trim();

    let codigo = "";
    const withDoc = resto.match(/^(\d{3,6})\s+(\d{4,25})\s+(.+)$/);
    const withLote = resto.match(/^(\d{3,6})\s+(.+)$/);
    if (withDoc) {
      codigo = withDoc[2];
      resto = withDoc[3];
    } else if (withLote) {
      resto = withLote[2];
    }
    if (!resto) continue;

    const valor = m[3] === "-" ? -valorAbs : valorAbs;
    saldo = Math.round((saldo + valor) * 100) / 100;
    if (valor >= 0) entradas += valor;
    else saidas += Math.abs(valor);
    if (!dataInicial) dataInicial = data;
    dataFinal = data;
    transactions.push({ data, descricao: resto.trim(), codigo, valor, saldo });
  }

  if (!found || transactions.length === 0) return null;
  return {
    header: {
      nomeProprietario: clienteMatch?.[1]?.trim() ?? "",
      cpfCnpj: cpfCnpjMatch?.[1]?.trim() ?? "",
      agencia: agenciaMatch?.[1]?.trim() ?? "",
      conta: contaMatch?.[1]?.trim() ?? "",
      dataInicial,
      dataFinal,
      saldoInicial,
      entradas: Math.round(entradas * 100) / 100,
      saidas: Math.round(saidas * 100) / 100,
    },
    transactions,
  };
}

export function parseBancoDoBrasilStatement(text: string): BBParseResult | null {
  if (/Dia\s+Documento\s+Valor\s+Lote\s+Hist[óo]rico/i.test(text)) {
    const r = parseDateFirstLayout(text);
    if (r) return r;
  }
  let t = text.replace(/\r\n/g, " ").replace(/\n/g, " ").replace(/\s+/g, " ").trim();

  // Remendar quebras de página que cortam o ano da data: "11/08/202 <cabeçalho> 6 ..."
  t = t.replace(
    /(\d{2}\/\d{2}\/\d{3})\s+(?:Extrato\s+de\s+Conta\s+Corrente.*?Hist[óo]rico\s+Valor\s+)?(\d)\b/gi,
    "$1$2"
  );

  // Cabeçalho (antes de remover as repetições de página)
  const clienteMatch = t.match(/Cliente\s+(.+?)\s+Ag[êe]ncia:/i);
  const agenciaMatch = t.match(/Ag[êe]ncia:\s*([\d-]+)/i);
  const contaMatch = t.match(/Conta:\s*([\d-]+)/i);
  const cpfCnpjMatch = t.match(/(?:CNPJ|CPF)[:\s]*([\d./-]{11,20})/i);
  const saldoAnteriorMatch = t.match(new RegExp(`Saldo\\s+Anterior\\s+(${VALOR})`, "i"));

  // Remover cabeçalhos repetidos de página
  t = t.replace(
    /Extrato\s+de\s+Conta\s+Corrente\s+Cliente\s+.+?Hist[óo]rico\s+Valor/gi,
    " "
  );
  t = t.replace(/\s+/g, " ").trim();

  const saldoInicial = saldoAnteriorMatch ? parseBRNumber(saldoAnteriorMatch[1]) : 0;

  // Capturar todos os lançamentos
  const lineRegex = new RegExp(
    `(${VALOR})\\s*\\(([+-])\\)\\s*(\\d{2}\\/\\d{2}\\/\\d{4})\\s+(\\d{3,6})\\s+(.*?)(?=(?:${VALOR})\\s*\\([+-]\\)|$)`,
    "g"
  );

  const transactions: BBTransaction[] = [];
  let saldo = saldoInicial;
  let entradas = 0;
  let saidas = 0;
  let dataInicial = "";
  let dataFinal = "";

  let m: RegExpExecArray | null;
  while ((m = lineRegex.exec(t)) !== null) {
    const valorAbs = parseBRNumber(m[1]);
    const sinal = m[2];
    const data = m[3];
    let resto = (m[5] || "").trim();

    // Ignorar linhas de saldo / totais
    if (data === "00/00/0000") continue;
    if (/^Saldo\s+Anterior/i.test(resto)) continue;
    if (/^Saldo\s+do\s+dia/i.test(resto)) continue;
    if (/^S\s+A\s+L\s+D\s+O/i.test(resto)) continue;
    if (/^Total\s+Aplica[çc][õo]es/i.test(resto)) continue;

    // Cortar rodapé final que possa vir junto da última descrição
    resto = resto
      .replace(/\s*S\s+A\s+L\s+D\s+O.*$/i, "")
      .replace(/\s*Total\s+Aplica[çc][õo]es.*$/i, "")
      .trim();

    if (!resto) continue;

    // Documento: número no início do resto (quando existir)
    let codigo = "";
    const docMatch = resto.match(/^(\d{4,20})\s+(.+)$/);
    if (docMatch) {
      codigo = docMatch[1];
      resto = docMatch[2].trim();
    }

    const valor = sinal === "-" ? -valorAbs : valorAbs;
    saldo = Math.round((saldo + valor) * 100) / 100;
    if (valor >= 0) entradas += valor;
    else saidas += Math.abs(valor);

    if (!dataInicial) dataInicial = data;
    dataFinal = data;

    transactions.push({
      data,
      descricao: resto.replace(/\s+/g, " ").trim(),
      codigo,
      valor,
      saldo,
    });
  }

  if (transactions.length === 0) return null;

  return {
    header: {
      nomeProprietario: clienteMatch?.[1]?.trim() ?? "",
      cpfCnpj: cpfCnpjMatch?.[1]?.trim() ?? "",
      agencia: agenciaMatch?.[1]?.trim() ?? "",
      conta: contaMatch?.[1]?.trim() ?? "",
      dataInicial,
      dataFinal,
      saldoInicial,
      entradas: Math.round(entradas * 100) / 100,
      saidas: Math.round(saidas * 100) / 100,
    },
    transactions,
  };
}
