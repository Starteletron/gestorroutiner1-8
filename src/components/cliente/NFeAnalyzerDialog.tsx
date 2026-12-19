import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState, useRef, useEffect, useMemo } from "react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Upload, FileText, AlertCircle, Plus, X, FileSpreadsheet, Settings2, Save, Loader2, Search, Link2, PackagePlus, Check, ChevronsUpDown, ChevronUp, ChevronDown, Maximize2, Minimize2, Trash2, Warehouse } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { buildProductIndex, matchItems, fetchAllProducts } from "@/lib/product-matching";
import { PurchaseClassificationPanel } from "@/components/cliente/purchases/PurchaseClassificationPanel";
import {
  classificationMemoryKeys,
  getFinalidade,
  validateClassifications,
  type ItemClassification,
} from "@/lib/purchase-classification";

const MATCH_LABEL: Record<string, string> = {
  codigo_fiscal: "Vinculado pelo código fiscal do produto (cProd da NF-e)",
  sku: "Vinculado pelo SKU do produto",
  barcode: "Vinculado pelo código de barras (EAN)",
  nome: "Vinculado pelo nome do produto (nome fiscal ou interno)",
  nome_palavras: "Vinculado pelas palavras da descrição (mesma combinação de palavras)",
  manual: "Vinculado manualmente pelo usuário",
};

export interface NFeAnalyzerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  companyId?: string;
  /** XMLs carregados automaticamente ao abrir (ex.: NF-e recebidas via Spedy). */
  initialXmls?: { fileName: string; content: string }[];
}


export interface NFeData {
  id: string;
  fileName: string;
  xmlContent: string;
  chave: string;
  numero: string;
  serie: string;
  dataEmissao: string;
  naturezaOperacao: string;
  protocolo?: string;
  emitente: {
    cnpj: string; nome: string; fantasia: string; ie: string;
    endereco: string; municipio: string; uf: string; cep: string; fone: string;
    logradouro?: string; numero?: string; complemento?: string; bairro?: string;
  };
  destinatario: {
    cnpj: string; nome: string; ie: string; endereco: string;
    municipio: string; uf: string; cep: string; fone: string; email: string;
    logradouro?: string; numero?: string; complemento?: string; bairro?: string;
  };
  transporte?: {
    modFrete?: string; transportadorNome?: string; transportadorCnpj?: string;
    transportadorIe?: string; transportadorEndereco?: string;
    transportadorMunicipio?: string; transportadorUf?: string;
    placa?: string; ufVeiculo?: string; rntc?: string;
    volumesQtd?: string; especie?: string; marca?: string; numeracao?: string;
    pesoLiquido?: string; pesoBruto?: string;
  };
  itens: Array<{
    codigo: string; descricao: string; ncm: string; cfop: string; cest: string;
    unidade: string; quantidade: number; valorUnitario: number; valorTotal: number;
    vIPI: number; vICMS: number; vPIS: number; vCOFINS: number; vST?: number;
  }>;
  totais: {
    valorProdutos: number; valorFrete: number; valorSeguro: number;
    valorDesconto: number; valorOutros: number; valorIPI: number;
    valorICMS: number; baseICMS: number; valorPIS: number;
    valorCOFINS: number; valorNF: number; valorST?: number;
  };
  pagamentos: Array<{ forma: string; valor: number }>;
  infoAdicional: string;
}

const formaPagamentoMap: Record<string, string> = {
  "01": "Dinheiro", "02": "Cheque", "03": "Cartão de Crédito", "04": "Cartão de Débito",
  "05": "Crédito Loja", "10": "Vale Alimentação", "11": "Vale Refeição", "12": "Vale Presente",
  "13": "Vale Combustível", "14": "Duplicata Mercantil", "15": "Boleto Bancário",
  "16": "Depósito Bancário", "17": "PIX", "18": "Transferência bancária",
  "19": "Programa de fidelidade", "90": "Sem pagamento", "99": "Outros",
};

export const formatCurrency = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v || 0);

export const formatCNPJ = (cnpj: string) => {
  if (!cnpj) return "";
  const d = cnpj.replace(/\D/g, "");
  if (d.length === 14) return d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
  if (d.length === 11) return d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
  return cnpj;
};

/** Chave de duplicidade: chave de acesso, ou nº + série + CNPJ do emitente. */
export const nfeDupKey = (n: { chave?: string; numero?: string; serie?: string; emitente?: { cnpj?: string } }) => {
  const ch = (n.chave || "").replace(/\D/g, "");
  if (ch.length === 44) return `ch:${ch}`;
  return `nf:${(n.emitente?.cnpj || "").replace(/\D/g, "")}:${n.serie || ""}:${String(n.numero || "").replace(/^0+/, "")}`;
};

export const formatChave = (chave: string) => {
  const d = (chave || "").replace(/\D/g, "");
  return d.match(/.{1,4}/g)?.join(" ") || chave;
};

const text = (el: Element | null | undefined, tag: string): string => {
  if (!el) return "";
  const node = el.getElementsByTagName(tag)[0];
  return node?.textContent?.trim() || "";
};
const num = (el: Element | null | undefined, tag: string): number => {
  const v = text(el, tag);
  return v ? parseFloat(v) : 0;
};

function getXmlParseErrorDetails(xml: Document): string {
  const errors = xml.getElementsByTagName("parsererror");
  if (errors.length === 0) return "";
  const msg = errors[0].textContent?.trim() || "";
  // Extrai mensagens comuns de erro do DOMParser
  if (msg.includes("not well-formed") || msg.includes("not well formed")) {
    return "O XML está malformado (tags não fechadas, caracteres inválidos ou estrutura quebrada).";
  }
  if (msg.includes("no element found")) {
    return "O arquivo XML está vazio ou não contém elementos.";
  }
  if (msg.includes(" mismatched tag") || msg.includes("mismatched tag")) {
    return "O XML possui tags que não foram fechadas corretamente.";
  }
  if (msg.includes("undefined entity")) {
    return "O XML contém caracteres ou entidades não reconhecidas.";
  }
  return msg ? `Erro de parsing: ${msg}` : "O XML está com formato inválido.";
}

function sanitizeXml(xml: string): string {
  // Remove BOM e caracteres de controle inválidos para XML 1.0
  let out = xml.replace(/^\uFEFF/, "").replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "");
  // Escapa "&" soltos (que não fazem parte de uma entidade válida) — causa comum
  // de "EntityRef: expecting ';'" em NFes com descrições contendo "&".
  out = out.replace(/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/g, "&amp;");
  return out;
}

export function parseNFe(xmlText: string, fileName: string): NFeData {
  if (!xmlText || xmlText.trim().length === 0) {
    throw new Error("O arquivo está vazio.");
  }

  const parser = new DOMParser();
  const sanitized = sanitizeXml(xmlText);
  let xml = parser.parseFromString(sanitized, "text/xml");
  if (xml.getElementsByTagName("parsererror").length > 0) {
    // Fallback: tenta novamente sem sanitização caso o XML original fosse válido
    xml = parser.parseFromString(xmlText, "text/xml");
  }


  if (xml.getElementsByTagName("parsererror").length > 0) {
    const detail = getXmlParseErrorDetails(xml);
    throw new Error(`XML inválido. ${detail}`);
  }

  const infNFe = xml.getElementsByTagName("infNFe")[0];
  const protNFe = xml.getElementsByTagName("protNFe")[0];
  const infProt = protNFe?.getElementsByTagName("infProt")[0];
  const nProt = infProt ? text(infProt, "nProt") : "";

  if (!infNFe) {
    // Verifica se é outro tipo de documento fiscal conhecido
    if (xml.getElementsByTagName("infCte").length > 0) {
      throw new Error("Este arquivo é um CT-e (Conhecimento de Transporte Eletrônico), não uma NFe.");
    }
    if (xml.getElementsByTagName("infMdfe").length > 0) {
      throw new Error("Este arquivo é um MDF-e (Manifesto Eletrônico), não uma NFe.");
    }
    if (xml.getElementsByTagName("nfeProc").length > 0) {
      throw new Error("XML de NFe autorizada encontrado, mas a estrutura <infNFe> não foi localizada. Verifique se o arquivo não está corrompido.");
    }
    throw new Error("Arquivo não é uma NFe válida. A tag <infNFe> não foi encontrada no XML.");
  }

  const ide = infNFe.getElementsByTagName("ide")[0];
  const emit = infNFe.getElementsByTagName("emit")[0];
  const dest = infNFe.getElementsByTagName("dest")[0];
  const total = infNFe.getElementsByTagName("total")[0];
  const ICMSTot = total?.getElementsByTagName("ICMSTot")[0];
  const pag = infNFe.getElementsByTagName("pag")[0];

  if (!ide) throw new Error("Tag <ide> (identificação da NFe) não encontrada no XML.");
  if (!emit) throw new Error("Tag <emit> (emitente) não encontrada no XML.");
  if (!dest) throw new Error("Tag <dest> (destinatário) não encontrada no XML.");
  if (!total) throw new Error("Tag <total> (totais) não encontrada no XML.");
  if (!ICMSTot) throw new Error("Tag <ICMSTot> (total de ICMS) não encontrada no XML.");

  const chave = (infNFe.getAttribute("Id") || "").replace(/^NFe/, "");
  const enderEmit = emit?.getElementsByTagName("enderEmit")[0];
  const enderDest = dest?.getElementsByTagName("enderDest")[0];
  const transp = infNFe.getElementsByTagName("transp")[0];
  const transporta = transp?.getElementsByTagName("transporta")[0];
  const vol = transp?.getElementsByTagName("vol")[0];
  const veic = transp?.getElementsByTagName("veicTransp")[0];

  const detList = Array.from(infNFe.getElementsByTagName("det"));
  if (detList.length === 0) {
    throw new Error("Nenhum item de produto encontrado na NFe (<det> vazio ou ausente).");
  }

  const itens = detList.map((det, idx) => {
    const prod = det.getElementsByTagName("prod")[0];
    const imposto = det.getElementsByTagName("imposto")[0];
    if (!prod) throw new Error(`Item ${idx + 1}: tag <prod> não encontrada.`);
    const ipi = imposto?.getElementsByTagName("IPI")[0];
    const icms = imposto?.getElementsByTagName("ICMS")[0];
    const pis = imposto?.getElementsByTagName("PIS")[0];
    const cofins = imposto?.getElementsByTagName("COFINS")[0];
    return {
      codigo: text(prod, "cProd"),
      descricao: text(prod, "xProd"),
      ncm: text(prod, "NCM"),
      cfop: text(prod, "CFOP"),
      cest: text(prod, "CEST"),
      unidade: text(prod, "uCom"),
      quantidade: num(prod, "qCom"),
      valorUnitario: num(prod, "vUnCom"),
      valorTotal: num(prod, "vProd"),
      vIPI: ipi ? num(ipi, "vIPI") : 0,
      vICMS: icms ? num(icms, "vICMS") : 0,
      vPIS: pis ? num(pis, "vPIS") : 0,
      vCOFINS: cofins ? num(cofins, "vCOFINS") : 0,
      vST: icms ? num(icms, "vICMSST") : 0,
    };
  });

  const detPags = pag ? Array.from(pag.getElementsByTagName("detPag")) : [];
  const pagamentos = detPags.length > 0
    ? detPags.map((dp) => ({
        forma: formaPagamentoMap[text(dp, "tPag")] || text(dp, "tPag") || "Outros",
        valor: num(dp, "vPag"),
      }))
    : [];

  return {
    id: `${chave || Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    fileName,
    xmlContent: xmlText,
    chave,
    protocolo: nProt,

    numero: text(ide, "nNF"),
    serie: text(ide, "serie"),
    dataEmissao: text(ide, "dhEmi") || text(ide, "dEmi"),
    naturezaOperacao: text(ide, "natOp"),
    emitente: {
      cnpj: text(emit, "CNPJ") || text(emit, "CPF"),
      nome: text(emit, "xNome"),
      fantasia: text(emit, "xFant"),
      ie: text(emit, "IE"),
      endereco: `${text(enderEmit, "xLgr")}, ${text(enderEmit, "nro")} ${text(enderEmit, "xBairro")}`,
      logradouro: text(enderEmit, "xLgr"),
      numero: text(enderEmit, "nro"),
      complemento: text(enderEmit, "xCpl"),
      bairro: text(enderEmit, "xBairro"),
      municipio: text(enderEmit, "xMun"),
      uf: text(enderEmit, "UF"),
      cep: text(enderEmit, "CEP"),
      fone: text(enderEmit, "fone"),
    },
    destinatario: {
      cnpj: text(dest, "CNPJ") || text(dest, "CPF"),
      nome: text(dest, "xNome"),
      ie: text(dest, "IE"),
      endereco: `${text(enderDest, "xLgr")}, ${text(enderDest, "nro")} ${text(enderDest, "xBairro")}`,
      logradouro: text(enderDest, "xLgr"),
      numero: text(enderDest, "nro"),
      complemento: text(enderDest, "xCpl"),
      bairro: text(enderDest, "xBairro"),
      municipio: text(enderDest, "xMun"),
      uf: text(enderDest, "UF"),
      cep: text(enderDest, "CEP"),
      fone: text(enderDest, "fone"),
      email: text(dest, "email"),
    },
    transporte: {
      modFrete: text(transp, "modFrete"),
      transportadorNome: text(transporta, "xNome"),
      transportadorCnpj: text(transporta, "CNPJ") || text(transporta, "CPF"),
      transportadorIe: text(transporta, "IE"),
      transportadorEndereco: text(transporta, "xEnder"),
      transportadorMunicipio: text(transporta, "xMun"),
      transportadorUf: text(transporta, "UF"),
      placa: text(veic, "placa"),
      ufVeiculo: text(veic, "UF"),
      rntc: text(veic, "RNTC"),
      volumesQtd: text(vol, "qVol"),
      especie: text(vol, "esp"),
      marca: text(vol, "marca"),
      numeracao: text(vol, "nVol"),
      pesoLiquido: text(vol, "pesoL"),
      pesoBruto: text(vol, "pesoB"),
    },
    itens,

    totais: {
      valorProdutos: num(ICMSTot, "vProd"),
      valorFrete: num(ICMSTot, "vFrete"),
      valorSeguro: num(ICMSTot, "vSeg"),
      valorDesconto: num(ICMSTot, "vDesc"),
      valorOutros: num(ICMSTot, "vOutro"),
      valorIPI: num(ICMSTot, "vIPI"),
      valorICMS: num(ICMSTot, "vICMS"),
      baseICMS: num(ICMSTot, "vBC"),
      valorPIS: num(ICMSTot, "vPIS"),
      valorCOFINS: num(ICMSTot, "vCOFINS"),
      valorST: num(ICMSTot, "vST"),
      valorNF: num(ICMSTot, "vNF"),
    },
    pagamentos,
    infoAdicional: text(infNFe.getElementsByTagName("infAdic")[0], "infCpl"),
  };
}

type SheetKey = "resumo" | "itens" | "pagamentos" | "impostos";

interface ExportOptions {
  sheets: Record<SheetKey, boolean>;
  columns: Record<SheetKey, Record<string, boolean>>;
}

const SHEET_LABELS: Record<SheetKey, string> = {
  resumo: "Resumo das Notas",
  itens: "Itens / Produtos",
  pagamentos: "Pagamentos",
  impostos: "Resumo de Impostos",
};

type ColDef = { key: string; label: string; get: (row: any) => any };

const COLUMN_DEFS: Record<SheetKey, ColDef[]> = {
  resumo: [
    { key: "arquivo", label: "Arquivo", get: (n) => n.fileName },
    { key: "numero", label: "NFe Nº", get: (n) => n.numero },
    { key: "serie", label: "Série", get: (n) => n.serie },
    { key: "chave", label: "Chave", get: (n) => n.chave },
    { key: "emissao", label: "Emissão", get: (n) => n.dataEmissao },
    { key: "natureza", label: "Natureza Operação", get: (n) => n.naturezaOperacao },
    { key: "emitCnpj", label: "Emitente CNPJ", get: (n) => n.emitente.cnpj },
    { key: "emitNome", label: "Emitente", get: (n) => n.emitente.nome },
    { key: "destCnpj", label: "Destinatário CNPJ", get: (n) => n.destinatario.cnpj },
    { key: "destNome", label: "Destinatário", get: (n) => n.destinatario.nome },
    { key: "vlProdutos", label: "Vl. Produtos", get: (n) => n.totais.valorProdutos },
    { key: "frete", label: "Frete", get: (n) => n.totais.valorFrete },
    { key: "seguro", label: "Seguro", get: (n) => n.totais.valorSeguro },
    { key: "desconto", label: "Desconto", get: (n) => n.totais.valorDesconto },
    { key: "outros", label: "Outros", get: (n) => n.totais.valorOutros },
    { key: "baseICMS", label: "Base ICMS", get: (n) => n.totais.baseICMS },
    { key: "vlICMS", label: "Vl. ICMS", get: (n) => n.totais.valorICMS },
    { key: "vlIPI", label: "Vl. IPI", get: (n) => n.totais.valorIPI },
    { key: "pis", label: "PIS", get: (n) => n.totais.valorPIS },
    { key: "cofins", label: "COFINS", get: (n) => n.totais.valorCOFINS },
    { key: "vlNF", label: "Vl. Total NF", get: (n) => n.totais.valorNF },
  ],
  itens: [
    { key: "numero", label: "NFe Nº", get: (r) => r._numero },
    { key: "chave", label: "Chave", get: (r) => r._chave },
    { key: "emitente", label: "Emitente", get: (r) => r._emitente },
    { key: "codigo", label: "Código", get: (r) => r.codigo },
    { key: "descricao", label: "Descrição", get: (r) => r.descricao },
    { key: "ncm", label: "NCM", get: (r) => r.ncm },
    { key: "cfop", label: "CFOP", get: (r) => r.cfop },
    { key: "unidade", label: "Unidade", get: (r) => r.unidade },
    { key: "quantidade", label: "Quantidade", get: (r) => r.quantidade },
    { key: "vlUnit", label: "Vl. Unitário", get: (r) => r.valorUnitario },
    { key: "vlTotal", label: "Vl. Total", get: (r) => r.valorTotal },
    { key: "icms", label: "ICMS", get: (r) => r.vICMS },
    { key: "ipi", label: "IPI", get: (r) => r.vIPI },
    { key: "pis", label: "PIS", get: (r) => r.vPIS },
    { key: "cofins", label: "COFINS", get: (r) => r.vCOFINS },
  ],
  pagamentos: [
    { key: "numero", label: "NFe Nº", get: (r) => r._numero },
    { key: "chave", label: "Chave", get: (r) => r._chave },
    { key: "forma", label: "Forma", get: (r) => r.forma },
    { key: "valor", label: "Valor", get: (r) => r.valor },
  ],
  impostos: [
    { key: "numero", label: "NFe Nº", get: (n) => n.numero },
    { key: "emitente", label: "Emitente", get: (n) => n.emitente.nome },
    { key: "baseICMS", label: "Base ICMS", get: (n) => n.totais.baseICMS },
    { key: "vICMS", label: "ICMS", get: (n) => n.totais.valorICMS },
    { key: "vIPI", label: "IPI", get: (n) => n.totais.valorIPI },
    { key: "vPIS", label: "PIS", get: (n) => n.totais.valorPIS },
    { key: "vCOFINS", label: "COFINS", get: (n) => n.totais.valorCOFINS },
    { key: "totalImpostos", label: "Total Impostos", get: (n) => n.totais.valorICMS + n.totais.valorIPI + n.totais.valorPIS + n.totais.valorCOFINS },
    { key: "vNF", label: "Vl. NF", get: (n) => n.totais.valorNF },
    { key: "carga", label: "Carga Tributária %", get: (n) => n.totais.valorNF > 0 ? Number((((n.totais.valorICMS + n.totais.valorIPI + n.totais.valorPIS + n.totais.valorCOFINS) / n.totais.valorNF) * 100).toFixed(2)) : 0 },
  ],
};

const defaultExportOptions = (): ExportOptions => ({
  sheets: { resumo: true, itens: true, pagamentos: true, impostos: true },
  columns: {
    resumo: Object.fromEntries(COLUMN_DEFS.resumo.map((c) => [c.key, true])),
    itens: Object.fromEntries(COLUMN_DEFS.itens.map((c) => [c.key, true])),
    pagamentos: Object.fromEntries(COLUMN_DEFS.pagamentos.map((c) => [c.key, true])),
    impostos: Object.fromEntries(COLUMN_DEFS.impostos.map((c) => [c.key, true])),
  },
});

const SHEET_COLORS: Record<SheetKey, string> = {
  resumo: "1E40AF",
  itens: "047857",
  pagamentos: "B45309",
  impostos: "7C3AED",
};

function buildStyledSheet(xlsx: any, rows: any[][], headerColor: string) {
  const ws = xlsx.utils.aoa_to_sheet(rows);
  const range = xlsx.utils.decode_range(ws["!ref"] || "A1");
  const headerStyle = {
    font: { bold: true, color: { rgb: "FFFFFF" }, sz: 11 },
    fill: { patternType: "solid", fgColor: { rgb: headerColor } },
    alignment: { horizontal: "center", vertical: "center", wrapText: true },
    border: {
      top: { style: "thin", color: { rgb: "FFFFFF" } },
      bottom: { style: "thin", color: { rgb: "FFFFFF" } },
      left: { style: "thin", color: { rgb: "FFFFFF" } },
      right: { style: "thin", color: { rgb: "FFFFFF" } },
    },
  };
  const evenFill = { patternType: "solid", fgColor: { rgb: "F3F4F6" } };
  const oddFill = { patternType: "solid", fgColor: { rgb: "FFFFFF" } };
  const cellBorder = {
    top: { style: "thin", color: { rgb: "E5E7EB" } },
    bottom: { style: "thin", color: { rgb: "E5E7EB" } },
    left: { style: "thin", color: { rgb: "E5E7EB" } },
    right: { style: "thin", color: { rgb: "E5E7EB" } },
  };

  for (let R = range.s.r; R <= range.e.r; R++) {
    for (let C = range.s.c; C <= range.e.c; C++) {
      const addr = xlsx.utils.encode_cell({ r: R, c: C });
      if (!ws[addr]) ws[addr] = { t: "s", v: "" };
      if (R === 0) {
        ws[addr].s = headerStyle;
      } else {
        const isNumber = typeof ws[addr].v === "number";
        ws[addr].s = {
          font: { sz: 10, color: { rgb: "111827" } },
          fill: R % 2 === 0 ? evenFill : oddFill,
          alignment: { vertical: "center", wrapText: true, horizontal: isNumber ? "right" : "left" },
          border: cellBorder,
        };
        if (isNumber) ws[addr].z = "#,##0.00";
      }
    }
  }

  ws["!cols"] = rows[0].map((h: any, idx: number) => {
    let max = String(h ?? "").length;
    for (let r = 1; r < rows.length; r++) {
      const v = rows[r]?.[idx];
      const len = v == null ? 0 : String(v).length;
      if (len > max) max = len;
    }
    return { wch: Math.min(Math.max(max + 2, 10), 42) };
  });
  ws["!rows"] = [{ hpt: 26 }];
  return ws;
}

async function exportToExcel(notas: NFeData[], opts: ExportOptions) {
  const xlsx = (await import("xlsx-js-style")).default;
  const wb = xlsx.utils.book_new();
  let added = 0;

  const buildRows = (sheet: SheetKey, dataRows: any[]) => {
    const cols = COLUMN_DEFS[sheet].filter((c) => opts.columns[sheet][c.key]);
    if (cols.length === 0 || dataRows.length === 0) return null;
    const header = cols.map((c) => c.label);
    const body = dataRows.map((r) => cols.map((c) => {
      const v = c.get(r);
      return v ?? "";
    }));
    return [header, ...body];
  };

  if (opts.sheets.resumo) {
    const rows = buildRows("resumo", notas);
    if (rows) { xlsx.utils.book_append_sheet(wb, buildStyledSheet(xlsx, rows, SHEET_COLORS.resumo), "Resumo"); added++; }
  }
  if (opts.sheets.itens) {
    const flat: any[] = [];
    notas.forEach((n) => n.itens.forEach((it) => flat.push({ ...it, _numero: n.numero, _chave: n.chave, _emitente: n.emitente.nome })));
    const rows = buildRows("itens", flat);
    if (rows) { xlsx.utils.book_append_sheet(wb, buildStyledSheet(xlsx, rows, SHEET_COLORS.itens), "Itens"); added++; }
  }
  if (opts.sheets.pagamentos) {
    const flat: any[] = [];
    notas.forEach((n) => n.pagamentos.forEach((p) => flat.push({ ...p, _numero: n.numero, _chave: n.chave })));
    const rows = buildRows("pagamentos", flat);
    if (rows) { xlsx.utils.book_append_sheet(wb, buildStyledSheet(xlsx, rows, SHEET_COLORS.pagamentos), "Pagamentos"); added++; }
  }
  if (opts.sheets.impostos) {
    const rows = buildRows("impostos", notas);
    if (rows) { xlsx.utils.book_append_sheet(wb, buildStyledSheet(xlsx, rows, SHEET_COLORS.impostos), "Impostos"); added++; }
  }

  if (added === 0) {
    toast.error("Selecione ao menos uma aba com colunas para exportar");
    return;
  }

  const fileName = `analise_nfe_${new Date().toISOString().slice(0, 10)}.xlsx`;
  xlsx.writeFile(wb, fileName);
  toast.success(`Excel exportado: ${fileName}`);
}

function ExportOptionsPopover({ onExport }: { onExport: (opts: ExportOptions) => void }) {
  const [opts, setOpts] = useState<ExportOptions>(defaultExportOptions());
  const [open, setOpen] = useState(false);

  const toggleSheet = (k: SheetKey) =>
    setOpts((p) => ({ ...p, sheets: { ...p.sheets, [k]: !p.sheets[k] } }));
  const toggleCol = (s: SheetKey, key: string) =>
    setOpts((p) => ({ ...p, columns: { ...p.columns, [s]: { ...p.columns[s], [key]: !p.columns[s][key] } } }));
  const setAllCols = (s: SheetKey, val: boolean) =>
    setOpts((p) => ({ ...p, columns: { ...p.columns, [s]: Object.fromEntries(COLUMN_DEFS[s].map((c) => [c.key, val])) } }));

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button size="sm">
          <FileSpreadsheet className="h-4 w-4 mr-1" /> Exportar para Excel
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[460px] max-w-[95vw] p-0 max-h-[85vh] flex flex-col" align="end">
        <div className="px-4 py-3 border-b shrink-0">
          <div className="flex items-center gap-2 font-medium text-sm">
            <Settings2 className="h-4 w-4" /> Configurar exportação
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Marque as abas e colunas que deseja incluir no Excel.
          </p>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3">
          {(Object.keys(SHEET_LABELS) as SheetKey[]).map((s) => (
            <div key={s} className="border rounded-md p-3 space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <Label className="flex items-center gap-2 cursor-pointer">
                  <Checkbox checked={opts.sheets[s]} onCheckedChange={() => toggleSheet(s)} />
                  <span className="font-medium text-sm">{SHEET_LABELS[s]}</span>
                </Label>
                {opts.sheets[s] && (
                  <div className="flex items-center gap-2 text-xs">
                    <button type="button" className="text-primary hover:underline" onClick={() => setAllCols(s, true)}>Todas</button>
                    <span className="text-muted-foreground">·</span>
                    <button type="button" className="text-primary hover:underline" onClick={() => setAllCols(s, false)}>Nenhuma</button>
                  </div>
                )}
              </div>
              {opts.sheets[s] && (
                <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 pl-6">
                  {COLUMN_DEFS[s].map((c) => (
                    <Label key={c.key} className="flex items-center gap-2 text-xs font-normal cursor-pointer">
                      <Checkbox checked={opts.columns[s][c.key]} onCheckedChange={() => toggleCol(s, c.key)} />
                      <span className="truncate">{c.label}</span>
                    </Label>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="px-4 py-3 border-t flex justify-end gap-2 shrink-0">
          <Button size="sm" variant="outline" onClick={() => setOpts(defaultExportOptions())}>Restaurar</Button>
          <Button size="sm" onClick={() => { onExport(opts); setOpen(false); }}>
            <FileSpreadsheet className="h-4 w-4 mr-1" /> Exportar
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

function PartyCard({ title, accent, lines }: { title: string; accent: string; lines: Array<[string, string]> }) {
  return (
    <Card className="overflow-hidden">
      <div className={`h-1 w-full ${accent}`} />
      <CardHeader className="pb-2 pt-3">
        <CardTitle className="text-xs uppercase tracking-wider text-muted-foreground">{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-1 text-sm pb-3">
        {lines.map(([label, value], i) =>
          value ? (
            <div key={i} className="flex gap-2">
              {label && <span className="text-muted-foreground shrink-0">{label}:</span>}
              <span className={!label ? "font-medium" : ""}>{value}</span>
            </div>
          ) : null,
        )}
      </CardContent>
    </Card>
  );
}

export type ProductOption = { id: string; name: string; sku: string | null; barcode: string | null; ncm: string | null; company_id: string; company_name?: string; codigo_fiscal?: string | null; nome_fiscal?: string | null };
export type LinkMatchBy = "codigo_fiscal" | "sku" | "barcode" | "nome" | "nome_palavras" | "manual";
export type LinkState = { status: "linked" | "new"; productId?: string; productName?: string; matchBy?: LinkMatchBy };
export type CompanyOption = { id: string; name: string; cnpj?: string | null; isMatriz?: boolean };
export type WarehouseOption = { id: string; nome: string };


function ProductPicker({
  products,
  value,
  onChange,
}: {
  products: ProductOption[];
  value?: string;
  onChange: (p: ProductOption | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const selected = products.find((p) => p.id === value);
  return (
    <div className="flex items-start gap-1 w-full">
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" role="combobox" className="min-h-8 h-auto w-full items-start justify-between text-xs font-normal py-1.5">
          <span className="min-w-0 flex-1 text-left whitespace-normal break-words leading-snug">
            {selected ? selected.name : "Selecionar produto…"}
          </span>
          <ChevronsUpDown className="h-3 w-3 opacity-50 shrink-0 ml-1 mt-0.5" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[360px] p-0" align="start">
        <Command
          filter={(v, s) => {
            if (!s) return 1;
            return v.includes(s.toLowerCase()) ? 1 : 0;
          }}
        >
          <CommandInput placeholder="Buscar por nome, SKU, EAN, código fiscal ou empresa…" className="h-9" />
          <CommandList>
            <CommandEmpty>Nenhum produto encontrado.</CommandEmpty>
            <CommandGroup>
              {products.map((p) => {
                const hay = `${p.name} ${p.nome_fiscal ?? ""} ${p.sku ?? ""} ${p.barcode ?? ""} ${p.codigo_fiscal ?? ""} ${p.ncm ?? ""} ${p.company_name ?? ""}`.toLowerCase();
                return (
                <CommandItem
                  key={p.id}
                  value={`${hay} ${p.id}`}
                  onSelect={() => { onChange(p); setOpen(false); }}
                  className="items-start"
                >
                  <Check className={cn("mr-2 h-3 w-3 mt-1 shrink-0", value === p.id ? "opacity-100" : "opacity-0")} />
                  <div className="flex flex-col text-xs min-w-0 flex-1">
                    <span className="font-medium whitespace-normal break-words">{p.name}</span>
                    <span className="text-muted-foreground whitespace-normal break-words">
                      {p.sku ? `SKU ${p.sku}` : ""}{p.barcode ? ` · EAN ${p.barcode}` : ""}{p.codigo_fiscal ? ` · Cód. fiscal ${p.codigo_fiscal}` : ""}{p.company_name ? ` · ${p.company_name}` : ""}
                    </span>
                  </div>
                </CommandItem>
                );
              })}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
    {selected && (
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-7 w-7 shrink-0 text-muted-foreground hover:text-destructive"
        title="Desvincular produto"
        onClick={() => onChange(null)}
      >
        <X className="h-3.5 w-3.5" />
      </Button>
    )}
    </div>
  );
}

function NFeDetailPanel({
  data,
  linker,
  classificationSlot,
  classificationPendentes,
}: {
  data: NFeData;
  classificationSlot?: React.ReactNode;
  classificationPendentes?: number;
  linker?: {
    products: ProductOption[];
    links: Record<number, LinkState>;
    onChange: (idx: number, link: LinkState) => void;
    loading?: boolean;
    companies: CompanyOption[];
    destinationCompanyId: string;
    onDestinationCompanyChange: (id: string, manual?: boolean) => void;
    warehouses: WarehouseOption[];
    warehouseId: string;
    onWarehouseChange: (id: string) => void;
    selectedItems: Set<number>;
    onToggleSelectAll: () => void;
    onToggleSelectItem: (idx: number) => void;
    onBulkUnlink: () => void;
  };
}) {
  const totalImpostos =
    data.totais.valorICMS + data.totais.valorIPI + data.totais.valorPIS + data.totais.valorCOFINS;
  const pctImpostos = data.totais.valorNF > 0 ? (totalImpostos / data.totais.valorNF) * 100 : 0;
  const [search, setSearch] = usePersistentFilter("NFeAnalyzerDialog:search", "");
  const [partiesOpen, setPartiesOpen] = useState(false);
  const q = search.trim().toLowerCase();
  const filteredItens = q
    ? data.itens.filter((it) =>
        [it.codigo, it.descricao, it.ncm, it.cest, it.cfop, it.unidade, String(it.quantidade), String(it.valorUnitario), String(it.valorTotal)]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q)),
      )
    : data.itens;

  return (
    <div className="flex flex-col h-full min-h-0 space-y-4">

      {/* Cabeçalho fixo da NFe */}
      <div className="sticky top-0 z-10 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80 -mx-1 px-1 pb-3 border-b">
        <div className="flex items-center justify-between flex-wrap gap-2 mb-3 pt-1">
          <div className="flex items-center gap-2 flex-wrap">
            <Badge className="text-sm">NFe nº {data.numero}</Badge>
            <Badge variant="outline">Série {data.serie}</Badge>
            <Badge variant="secondary">{data.naturezaOperacao}</Badge>
          </div>
          <div className="text-right">
            <p className="text-xs text-muted-foreground">Valor Total</p>
            <p className="text-lg font-semibold">{formatCurrency(data.totais.valorNF)}</p>
          </div>
        </div>
        <div className="text-xs text-muted-foreground flex flex-wrap gap-x-4 gap-y-1">
          {data.dataEmissao && <span>Emissão: {new Date(data.dataEmissao).toLocaleString("pt-BR")}</span>}
          <span className="font-mono break-all">Chave: {formatChave(data.chave)}</span>
        </div>

        {/* Emitente x Destinatário (recolhível para sobrar espaço aos itens) */}
        <div className="mt-3">
          <button
            type="button"
            onClick={() => setPartiesOpen((v) => !v)}
            className="flex items-center gap-2 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            {partiesOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            {partiesOpen ? "Ocultar" : "Ver"} emitente e destinatário
            {!partiesOpen && (
              <span className="ml-1 truncate max-w-[50vw] font-normal">
                · {data.emitente.nome} → {data.destinatario.nome}
              </span>
            )}
          </button>

          {partiesOpen && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-2">
              <PartyCard
                title="Emitente"
                accent="bg-blue-600 dark:bg-blue-400"
                lines={[
                  ["", data.emitente.nome],
                  ["Fantasia", data.emitente.fantasia],
                  ["CNPJ", formatCNPJ(data.emitente.cnpj)],
                  ["IE", data.emitente.ie],
                  ["Endereço", data.emitente.endereco],
                  ["Município", `${data.emitente.municipio}/${data.emitente.uf}`],
                  ["CEP", data.emitente.cep],
                  ["Telefone", data.emitente.fone],
                ]}
              />
              <PartyCard
                title="Destinatário"
                accent="bg-emerald-600 dark:bg-emerald-400"
                lines={[
                  ["", data.destinatario.nome],
                  ["CNPJ/CPF", formatCNPJ(data.destinatario.cnpj)],
                  ["IE", data.destinatario.ie],
                  ["Endereço", data.destinatario.endereco],
                  ["Município", `${data.destinatario.municipio}/${data.destinatario.uf}`],
                  ["CEP", data.destinatario.cep],
                  ["Telefone", data.destinatario.fone],
                  ["Email", data.destinatario.email],
                ]}
              />
            </div>
          )}
        </div>

        {/* Barra de pesquisa */}
        <div className="mt-3 relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Pesquisar itens (descrição, código, NCM, CFOP, CEST, valores...)"
            className="pl-8 h-9"
          />
          {q && (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Sub-abas */}
      <Tabs defaultValue="produtos" className="w-full flex-1 flex flex-col min-h-0">
        <TabsList className="w-full justify-start shrink-0">
          <TabsTrigger value="produtos">Produtos ({filteredItens.length}{q && filteredItens.length !== data.itens.length ? `/${data.itens.length}` : ""})</TabsTrigger>
          {linker && (
            <TabsTrigger value="linkagem">
              Linkagem
              <span className="ml-2 inline-flex items-center gap-1">
                <Badge variant="secondary" className="h-4 px-1.5 text-[10px]">
                  {Object.values(linker.links).filter((l) => l.status === "linked").length} vinc.
                </Badge>
                <Badge className="h-4 px-1.5 text-[10px] bg-amber-500 hover:bg-amber-500">
                  {Object.values(linker.links).filter((l) => l.status === "new").length} novos
                </Badge>
              </span>
            </TabsTrigger>
          )}
          {classificationSlot && (
            <TabsTrigger value="classificacao">
              Classificação
              {(classificationPendentes ?? 0) > 0 && (
                <Badge className="ml-2 h-4 px-1.5 text-[10px] bg-destructive hover:bg-destructive">
                  {classificationPendentes} pend.
                </Badge>
              )}
            </TabsTrigger>
          )}
          <TabsTrigger value="impostos">Impostos</TabsTrigger>
          <TabsTrigger value="totais">Totais</TabsTrigger>
          <TabsTrigger value="pagamentos">Pagamentos</TabsTrigger>
          {data.infoAdicional && <TabsTrigger value="info">Info Adicional</TabsTrigger>}
          <div className="flex-1" />
          {linker && linker.selectedItems?.size > 0 && (
            <Button 
              variant="ghost" 
              size="sm" 
              className="h-8 text-destructive hover:text-destructive hover:bg-destructive/10 mr-2"
              onClick={linker.onBulkUnlink}
            >
              <Trash2 className="h-3.5 w-3.5 mr-1.5" />
              Desvincular Selecionados ({linker.selectedItems.size})
            </Button>
          )}
        </TabsList>

        <div className="mt-4 flex-1 min-h-0 overflow-auto border rounded-lg bg-card/50">

          <TabsContent value="produtos" className="mt-0 p-4">
            <Card>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Código</TableHead>
                        <TableHead>Descrição</TableHead>
                        <TableHead>NCM</TableHead>
                        <TableHead>CEST</TableHead>
                        <TableHead>CFOP</TableHead>
                        <TableHead>UN</TableHead>
                        <TableHead className="text-right">Qtd</TableHead>
                        <TableHead className="text-right">Vl. Unit</TableHead>
                        <TableHead className="text-right">Vl. Total</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredItens.length === 0 && (
                        <TableRow>
                          <TableCell colSpan={9} className="text-center text-muted-foreground py-6 text-sm">
                            Nenhum item encontrado para "{search}"
                          </TableCell>
                        </TableRow>
                      )}
                      {filteredItens.map((item, i) => (
                        <TableRow key={i}>
                          <TableCell className="font-mono text-xs">{item.codigo}</TableCell>
                          <TableCell className="max-w-xs">{item.descricao}</TableCell>
                          <TableCell className="font-mono text-xs">{item.ncm}</TableCell>
                          <TableCell className="font-mono text-xs">{item.cest || "-"}</TableCell>
                          <TableCell className="font-mono text-xs">{item.cfop}</TableCell>
                          <TableCell>{item.unidade}</TableCell>
                          <TableCell className="text-right">{item.quantidade.toLocaleString("pt-BR")}</TableCell>
                          <TableCell className="text-right">{formatCurrency(item.valorUnitario)}</TableCell>
                          <TableCell className="text-right font-medium">{formatCurrency(item.valorTotal)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {linker && (
            <TabsContent value="linkagem" className="mt-0 p-4">
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <Link2 className="h-4 w-4" />
                    Vincule os itens da NFe aos produtos já cadastrados
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">
                    Vinculação automática determinística: nome exato → mesmas palavras → EAN → SKU → código fiscal. Itens marcados como
                    <span className="mx-1 inline-flex items-center gap-1 rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-700 dark:text-amber-400">
                      <PackagePlus className="h-3 w-3" /> novo
                    </span>
                    serão criados automaticamente no momento do recebimento com os dados da nota.
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3">
                    <div className="space-y-1">
                      <Label className="text-xs">Empresa/Filial da compra <span className="text-destructive">*</span></Label>
                      <Select 
                        value={linker.destinationCompanyId} 
                        onValueChange={(v) => {
                          linker.onDestinationCompanyChange(v, true);
                        }}
                      >
                        <SelectTrigger className="h-9"><SelectValue placeholder="Selecionar empresa…" /></SelectTrigger>
                        <SelectContent>
                          {linker.companies.map((c) => (
                            <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Armazém de destino <span className="text-destructive">*</span></Label>
                      <Select value={linker.warehouseId} onValueChange={linker.onWarehouseChange} disabled={linker.warehouses.length === 0}>
                        <SelectTrigger className="h-9">
                          <SelectValue placeholder={linker.warehouses.length === 0 ? "Nenhum armazém disponível" : "Selecionar armazém…"} />
                        </SelectTrigger>
                        <SelectContent>
                          {linker.warehouses.map((w) => (
                            <SelectItem key={w.id} value={w.id}>{w.nome}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="p-0">
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-[50px]">
                            <Checkbox 
                              checked={linker.selectedItems?.size === data.itens.length && data.itens.length > 0}
                              onCheckedChange={linker.onToggleSelectAll}
                            />
                          </TableHead>
                          <TableHead className="w-[90px]">Código</TableHead>
                          <TableHead>Descrição (NFe)</TableHead>
                          <TableHead className="w-[110px]">Status</TableHead>
                          <TableHead className="w-[320px]">Produto vinculado</TableHead>
                          <TableHead className="w-[90px]" />
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {data.itens.map((it, i) => {
                          const link = linker.links[i] ?? { status: "new" };
                          return (
                            <TableRow key={i} className={cn(linker.selectedItems?.has(i) && "bg-muted/50")}>
                              <TableCell className="w-[50px]">
                                <Checkbox 
                                  checked={linker.selectedItems?.has(i)}
                                  onCheckedChange={() => linker.onToggleSelectItem(i)}
                                />
                              </TableCell>
                              <TableCell className="font-mono text-xs">{it.codigo}</TableCell>
                              <TableCell className="text-xs">
                                <div className="font-medium">{it.descricao}</div>
                                <div className="text-muted-foreground">
                                  NCM {it.ncm} · {it.quantidade.toLocaleString("pt-BR")} {it.unidade} · {formatCurrency(it.valorUnitario)}
                                </div>
                              </TableCell>
                              <TableCell>
                                {link.status === "linked" ? (
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <Badge className="bg-emerald-600 hover:bg-emerald-600 gap-1 cursor-help"><Link2 className="h-3 w-3" />Vinculado</Badge>
                                    </TooltipTrigger>
                                    <TooltipContent side="top" className="max-w-[260px] text-xs">
                                      <p className="font-semibold mb-0.5">{MATCH_LABEL[link.matchBy || "manual"]}</p>
                                      <p className="opacity-80">Produto: {link.productName || "—"}</p>
                                      {link.matchBy === "codigo_fiscal" && <p className="opacity-80">Código fiscal da NF: {it.codigo}</p>}
                                      {link.matchBy === "sku" && <p className="opacity-80">SKU igual a: {it.codigo}</p>}
                                      {link.matchBy === "barcode" && <p className="opacity-80">Código de barras igual a: {it.codigo}</p>}
                                      {(link.matchBy === "nome" || link.matchBy === "nome_palavras") && <p className="opacity-80">Descrição da NF: {it.descricao}</p>}
                                    </TooltipContent>
                                  </Tooltip>
                                ) : (
                                  <Badge className="bg-amber-500 hover:bg-amber-500 gap-1"><PackagePlus className="h-3 w-3" />Novo</Badge>
                                )}
                              </TableCell>
                              <TableCell>
                                <ProductPicker
                                  products={linker.products}
                                  value={link.productId}
                                  onChange={(p) => {
                                    if (p) {
                                      linker.onChange(i, { status: "linked", productId: p.id, productName: p.name, matchBy: "manual" });
                                      toast.info(`Vinculado a: ${p.company_name || 'Estoque principal'}`, { duration: 2000 });
                                    }
                                    else linker.onChange(i, { status: "new" });
                                  }}
                                />
                              </TableCell>
                              <TableCell>
                                {link.status === "linked" ? (
                                  <Button size="sm" variant="ghost" className="h-8 text-xs"
                                    onClick={() => linker.onChange(i, { status: "new" })}>
                                    Desvincular
                                  </Button>
                                ) : null}
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          )}

          {classificationSlot && (
            <TabsContent value="classificacao" className="mt-0 p-4">
              {classificationSlot}
            </TabsContent>
          )}


          <TabsContent value="impostos" className="mt-0 p-4 space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {[
                { label: "ICMS", value: data.totais.valorICMS, color: "text-blue-600 dark:text-blue-400" },
                { label: "IPI", value: data.totais.valorIPI, color: "text-purple-600 dark:text-purple-400" },
                { label: "PIS", value: data.totais.valorPIS, color: "text-amber-600 dark:text-amber-400" },
                { label: "COFINS", value: data.totais.valorCOFINS, color: "text-rose-600 dark:text-rose-400" },
              ].map((t) => (
                <Card key={t.label}>
                  <CardContent className="p-4">
                    <p className="text-xs text-muted-foreground uppercase tracking-wider">{t.label}</p>
                    <p className={`text-xl font-semibold mt-1 ${t.color}`}>{formatCurrency(t.value)}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
            <Card>
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs text-muted-foreground uppercase tracking-wider">Total de Impostos</p>
                  <p className="text-2xl font-bold mt-1">{formatCurrency(totalImpostos)}</p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-muted-foreground">Carga Tributária</p>
                  <p className="text-xl font-semibold">{pctImpostos.toFixed(2)}%</p>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Impostos por Item</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Descrição</TableHead>
                        <TableHead className="text-right">ICMS</TableHead>
                        <TableHead className="text-right">IPI</TableHead>
                        <TableHead className="text-right">PIS</TableHead>
                        <TableHead className="text-right">COFINS</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredItens.map((item, i) => (
                        <TableRow key={i}>
                          <TableCell className="max-w-xs truncate">{item.descricao}</TableCell>
                          <TableCell className="text-right">{formatCurrency(item.vICMS)}</TableCell>
                          <TableCell className="text-right">{formatCurrency(item.vIPI)}</TableCell>
                          <TableCell className="text-right">{formatCurrency(item.vPIS)}</TableCell>
                          <TableCell className="text-right">{formatCurrency(item.vCOFINS)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="totais" className="mt-0 p-4">
            <Card>
              <CardContent className="space-y-1.5 text-sm pt-4">
                {[
                  ["Valor dos Produtos", data.totais.valorProdutos],
                  ["Frete", data.totais.valorFrete],
                  ["Seguro", data.totais.valorSeguro],
                  ["Desconto", data.totais.valorDesconto],
                  ["Outras Despesas", data.totais.valorOutros],
                  ["Base ICMS", data.totais.baseICMS],
                  ["Valor ICMS", data.totais.valorICMS],
                  ["Valor IPI", data.totais.valorIPI],
                  ["PIS", data.totais.valorPIS],
                  ["COFINS", data.totais.valorCOFINS],
                ].map(([label, value]) => (
                  <div key={label as string} className="flex justify-between">
                    <span className="text-muted-foreground">{label}</span>
                    <span>{formatCurrency(value as number)}</span>
                  </div>
                ))}
                <Separator className="my-2" />
                <div className="flex justify-between font-semibold text-base">
                  <span>Valor Total da NF</span>
                  <span>{formatCurrency(data.totais.valorNF)}</span>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="pagamentos" className="mt-0 p-4">
            <Card>
              <CardContent className="space-y-1.5 text-sm pt-4">
                {data.pagamentos.length === 0 ? (
                  <p className="text-muted-foreground">Nenhuma forma de pagamento informada</p>
                ) : (
                  data.pagamentos.map((p, i) => (
                    <div key={i} className="flex justify-between">
                      <span className="text-muted-foreground">{p.forma}</span>
                      <span className="font-medium">{formatCurrency(p.valor)}</span>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {data.infoAdicional && (
            <TabsContent value="info" className="mt-0 p-4">
              <Card>
                <CardContent className="pt-4">
                  <p className="text-sm text-muted-foreground whitespace-pre-wrap">{data.infoAdicional}</p>
                </CardContent>
              </Card>
            </TabsContent>
          )}
        </div>
      </Tabs>
    </div>
  );
}


function generateNFePdfBlob(data: NFeData): Blob {
  const doc = new jsPDF();
  doc.setFontSize(14);
  doc.text(`NFe nº ${data.numero}  •  Série ${data.serie}`, 14, 16);
  doc.setFontSize(9);
  doc.text(`Chave: ${data.chave}`, 14, 22);
  doc.text(`Emissão: ${data.dataEmissao ? new Date(data.dataEmissao).toLocaleString("pt-BR") : ""}`, 14, 27);
  doc.text(`Natureza: ${data.naturezaOperacao || ""}`, 14, 32);

  autoTable(doc, {
    startY: 38,
    head: [["Emitente", "Destinatário"]],
    body: [[
      `${data.emitente.nome}\nCNPJ: ${formatCNPJ(data.emitente.cnpj)}\nIE: ${data.emitente.ie}\n${data.emitente.endereco}\n${data.emitente.municipio}/${data.emitente.uf}`,
      `${data.destinatario.nome}\nCNPJ/CPF: ${formatCNPJ(data.destinatario.cnpj)}\nIE: ${data.destinatario.ie}\n${data.destinatario.endereco}\n${data.destinatario.municipio}/${data.destinatario.uf}`,
    ]],
    styles: { fontSize: 8, cellPadding: 3, valign: "top" },
    headStyles: { fillColor: [30, 64, 175] },
  });

  autoTable(doc, {
    head: [["Cód.", "Descrição", "NCM", "CFOP", "UN", "Qtd", "Vl. Unit", "Vl. Total"]],
    body: data.itens.map((i) => [
      i.codigo, i.descricao, i.ncm, i.cfop, i.unidade,
      i.quantidade.toLocaleString("pt-BR"),
      formatCurrency(i.valorUnitario), formatCurrency(i.valorTotal),
    ]),
    styles: { fontSize: 7, cellPadding: 2 },
    headStyles: { fillColor: [4, 120, 87] },
  });

  const t = data.totais;
  autoTable(doc, {
    head: [["Produtos", "Frete", "Seguro", "Desconto", "ICMS", "IPI", "PIS", "COFINS", "Total NF"]],
    body: [[
      formatCurrency(t.valorProdutos), formatCurrency(t.valorFrete), formatCurrency(t.valorSeguro),
      formatCurrency(t.valorDesconto), formatCurrency(t.valorICMS), formatCurrency(t.valorIPI),
      formatCurrency(t.valorPIS), formatCurrency(t.valorCOFINS), formatCurrency(t.valorNF),
    ]],
    styles: { fontSize: 8, cellPadding: 2, halign: "right" },
    headStyles: { fillColor: [124, 58, 237], halign: "right" },
  });

  return doc.output("blob");
}

export function NFeAnalyzerDialog({ open, onOpenChange, companyId, initialXmls }: NFeAnalyzerDialogProps) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [notas, setNotas] = useState<NFeData[]>([]);
  const [activeId, setActiveId] = useState<string>("");
  const [error, setError] = useState<string>("");
  const [isMaximized, setIsMaximized] = useState(false);
  const [selectedItems, setSelectedItems] = useState<Record<string, Set<number>>>({});
  const [savingId, setSavingId] = useState<string>("");
  const [pendingSaveNota, setPendingSaveNota] = useState<NFeData | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const [notaNaoObrigatoria, setNotaNaoObrigatoria] = useState(false);
  const [productLinks, setProductLinks] = useState<Record<string, Record<number, LinkState>>>({});
  const [destinationCompanyId, setDestinationCompanyId] = useState<string>("");
  const [manualSelection, setManualSelection] = useState(false);
  
  const [warehouseId, setWarehouseId] = useState<string>("");
  // Classificação de compra (finalidade, destino, centro de custo, categoria, observações)
  const [classifications, setClassifications] = useState<Record<string, Record<number, ItemClassification>>>({});
  const [observacaoGeral, setObservacaoGeral] = useState<Record<string, string>>({});



  // Fetch matriz + branches
  const { data: companyOptions = [] } = useQuery({
    queryKey: ["nfe-linker-companies", companyId],
    queryFn: async () => {
      if (!companyId) return [] as CompanyOption[];
      
      // Busca a empresa atual e seu matriz_id para entender a estrutura
      const { data: currentComp } = await supabase
        .from("companies")
        .select("id, razao_social, nome_fantasia, cnpj, matriz_id")
        .eq("id", companyId)
        .maybeSingle();

      if (!currentComp) return [] as CompanyOption[];

      // O rootId é o ID da matriz (seja a atual ou a pai da atual)
      const rootId = currentComp.matriz_id || currentComp.id;

      // Busca a matriz (root)
      const { data: matriz } = await supabase
        .from("companies")
        .select("id, razao_social, nome_fantasia, cnpj")
        .eq("id", rootId)
        .maybeSingle();

      // Busca todas as filiais dessa matriz (RPC enxerga filiais mesmo sem vínculo direto)
      const { data: branches } = await supabase.rpc("get_company_branches", { p_company_id: rootId });

      const list: CompanyOption[] = [];
      if (matriz) {
        list.push({
          id: matriz.id,
          name: matriz.nome_fantasia || matriz.razao_social,
          cnpj: matriz.cnpj,
          isMatriz: true,
        });
      } else if (currentComp.id === rootId) {
        list.push({
          id: currentComp.id,
          name: currentComp.nome_fantasia || currentComp.razao_social,
          cnpj: (currentComp as any).cnpj,
          isMatriz: true,
        });
      }

      ((branches as any[]) || []).forEach((b: any) => {
        if (b.id !== rootId && !list.some((c) => c.id === b.id)) {
          list.push({
            id: b.id,
            name: b.nome_fantasia || b.razao_social,
            cnpj: b.cnpj,
            isMatriz: false,
          });
        }
      });

      // Garante que a empresa atual esteja na lista, mesmo se for filial sem retorno da RPC
      if (!list.some((c) => c.id === currentComp.id)) {
        list.push({
          id: currentComp.id,
          name: currentComp.nome_fantasia || currentComp.razao_social,
          cnpj: (currentComp as any).cnpj,
          isMatriz: currentComp.id === rootId,
        });
      }

      return list;
    },
    enabled: !!companyId && open,
  });

  const branches = useMemo(() => {
    return companyOptions.filter((c) => !c.isMatriz);
  }, [companyOptions]);


  // Reset target company when opening to force manual selection if branches exist
  // Reset target company when opening to force manual selection
  useEffect(() => {
    if (open) {
      setDestinationCompanyId("");
      setManualSelection(false);
    }
  }, [open]);

  const allCompanyIds = companyOptions.map((c) => c.id);

  const { data: products = [] } = useQuery({
    queryKey: ["nfe-linker-products", allCompanyIds.join(",")],
    queryFn: async () => {
      if (allCompanyIds.length === 0) return [];
      const all = await fetchAllProducts(supabase, allCompanyIds);
      const nameMap = new Map(companyOptions.map((c) => [c.id, c.name]));
      return all.map((p: any) => ({ ...p, company_name: nameMap.get(p.company_id) })) as ProductOption[];
    },
    enabled: allCompanyIds.length > 0 && open,
    staleTime: 1000 * 60 * 5, // 5 minutes
  });

  // Sem padrão: usuário precisa escolher explicitamente empresa/filial e armazém

  const { data: warehouses = [] } = useQuery({
    queryKey: ["nfe-linker-warehouses", allCompanyIds.join(",")],
    queryFn: async () => {
      if (allCompanyIds.length === 0) return [];
      const { data, error } = await supabase
        .from("warehouses")
        .select("id, nome, company_id")
        .in("company_id", allCompanyIds)
        .eq("ativo", true)
        .order("nome");
      if (error) throw error;
      const nameMap = new Map(companyOptions.map((c) => [c.id, c.name]));
      return ((data as any[]) ?? []).map((w) => ({
        id: w.id,
        nome: `${w.nome} — ${nameMap.get(w.company_id) ?? ""}`.trim(),
      })) as WarehouseOption[];
    },
    enabled: allCompanyIds.length > 0 && open,
  });

  // Reset target company when opening or if multi-unit
  useEffect(() => {
    if (open) {
      if (companyOptions.length > 1) {
        // Se tem mais de uma opção, limpa para forçar a escolha manual
        setDestinationCompanyId("");
        setManualSelection(false); 
      } else if (companyOptions.length === 1) {
        setDestinationCompanyId(companyOptions[0].id);
      }
    }
  }, [open, companyOptions.length]);

  // Learning memory: previously confirmed associations (key -> productId)

  const LEARN_KEY = "nfe-product-link-memory-v1";
  const loadMemory = (): Record<string, string> => {
    try { return JSON.parse(localStorage.getItem(LEARN_KEY) || "{}"); } catch { return {}; }
  };
  const saveMemory = (mem: Record<string, string>) => {
    try { localStorage.setItem(LEARN_KEY, JSON.stringify(mem)); } catch { /* ignore */ }
  };
  const memoryKeys = (it: { codigo?: string; descricao?: string; ean?: string }): string[] => {
    const norm = (s: string) => (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
    const keys: string[] = [];
    if (it.codigo) keys.push(`c:${norm(it.codigo)}`);
    if (it.ean) keys.push(`e:${norm(it.ean)}`);
    if (it.descricao) keys.push(`d:${norm(it.descricao)}`);
    return keys.filter(Boolean);
  };

  // Índice determinístico (mesma regra do analisador de notas de venda):
  // nome exato → permutação de palavras → contido → EAN → SKU → código fiscal.
  const scopedProducts = useMemo(
    () => (destinationCompanyId ? products.filter((p) => p.company_id === destinationCompanyId) : products),
    [products, destinationCompanyId],
  );
  const productIndex = useMemo(() => buildProductIndex(scopedProducts as any[]), [scopedProducts]);

  useEffect(() => {
    if (!open || !products.length || !notas.length || !activeId) return;

    const activeNota = notas.find((n) => n.id === activeId);
    if (!activeNota) return;

    // Se o usuário não selecionou manualmente, tenta detectar pelo destinatário da nota ativa
    if (!manualSelection) {
      const destCnpj = (activeNota.destinatario.cnpj || "").replace(/\D/g, "");
      const matchedComp = companyOptions.find((c) => (c.cnpj || "").replace(/\D/g, "") === destCnpj);
      if (matchedComp && matchedComp.id !== destinationCompanyId) {
        setDestinationCompanyId(matchedComp.id);
      }
    }

    setProductLinks((prev) => {
      const existing = prev[activeNota.id] || {};
      const memory = loadMemory();
      const results = matchItems(
        activeNota.itens.map((it) => ({ codigo: it.codigo, descricao: it.descricao })) as any[],
        productIndex,
      );

      const links: Record<number, LinkState> = {};
      let changed = false;

      activeNota.itens.forEach((it, i) => {
        // Preserva vínculos manuais/já confirmados
        if (existing[i]?.status === "linked") {
          links[i] = existing[i];
          return;
        }

        // 1) Memória de associações confirmadas anteriormente
        let memMatch: ProductOption | undefined;
        for (const k of memoryKeys(it as any)) {
          const pid = memory[k];
          if (pid) {
            memMatch = products.find((p) => p.id === pid);
            if (memMatch) break;
          }
        }

        const res = results[i];
        const chosen = memMatch
          ? { product: memMatch as any, matchBy: "manual" as const }
          : res?.product
            ? { product: res.product, matchBy: (res.matchBy || "manual") as LinkState["matchBy"] }
            : null;

        links[i] = chosen
          ? {
              status: "linked",
              productId: chosen.product.id,
              productName: chosen.product.name,
              matchBy: chosen.matchBy as LinkState["matchBy"],
            }
          : { status: "new" };

        if (JSON.stringify(links[i]) !== JSON.stringify(existing[i])) changed = true;
      });

      if (!changed && Object.keys(existing).length === activeNota.itens.length) return prev;
      return { ...prev, [activeNota.id]: links };
    });
  }, [notas, products, productIndex, open, companyOptions, activeId, destinationCompanyId, manualSelection]);

  const setLink = (notaId: string, idx: number, link: LinkState) => {
    setProductLinks((prev) => ({ ...prev, [notaId]: { ...(prev[notaId] || {}), [idx]: link } }));
    // Learning: remember manual associations for future imports
    if (link.status === "linked" && link.productId) {
      const nota = notas.find((n) => n.id === notaId);
      const it = nota?.itens[idx];
      if (it) {
        const memory = loadMemory();
        let dirty = false;
        for (const k of memoryKeys(it as any)) {
          if (memory[k] !== link.productId) { memory[k] = link.productId; dirty = true; }
        }
        if (dirty) saveMemory(memory);
      }
    }
  };

  // ---- Classificação: memória de decisões anteriores ----
  const { data: classificationMemory = [] } = useQuery({
    queryKey: ["purchase-classification-memory", destinationCompanyId],
    queryFn: async () => {
      if (!destinationCompanyId) return [] as any[];
      const { data, error } = await supabase
        .from("purchase_classification_memory")
        .select("chave, finalidade, destino, cost_center_id, financial_category_id")
        .eq("company_id", destinationCompanyId);
      if (error) throw error;
      return (data ?? []) as any[];
    },
    enabled: !!destinationCompanyId && open,
  });

  const memoryByKey = useMemo(() => {
    const m = new Map<string, any>();
    classificationMemory.forEach((r: any) => m.set(r.chave, r));
    return m;
  }, [classificationMemory]);

  // Sugere classificação a partir da memória sempre que a nota/vínculos mudarem
  useEffect(() => {
    if (!open || !activeId) return;
    const nota = notas.find((n) => n.id === activeId);
    if (!nota) return;
    setClassifications((prev) => {
      const atual = prev[nota.id] || {};
      const next: Record<number, ItemClassification> = { ...atual };
      let changed = false;
      nota.itens.forEach((it, i) => {
        if (next[i]?.finalidade) return;
        const link = (productLinks[nota.id] || {})[i];
        for (const k of classificationMemoryKeys(it as any, link?.productId)) {
          const mem = memoryByKey.get(k);
          if (mem?.finalidade) {
            next[i] = {
              ...(next[i] || {}),
              finalidade: mem.finalidade,
              destino: mem.destino || getFinalidade(mem.finalidade)?.destino || "",
              costCenterId: next[i]?.costCenterId ?? mem.cost_center_id ?? null,
              financialCategoryId: next[i]?.financialCategoryId ?? mem.financial_category_id ?? null,
            };
            changed = true;
            break;
          }
        }
      });
      return changed ? { ...prev, [nota.id]: next } : prev;
    });
  }, [notas, productLinks, memoryByKey, open, activeId]);

  const setClassification = (notaId: string, idx: number, cls: ItemClassification) => {
    setClassifications((prev) => ({ ...prev, [notaId]: { ...(prev[notaId] || {}), [idx]: cls } }));
  };
  const setClassificationBulk = (notaId: string, indexes: number[], patch: Partial<ItemClassification>) => {
    setClassifications((prev) => {
      const cur = { ...(prev[notaId] || {}) };
      indexes.forEach((i) => { cur[i] = { ...(cur[i] || {}), ...patch }; });
      return { ...prev, [notaId]: cur };
    });
  };


  const handleFiles = async (files: FileList | File[]) => {
    setError("");
    const arr = Array.from(files);
    const novas: NFeData[] = [];
    const erros: string[] = [];
    for (const file of arr) {
      if (!file.name.toLowerCase().endsWith(".xml")) {
        const msg = `${file.name}: arquivo inválido (esperado XML)`;
        erros.push(msg);
        toast.error(msg);
        continue;
      }
      try {
        const content = await file.text();
        const parsed = parseNFe(content, file.name);
        
        // Tenta identificar a empresa pelo CNPJ do destinatário da nota de compra
        // (quem compra é o destinatário)
        if (!manualSelection && parsed.destinatario.cnpj) {
          const destCnpj = parsed.destinatario.cnpj.replace(/\D/g, "");
          const matchedComp = companyOptions.find((c) => (c.cnpj || "").replace(/\D/g, "") === destCnpj);
          if (matchedComp) {
            setDestinationCompanyId(matchedComp.id);
            // Armazém: tenta o primeiro armazém ativo da empresa se ainda não houver um selecionado
            if (!warehouseId) {
              const { data: ws } = await supabase
                .from("warehouses")
                .select("id")
                .eq("company_id", matchedComp.id)
                .eq("ativo", true)
                .limit(1);
              if (ws && ws.length > 0) {
                setWarehouseId(ws[0].id);
              }
            }
          }
        }
        
        const key = nfeDupKey(parsed);
        const dup = [...notas, ...novas].some((n) => nfeDupKey(n) === key);
        if (dup) {
          const msg = `${file.name}: nota duplicada (Nº ${parsed.numero}) — já está carregada no analisador`;
          erros.push(msg);
          toast.warning(msg);
          continue;
        }
        novas.push(parsed);
      } catch (e: any) {
        const msg = `${file.name}: ${e?.message || "Erro ao processar o arquivo"}`;
        erros.push(msg);
        toast.error(msg);
      }
    }
    if (erros.length > 0) {
      setError(erros.join("\n"));
    }
    if (novas.length > 0) {
      setNotas((prev) => [...prev, ...novas]);
      setActiveId(novas[novas.length - 1].id);
      toast.success(`${novas.length} NFe importada(s)`);
    }
    if (inputRef.current) inputRef.current.value = "";
  };

  // Carrega automaticamente XMLs recebidos por prop (NF-e recebidas da Spedy).
  const loadedInitialRef = useRef<string>("");
  useEffect(() => {
    if (!open || !initialXmls?.length) return;
    const signature = initialXmls.map((x) => x.fileName).join("|");
    if (loadedInitialRef.current === signature) return;
    loadedInitialRef.current = signature;
    const files = initialXmls.map(
      (x) => new File([x.content], x.fileName.toLowerCase().endsWith(".xml") ? x.fileName : `${x.fileName}.xml`, { type: "text/xml" }),
    );
    void handleFiles(files);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialXmls]);



  const handleRemove = (id: string) => {
    setNotas((prev) => {
      const next = prev.filter((n) => n.id !== id);
      if (activeId === id) setActiveId(next[0]?.id || "");
      return next;
    });
  };
  const handleSaveToPurchases = async (nota: NFeData, pdfFile?: File | null) => {
    if (!companyId) {
      toast.error("Selecione uma empresa antes de salvar.");
      return;
    }
    const destCompanyId = destinationCompanyId;
    if (!destCompanyId) {
      toast.error("Selecione a unidade responsável (Empresa/Filial) antes de lançar a nota.");
      return;
    }
    if (!warehouseId) {
      toast.error("Selecione o armazém de destino da compra.");
      return;
    }
    const notaClassifications = classifications[nota.id] || {};
    const issues = validateClassifications(nota.itens as any[], notaClassifications);
    if (issues.length > 0) {
      const primeiros = issues.slice(0, 3).map((x) => `• ${x.descricao}: ${x.motivo}`).join("\n");
      toast.error(
        `Classificação incompleta em ${issues.length} item(ns). Abra a aba "Classificação".\n${primeiros}`,
        { duration: 8000 },
      );
      return;
    }
    setSavingId(nota.id);

    try {

      // Evita duplicidade: mesma chave (preferencial) ou mesmo nº de nota + fornecedor
      const chaveTag = nota.chave ? `[NFE-CHAVE:${nota.chave}]` : "";
      const warehouseTag = warehouseId ? `[WAREHOUSE:${warehouseId}]` : "";
      const dupQuery = supabase
        .from("purchases")
        .select("id, invoice_number, supplier_name, informacoes_complementares")
        .eq("company_id", destCompanyId);
      const { data: existentes, error: dupErr } = await dupQuery;
      if (dupErr) throw dupErr;
      const jaExiste = (existentes || []).some((p: any) => {
        if (nota.chave && (p.informacoes_complementares || "").includes(chaveTag)) return true;
        if (
          nota.numero &&
          (p.invoice_number || "").trim() === nota.numero.trim() &&
          (p.supplier_name || "").trim().toLowerCase() === (nota.emitente.nome || "").trim().toLowerCase()
        ) return true;
        return false;
      });
      if (jaExiste) {
        toast.error(`NFe ${nota.numero} já foi salva em Compras para esta empresa.`);
        setSavingId("");
        return;
      }

      const total = nota.totais.valorNF || nota.totais.valorProdutos || 0;
      const infoComplementar = [chaveTag, warehouseTag, nota.infoAdicional || ""].filter(Boolean).join("\n").trim() || null;

      const { data: purchase, error: pErr } = await supabase.from("purchases").insert({
        company_id: destCompanyId,
        supplier_name: nota.emitente.nome || null,
        invoice_number: nota.numero || null,
        total,
        notes: nota.naturezaOperacao || null,
        purchased_by: user?.id,
        informacoes_complementares: infoComplementar,
        observacao_importacao: observacaoGeral[nota.id] || null,
        tipo: "nacional",
        status: "pedido_feito",
        data_pedido: nota.dataEmissao ? nota.dataEmissao.slice(0, 10) : null,
        icms_valor: nota.totais.valorICMS || 0,
        valor_frete: nota.totais.valorFrete || 0,
        desconto: nota.totais.valorDesconto || 0,
      } as any).select().single();
      if (pErr) throw pErr;

      const baseDir = `${destCompanyId}/compras/${purchase.id}`;
      const xmlPath = `${baseDir}/nota.xml`;
      const pdfPath = `${baseDir}/nota.pdf`;

      const xmlBlob = new Blob([nota.xmlContent], { type: "text/xml" });
      const { error: xmlErr } = await supabase.storage
        .from("company-documents")
        .upload(xmlPath, xmlBlob, { upsert: true, contentType: "text/xml" });
      if (xmlErr) throw xmlErr;

      if (pdfFile) {
        const { error: pdfErr } = await supabase.storage
          .from("company-documents")
          .upload(pdfPath, pdfFile, { upsert: true, contentType: pdfFile.type || "application/pdf" });
        if (pdfErr) throw pdfErr;
      }

      const expires = 60 * 60 * 24 * 365;
      const [{ data: xmlSigned }, pdfSignedRes] = await Promise.all([
        supabase.storage.from("company-documents").createSignedUrl(xmlPath, expires),
        pdfFile
          ? supabase.storage.from("company-documents").createSignedUrl(pdfPath, expires)
          : Promise.resolve({ data: null as any }),
      ]);
      const pdfSigned = (pdfSignedRes as any)?.data;

      await supabase.from("purchases").update({
        nota_url: pdfSigned?.signedUrl ?? "",
        nota_xml_url: xmlSigned?.signedUrl ?? "",
      } as any).eq("id", purchase.id);

      const links = productLinks[nota.id] || {};
      // Grupos que NÃO devem gerar entrada de estoque (comercial ou físico)
      const semEstoque = new Set(["ativos", "financeiro", "uso_consumo", "manutencao", "outros"]);
      const items = nota.itens.map((it, i) => {
        const link = links[i];
        const cls = notaClassifications[i] || {};
        const def = getFinalidade(cls.finalidade);
        const grupo = def?.grupo ?? "outros";
        const linkedId = link?.status === "linked" ? link.productId ?? null : null;
        return {
          purchase_id: purchase.id,
          // itens de despesa/imobilizado/uso e consumo não geram entrada de estoque
          product_id: semEstoque.has(grupo) ? null : linkedId,
          product_name: it.descricao,
          quantity: it.quantidade,
          unit: it.unidade || "un",
          unit_cost: it.valorUnitario,
          total: it.valorTotal,
          icms_valor: it.vICMS || 0,
          sku: it.codigo || null,
          ncm: it.ncm || null,
          cfop: it.cfop || null,
          cest: it.cest || null,
          finalidade: cls.finalidade || null,
          destino: cls.destino || def?.destino || null,
          cost_center_id: cls.costCenterId || null,
          financial_category_id: cls.financialCategoryId || null,
          observacoes: cls.observacoes || null,
        };
      });
      let insertedItems: any[] = [];
      if (items.length > 0) {
        const { data: itData, error: itErr } = await supabase.from("purchase_items").insert(items as any).select("id");
        if (itErr) throw itErr;
        insertedItems = itData ?? [];
      }

      // Rateio entre centros de custo
      const allocations: any[] = [];
      nota.itens.forEach((it, i) => {
        const cls = notaClassifications[i];
        const itemId = insertedItems[i]?.id;
        if (!itemId || !cls?.rateio?.length) return;
        cls.rateio.forEach((r) => {
          allocations.push({
            purchase_item_id: itemId,
            cost_center_id: r.costCenterId,
            percentual: r.percentual,
            valor: ((Number(it.valorTotal) || 0) * (Number(r.percentual) || 0)) / 100,
          });
        });
      });
      if (allocations.length > 0) {
        const { error: alErr } = await supabase.from("purchase_item_cost_allocations").insert(allocations as any);
        if (alErr) console.error(alErr);
      }

      // Ativo imobilizado → Gestão de Ativos (não entra no estoque comercial)
      const assets = nota.itens
        .map((it, i) => ({ it, i, cls: notaClassifications[i] }))
        .filter(({ cls }) => getFinalidade(cls?.finalidade)?.grupo === "ativos")
        .map(({ it, i, cls }) => ({
          company_id: destCompanyId,
          descricao: it.descricao,
          fornecedor: nota.emitente.nome || null,
          numero_nota: nota.numero || null,
          data_aquisicao: nota.dataEmissao ? nota.dataEmissao.slice(0, 10) : null,
          quantidade: it.quantidade,
          valor_unitario: it.valorUnitario,
          valor_total: it.valorTotal,
          cost_center_id: cls?.costCenterId || null,
          purchase_id: purchase.id,
          purchase_item_id: insertedItems[i]?.id ?? null,
          observacoes: cls?.observacoes || null,
          created_by: user?.id,
        }));
      if (assets.length > 0) {
        const { error: faErr } = await supabase.from("fixed_assets").insert(assets as any);
        if (faErr) console.error(faErr);
      }

      // Ajusta o tipo do produto vinculado conforme a finalidade (separa estoque comercial dos demais)
      const tipoUpdates = new Map<string, string>();
      nota.itens.forEach((_it, i) => {
        const cls = notaClassifications[i];
        const def = getFinalidade(cls?.finalidade);
        const pid = links[i]?.status === "linked" ? links[i].productId : null;
        if (def && pid && def.tipoItem) tipoUpdates.set(pid, def.tipoItem);
      });
      await Promise.all(
        Array.from(tipoUpdates.entries()).map(([pid, tipo]) =>
          supabase.from("products").update({ tipo_item: tipo } as any).eq("id", pid),
        ),
      );

      // Memoriza as classificações para as próximas importações
      const memRows: any[] = [];
      const seen = new Set<string>();
      nota.itens.forEach((it, i) => {
        const cls = notaClassifications[i];
        if (!cls?.finalidade) return;
        const pid = links[i]?.status === "linked" ? links[i].productId ?? null : null;
        classificationMemoryKeys(it as any, pid).forEach((chave) => {
          if (seen.has(chave)) return;
          seen.add(chave);
          memRows.push({
            company_id: destCompanyId,
            chave,
            product_id: pid,
            finalidade: cls.finalidade,
            destino: cls.destino || getFinalidade(cls.finalidade)?.destino || null,
            cost_center_id: cls.costCenterId || null,
            financial_category_id: cls.financialCategoryId || null,
          });
        });
      });
      if (memRows.length > 0) {
        const { error: memErr } = await supabase
          .from("purchase_classification_memory")
          .upsert(memRows as any, { onConflict: "company_id,chave" });
        if (memErr) console.error(memErr);
        queryClient.invalidateQueries({ queryKey: ["purchase-classification-memory", destCompanyId] });
      }



      await supabase.from("purchase_status_history").insert({
        purchase_id: purchase.id,
        status: "pedido_feito",
        observacao: `Importado via Analisador de NFe (${nota.fileName})`,
        changed_by: user?.id,
      });

      queryClient.invalidateQueries({ queryKey: ["purchases"] });
      toast.success(`NFe ${nota.numero} salva em Compras com XML e PDF.`);
    } catch (e: any) {
      console.error(e);
      toast.error(e?.message || "Erro ao salvar nota em Compras");
    } finally {
      setSavingId("");
    }
  };


  const handleBulkUnlink = (notaId: string) => {
    const selected = selectedItems[notaId];
    if (!selected || selected.size === 0) {
      toast.error("Nenhum item selecionado para desvincular");
      return;
    }

    setProductLinks(prev => {
      const next = { ...prev };
      if (next[notaId]) {
        const newLinks = { ...next[notaId] };
        selected.forEach(index => {
          newLinks[index] = { status: "new" };
        });
        next[notaId] = newLinks;
      }
      return next;
    });

    setSelectedItems(prev => ({
      ...prev,
      [notaId]: new Set()
    }));

    toast.success(`${selected.size} item(ns) desvinculado(s) com sucesso`);
  };

  const handleToggleSelectAll = (notaId: string, items: any[]) => {
    setSelectedItems(prev => {
      const current = prev[notaId] || new Set();
      const next = new Set<number>();
      
      if (current.size < items.length) {
        // Select all
        items.forEach((_, i) => next.add(i));
      }
      // Otherwise empty set (already handled by default empty set)

      return { ...prev, [notaId]: next };
    });
  };

  const handleToggleSelectItem = (notaId: string, index: number) => {
    setSelectedItems(prev => {
      const next = new Set(prev[notaId] || []);
      if (next.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
      }
      return { ...prev, [notaId]: next };
    });
  };

  const handleClose = (o: boolean) => {
    if (!o) {
      setNotas([]);
      setActiveId("");
      setError("");
      setProductLinks({});
      setDestinationCompanyId("");
        setManualSelection(false);
      setWarehouseId("");
      setIsMaximized(false);
      setNotaNaoObrigatoria(false);
      setSelectedItems({});
    }
    onOpenChange(o);
  };

  const activeNota = notas.find((n) => n.id === activeId);

  return (
    <TooltipProvider delayDuration={150}>
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className={cn(
        "max-w-6xl w-[95vw] max-h-[92vh] flex flex-col p-0 transition-all duration-300",
        isMaximized && "max-w-none w-screen h-screen max-h-none rounded-none border-none"
      )}>
        <DialogHeader className="px-6 pt-6">
          <DialogTitle className="flex items-center justify-between gap-2 flex-wrap">
            <span className="flex items-center gap-2">
              <FileText className="h-5 w-5" />
              Analisador de Nota Fiscal
            </span>
            {notas.length > 0 && (
              <div className="flex items-center gap-2">
                <Button 
                  size="sm" 
                  variant="ghost" 
                  onClick={() => setIsMaximized(!isMaximized)}
                  title={isMaximized ? "Minimizar" : "Maximizar"}
                >
                  {isMaximized ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                </Button>
                <Button size="sm" variant="outline" onClick={() => inputRef.current?.click()}>
                  <Plus className="h-4 w-4 mr-1" /> Adicionar NFe
                </Button>
                {companyId && activeNota && (
                  <>
                    <label className="flex items-center gap-1.5 text-xs font-normal text-muted-foreground cursor-pointer">
                      <Checkbox
                        checked={notaNaoObrigatoria}
                        onCheckedChange={(v) => setNotaNaoObrigatoria(!!v)}
                      />
                      PDF não obrigatório
                    </label>
                    <Button
                      size="sm"
                      onClick={() => {
                        if (notaNaoObrigatoria) { handleSaveToPurchases(activeNota, null); return; }
                        setPendingSaveNota(activeNota);
                        pdfInputRef.current?.click();
                      }}
                      disabled={savingId === activeNota.id}
                    >
                      {savingId === activeNota.id ? (
                        <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                      ) : (
                        <Save className="h-4 w-4 mr-1" />
                      )}
                      Lançar como Compra
                    </Button>
                  </>
                )}
                <ExportOptionsPopover onExport={(opts) => exportToExcel(notas, opts)} />
              </div>
            )}

          </DialogTitle>
          <DialogDescription>
            Importe um ou mais XMLs de NFe. Analise lado a lado e exporte tudo em Excel.
          </DialogDescription>
        </DialogHeader>

        <input
          ref={inputRef}
          type="file"
          accept=".xml,text/xml"
          multiple
          className="hidden"
          onChange={(e) => e.target.files && handleFiles(e.target.files)}
        />
        <input
          ref={pdfInputRef}
          type="file"
          accept="application/pdf,.pdf"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            const nota = pendingSaveNota;
            if (pdfInputRef.current) pdfInputRef.current.value = "";
            setPendingSaveNota(null);
            if (!file || !nota) return;
            if (!file.name.toLowerCase().endsWith(".pdf")) {
              toast.error("Selecione um arquivo PDF da nota fiscal.");
              return;
            }
            handleSaveToPurchases(nota, file);
          }}
        />




        <div className="flex-1 min-h-0 px-6 pb-6 flex flex-col">
          {/* Seletor de Unidade Responsável - Obrigatório se houver filiais */}
          {!!companyId && (
            <div className={cn(
              "p-4 rounded-xl border-2 transition-all duration-300 mb-4",
              !destinationCompanyId 
                ? "border-amber-500/50 bg-amber-50/50 dark:bg-amber-950/20 shadow-[0_0_15px_rgba(245,158,11,0.1)]" 
                : "border-emerald-500/20 bg-emerald-50/10 dark:bg-emerald-950/10"
            )}>
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Warehouse className={cn("h-5 w-5", !destinationCompanyId ? "text-amber-600 dark:text-amber-400" : "text-emerald-600 dark:text-emerald-400")} />
                    <h3 className="text-sm font-bold uppercase tracking-tight">Selecione a unidade responsável</h3>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {!destinationCompanyId 
                      ? "Atenção: A unidade deve ser obrigatória antes de importar qualquer XML." 
                      : "Unidade selecionada. A importação está liberada."}
                  </p>
                </div>
                
                <div className="flex items-center gap-2 w-full md:w-auto min-w-[280px]">
                  <Select 
                    value={destinationCompanyId} 
                    onValueChange={(val) => {
                      setDestinationCompanyId(val);
                      setManualSelection(true);
                    }}
                  >
                    <SelectTrigger className={cn(
                      "h-11 transition-all duration-300",
                      !destinationCompanyId ? "border-amber-500 ring-amber-500/20 ring-2" : "border-emerald-500/50"
                    )}>
                      <SelectValue placeholder="Selecione a unidade..." />
                    </SelectTrigger>
                    <SelectContent className="max-h-[60vh] min-w-[280px]">
                      {companyOptions.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          <div className="flex flex-col py-0.5">
                            <span className={cn("font-medium uppercase", !c.isMatriz && "text-amber-600 dark:text-amber-400")}>
                              {c.name}
                            </span>
                            <span className="text-[10px] opacity-70">
                              {c.isMatriz ? "Matriz · Unidade principal" : "Filial"}
                              {c.cnpj ? ` · ${c.cnpj}` : ""}
                            </span>
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>

                  </Select>
                  {!destinationCompanyId && (
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-amber-500 animate-pulse">
                      <AlertCircle className="h-6 w-6 text-white" />
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {(notas.length === 0 && !destinationCompanyId) ? (
            <div className="flex flex-col items-center justify-center py-20 px-4 text-center border-2 border-dashed rounded-2xl bg-muted/30">
              <div className="h-20 w-20 rounded-full bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center mb-6 ring-8 ring-amber-50 dark:ring-amber-950/20">
                <Warehouse className="h-10 w-10 text-amber-600 dark:text-amber-400" />
              </div>
              <h2 className="text-xl font-bold mb-2">Unidade Responsável Obrigatória</h2>
              <p className="text-muted-foreground max-w-md">
                Para prosseguir com a análise das notas de compra, você deve primeiro selecionar qual unidade está realizando a aquisição.
              </p>
              <div className="mt-8 flex items-center gap-3 text-sm font-medium text-amber-600 bg-amber-50 dark:bg-amber-950/30 px-4 py-2 rounded-full border border-amber-200 dark:border-amber-800">
                <span className="flex h-2 w-2 rounded-full bg-amber-500" />
                Selecione a unidade no campo acima
              </div>
            </div>
          ) : notas.length === 0 ? (
            <div className="flex-1 flex items-center justify-center">
              <div
                className={cn(
                  "w-full border-2 border-dashed rounded-lg p-12 text-center transition-all duration-200",
                  !destinationCompanyId 
                    ? "opacity-50 cursor-not-allowed bg-muted/20 border-muted" 
                    : "hover:border-primary/50 cursor-pointer"
                )}
                onClick={() => {
                  if (!destinationCompanyId) {
                    toast.error("Selecione a unidade responsável antes de importar o XML.");
                    return;
                  }
                  inputRef.current?.click();
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (!destinationCompanyId) {
                    toast.error("Selecione a unidade responsável antes de importar o XML.");
                    return;
                  }
                  if (e.dataTransfer.files?.length) handleFiles(e.dataTransfer.files);
                }}
              >
                <Upload className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                <p className="text-base font-medium mb-2">
                  {!destinationCompanyId 
                    ? "Selecione a unidade responsável primeiro" 
                    : "Arraste XMLs aqui ou clique para selecionar"}
                </p>
                <p className="text-sm text-muted-foreground mb-4">Suporta múltiplos arquivos XML de NFe</p>
                <Button 
                  type="button" 
                  variant="outline" 
                  disabled={!destinationCompanyId}
                >
                  <Upload className="h-4 w-4 mr-2" /> Importar XML
                </Button>
                {error && (
                  <div className="mt-4 p-3 bg-destructive/10 border border-destructive/20 rounded-md flex items-start gap-2 text-left">
                    <AlertCircle className="h-4 w-4 text-destructive mt-0.5 shrink-0" />
                    <p className="text-sm text-destructive whitespace-pre-wrap">{error}</p>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <Tabs value={activeId} onValueChange={setActiveId} className="flex-1 flex flex-col min-h-0">
              <ScrollArea className="w-full shrink-0">
                <TabsList className="h-auto p-1 flex-wrap justify-start">
                  {notas.map((n) => (
                    <TabsTrigger
                      key={n.id}
                      value={n.id}
                      className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground gap-2"
                    >
                      <span>NFe {n.numero || "?"}</span>
                      <span
                        role="button"
                        tabIndex={0}
                        className="ml-1 hover:opacity-70 cursor-pointer"
                        onClick={(e) => { e.stopPropagation(); handleRemove(n.id); }}
                        onKeyDown={(e) => { if (e.key === "Enter") { e.stopPropagation(); handleRemove(n.id); } }}
                      >
                        <X className="h-3 w-3" />
                      </span>
                    </TabsTrigger>
                  ))}
                </TabsList>
              </ScrollArea>
              <div className="flex-1 min-h-0 mt-4 flex flex-col">
                {activeNota && (
                  <TabsContent value={activeNota.id} className="mt-0 flex-1 min-h-0 flex flex-col">
                    <NFeDetailPanel
                      data={activeNota}
                      linker={companyId ? {
                        products,
                        links: productLinks[activeNota.id] || {},
                        onChange: (idx, link) => setLink(activeNota.id, idx, link),
                        companies: companyOptions,
                        destinationCompanyId,
                        onDestinationCompanyChange: (id, manual) => {
                          setDestinationCompanyId(id);
                          if (manual) setManualSelection(true);
                        },
                        warehouses,
                        warehouseId,
                        onWarehouseChange: setWarehouseId,
                        selectedItems: selectedItems[activeNota.id] || new Set(),
                        onToggleSelectAll: () => handleToggleSelectAll(activeNota.id, activeNota.itens),
                        onToggleSelectItem: (idx) => handleToggleSelectItem(activeNota.id, idx),
                        onBulkUnlink: () => handleBulkUnlink(activeNota.id),
                      } : undefined}
                      classificationPendentes={
                        companyId
                          ? validateClassifications(activeNota.itens as any[], classifications[activeNota.id] || {}).length
                          : 0
                      }
                      classificationSlot={companyId ? (
                        <PurchaseClassificationPanel
                          itens={activeNota.itens as any[]}
                          companyId={destinationCompanyId || companyId}
                          classifications={classifications[activeNota.id] || {}}
                          onChange={(idx, cls) => setClassification(activeNota.id, idx, cls)}
                          onBulkChange={(idxs, patch) => setClassificationBulk(activeNota.id, idxs, patch)}
                          selected={selectedItems[activeNota.id] || new Set()}
                          onToggle={(idx) => handleToggleSelectItem(activeNota.id, idx)}
                          onToggleAll={() => handleToggleSelectAll(activeNota.id, activeNota.itens)}
                          observacaoGeral={observacaoGeral[activeNota.id] || ""}
                          onObservacaoGeralChange={(v) => setObservacaoGeral((p) => ({ ...p, [activeNota.id]: v }))}
                        />
                      ) : undefined}
                    />

                  </TabsContent>
                )}
              </div>

            </Tabs>
          )}
        </div>
      </DialogContent>
    </Dialog>
    </TooltipProvider>
  );
}

export default NFeAnalyzerDialog;
