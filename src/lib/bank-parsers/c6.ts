export interface C6Header {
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

export interface C6Transaction {
  data: string;
  descricao: string;
  codigo: string;
  valor: number;
  saldo: number;
}

export interface C6ParseResult {
  header: C6Header;
  transactions: C6Transaction[];
}

const MESES: Record<string, string> = {
  janeiro: "01", fevereiro: "02", "março": "03", marco: "03", abril: "04",
  maio: "05", junho: "06", julho: "07", agosto: "08", setembro: "09",
  outubro: "10", novembro: "11", dezembro: "12",
};

const TIPOS = [
  "Entrada PIX",
  "Saída PIX",
  "Saida PIX",
  "Débito de Cartão",
  "Debito de Cartao",
  "Outros gastos",
  "Pagamento",
  "Transferência",
  "Transferencia",
  "Entradas",
  "Saídas",
  "Saidas",
  "Entrada",
  "Saída",
  "Saida",
];

function parseBRNumber(raw: string): number {
  return parseFloat(raw.replace(/R\$\s*/g, "").replace(/\./g, "").replace(",", ".").trim());
}

/** Detect a C6 Bank statement */
export function isC6Bank(text: string): boolean {
  const t = text.replace(/\s+/g, " ");
  return /C6\s*Bank/i.test(t) || (/Data\s+lan[çc]amento\s+Data\s+cont[áa]bil\s+Tipo\s+Descri[çc][ãa]o\s+Valor/i.test(t));
}

/**
 * Parse extracted text from a C6 Bank statement PDF.
 *
 * Layout example:
 *   Extrato exportado no dia 20 de julho de 2026 às 14:23
 *   NOME LTDA • 20.942.005/0001-40 Agência: 1 • Conta: 415121876
 *   Período • 1 de junho de 2026 até 30 de junho de 2026
 *   Data lançamento Data contábil Tipo Descrição Valor
 *   01/06 01/06 Entradas CRED LOJ - CART DEBI R$ 110,44
 *   Saldo do dia 01/06/26 R$ 326,74
 */
export function parseC6Statement(text: string): C6ParseResult | null {
  let t = text.replace(/\r\n/g, " ").replace(/\n/g, " ").replace(/\s+/g, " ").trim();

  if (!isC6Bank(t)) return null;

  const brNum = "\\d{1,3}(?:\\.\\d{3})*,\\d{2}";

  // Period — numeric form "( 01/06/2026 - 30/06/2026 )"
  let dataInicial = "";
  let dataFinal = "";
  const numPeriod = t.match(/\(\s*(\d{2}\/\d{2}\/\d{4})\s*-\s*(\d{2}\/\d{2}\/\d{4})\s*\)/);
  if (numPeriod) {
    dataInicial = numPeriod[1];
    dataFinal = numPeriod[2];
  } else {
    const extPeriod = t.match(
      /Per[íi]odo\s*[•·-]?\s*(\d{1,2})\s+de\s+([a-zçãé]+)\s+de\s+(\d{4})\s+at[ée]\s+(\d{1,2})\s+de\s+([a-zçãé]+)\s+de\s+(\d{4})/i
    );
    if (extPeriod) {
      const mi = MESES[extPeriod[2].toLowerCase()] ?? "01";
      const mf = MESES[extPeriod[5].toLowerCase()] ?? "12";
      dataInicial = `${extPeriod[1].padStart(2, "0")}/${mi}/${extPeriod[3]}`;
      dataFinal = `${extPeriod[4].padStart(2, "0")}/${mf}/${extPeriod[6]}`;
    }
  }
  const defaultYear = dataInicial.slice(-4) || String(new Date().getFullYear());

  // Document + account
  const cpfCnpj = t.match(/(\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}|\d{3}\.\d{3}\.\d{3}-\d{2})/)?.[1] ?? "";
  const agencia = t.match(/Ag[eê]ncia\s*:?\s*([\d-]+)/i)?.[1] ?? "";
  const conta = t.match(/Conta\s*:?\s*([\d][\d-]*)/i)?.[1] ?? "";

  // Owner name: text before the CNPJ/CPF
  let nomeProprietario = "";
  if (cpfCnpj) {
    const idx = t.indexOf(cpfCnpj);
    const before = t.slice(Math.max(0, idx - 120), idx).replace(/[•·]/g, " ").trim();
    const nm = before.match(/([A-ZÀ-Ú0-9][A-Za-zÀ-ú0-9&.\-\s]{3,80})$/);
    nomeProprietario = (nm?.[1] ?? "")
      .replace(/\s+/g, " ")
      .replace(/^[\d:.\-\s]+/, "")
      .trim();
  }

  // Totals
  const entradasHeader = t.match(new RegExp(`Entradas:\\s*R\\$\\s*(${brNum})`, "i"));
  const saidasHeader = t.match(new RegExp(`Sa[íi]das:\\s*R\\$\\s*(${brNum})`, "i"));

  // Body: start at the first table header
  const headerRe = /Data\s+lan[çc]amento\s+Data\s+cont[áa]bil\s+Tipo\s+Descri[çc][ãa]o\s+Valor/i;
  const hMatch = t.match(headerRe);
  let body = hMatch && hMatch.index !== undefined ? t.slice(hMatch.index) : t;
  body = body
    .replace(/---\s*P[áa]gina\s*\d+\s*---/gi, " ")
    .replace(/P[áa]gina\s+\d+\s+de\s+\d+/gi, " ")
    .replace(new RegExp(headerRe.source, "gi"), " ");

  // Daily balances "Saldo do dia 01/06/26 R$ 326,74"
  const saldoDia = new Map<string, number>();
  const saldoRegex = new RegExp(
    `Saldo\\s+do\\s+dia\\s+(\\d{2}\\/\\d{2}\\/\\d{2,4})\\s+(-?)R\\$\\s*(${brNum})`,
    "gi"
  );
  let sm: RegExpExecArray | null;
  while ((sm = saldoRegex.exec(body)) !== null) {
    let d = sm[1];
    const parts = d.split("/");
    if (parts[2].length === 2) d = `${parts[0]}/${parts[1]}/20${parts[2]}`;
    saldoDia.set(d, (sm[2] === "-" ? -1 : 1) * parseBRNumber(sm[3]));
  }
  body = body.replace(saldoRegex, " ").replace(/\s+/g, " ").trim();

  // Cut off the footer (contact info block)
  const footerIdx = body.search(/Informa\s*[çc]\s*[õo]\s*es\s+sujeitas|Atendimento\s+24\s+horas/i);
  if (footerIdx > 0) body = body.slice(0, footerIdx);

  const transactions: C6Transaction[] = [];
  const txRegex = new RegExp(
    `(\\d{2}\\/\\d{2})\\s+(\\d{2}\\/\\d{2})\\s+(.+?)\\s+(-?)R\\$\\s*(${brNum})(?=\\s|$)`,
    "g"
  );

  let match: RegExpExecArray | null;
  while ((match = txRegex.exec(body)) !== null) {
    const [dd, mm] = match[1].split("/");
    const data = `${dd}/${mm}/${defaultYear}`;

    let rest = match[3].replace(/\s+/g, " ").trim();
    let tipo = "";
    for (const cand of TIPOS) {
      if (rest.toLowerCase().startsWith(cand.toLowerCase())) {
        tipo = cand;
        rest = rest.slice(cand.length).trim();
        break;
      }
    }

    const descricao = (tipo && rest ? `${tipo} - ${rest}` : rest || tipo).trim();
    if (!descricao) continue;
    if (/SALDO DO DIA|EXTRATO|PER[IÍ]ODO/i.test(descricao)) continue;
    if (descricao.length > 250) continue;

    let valor = parseBRNumber(match[5]);
    const isNegative = match[4] === "-" || /^(Sa[íi]da|Sa[íi]das|D[ée]bito|Outros gastos|Pagamento)/i.test(tipo);
    valor = isNegative ? -Math.abs(valor) : Math.abs(valor);

    transactions.push({
      data,
      descricao,
      codigo: "",
      valor,
      saldo: saldoDia.get(data) ?? 0,
    });
  }

  const entradas = entradasHeader
    ? parseBRNumber(entradasHeader[1])
    : transactions.filter(x => x.valor > 0).reduce((s, x) => s + x.valor, 0);
  const saidas = saidasHeader
    ? parseBRNumber(saidasHeader[1])
    : transactions.filter(x => x.valor < 0).reduce((s, x) => s + Math.abs(x.valor), 0);

  const header: C6Header = {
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
