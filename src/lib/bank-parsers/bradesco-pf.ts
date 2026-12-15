export interface BradescoPFHeader {
  agencia: string;
  conta: string;
  dataInicial: string;
  dataFinal: string;
  saldoAnterior: number;
  nomeCliente: string;
}

export interface BradescoPFTransaction {
  data: string;
  descricao: string;
  codigo: string;
  valor: number;
  saldo: number;
}

export interface BradescoPFParseResult {
  header: BradescoPFHeader;
  transactions: BradescoPFTransaction[];
}

function parseBRNumber(raw: string): number {
  const cleaned = raw.replace(/\./g, "").replace(",", ".");
  return parseFloat(cleaned);
}

/**
 * Detect if the text is a Bradesco PF (Pessoa Física) mobile statement.
 * PF statements have "Bradesco Celular" and separate Crédito/Débito columns.
 */
export function isBradescoPF(text: string): boolean {
  return /Bradesco\s+Celular/i.test(text) && /Cr[ée]dito\s*\(R\$\)/i.test(text);
}

/**
 * Parse extracted text from a Bradesco PF (Pessoa Física / mobile app) bank statement PDF.
 * 
 * Format differences from PJ:
 * - Header: "Bradesco Celular ... Nome: ... Agência: ... | Conta: ... | Movimentação entre: ... e ..."
 * - Has separate Crédito and Débito columns instead of a single valor column
 * - First data row after header is the previous balance (COD. LANC.)
 */
export function parseBradescoPFStatement(text: string): BradescoPFParseResult | null {
  let t = text.replace(/\r\n/g, " ").replace(/\n/g, " ").replace(/\s+/g, " ").trim();

  // 1) Extract client name
  const nomeMatch = t.match(/Nome:\s*(.+?)\s+Extrato\s+de:/i);
  const nomeCliente = nomeMatch?.[1]?.trim() ?? "";

  // 2) Extract agency and account
  const agContaMatch = t.match(/Ag[eê]ncia:\s*(\d+)\s*\|\s*Conta:\s*([\d]+-[\d]+)/i);
  const agencia = agContaMatch?.[1] ?? "";
  const conta = agContaMatch?.[2] ?? "";

  // 3) Extract date range
  const dateRangeMatch = t.match(/Movimenta[çc][ãa]o\s+entre:\s*(\d{2}\/\d{2}\/\d{4})\s+e\s+(\d{2}\/\d{2}\/\d{4})/i);
  const dataInicial = dateRangeMatch?.[1] ?? "";
  const dataFinal = dateRangeMatch?.[2] ?? "";

  if (!agencia && !conta && !dataInicial) return null;

  const header: BradescoPFHeader = {
    agencia,
    conta,
    dataInicial,
    dataFinal,
    saldoAnterior: 0,
    nomeCliente,
  };

  // 4) Strip ALL page headers to avoid interference
  t = t.replace(
    /Bradesco\s+Celular\s+Data:.*?Saldo\s*\(R\$\)/gi,
    " "
  );
  // Clean up extra whitespace
  t = t.replace(/\s+/g, " ").trim();

  // 5) Extract previous balance from "COD. LANC." line
  // Pattern: date COD. LANC. 0 0,00 <saldo>
  const saldoMatch = t.match(/COD\.\s*LANC\.\s*\d+\s+[\d.,]+\s+([\d.,]+)/i);
  if (saldoMatch) {
    header.saldoAnterior = parseBRNumber(saldoMatch[1]);
  }

  // 6) Parse transactions
  // PF format: DD/MM/YYYY description DD/MM docto credit debit balance
  // Credit or debit will be present (the other is empty/missing in text)
  const transactions: BradescoPFTransaction[] = [];
  let currentDate = "";

  // BR number format
  const brNum = "\\d{1,3}(?:\\.\\d{3})*,\\d{2}";

  // Strategy: find date + description + docto + up to 3 monetary values
  // In PF format we get: credit(or empty), debit(or empty), balance
  // When extracted as text, we typically get 2 or 3 numbers at the end of each line
  
  // Match: optional date, description text, document number, then 2-3 BR numbers
  const txRegex = new RegExp(
    `(?:(\\d{2}\\/\\d{2}\\/\\d{4})\\s+)?` +  // optional full date
    `(.+?)\\s+` +                              // description (lazy)
    `(\\d{2}\\/\\d{2})\\s+` +                  // short date (DD/MM) - this is part of the description for PIX
    `(\\d{4,10})\\s+` +                        // document number
    `(${brNum})\\s+` +                         // first amount
    `(?:(${brNum})\\s+)?` +                    // optional second amount  
    `(${brNum})`,                              // last amount (balance)
    "g"
  );

  // Simpler approach: split into segments by full dates and parse each
  // Let's use a more robust regex that handles the PF format

  // Remove "Total" summary line
  const totalIdx = t.search(/Total\s+[\d.,]+\s+[\d.,]+\s+[\d.,]+/i);
  const workText = totalIdx > -1 ? t.substring(0, totalIdx) : t;

  // Remove COD. LANC. line
  const cleanText = workText.replace(/COD\.\s*LANC\.\s*\d+\s+[\d.,]+\s+[\d.,]+/gi, " ").trim();

  // More flexible regex: date(opt) + text + docNumber + values
  // The PF text merges description with a trailing short date (DD/MM)
  // e.g.: "TRANSFERENCIA PIX DES: Neyllon Charlis Perei 01/03 1746138 20,00 371,75"
  // Here "01/03" is part of the description context, "1746138" is docto
  
  const txRegex2 = new RegExp(
    `(\\d{2}\\/\\d{2}\\/\\d{4})\\s+` +           // full date (required for first in group)
    `(.+?)` +                                      // description
    `\\s+(\\d{4,10})\\s+` +                        // document number  
    `(${brNum})\\s+` +                             // amount 1
    `(${brNum})`,                                  // amount 2 (could be balance)
    "g"
  );

  // First pass: find all full dates and their positions
  const datePositions: { date: string; index: number }[] = [];
  const dateRegex = /(\d{2}\/\d{2}\/\d{4})\s+/g;
  let dm;
  while ((dm = dateRegex.exec(cleanText)) !== null) {
    datePositions.push({ date: dm[1], index: dm.index });
  }

  // For each date position, extract the text until the next date
  for (let i = 0; i < datePositions.length; i++) {
    const startIdx = datePositions[i].index + datePositions[i].date.length;
    const endIdx = i + 1 < datePositions.length ? datePositions[i + 1].index : cleanText.length;
    currentDate = datePositions[i].date;
    
    const segment = cleanText.substring(startIdx, endIdx).trim();
    if (!segment) continue;

    // Extract transactions from segment - there can be multiple per date
    // Pattern: description docto amount1 amount2 [amount3]
    // We need to handle that credit or debit might be missing in text
    
    const segTxRegex = new RegExp(
      `(.+?)\\s+(\\d{4,10})\\s+(${brNum})\\s+(${brNum})(?:\\s+(${brNum}))?`,
      "g"
    );

    let sm;
    while ((sm = segTxRegex.exec(segment)) !== null) {
      let descricao = sm[1].trim();
      const codigo = sm[2];
      const val1 = parseBRNumber(sm[3]);
      const val2 = parseBRNumber(sm[4]);
      const val3 = sm[5] ? parseBRNumber(sm[5]) : null;

      // Skip summary/header lines
      if (
        descricao.toUpperCase().includes("SALDO DO DIA") ||
        descricao.toUpperCase().includes("S A L D O") ||
        descricao.toUpperCase().includes("EXTRATO MENSAL") ||
        descricao.toUpperCase().includes("COD. LANC") ||
        descricao.toUpperCase().includes("EXTRATO INEXISTENTE")
      ) {
        continue;
      }

      // Clean trailing short date from description (e.g., "... 01/03")
      descricao = descricao.replace(/\s+\d{2}\/\d{2}\s*$/, "").trim();

      let valor: number;
      let saldo: number;

      if (val3 !== null) {
        // 3 values: credit, debit, balance
        // One of credit/debit should be 0 or very small
        if (val1 > 0 && val2 === 0) {
          valor = val1; // credit
          saldo = val3;
        } else if (val1 === 0 && val2 > 0) {
          valor = -val2; // debit
          saldo = val3;
        } else {
          // Both non-zero - likely credit=val1, debit=val2
          valor = val1 > 0 ? val1 : -val2;
          saldo = val3;
        }
      } else {
        // 2 values: amount and balance
        // Determine if credit or debit by checking if balance increased or decreased
        saldo = val2;
        // We can't easily determine direction with just 2 values,
        // but typically in PF format, if only one column has value:
        // Check previous transaction's balance to determine direction
        const prevSaldo = transactions.length > 0 
          ? transactions[transactions.length - 1].saldo 
          : header.saldoAnterior;
        
        if (saldo > prevSaldo) {
          valor = val1; // credit (positive)
        } else {
          valor = -val1; // debit (negative)
        }
      }

      transactions.push({
        data: currentDate,
        descricao,
        codigo,
        valor,
        saldo,
      });
    }
  }

  if (transactions.length === 0) return null;

  return { header, transactions };
}
