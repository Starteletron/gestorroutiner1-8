import { useState, useEffect } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Link } from "react-router-dom";
import {
  Upload,
  FileText,
  Loader2,
  CheckCircle2,
  AlertCircle,
  X,
  DollarSign,
  User,
  Briefcase,
  ChevronDown,
  ChevronUp,
  Eye,
  LinkIcon,
  UserCheck,
  Send,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface PayrollReceipt {
  nome_funcionario: string;
  codigo_funcionario: string | null;
  cargo: string | null;
  departamento: string | null;
  filial: string | null;
  cbo: string | null;
  cpf: string | null;
  cnpj_empresa: string | null;
  razao_social_empresa: string | null;
  competencia: string | null;
  tipo_folha: string | null;
  tipo_processamento: string | null;
  tipo_vinculo: string | null;
  admissao: string | null;
  salario_base: number | null;
  salario_contratual_inss: number | null;
  proventos: Array<{ codigo?: string; descricao: string; referencia?: string; valor: number }>;
  descontos: Array<{ codigo?: string; descricao: string; referencia?: string; valor: number }>;
  total_proventos: number;
  total_descontos: number;
  salario_liquido: number;
  fgts_base: number | null;
  fgts_valor: number | null;
  inss_base: number | null;
  irrf_base: number | null;
  irrf_valor: number | null;
  // Linked employee from DB
  linked_employee_id?: string | null;
  linked_employee_name?: string | null;
}

interface PageData {
  imageUrl: string;
  text: string;
}

type Step = "upload" | "processing" | "results";

// ── Local text parser ──────────────────────────────────────────────
function parseBRNumber(raw: string): number {
  if (!raw) return 0;
  const cleaned = raw.replace(/\s/g, "").replace(/\./g, "").replace(",", ".");
  const n = parseFloat(cleaned);
  return isNaN(n) ? 0 : n;
}

function normalizePayrollText(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

type ReceiptFGTSSource = Pick<
  PayrollReceipt,
  "fgts_valor" | "fgts_base" | "total_proventos" | "proventos" | "descontos"
>;

const FGTS_EVENT_REGEX = /F\.?G\.?T\.?S/i;
const IRRF_EVENT_REGEX = /I\.?R\.?R\.?F|I\.?R\b|IMPOSTO\s*DE\s*RENDA|IMPOSTODERENDA/i;

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

function resolveFGTSValue(receipt: ReceiptFGTSSource): number {
  const extractedValue = receipt.fgts_valor && receipt.fgts_valor > 0 ? receipt.fgts_valor : 0;
  const fgtsFromEvents = [...receipt.descontos, ...receipt.proventos]
    .filter((event) => FGTS_EVENT_REGEX.test(event.descricao))
    .reduce((sum, event) => sum + event.valor, 0);
  const computedFromBase =
    receipt.fgts_base && receipt.fgts_base > 0 ? roundCurrency(receipt.fgts_base * 0.08) : 0;

  if (extractedValue > 0 && computedFromBase > 0) {
    const tolerance = Math.max(0.5, computedFromBase * 0.02);
    if (Math.abs(extractedValue - computedFromBase) <= tolerance) {
      return roundCurrency(extractedValue);
    }
  }

  if (fgtsFromEvents > 0) return roundCurrency(fgtsFromEvents);
  if (computedFromBase > 0) return computedFromBase;
  if (extractedValue > 0) return roundCurrency(extractedValue);
  if (receipt.total_proventos > 0) return roundCurrency(receipt.total_proventos * 0.08);
  return 0;
}

function getParsedIRRFValue(receipt: Pick<PayrollReceipt, "descontos">): number {
  return roundCurrency(
    receipt.descontos
      .filter((event) => IRRF_EVENT_REGEX.test(event.descricao))
      .reduce((sum, event) => sum + event.valor, 0),
  );
}

function resolveIRRFValue(receipt: Pick<PayrollReceipt, "descontos" | "irrf_valor">): number {
  if (receipt.irrf_valor && receipt.irrf_valor > 0) return roundCurrency(receipt.irrf_valor);

  const irrfFromDescontos = getParsedIRRFValue(receipt);
  if (irrfFromDescontos > 0) return irrfFromDescontos;

  return 0;
}

function getDisplayDescontos(receipt: PayrollReceipt): PayrollReceipt["descontos"] {
  const irrf = resolveIRRFValue(receipt);
  const displayDescontos = receipt.descontos.filter(
    (event) => !IRRF_EVENT_REGEX.test(event.descricao),
  );
  const hasFGTS = displayDescontos.some((event) => FGTS_EVENT_REGEX.test(event.descricao));

  if (irrf > 0) {
    displayDescontos.push({
      codigo: "IRRF",
      descricao: "IMPOSTO DE RENDA",
      valor: irrf,
    });
  }

  if (!hasFGTS) {
    const fgts = resolveFGTSValue(receipt);
    if (fgts > 0) {
      displayDescontos.push({
        codigo: "FGTS",
        descricao: "FGTS DO MÊS",
        valor: fgts,
      });
    }
  }

  return displayDescontos;
}

function getDisplayTotalDescontos(receipt: PayrollReceipt): number {
  return roundCurrency(getDisplayDescontos(receipt).reduce((sum, event) => sum + event.valor, 0));
}

// Split concatenated uppercase names like "ANDRESSABORGESALMEIDAPAIXAO"
// into "ANDRESSA BORGES ALMEIDA PAIXAO" using common Brazilian name patterns
function splitConcatenatedName(name: string): string {
  // Remove any digits from the name
  let cleaned = name.replace(/\d+/g, "").trim();
  
  // If already has spaces and looks normal, just return cleaned
  if (cleaned.split(/\s+/).length >= 2) return cleaned;
  
  // Common Brazilian name parts for splitting
  const nameParts = [
    "MARIA","JOSE","JOAO","ANA","FRANCISCO","ANTONIO","CARLOS","PAULO","PEDRO","LUCAS",
    "LUIZ","LUIS","MARCOS","ANDRE","ANDRESSA","ADRIANA","ADRIANO","ALESSANDRA","ALESSANDRO",
    "ALEX","ALEXANDRE","ALINE","AMANDA","ANDERSON","ANDREA","ANGELA","APARECIDA","BEATRIZ",
    "BRUNA","BRUNO","CAMILA","CARLA","CAROLINA","CECILIA","CELIA","CLAUDIA","CLAUDIO",
    "CRISTIANE","CRISTINA","DANIEL","DANIELA","DEBORA","DENISE","DIEGO","DOUGLAS","EDSON",
    "EDUARDO","ELAINE","ELIANA","ELIZABETE","ELIZABETH","EMERSON","FABIANA","FABIANO","FABIO",
    "FELIPE","FERNANDA","FERNANDO","FLAVIA","FLAVIO","GABRIEL","GILBERTO","GIOVANA","GISELE",
    "GUILHERME","GUSTAVO","HELENA","HENRIQUE","IGOR","ISABELA","IVAN","IVONE","JACKSON",
    "JACQUELINE","JAQUELINE","JESSICA","JORGE","JOSEFA","JULIANA","JULIANO","JULIO","KARINA",
    "KELLY","LARISSA","LEANDRO","LEONARDO","LETICIA","LILIAN","LORENA","LUANA","LUCIA",
    "LUCIANA","LUCIANO","LUCIENE","LUCILENE","MARCELA","MARCELO","MARCIA","MARCIO","MARGARETE",
    "MARGARIDA","MARIANA","MARIO","MARLENE","MARTA","MATEUS","MATHEUS","MAURICIO","MICHELE",
    "MONICA","NATHALIA","NETO","PATRICIA","RAFAEL","RAFAELA","RAQUEL","REGINA","RENATA","RENATO",
    "RICARDO","RITA","ROBERTA","ROBERTO","RODRIGO","ROSA","ROSANA","ROSANGELA","SANDRA",
    "SANTOS","SARAH","SEBASTIAO","SERGIO","SILVANA","SILVIA","SIMONE","SONIA","SUELI",
    "TATIANA","TATIANE","TEREZA","TERESA","THIAGO","TIAGO","VAGNER","VALERIA","VANESSA",
    "VERA","VICTOR","VINICIUS","VITOR","VIVIANE","WAGNER","WELLINGTON","WILLIAM",
    "OTAVIO","CHAYENE","RAYANE","RAYANA","RAYANNE","DAYANE","DAYANA",
    "BORGES","ALMEIDA","PAIXAO","SILVA","SOUZA","SOUSA","SANTOS","OLIVEIRA","PEREIRA",
    "LIMA","CARVALHO","FERREIRA","RODRIGUES","GOMES","RIBEIRO","MARTINS","ROCHA","COSTA",
    "ARAUJO","NASCIMENTO","BARBOSA","MOREIRA","MOURA","CARDOSO","TEIXEIRA","CORREIA",
    "DIAS","VIEIRA","MONTEIRO","MENDES","FREITAS","BARROS","MELO","NUNES","CAMPOS",
    "RAMOS","LOPES","PINTO","MIRANDA","BATISTA","REIS","CRUZ","CUNHA","DUARTE",
    "CASTRO","MACHADO","FARIAS","FONSECA","JESUS","SAMPAIO","MARQUES","GUIMARAES",
    "MATOS","ABREU","BRITO","AMARAL","MEDEIROS","ANDRADE","ASSIS","BEZERRA","BRAGA",
    "BUENO","CABRAL","CAMARGO","CARNEIRO","CAVALCANTE","CAVALCANTI","COELHO","DANTAS",
    "FIGUEIREDO","FRANCO","LACERDA","LEAL","LEITE","MAGALHAES","MAIA","NOGUEIRA",
    "PACHECO","PASSOS","PEIXOTO","PIRES","QUEIROZ","RANGEL","RESENDE","SA","SALGADO",
    "SIQUEIRA","TAVARES","TOLEDO","VASCONCELOS","VIANA","ALVES",
    "DA","DE","DO","DAS","DOS",
  ];
  
  // Sort by length descending so longer names match first
  const sorted = [...nameParts].sort((a, b) => b.length - a.length);
  
  let remaining = cleaned.toUpperCase();
  const parts: string[] = [];
  
  while (remaining.length > 0) {
    let matched = false;
    for (const part of sorted) {
      if (remaining.startsWith(part)) {
        parts.push(part);
        remaining = remaining.slice(part.length);
        matched = true;
        break;
      }
    }
    if (!matched) {
      // Take one character and append to last part or create new
      if (parts.length > 0) {
        parts[parts.length - 1] += remaining[0];
      } else {
        parts.push(remaining[0]);
      }
      remaining = remaining.slice(1);
    }
  }
  
  return parts.join(" ").replace(/\s+/g, " ").trim();
}

function cleanEmployeeNameCandidate(value: string): string {
  let cleaned = normalizePayrollText(value)
    .replace(/^\d+\s+/, "")
    .replace(/\b(?:C[óo]digo|Nome\s+d[oe]\s+Funcion[áa]rio|CBO)\b/gi, " ")
    .replace(/\b(?:Admiss[ãa]o|Departamento|Filial|Sal[áa]rio|Compet[êe]ncia|CPF|CNPJ|Cargo|Fun[çc][ãa]o|Folha\s+Mensal)\b.*$/i, "")
    .replace(/\s+\d{4,}(?:-\d+)?$/, "")
    .replace(/\d+/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  
  // Try to split each word that looks concatenated (uppercase, 8+ chars, no spaces)
  const words = cleaned.split(/\s+/);
  const processed = words.map(w => {
    if (w.length >= 8 && /^[A-ZÀ-Ý]+$/.test(w)) {
      return splitConcatenatedName(w);
    }
    return w;
  });
  cleaned = processed.join(" ").replace(/\s{2,}/g, " ").trim();
  
  return cleaned;
}

function isLikelyEmployeeName(value: string): boolean {
  const cleaned = normalizePayrollText(value).replace(/\d+/g, "").trim();
  return (
    cleaned.length > 3 &&
    /[A-Za-zÀ-ÿ]/.test(cleaned) &&
    (cleaned.split(/\s+/).length >= 2 || /^[A-ZÀ-Ý]{8,}$/.test(cleaned)) &&
    !/^(?:Descri[çc][ãa]o|Refer[êe]ncia|Vencimentos|Descontos|Funcion[áa]rio)$/i.test(cleaned)
  );
}

function extractEmployeeHeaderData(headerLines: string[]): {
  codigo_funcionario: string | null;
  nome_funcionario: string;
  cbo: string | null;
} {
  let codigo_funcionario: string | null = null;
  let nome_funcionario = "";
  let cbo: string | null = null;

  const headerText = headerLines.join("\n");

  const inlineBeforeLabelMatch = headerText.match(
    /C[óo]digo\s*[:\-]?\s*(\d+)\s+([\s\S]+?)\s+Nome\s+d[oe]\s+Funcion[áa]rio(?:\s+CBO)?/i,
  );
  if (inlineBeforeLabelMatch) {
    codigo_funcionario = inlineBeforeLabelMatch[1];
    const candidateName = cleanEmployeeNameCandidate(inlineBeforeLabelMatch[2]);
    if (isLikelyEmployeeName(candidateName)) {
      nome_funcionario = candidateName;
    }
  }

  const labelLineIndex = headerLines.findIndex(
    (line) => /C[óo]digo/i.test(line) && /Nome\s+d[oe]\s+Funcion[áa]rio/i.test(line),
  );

  if (labelLineIndex >= 0 && (!codigo_funcionario || !nome_funcionario)) {
    const labelLine = normalizePayrollText(headerLines[labelLineIndex]);
    const sameLineAfterLabelsMatch = labelLine.match(
      /Nome\s+d[oe]\s+Funcion[áa]rio(?:\s+CBO)?\s+(\d+)\s+(.+)/i,
    );

    if (sameLineAfterLabelsMatch) {
      codigo_funcionario = codigo_funcionario || sameLineAfterLabelsMatch[1];
      let tail = normalizePayrollText(sameLineAfterLabelsMatch[2]);
      const cboTailMatch = tail.match(/^(.*?)(?:\s+(\d{4,}(?:-\d+)?))$/);
      if (cboTailMatch) {
        tail = cboTailMatch[1];
        cbo = cbo || cboTailMatch[2];
      }

      const candidateName = cleanEmployeeNameCandidate(tail);
      if (isLikelyEmployeeName(candidateName)) {
        nome_funcionario = candidateName;
      }
    }
  }

  if (labelLineIndex >= 0 && (!codigo_funcionario || !nome_funcionario)) {
    for (let i = labelLineIndex + 1; i < Math.min(headerLines.length, labelLineIndex + 4); i++) {
      const candidateLine = normalizePayrollText(headerLines[i]);
      if (!candidateLine) continue;
      if (/C[óo]digo\s+Descri[çc][ãa]o/i.test(candidateLine)) break;
      if (/^(?:Recibo|Folha\s+Mensal|Compet[êe]ncia|Admiss[ãa]o|Departamento|Filial|Sal[áa]rio|Base\s*C[áa]lc|CPF|CNPJ|Cargo|Fun[çc][ãa]o|Total|Valor\s+L[íi]quido)/i.test(candidateLine)) {
        continue;
      }

      const codeAndNameMatch = candidateLine.match(/^(\d+)\s+(.+)$/);
      if (!codeAndNameMatch) continue;

      let remainder = normalizePayrollText(codeAndNameMatch[2]);
      const cboTailMatch = remainder.match(/^(.*?)(?:\s+(\d{4,}(?:-\d+)?))$/);
      if (cboTailMatch) {
        remainder = cboTailMatch[1];
        cbo = cbo || cboTailMatch[2];
      }

      const candidateName = cleanEmployeeNameCandidate(remainder);
      if (isLikelyEmployeeName(candidateName)) {
        codigo_funcionario = codeAndNameMatch[1];
        nome_funcionario = candidateName;
        break;
      }
    }
  }

  return { codigo_funcionario, nome_funcionario, cbo };
}

function parsePayrollText(allText: string): PayrollReceipt[] {
  // Split by common receipt separators, or treat entire text as one block
  const markerRegex = /(?=RECIBO DE PAGAMENTO|CONTRACHEQUE|HOLERITE|DEMONSTRATIVO DE PAGAMENTO)/i;
  let blocks: string[];
  if (markerRegex.test(allText)) {
    blocks = allText.split(markerRegex).filter(b => b.trim().length > 30);
  } else {
    // No markers found — treat entire text as one receipt
    blocks = [allText];
  }
  const receipts: PayrollReceipt[] = [];
  const seenSignatures = new Set<string>();

  for (const block of blocks) {
    if (block.trim().length < 30) continue;

    const lines = block.split(/\n/).map((l) => normalizePayrollText(l)).filter(Boolean);
    const fullBlock = lines.join(" ");
    const tableHeaderRegex = /C[óo]digo\s+Descri[çc][ãa]o\s+Refer[êe]ncia/i;
    const tableStartIndex = lines.findIndex((line) => tableHeaderRegex.test(line));
    const headerLines = lines.slice(0, tableStartIndex >= 0 ? tableStartIndex : lines.length);

    // ── Empresa: razão social aparece antes do CNPJ ──
    let razao_social_empresa: string | null = null;
    let cnpj_empresa: string | null = null;
    const cnpjMatch = fullBlock.match(/(\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2})/);
    if (cnpjMatch) {
      cnpj_empresa = cnpjMatch[1];
      const beforeCnpj = fullBlock.substring(0, cnpjMatch.index).trim();
      const words = beforeCnpj.split(/\s+/);
      // Take last meaningful words before CNPJ as company name
      const companyParts: string[] = [];
      for (let i = words.length - 1; i >= 0 && companyParts.length < 10; i--) {
        const w = words[i];
        if (/^(RECIBO|PAGAMENTO|CONTRACHEQUE|HOLERITE|DEMONSTRATIVO|DE|DO)$/i.test(w)) break;
        companyParts.unshift(w);
      }
      if (companyParts.length > 0) razao_social_empresa = companyParts.join(" ");
    }

    // ── Código do funcionário: logo após "Código" ──
    let codigo_funcionario: string | null = null;

    // ── Nome do funcionário: entre "Código" e "Nome do Funcionário CBO" ──
    let nome = "";
    const employeeHeader = extractEmployeeHeaderData(headerLines);
    codigo_funcionario = employeeHeader.codigo_funcionario;
    nome = employeeHeader.nome_funcionario;

    if (!codigo_funcionario) {
      const codMatch = fullBlock.match(/C[óo]digo\s+(\d+)/i);
      if (codMatch) codigo_funcionario = codMatch[1];
    }

    // ── CBO: logo após "CBO" ──
    let cbo: string | null = null;
    const cboMatch = fullBlock.match(/CBO\s*[:\-]?\s*(\S+)/i);
    if (cboMatch) cbo = cboMatch[1];
    if (!cbo && employeeHeader.cbo) cbo = employeeHeader.cbo;

    // ── Departamento: logo após "Departamento" ──
    let departamento: string | null = null;
    const depMatch = fullBlock.match(/Departamento\s*[:\-]?\s*([A-Za-záéíóúâêôãõçÀ-ÿ\s]+?)(?:\s{2,}|Filial|C[óo]digo|$)/i);
    if (depMatch) departamento = depMatch[1].trim();

    // ── Filial: logo após "Filial" ──
    let filial: string | null = null;
    const filMatch = fullBlock.match(/Filial\s*[:\-]?\s*([A-Za-záéíóúâêôãõçÀ-ÿ0-9\s]+?)(?:\s{2,}|Departamento|C[óo]digo|$)/i);
    if (filMatch) filial = filMatch[1].trim();

    // ── Tipo de folha e Competência: "Folha Mensal" + texto antes de "GERAL" ──
    let tipo_folha: string | null = null;
    let competencia: string | null = null;
    let tipo_processamento: string | null = null;
    const folhaMatch = fullBlock.match(/Folha\s+Mensal\s+(.+?)(?:\s+GERAL|\s+COMPLEMENTAR|\s+ADIANTAMENTO)/i);
    if (folhaMatch) {
      tipo_folha = "Folha Mensal";
      competencia = folhaMatch[1].trim();
    }
    // Tipo de processamento: "GERAL", "COMPLEMENTAR", etc.
    const procMatch = fullBlock.match(/(?:Folha\s+Mensal\s+.+?\s+)(GERAL|COMPLEMENTAR|ADIANTAMENTO|RESCIS[ÃA]O)/i);
    if (procMatch) tipo_processamento = procMatch[1];
    // Fallback competência
    if (!competencia) {
      const compFallback = fullBlock.match(/(?:Competência|Referência|Período|Mês\/Ano)\s*[:\-]?\s*(\d{2}\/\d{4})/i);
      if (compFallback) competencia = compFallback[1];
    }

    // ── Tipo de vínculo: "Mensalista", "Horista", etc. ──
    let tipo_vinculo: string | null = null;
    const vincMatch = fullBlock.match(/\b(Mensalista|Horista|Diarista|Comissionista|Intermitente)\b/i);
    if (vincMatch) tipo_vinculo = vincMatch[1];

    // ── Data de admissão: logo após "Admissão:" ──
    let admissao: string | null = null;
    const admMatch = fullBlock.match(/Admiss[ãa]o\s*[:\-]?\s*(\d{2}\/\d{2}\/\d{4})/i);
    if (admMatch) admissao = admMatch[1];

    // ── Cargo: aparece após a data de admissão, texto em maiúsculas ──
    let cargo: string | null = null;
    if (admissao) {
      const afterAdm = fullBlock.substring(fullBlock.indexOf(admissao) + admissao.length);
      const cargoMatch = afterAdm.match(/\s*([A-ZÁÉÍÓÚÂÊÔÃÕÇ][A-ZÁÉÍÓÚÂÊÔÃÕÇ\s/]+?)(?:\s{2,}|Sal[áa]rio|Base|C[óo]digo|\d)/);
      if (cargoMatch && cargoMatch[1].trim().length > 2) {
        cargo = cargoMatch[1].trim();
      }
    }
    if (!cargo) {
      const cargoFallback = fullBlock.match(/(?:Cargo|Função)\s*[:\-]?\s*([A-Za-záéíóúâêôãõçÀ-ÿ\s/]+?)(?:\s{2,}|$|\d)/i);
      if (cargoFallback) cargo = cargoFallback[1].trim();
    }

    // ── CPF ──
    let cpf: string | null = null;
    const cpfMatch = fullBlock.match(/CPF\s*[:\-]?\s*([\d]{3}\.?[\d]{3}\.?[\d]{3}-?[\d]{2})/i);
    if (cpfMatch) cpf = cpfMatch[1];

    // ── Salário Base: logo após "Salário Base" ──
    let salario_base: number | null = null;
    const salBaseMatch = fullBlock.match(/Sal[áa]rio\s*Base\s*[:\-]?\s*([\d.,]+)/i);
    if (salBaseMatch) salario_base = parseBRNumber(salBaseMatch[1]);

    // ── Salário Contratual INSS: logo após "Sal. Contr. INSS" ──
    let salario_contratual_inss: number | null = null;
    const salInssMatch = fullBlock.match(/Sal\.?\s*Contr\.?\s*INSS\s*[:\-]?\s*([\d.,]+)/i);
    if (salInssMatch) salario_contratual_inss = parseBRNumber(salInssMatch[1]);

    // ── Base Cálc. FGTS e FGTS do Mês ──
    let fgts_base: number | null = null;
    let fgts_valor: number | null = null;
    let inss_base: number | null = null;
    let irrf_base: number | null = null;
    let irrf_valor: number | null = null;

    // ── POSITIONAL FOOTER PARSER ──
    // Preserve original line structure because flattening the block can lose
    // the header/value alignment used in payroll footer summaries.
    const footerHeaderIndex = lines.findIndex(
      (line) =>
        /Sal[áa]rio\s*Base/i.test(line) &&
        /F\.?G\.?T\.?S/i.test(line) &&
        /Faixa\s*I\.?R\.?R\.?F/i.test(line),
    );
    if (footerHeaderIndex >= 0) {
      const headerLine = lines[footerHeaderIndex];
      const valuesLine =
        lines
          .slice(footerHeaderIndex + 1, footerHeaderIndex + 4)
          .find((line) => ((line.match(/\d{1,3}(?:\.\d{3})*,\d{2}|\d+,\d+|\d+\.\d+/g) || []).length >= 4)) || "";

      if (valuesLine) {
        const allNums = valuesLine.match(/\d{1,3}(?:\.\d{3})*,\d{2}|\d+,\d+|\d+\.\d+/g) || [];
        const colPatterns = [
          { key: 'salario_base', pattern: /Sal[áa]rio\s*Base/i },
          { key: 'sal_contr_inss', pattern: /Sal\.?\s*Contr\.?\s*I\.?N\.?S\.?S/i },
          { key: 'base_fgts', pattern: /Base\s*C[áa]lc\.?\s*\.?\s*F\.?G\.?T\.?S/i },
          { key: 'fgts_mes', pattern: /F\.?G\.?T\.?S\.?\s*d[oe]\s*M[êeé]s/i },
          { key: 'base_irrf', pattern: /Base\s*C[áa]lc\.?\s*\.?\s*I\.?R\.?(?:R\.?F)?/i },
          { key: 'faixa_irrf', pattern: /Faixa\s*I\.?R\.?R\.?F/i },
        ];

        const foundCols = colPatterns
          .map((cp) => {
            const match = headerLine.match(cp.pattern);
            return match ? { key: cp.key, pos: headerLine.indexOf(match[0]) } : null;
          })
          .filter(Boolean)
          .sort((a, b) => a!.pos - b!.pos);

        foundCols.forEach((col, idx) => {
          if (idx >= allNums.length) return;
          const rawValue = allNums[idx];
          const val = parseBRNumber(rawValue);
          if (col!.key === 'salario_base' && salario_base === null) salario_base = val;
          if (col!.key === 'sal_contr_inss' && salario_contratual_inss === null) salario_contratual_inss = val;
          if (col!.key === 'base_fgts' && fgts_base === null) fgts_base = val;
          if (col!.key === 'fgts_mes' && fgts_valor === null) fgts_valor = val;
          if (col!.key === 'base_irrf' && irrf_base === null) irrf_base = val;
          if (col!.key === 'faixa_irrf' && irrf_valor === null) irrf_valor = val;
        });
      }
    }

    // ── Inline regex fallbacks (for single-line footer or concatenated text) ──
    if (!fgts_base) {
      const fgtsBaseMatch = fullBlock.match(/Base\s*C[áa]lc\.?\s*\.?\s*F\.?G\.?T\.?S\.?\s*[:\-]?\s*([\d.,]+)/i);
      if (fgtsBaseMatch) fgts_base = parseBRNumber(fgtsBaseMatch[1]);
    }
    if (!fgts_valor) {
      const fgtsValMatch = fullBlock.match(/F\.?G\.?T\.?S\.?\s*d[oe]\s*M[êeé]s\s*[:\-]?\s*([\d.,]+)/i);
      if (fgtsValMatch) fgts_valor = parseBRNumber(fgtsValMatch[1]);
    }

    // ── Fallback FGTS: value right after "Faixa IRRF <value>" ──
    if (!fgts_valor) {
      const fgtsFallback = fullBlock.match(/Faixa\s*I\.?R\.?R\.?F\.?\s*[:\-]?\s*[\d.,]+%?\s+([\d.,]+)/i);
      if (fgtsFallback) fgts_valor = parseBRNumber(fgtsFallback[1]);
    }

    // ── Fallback FGTS: look for FGTS anywhere after totals ──
    if (!fgts_valor) {
      const totalsArea = fullBlock.match(/Total\s*de\s*Descontos[\s\S]*/i);
      if (totalsArea) {
        const fgtsAnywhere = totalsArea[0].match(/F\.?G\.?T\.?S\.?\s*[:\-]?\s*([\d.,]+)/i);
        if (fgtsAnywhere) fgts_valor = parseBRNumber(fgtsAnywhere[1]);
      }
    }

    // ── Base Cálc. IRRF, INSS e Faixa IRRF (regex fallbacks) ──
    if (!inss_base) {
      const inssBaseMatch = fullBlock.match(/Base\s*C[áa]lc\.?\s*\.?\s*I\.?N\.?S\.?S\.?\s*[:\-]?\s*([\d.,]+)/i);
      if (inssBaseMatch) inss_base = parseBRNumber(inssBaseMatch[1]);
    }
    if (!irrf_base) {
      const irrfBaseMatch = fullBlock.match(/Base\s*C[áa]lc\.?\s*\.?\s*IR(?:RF)?\s*[:\-]?\s*([\d.,]+)/i);
      if (irrfBaseMatch) irrf_base = parseBRNumber(irrfBaseMatch[1]);
    }
    if (irrf_valor === null) {
      // Match only on the SAME line as "Faixa IRRF" to avoid grabbing salary base from next line
      const irrfFaixaMatch = fullBlock.match(/Faixa\s*I\.?R\.?R\.?F\.?\s*[:\-]?\s*([\d.,]+)/i);
      if (irrfFaixaMatch) {
        const val = parseBRNumber(irrfFaixaMatch[1]);
        // Sanity: IRRF value should be much smaller than salary base; skip if it equals salary
        if (salario_base === null || val !== salario_base) {
          irrf_valor = val;
        }
      }
    }

    // ── Final normalize FGTS using the most trustworthy source ──
    fgts_valor = resolveFGTSValue({
      fgts_valor,
      fgts_base,
      total_proventos: 0,
      proventos: [],
      descontos: [],
    }) || fgts_valor;

    // ── Eventos (proventos & descontos) ──
    // CRITICAL: Only parse lines AFTER the table header "Código Descrição Referência Vencimentos Descontos"
    const proventos: Array<{ codigo?: string; descricao: string; referencia?: string; valor: number }> = [];
    const descontos: Array<{ codigo?: string; descricao: string; referencia?: string; valor: number }> = [];

    const usedDescriptions = new Set<string>();

    // Known discount events
    const isDescontoEvent = (desc: string) =>
      /I\.?N\.?S\.?S\.?|IRRF|IR\s|IMPOSTO\s*DE\s*RENDA|IMPOSTODERENDA|F\.?G\.?T\.?S|FALTA|ATRASO|DESCONTO|V\.?T\.?|PENSÃO|EMPRÉSTIMO|ADIANTAMENTO|SINDIC|ASSIST|FARMÁCIA|CONTRIB/i.test(desc);

    // If no table header found, skip event parsing entirely
    if (tableStartIndex >= 0) {
      for (let li = tableStartIndex + 1; li < lines.length; li++) {
        const line = lines[li];

        // Stop at end-of-receipt markers
        if (/Declaro\s+ter\s+recebido/i.test(line)) break;
        if (/Assinatura\s+do\s+Funcion/i.test(line)) break;
        if (/Total\s+(?:de\s+)?Vencimentos/i.test(line)) break;
        if (/Total\s+(?:de\s+)?Descontos/i.test(line)) break;
        if (/Valor\s+L[íi]quido/i.test(line)) break;

        // Skip if line contains the employee name
        if (nome && nome.length > 3) {
          const nameNorm = nome.replace(/\s+/g, "").toLowerCase();
          const lineNorm = line.replace(/\s+/g, "").toLowerCase();
          if (lineNorm.includes(nameNorm) || nameNorm.includes(lineNorm.replace(/^\d+/, ""))) continue;
        }

        // Skip lines that don't end with a number
        if (!/[\d.,]+\s*$/.test(line)) continue;

        // Pattern: CODE DESCRIPTION REF VENCIMENTOS DESCONTOS
        const fullMatch = line.match(/^(\d+)\s+(.+?)\s+([\d.,]+)\s+([\d.,]+)\s+([\d.,]+)\s*$/);
        if (fullMatch) {
          const cod = fullMatch[1];
          const desc = fullMatch[2].trim();
          const ref = fullMatch[3];
          const venc = parseBRNumber(fullMatch[4]);
          const disc = parseBRNumber(fullMatch[5]);
          if (!usedDescriptions.has(desc)) {
            usedDescriptions.add(desc);
            if (disc > 0) descontos.push({ codigo: cod, descricao: desc, referencia: ref, valor: disc });
            else if (venc > 0) proventos.push({ codigo: cod, descricao: desc, referencia: ref, valor: venc });
          }
          continue;
        }

        // Pattern: CODE DESCRIPTION REF VALUE
        const codeRefValMatch = line.match(/^(\d+)\s+(.+?)\s+([\d.,]+)\s+([\d.,]+)\s*$/);
        if (codeRefValMatch) {
          const cod = codeRefValMatch[1];
          const desc = codeRefValMatch[2].trim();
          const ref = codeRefValMatch[3];
          const val = parseBRNumber(codeRefValMatch[4]);
          if (val > 0 && !usedDescriptions.has(desc)) {
            usedDescriptions.add(desc);
            if (isDescontoEvent(desc)) descontos.push({ codigo: cod, descricao: desc, referencia: ref, valor: val });
            else proventos.push({ codigo: cod, descricao: desc, referencia: ref, valor: val });
          }
          continue;
        }

        // Pattern: DESCRIPTION REF VALUE (no code)
        const multiValMatch = line.match(/^(.+?)\s+([\d.,]+)\s+([\d.,]+)\s*$/);
        if (multiValMatch) {
          const desc = multiValMatch[1].trim();
          const ref = multiValMatch[2];
          const val = parseBRNumber(multiValMatch[3]);
          if (val > 0 && desc.length > 2 && !usedDescriptions.has(desc)) {
            usedDescriptions.add(desc);
            if (isDescontoEvent(desc)) descontos.push({ descricao: desc, referencia: ref, valor: val });
            else proventos.push({ descricao: desc, referencia: ref, valor: val });
          }
          continue;
        }

        // Pattern: DESCRIPTION VALUE
        const singleValMatch = line.match(/^(.+?)\s+([\d.,]+)\s*$/);
        if (singleValMatch) {
          const desc = singleValMatch[1].trim();
          const val = parseBRNumber(singleValMatch[2]);
          if (val > 0 && desc.length > 2 && !usedDescriptions.has(desc)) {
            usedDescriptions.add(desc);
            if (isDescontoEvent(desc)) descontos.push({ descricao: desc, valor: val });
            else proventos.push({ descricao: desc, valor: val });
          }
        }
      }
    }

    // ── Totals: "Total de Vencimentos", "Total de Descontos", "Valor Líquido" ──
    let total_proventos = 0;
    let total_descontos = 0;
    let salario_liquido = 0;

    const tpMatch = fullBlock.match(/Total\s*(?:de\s*)?Vencimentos\s*[:\-]?\s*([\d.,]+)/i);
    if (tpMatch) total_proventos = parseBRNumber(tpMatch[1]);
    else total_proventos = proventos.reduce((s, p) => s + p.valor, 0);

    const tdMatch = fullBlock.match(/Total\s*(?:de\s*)?Descontos\s*[:\-]?\s*([\d.,]+)/i);
    if (tdMatch) total_descontos = parseBRNumber(tdMatch[1]);
    else total_descontos = descontos.reduce((s, d) => s + d.valor, 0);

    const slMatch = fullBlock.match(/Valor\s*L[íi]quido\s*[:\-]?\s*([\d.,]+)/i);
    if (slMatch) salario_liquido = parseBRNumber(slMatch[1]);
    else salario_liquido = total_proventos - total_descontos;

    // ── Final FGTS reconciliation with parsed events and totals ──
    fgts_valor = resolveFGTSValue({
      fgts_valor,
      fgts_base,
      total_proventos,
      proventos,
      descontos,
    });

    // Note: FGTS is an employer obligation, NOT a worker deduction.
    // It is tracked separately via fgts_valor and shown in dashboard KPIs.
    // Do NOT inject it into the descontos array as it would make total_descontos incorrect.

    // ── Deduplication: same name + same values + same competência = duplicate ──
    const signature = `${nome}|${competencia}|${total_proventos}|${total_descontos}|${salario_liquido}`;
    if (seenSignatures.has(signature)) continue;
    seenSignatures.add(signature);

    // Only add if meaningful data found
    if (nome || total_proventos > 0 || proventos.length > 0 || salario_liquido > 0) {
      receipts.push({
        nome_funcionario: nome ? splitConcatenatedName(nome.replace(/\d+/g, "").trim()) || "Funcionário" : "Funcionário",
        codigo_funcionario,
        cargo,
        departamento,
        filial,
        cbo,
        cpf,
        cnpj_empresa,
        razao_social_empresa,
        competencia,
        tipo_folha,
        tipo_processamento,
        tipo_vinculo,
        admissao,
        salario_base,
        salario_contratual_inss,
        proventos,
        descontos,
        total_proventos,
        total_descontos,
        salario_liquido,
        fgts_base,
        fgts_valor,
        inss_base,
        irrf_base,
        irrf_valor,
      });
    }
  }

  return receipts;
}

interface PayrollReceiptAnalysisProps {
  companyId?: string;
  companyName?: string;
  competencia?: string; // formato "YYYY-MM" vindo do seletor de competência
}

export function PayrollReceiptAnalysis({ companyId: contextCompanyId, companyName: contextCompanyName, competencia: contextCompetencia }: PayrollReceiptAnalysisProps = {}) {
  const [step, setStep] = useState<Step>("upload");
  const [fileName, setFileName] = useState("");
  const [receipts, setReceipts] = useState<PayrollReceipt[]>([]);
  const [expandedReceipts, setExpandedReceipts] = useState<Set<number>>(new Set());
  const [pages, setPages] = useState<PageData[]>([]);
  const [processingProgress, setProcessingProgress] = useState(0);
  const [processingStatus, setProcessingStatus] = useState("");
  const [isPostingPayroll, setIsPostingPayroll] = useState(false);

  const handlePostPayroll = async () => {
    if (!contextCompanyId || receipts.length === 0) {
      toast.error("Selecione uma empresa e analise os recibos primeiro");
      return;
    }
    if (!contextCompetencia) {
      toast.error("Selecione a competência no topo da página");
      return;
    }
    setIsPostingPayroll(true);
    try {
      const competenciaFormatted = contextCompetencia; // já vem no formato YYYY-MM
      
      const { data: existing } = await supabase.from("company_financial_transactions").select("id").eq("company_id", contextCompanyId).eq("competencia", competenciaFormatted).eq("origem", "folha_pagamento").limit(1);
      if (existing && existing.length > 0) { toast.error("Já existem lançamentos de folha para esta competência"); return; }
      const today = new Date().toISOString().split("T")[0];
      const SALARY_CATEGORY_ID = "166433b9-452a-4ccd-994d-522956c0e608";
      const txPayload = receipts.filter(r => r.salario_liquido > 0).map(r => ({
        company_id: contextCompanyId, tipo: "despesa" as const, origem: "folha_pagamento",
        descricao: `Salário Líquido - ${r.nome_funcionario}`, valor: r.salario_liquido,
        competencia: competenciaFormatted, status: "pendente", data_vencimento: today,
        categoria_id: SALARY_CATEGORY_ID,
      }));
      if (txPayload.length === 0) { toast.error("Nenhum salário líquido encontrado"); return; }
      const { error } = await supabase.from("company_financial_transactions").insert(txPayload);
      if (error) throw error;
      toast.success(`${txPayload.length} lançamentos de folha criados!`);
    } catch (err) { console.error("Error posting payroll:", err); toast.error("Erro ao lançar folha no financeiro"); }
    finally { setIsPostingPayroll(false); }
  };

  // Normalize name for comparison: remove accents, lowercase, trim
  const normalizeName = (name: string) =>
    name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

  const linkEmployeesToReceipts = async (parsed: PayrollReceipt[]) => {
    try {
      let companyIds: string[] = [];
      const cnpjToCompanyId = new Map<string, string>();

      if (contextCompanyId) {
        // When inside a company context, use that company directly
        companyIds = [contextCompanyId];
        // Still map CNPJs from receipts to the context company
        for (const r of parsed) {
          if (r.cnpj_empresa) cnpjToCompanyId.set(r.cnpj_empresa, contextCompanyId);
        }
      } else {
        // Standalone mode: look up companies by CNPJ
        const cnpjs = [...new Set(parsed.map(r => r.cnpj_empresa).filter(Boolean))] as string[];
        if (cnpjs.length === 0) return;
        const { data: companies } = await supabase.from("companies").select("id, cnpj").in("cnpj", cnpjs);
        if (!companies || companies.length === 0) return;
        for (const c of companies) cnpjToCompanyId.set(c.cnpj, c.id);
        companyIds = companies.map(c => c.id);
      }

      const { data: employees } = await supabase.from("employees").select("id, nome, cpf, company_id, codigo_folha").in("company_id", companyIds);
      if (!employees || employees.length === 0) return;
      const employeesByCompany = new Map<string, Array<{ id: string; name: string; cpf: string | null; codigo_folha: string | null }>>();
      for (const emp of employees) {
        if (!employeesByCompany.has(emp.company_id)) employeesByCompany.set(emp.company_id, []);
        employeesByCompany.get(emp.company_id)!.push({ id: emp.id, name: normalizeName(emp.nome), cpf: emp.cpf, codigo_folha: (emp as any).codigo_folha });
      }
      for (const receipt of parsed) {
        const companyId = contextCompanyId || (receipt.cnpj_empresa ? cnpjToCompanyId.get(receipt.cnpj_empresa) : undefined);
        if (!companyId) continue;
        const empList = employeesByCompany.get(companyId);
        if (!empList) continue;
        const receiptName = normalizeName(receipt.nome_funcionario);

        // 1. Match by payroll code (highest priority)
        if (receipt.codigo_funcionario) {
          const codeClean = receipt.codigo_funcionario.replace(/\D/g, "").replace(/^0+/, "");
          const codeMatch = empList.find(e => e.codigo_folha && e.codigo_folha.replace(/\D/g, "").replace(/^0+/, "") === codeClean);
          if (codeMatch) { receipt.linked_employee_id = codeMatch.id; receipt.linked_employee_name = codeMatch.name; continue; }
        }

        // 2. Match by CPF
        if (receipt.cpf) {
          const cpfClean = receipt.cpf.replace(/\D/g, "");
          const cpfMatch = empList.find(e => e.cpf && e.cpf.replace(/\D/g, "") === cpfClean);
          if (cpfMatch) { receipt.linked_employee_id = cpfMatch.id; receipt.linked_employee_name = cpfMatch.name; continue; }
        }

        // 3. Match by exact name
        const exactMatch = empList.find(e => e.name === receiptName);
        if (exactMatch) { receipt.linked_employee_id = exactMatch.id; receipt.linked_employee_name = exactMatch.name; continue; }

        // 4. Fuzzy name match
        const receiptWords = receiptName.split(" ").filter(w => w.length > 2);
        let bestMatch: { id: string; name: string; score: number } | null = null;
        for (const emp of empList) {
          const empWords = emp.name.split(" ").filter(w => w.length > 2);
          const matchingWords = receiptWords.filter(rw => empWords.some(ew => ew === rw));
          const score = matchingWords.length / Math.max(receiptWords.length, empWords.length);
          if (score >= 0.6 && (!bestMatch || score > bestMatch.score)) bestMatch = { id: emp.id, name: emp.name, score };
        }
        if (bestMatch) { receipt.linked_employee_id = bestMatch.id; receipt.linked_employee_name = bestMatch.name; }
      }
    } catch (err) { console.error("Error linking employees:", err); }
  };

  const formatCurrency = (value: number | null) => {
    if (value === null || value === undefined) return "—";
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(value);
  };

  const loadPdfJs = (): Promise<any> => {
    return new Promise((resolve, reject) => {
      if ((window as any).pdfjsLib) {
        resolve((window as any).pdfjsLib);
        return;
      }
      const script = document.createElement("script");
      script.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
      script.onload = () => {
        const pdfjsLib = (window as any).pdfjsLib;
        pdfjsLib.GlobalWorkerOptions.workerSrc =
          "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
        resolve(pdfjsLib);
      };
      script.onerror = () => reject(new Error("Falha ao carregar PDF.js"));
      document.head.appendChild(script);
    });
  };

  const checkTextQuality = (text: string): boolean => {
    const letterCount = (text.match(/[a-zA-ZÀ-ÿ]/g) || []).length;
    if (text.length < 200 || letterCount < 50) return false;
    // Also check for key payroll keywords — if missing, quality is poor
    const hasKeywords =
      /Total\s*(?:de\s*)?Vencimentos/i.test(text) ||
      /Valor\s*L[ií]quido/i.test(text) ||
      /C[óo]digo\s+Descri[çc][ãa]o/i.test(text);
    return hasKeywords;
  };

  const ocrPageImage = async (imageDataUrl: string): Promise<string> => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) return "";

      const response = await supabase.functions.invoke("ocr-payroll-receipt", {
        body: { image: imageDataUrl },
      });

      if (response.error) {
        console.error("OCR error:", response.error);
        return "";
      }

      return response.data?.text || "";
    } catch (err) {
      console.error("OCR fallback error:", err);
      return "";
    }
  };

  const processPdf = async (file: File): Promise<PageData[]> => {
    const pdfjsLib = await loadPdfJs();
    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;

    const results: PageData[] = [];
    const totalPages = pdf.numPages;

    for (let i = 1; i <= totalPages; i++) {
      setProcessingStatus(`Processando página ${i} de ${totalPages}...`);
      setProcessingProgress(Math.round((i / totalPages) * 70));

      const page = await pdf.getPage(i);

      const scale = 2;
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d");
      if (!context) continue;

      canvas.width = viewport.width;
      canvas.height = viewport.height;

      await page.render({ canvasContext: context, viewport }).promise;

      // Full page image for OCR
      const fullImageUrl = canvas.toDataURL("image/jpeg", 0.85);

      // Cropped top half for display (employee copy)
      const croppedCanvas = document.createElement("canvas");
      croppedCanvas.width = canvas.width;
      croppedCanvas.height = Math.floor(canvas.height / 2);
      const croppedCtx = croppedCanvas.getContext("2d");
      if (croppedCtx) {
        croppedCtx.drawImage(canvas, 0, 0, canvas.width, croppedCanvas.height, 0, 0, canvas.width, croppedCanvas.height);
      }
      const displayImageUrl = (croppedCtx ? croppedCanvas : canvas).toDataURL("image/jpeg", 0.9);

      // Extract text from FULL page preserving line structure via Y-coordinates
      const textContent = await page.getTextContent();
      const Y_TOLERANCE = 3;
      const lineMap = new Map<number, Array<{ str: string; x: number; width: number }>>();

      for (const item of textContent.items as any[]) {
        if (!item.str.trim()) continue;
        const y = Math.round(item.transform[5] / Y_TOLERANCE) * Y_TOLERANCE;
        if (!lineMap.has(y)) lineMap.set(y, []);
        lineMap.get(y)!.push({
          str: item.str,
          x: item.transform[4],
          width: item.width || item.str.length * 5,
        });
      }

      const sortedLines = Array.from(lineMap.entries())
        .sort((a, b) => b[0] - a[0])
        .map(([_, items]) => {
          items.sort((a, b) => a.x - b.x);
          let line = "";
          for (let j = 0; j < items.length; j++) {
            if (j > 0 && items[j].x - (items[j - 1].x + items[j - 1].width) > 10) {
              line += "  ";
            }
            line += items[j].str;
          }
          return line;
        });

      let text = sortedLines.join("\n");

      // Check native text quality — if poor or missing key fields, use OCR
      if (!checkTextQuality(text)) {
        setProcessingStatus(`OCR página ${i} de ${totalPages}...`);
        const ocrText = await ocrPageImage(fullImageUrl);
        if (ocrText && ocrText.length > 50) {
          text = ocrText;
        }
      }

      results.push({ imageUrl: displayImageUrl, text });
    }

    return results;
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
    if (!isPdf) {
      toast.error("Por favor, envie um arquivo PDF");
      return;
    }

    setFileName(file.name);
    setStep("processing");
    setProcessingProgress(0);

    try {
      const extractedPages = await processPdf(file);
      if (extractedPages.length === 0) {
        toast.error("Não foi possível processar o PDF");
        setStep("upload");
        return;
      }

      setPages(extractedPages);

      // Parse each page individually (each page = one receipt)
      setProcessingStatus("Analisando recibos...");
      setProcessingProgress(85);

      const parsed: PayrollReceipt[] = [];
      for (const page of extractedPages) {
        const pageReceipts = parsePayrollText(page.text);
        parsed.push(...pageReceipts);
      }
      // Fallback: try joining all text if per-page didn't work
      if (parsed.length === 0) {
        const allText = extractedPages.map((p) => p.text).join("\n\n");
        const fallbackParsed = parsePayrollText(allText);
        parsed.push(...fallbackParsed);
      }

      if (parsed.length === 0) {
        toast.error("Nenhum recibo encontrado no PDF. Verifique se o PDF contém texto selecionável.");
        setStep("upload");
        return;
      }

      // ── Auto-link employees from DB ──
      setProcessingStatus("Vinculando funcionários...");
      setProcessingProgress(98);
      await linkEmployeesToReceipts(parsed);

      setReceipts(parsed);
      setExpandedReceipts(new Set());
      setStep("results");
      const linkedCount = parsed.filter(r => r.linked_employee_id).length;
      toast.success(`${parsed.length} recibo(s) encontrado(s)! ${linkedCount > 0 ? `${linkedCount} vinculado(s) automaticamente.` : ""}`);
    } catch (err: any) {
      console.error("Error analyzing payroll receipt:", err);
      toast.error(err.message || "Erro ao analisar recibo de pagamento");
      setStep("upload");
    }
  };

  const toggleReceipt = (index: number) => {
    setExpandedReceipts((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  const resetAnalysis = () => {
    setStep("upload");
    setFileName("");
    setReceipts([]);
    setPages([]);
    setExpandedReceipts(new Set());
    setProcessingProgress(0);
    setProcessingStatus("");
  };

  const totalLiquido = receipts.reduce((sum, r) => sum + (r.salario_liquido || 0), 0);
  const totalProventos = receipts.reduce((sum, r) => sum + (r.total_proventos || 0), 0);
  const totalDescontos = receipts.reduce((sum, r) => sum + getDisplayTotalDescontos(r), 0);
  const totalFGTS = receipts.reduce((sum, r) => sum + resolveFGTSValue(r), 0);
  const totalINSS = receipts.reduce((sum, r) => {
    const inssFromDescontos = r.descontos
      .filter(d => /I\.?N\.?S\.?S/i.test(d.descricao))
      .reduce((s, d) => s + d.valor, 0);
    if (inssFromDescontos > 0) return sum + inssFromDescontos;
    if (r.inss_base && r.inss_base > 0) return sum + r.inss_base;
    return sum;
  }, 0);
  const totalIRRF = roundCurrency(receipts.reduce((sum, r) => sum + resolveIRRFValue(r), 0));
  const totalValeAlimentacao = receipts.reduce((sum, r) => {
    const vaFromEvents = [...r.proventos, ...r.descontos]
      .filter(d => /V\.?A\.?\b|VALE\s*ALIMENT|VL\s*ALIMENT|ALIMENTA[ÇC][ÃA]O/i.test(d.descricao))
      .reduce((s, d) => s + d.valor, 0);
    return sum + vaFromEvents;
  }, 0);
  const totalPremiacoes = receipts.reduce((sum, r) => {
    const premFromEvents = [...r.proventos, ...r.descontos]
      .filter(d => /PREMIA|PR[ÊE]MIO|BONIFICA|B[ÔO]NUS/i.test(d.descricao))
      .reduce((s, d) => s + d.valor, 0);
    return sum + premFromEvents;
  }, 0);
  const totalComissoes = receipts.reduce((sum, r) => {
    const comFromEvents = [...r.proventos, ...r.descontos]
      .filter(d => /COMISS[ÃA]O|COMISS[ÕO]ES/i.test(d.descricao))
      .reduce((s, d) => s + d.valor, 0);
    return sum + comFromEvents;
  }, 0);

  return (
    <div className="space-y-6">
      {/* Upload */}
      {step === "upload" && (
        <Card className="border-dashed border-2">
          <CardContent className="py-12 flex flex-col items-center gap-4">
            <Upload className="h-12 w-12 text-muted-foreground" />
            <div className="text-center">
              <h3 className="text-lg font-semibold">Análise de Recibos de Pagamento</h3>
              {contextCompanyName && (
                <p className="text-sm font-medium text-primary mt-1">{contextCompanyName}</p>
              )}
              <p className="text-muted-foreground text-sm mt-1">
                Envie um PDF com recibos de pagamento (holerites/contracheques) para análise automática
              </p>
            </div>
            <label className="cursor-pointer">
              <Button asChild>
                <span>
                  <FileText className="h-4 w-4 mr-2" />
                  Selecionar PDF
                </span>
              </Button>
              <input type="file" accept=".pdf" className="hidden" onChange={handleFileUpload} />
            </label>
          </CardContent>
        </Card>
      )}

      {/* Processing / Analyzing */}
      {step === "processing" && (
        <Card>
          <CardContent className="py-12 flex flex-col items-center gap-4">
            <Loader2 className="h-10 w-10 animate-spin text-primary" />
            <div className="text-center">
              <h3 className="font-semibold">Extraindo texto do PDF...</h3>
              <p className="text-sm text-muted-foreground">{processingStatus || fileName}</p>
            </div>
            <Progress value={processingProgress} className="max-w-xs" />
          </CardContent>
        </Card>
      )}

      {/* Results */}
      {step === "results" && (
        <Tabs defaultValue="dashboard">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-green-600" />
              <span className="font-semibold">
                {receipts.length} recibo(s) — {fileName}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <TabsList>
                <TabsTrigger value="dashboard">Dashboard</TabsTrigger>
                <TabsTrigger value="funcionarios">Funcionários</TabsTrigger>
                <TabsTrigger value="texto" className="gap-1">
                  <FileText className="h-3.5 w-3.5" />
                  Texto
                </TabsTrigger>
                <TabsTrigger value="imagens" className="gap-1">
                  <Eye className="h-3.5 w-3.5" />
                  Imagens
                </TabsTrigger>
              </TabsList>
              <Button variant="outline" size="sm" onClick={resetAnalysis}>
                <X className="h-4 w-4 mr-1" />
                Nova Análise
              </Button>
            </div>
          </div>

          {/* ── Dashboard Tab ── */}
          <TabsContent value="dashboard" className="space-y-4 mt-0">
            <div className="grid gap-3 grid-cols-2 md:grid-cols-4">
              <div className="col-span-2 md:col-span-1 rounded-lg bg-primary/10 p-4 flex flex-col justify-center">
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Líquido Total</span>
                <span className="text-2xl font-bold text-primary mt-1">{formatCurrency(totalLiquido)}</span>
              </div>
              <div className="rounded-lg bg-muted/50 p-4">
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Bruto Total</span>
                <p className="text-lg font-semibold text-foreground mt-1">{formatCurrency(totalProventos)}</p>
              </div>
              <div className="rounded-lg bg-destructive/10 p-4">
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Descontos</span>
                <p className="text-lg font-semibold text-destructive mt-1">{formatCurrency(totalDescontos)}</p>
              </div>
              <div className="rounded-lg bg-muted/50 p-4">
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Funcionários</span>
                <p className="text-lg font-semibold text-foreground mt-1">{receipts.length}</p>
              </div>
              <div className="rounded-lg bg-muted/50 p-4">
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Vinculados</span>
                <p className="text-lg font-semibold mt-1">
                  <span className="text-green-600">{receipts.filter(r => r.linked_employee_id).length}</span>
                  <span className="text-muted-foreground text-sm"> / {receipts.length}</span>
                </p>
              </div>
            </div>

            <div className="grid gap-3 grid-cols-2 md:grid-cols-3">
              <div className="rounded-lg border border-border/50 p-3">
                <span className="text-xs text-muted-foreground uppercase tracking-wide">FGTS</span>
                <p className="text-lg font-semibold text-foreground mt-1">{formatCurrency(totalFGTS)}</p>
              </div>
              <div className="rounded-lg border border-border/50 p-3">
                <span className="text-xs text-muted-foreground uppercase tracking-wide">INSS</span>
                <p className="text-lg font-semibold text-foreground mt-1">{formatCurrency(totalINSS)}</p>
              </div>
              <div className="rounded-lg border border-border/50 p-3">
                <span className="text-xs text-muted-foreground uppercase tracking-wide">IRRF / Imp. Renda</span>
                <p className="text-lg font-semibold text-foreground mt-1">{formatCurrency(totalIRRF)}</p>
              </div>
              <div className="rounded-lg border border-border/50 p-3">
                <span className="text-xs text-muted-foreground uppercase tracking-wide">Vale Alimentação</span>
                <p className="text-lg font-semibold text-foreground mt-1">{formatCurrency(totalValeAlimentacao)}</p>
              </div>
              <div className="rounded-lg border border-border/50 p-3">
                <span className="text-xs text-muted-foreground uppercase tracking-wide">Premiações</span>
                <p className="text-lg font-semibold text-foreground mt-1">{formatCurrency(totalPremiacoes)}</p>
              </div>
              <div className="rounded-lg border border-border/50 p-3">
                <span className="text-xs text-muted-foreground uppercase tracking-wide">Comissões</span>
                <p className="text-lg font-semibold text-foreground mt-1">{formatCurrency(totalComissoes)}</p>
              </div>
            </div>

            {contextCompanyId && receipts.length > 0 && (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button className="w-full mt-2" disabled={isPostingPayroll}>
                    {isPostingPayroll ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Send className="h-4 w-4 mr-2" />}
                    Lançar Folha no Financeiro
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Lançar salários no financeiro?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Serão criados {receipts.filter(r => r.salario_liquido > 0).length} lançamentos de despesa com os salários líquidos dos funcionários.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancelar</AlertDialogCancel>
                    <AlertDialogAction onClick={handlePostPayroll}>Confirmar</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}

          </TabsContent>

          {/* ── Funcionários Tab ── */}
          <TabsContent value="funcionarios" className="space-y-4 mt-0">
            <div className="overflow-y-auto max-h-[700px] space-y-4 pr-2">
              {receipts.map((receipt, index) => {
                const displayDescontos = getDisplayDescontos(receipt);
                const displayTotalDescontos = getDisplayTotalDescontos(receipt);

                return (
                  <Card key={index}>
                    <Collapsible
                      open={expandedReceipts.has(index)}
                      onOpenChange={() => toggleReceipt(index)}
                    >
                      <CollapsibleTrigger asChild>
                        <CardHeader className="cursor-pointer hover:bg-muted/50 transition-colors pb-3">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3">
                              {receipt.linked_employee_id ? (
                                <UserCheck className="h-5 w-5 text-green-600" />
                              ) : (
                                <User className="h-5 w-5 text-primary" />
                              )}
                              <div>
                                <CardTitle className="text-base">{receipt.nome_funcionario || "Funcionário"}</CardTitle>
                                <div className="flex items-center gap-2 mt-1 flex-wrap">
                                  {receipt.linked_employee_id && (
                                    <Badge className="text-xs bg-green-600/10 text-green-600 border-green-600/30 hover:bg-green-600/20">
                                      <LinkIcon className="h-3 w-3 mr-1" />
                                      Vinculado
                                    </Badge>
                                  )}
                                  {!receipt.linked_employee_id && (
                                    <Badge variant="outline" className="text-xs text-muted-foreground">
                                      Não vinculado
                                    </Badge>
                                  )}
                                  {receipt.codigo_funcionario && (<Badge variant="outline" className="text-xs">Cód: {receipt.codigo_funcionario}</Badge>)}
                                  {receipt.cargo && (<Badge variant="secondary" className="text-xs"><Briefcase className="h-3 w-3 mr-1" />{receipt.cargo}</Badge>)}
                                  {receipt.competencia && (<Badge variant="outline" className="text-xs">{receipt.competencia}</Badge>)}
                                  {receipt.tipo_vinculo && (<Badge variant="outline" className="text-xs">{receipt.tipo_vinculo}</Badge>)}
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-3">
                              <div className="flex flex-col items-end gap-0.5">
                                <span className="text-xs text-muted-foreground">Bruto: {formatCurrency(receipt.total_proventos)}</span>
                                <span className="text-lg font-bold text-primary">{formatCurrency(receipt.salario_liquido)}</span>
                              </div>
                              {expandedReceipts.has(index) ? <ChevronUp className="h-5 w-5 text-muted-foreground" /> : <ChevronDown className="h-5 w-5 text-muted-foreground" />}
                            </div>
                          </div>
                        </CardHeader>
                      </CollapsibleTrigger>
                      <CollapsibleContent>
                        <CardContent className="pt-0 space-y-4">
                          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
                            {receipt.razao_social_empresa && (<div><span className="text-muted-foreground">Empresa:</span> <span className="font-medium">{receipt.razao_social_empresa}</span></div>)}
                            {receipt.cnpj_empresa && (<div><span className="text-muted-foreground">CNPJ:</span> <span className="font-medium">{receipt.cnpj_empresa}</span></div>)}
                            {receipt.cpf && (<div><span className="text-muted-foreground">CPF:</span> <span className="font-medium">{receipt.cpf}</span></div>)}
                            {receipt.admissao && (<div><span className="text-muted-foreground">Admissão:</span> <span className="font-medium">{receipt.admissao}</span></div>)}
                            {receipt.departamento && (<div><span className="text-muted-foreground">Depto:</span> <span className="font-medium">{receipt.departamento}</span></div>)}
                            {receipt.filial && (<div><span className="text-muted-foreground">Filial:</span> <span className="font-medium">{receipt.filial}</span></div>)}
                            {receipt.cbo && (<div><span className="text-muted-foreground">CBO:</span> <span className="font-medium">{receipt.cbo}</span></div>)}
                            {receipt.salario_base !== null && (<div><span className="text-muted-foreground">Salário Base:</span> <span className="font-medium">{formatCurrency(receipt.salario_base)}</span></div>)}
                          </div>
                          {(receipt.fgts_base || receipt.fgts_valor || receipt.inss_base || receipt.irrf_base || receipt.irrf_valor) && (
                            <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-sm bg-muted/30 p-3 rounded-md">
                              {receipt.fgts_base !== null && (<div><span className="text-muted-foreground text-xs">Base FGTS</span><p className="font-medium">{formatCurrency(receipt.fgts_base)}</p></div>)}
                              {receipt.fgts_valor !== null && (<div><span className="text-muted-foreground text-xs">FGTS do Mês</span><p className="font-medium">{formatCurrency(receipt.fgts_valor)}</p></div>)}
                              {receipt.inss_base !== null && (<div><span className="text-muted-foreground text-xs">Base INSS</span><p className="font-medium">{formatCurrency(receipt.inss_base)}</p></div>)}
                              {receipt.irrf_base !== null && (<div><span className="text-muted-foreground text-xs">Base IRRF</span><p className="font-medium">{formatCurrency(receipt.irrf_base)}</p></div>)}
                              {receipt.irrf_valor !== null && receipt.irrf_valor > 0 && (<div><span className="text-muted-foreground text-xs">IRRF</span><p className="font-medium">{formatCurrency(receipt.irrf_valor)}</p></div>)}
                            </div>
                          )}
                          {receipt.proventos && receipt.proventos.length > 0 && (
                            <div>
                              <h4 className="font-semibold text-sm mb-2" style={{ color: "hsl(var(--primary))" }}>Proventos</h4>
                              <Table>
                                <TableHeader><TableRow><TableHead className="w-[60px]">Cód.</TableHead><TableHead>Descrição</TableHead><TableHead className="text-center">Ref.</TableHead><TableHead className="text-right">Valor</TableHead></TableRow></TableHeader>
                                <TableBody>
                                  {receipt.proventos.map((p, pi) => (
                                    <TableRow key={pi}>
                                      <TableCell className="text-sm text-muted-foreground">{p.codigo || "—"}</TableCell>
                                      <TableCell className="text-sm">{p.descricao}</TableCell>
                                      <TableCell className="text-center text-sm text-muted-foreground">{p.referencia || "—"}</TableCell>
                                      <TableCell className="text-right text-sm font-medium" style={{ color: "hsl(var(--primary))" }}>{formatCurrency(p.valor)}</TableCell>
                                    </TableRow>
                                  ))}
                                  <TableRow className="bg-muted/50"><TableCell colSpan={3} className="font-semibold">Total Proventos</TableCell><TableCell className="text-right font-bold" style={{ color: "hsl(var(--primary))" }}>{formatCurrency(receipt.total_proventos)}</TableCell></TableRow>
                                </TableBody>
                              </Table>
                            </div>
                          )}
                          {displayDescontos.length > 0 && (
                            <div>
                              <h4 className="font-semibold text-sm text-destructive mb-2">Descontos</h4>
                              <Table>
                                <TableHeader><TableRow><TableHead className="w-[60px]">Cód.</TableHead><TableHead>Descrição</TableHead><TableHead className="text-center">Ref.</TableHead><TableHead className="text-right">Valor</TableHead></TableRow></TableHeader>
                                <TableBody>
                                  {displayDescontos.map((d, di) => (
                                    <TableRow key={di}>
                                      <TableCell className="text-sm text-muted-foreground">{d.codigo || "—"}</TableCell>
                                      <TableCell className="text-sm">{d.descricao}</TableCell>
                                      <TableCell className="text-center text-sm text-muted-foreground">{d.referencia || "—"}</TableCell>
                                      <TableCell className="text-right text-sm font-medium text-destructive">{formatCurrency(d.valor)}</TableCell>
                                    </TableRow>
                                  ))}
                                  <TableRow className="bg-muted/50"><TableCell colSpan={3} className="font-semibold">Total Descontos</TableCell><TableCell className="text-right font-bold text-destructive">{formatCurrency(displayTotalDescontos)}</TableCell></TableRow>
                                </TableBody>
                              </Table>
                            </div>
                          )}
                          <div className="flex items-center justify-between p-3 bg-primary/10 rounded-lg">
                            <span className="font-semibold">Salário Líquido</span>
                            <span className="text-xl font-bold text-primary">{formatCurrency(receipt.salario_liquido)}</span>
                          </div>
                        </CardContent>
                      </CollapsibleContent>
                    </Collapsible>
                  </Card>
                );
              })}
            </div>
          </TabsContent>

          <TabsContent value="texto" className="mt-0">
            <div className="overflow-y-auto max-h-[700px] space-y-4 pr-2">
              {pages.map((page, index) => (
                <Card key={index}>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm">Página {index + 1}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <pre className="whitespace-pre-wrap text-xs font-mono bg-muted/50 p-4 rounded-md overflow-x-auto max-h-[400px] overflow-y-auto">
                      {page.text}
                    </pre>
                  </CardContent>
                </Card>
              ))}
            </div>
          </TabsContent>

          <TabsContent value="imagens" className="mt-0">
            <div className="overflow-y-auto max-h-[700px] space-y-4 pr-2">
              {pages.map((page, index) => (
                <Card key={index}>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm">Página {index + 1}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <img
                      src={page.imageUrl}
                      alt={`Página ${index + 1}`}
                      className="w-full rounded border"
                    />
                  </CardContent>
                </Card>
              ))}
            </div>
          </TabsContent>

        </Tabs>
      )}
    </div>
  );
}
