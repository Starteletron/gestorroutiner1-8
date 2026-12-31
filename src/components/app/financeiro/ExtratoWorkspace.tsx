import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import React, { useState, useCallback, useEffect, useMemo, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useMediaViewer } from "@/components/ui/MediaViewer";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Upload,
  FileText,
  Loader2,
  ArrowLeft,
  Copy,
  Check,
  FileUp,
  Image as ImageIcon,
  Landmark,
  ListChecks,
  Settings2,
  Tag,
  Save,
  AlertTriangle,
  Users,
  ChevronDown,
  ChevronRight,
  Search,
  X,
  Download,
  Link2,
  Unlink,
  CheckSquare,
  Ban,
  Paperclip,
  ExternalLink,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import { parseBradescoStatement, type BradescoParseResult } from "@/lib/bank-parsers/bradesco";
import { isBradescoPF, parseBradescoPFStatement, type BradescoPFParseResult } from "@/lib/bank-parsers/bradesco-pf";
import { parseMercadoPagoStatement, type MercadoPagoParseResult } from "@/lib/bank-parsers/mercado-pago";
import { parsePagBankStatement, type PagBankParseResult } from "@/lib/bank-parsers/pagbank";
import { parseC6Statement, type C6ParseResult } from "@/lib/bank-parsers/c6";
import { parseBancoDoBrasilStatement, type BBParseResult } from "@/lib/bank-parsers/banco-do-brasil";
import RegrasCategorizacaoDialog from "./RegrasCategorizacaoDialog";
import { getIconComponent, getColorClass } from "@/lib/category-icons";
import ExtratoLinkDialog from "./ExtratoLinkDialog";
import MovimentacaoLinkDialog from "./MovimentacaoLinkDialog";
import ConciliacaoPanel from "./extrato/ConciliacaoPanel";
import { fetchMonthCodes, resolveCodeForMonth } from "@/lib/financial-codes";
import {
  computeAutoConciliacao,
  extratoDateToISO,
  hashStatementLine,
  formatDateTimeBR,
  type LinkInfo,
} from "@/lib/extrato-conciliacao";


/** Unified parsed result that works across banks */
interface UnifiedParseResult {
  header: {
    nomeEmpresa: string;
    cpfCnpj: string;
    agencia: string;
    conta: string;
    dataInicial: string;
    dataFinal: string;
    saldoAnterior: number;
    entradas?: number;
    saidas?: number;
  };
  transactions: { data: string; hora?: string; descricao: string; codigo: string; valor: number; saldo: number }[];
}

function withTransactionTimes<T extends { data: string; hora?: string; descricao: string }>(transactions: T[]) {
  return transactions.map((transaction) => {
    const dateTime = transaction.data.match(/^(.*?)(?:\s+(?:às\s*)?(\d{2})[:h](\d{2})(?::\d{2})?)$/i);
    const descriptionTime = transaction.descricao.match(/^(?:às\s*)?(\d{2})[:h](\d{2})(?::\d{2})?\s+(.+)$/i);
    const embeddedDescriptionTime = transaction.descricao.match(/\b\d{2}\/\d{2}(?:\/\d{2,4})?\s+(?:às\s*)?(\d{2})[:h](\d{2})(?::\d{2})?\b/i);
    const capturedTime = transaction.hora || (dateTime
      ? `${dateTime[2]}:${dateTime[3]}`
      : descriptionTime
        ? `${descriptionTime[1]}:${descriptionTime[2]}`
        : embeddedDescriptionTime
          ? `${embeddedDescriptionTime[1]}:${embeddedDescriptionTime[2]}`
          : undefined);
    const [hours, minutes] = capturedTime?.split(":").map(Number) || [];
    const hora = hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59
      ? capturedTime
      : undefined;

    return {
      ...transaction,
      data: dateTime?.[1]?.trim() || transaction.data,
      hora,
      descricao: descriptionTime?.[3]?.trim() || transaction.descricao,
    };
  });
}

function formatTransactionDateTime(data: string, hora?: string) {
  return hora ? `${data} às ${hora.slice(0, 5)}` : data;
}

function bradescoToUnified(r: BradescoParseResult): UnifiedParseResult {
  return {
    header: {
      nomeEmpresa: r.header.nomeEmpresa,
      cpfCnpj: r.header.cnpj,
      agencia: r.header.agencia,
      conta: r.header.conta,
      dataInicial: r.header.dataInicial,
      dataFinal: r.header.dataFinal,
      saldoAnterior: r.header.saldoAnterior,
    },
    transactions: withTransactionTimes(r.transactions),
  };
}

function bradescoPFToUnified(r: BradescoPFParseResult): UnifiedParseResult {
  return {
    header: {
      nomeEmpresa: r.header.nomeCliente,
      cpfCnpj: "",
      agencia: r.header.agencia,
      conta: r.header.conta,
      dataInicial: r.header.dataInicial,
      dataFinal: r.header.dataFinal,
      saldoAnterior: r.header.saldoAnterior,
    },
    transactions: withTransactionTimes(r.transactions),
  };
}

function mercadoPagoToUnified(r: MercadoPagoParseResult): UnifiedParseResult {
  return {
    header: {
      nomeEmpresa: r.header.nomeProprietario,
      cpfCnpj: r.header.cpfCnpj,
      agencia: r.header.agencia,
      conta: r.header.conta,
      dataInicial: r.header.dataInicial,
      dataFinal: r.header.dataFinal,
      saldoAnterior: r.header.saldoInicial,
      entradas: r.header.entradas,
      saidas: r.header.saidas,
    },
    transactions: withTransactionTimes(r.transactions),
  };
}

function pagBankToUnified(r: PagBankParseResult): UnifiedParseResult {
  return {
    header: {
      nomeEmpresa: r.header.nomeProprietario,
      cpfCnpj: r.header.cpfCnpj,
      agencia: r.header.agencia,
      conta: r.header.conta,
      dataInicial: r.header.dataInicial,
      dataFinal: r.header.dataFinal,
      saldoAnterior: r.header.saldoInicial,
      entradas: r.header.entradas,
      saidas: r.header.saidas,
    },
    transactions: withTransactionTimes(r.transactions),
  };
}

function c6ToUnified(r: C6ParseResult): UnifiedParseResult {
  return {
    header: {
      nomeEmpresa: r.header.nomeProprietario,
      cpfCnpj: r.header.cpfCnpj,
      agencia: r.header.agencia,
      conta: r.header.conta,
      dataInicial: r.header.dataInicial,
      dataFinal: r.header.dataFinal,
      saldoAnterior: r.header.saldoInicial,
      entradas: r.header.entradas,
      saidas: r.header.saidas,
    },
    transactions: withTransactionTimes(r.transactions),
  };
}

function bbToUnified(r: BBParseResult): UnifiedParseResult {
  return {
    header: {
      nomeEmpresa: r.header.nomeProprietario,
      cpfCnpj: r.header.cpfCnpj,
      agencia: r.header.agencia,
      conta: r.header.conta,
      dataInicial: r.header.dataInicial,
      dataFinal: r.header.dataFinal,
      saldoAnterior: r.header.saldoInicial,
      entradas: r.header.entradas,
      saidas: r.header.saidas,
    },
    transactions: withTransactionTimes(r.transactions),
  };
}

// Apenas bancos com leitura automática (parser) implementada
const BRAZILIAN_BANKS = [
  { value: "bradesco", label: "Bradesco" },
  { value: "mercado-pago", label: "Mercado Pago" },
  { value: "pagbank", label: "PagBank (PagSeguro)" },
  { value: "c6", label: "C6 Bank" },
  { value: "banco-do-brasil", label: "Banco do Brasil" },
] as const;


interface Competence {
  id: string;
  ano_mes: string;
  status: string;
}

interface ExtratoWorkspaceProps {
  companyId: string;
  companyName: string;
  competencia: string;
  competences?: Competence[];
  selectedCompetenceId?: string;
  onCompetenceChange?: (id: string) => void;
  onBack: () => void;
}

interface PageData {
  imageUrl: string;
  text: string;
}

function formatBRL(v: number) {
  return v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function normalizeImportText(value: string) {
  return (value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

async function createBankImportKey(value: string) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export default function ExtratoWorkspace({
  companyId,
  companyName,
  competencia,
  competences = [],
  selectedCompetenceId,
  onCompetenceChange,
  onBack,
}: ExtratoWorkspaceProps) {
  const queryClient = useQueryClient();
  const { openMedia } = useMediaViewer();
  const WORKSPACE_DATA_KEY = `extrato-workspace-data-${companyId}-${competencia}`;

  // Listen for refetch events (e.g. after attaching a document)
  useEffect(() => {
    const handler = () => queryClient.invalidateQueries({ queryKey: ["saved-transactions", companyId, competencia] });
    window.addEventListener("refetch-saved-transactions", handler);
    return () => window.removeEventListener("refetch-saved-transactions", handler);
  }, [queryClient, companyId, competencia]);

  // Load persisted working state
  const loadPersistedWorkData = () => {
    try {
      const raw = localStorage.getItem(WORKSPACE_DATA_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch { return null; }
  };
  const persistedData = useRef(loadPersistedWorkData());

  const [isProcessing, setIsProcessing] = useState(false);
  const [processingStatus, setProcessingStatus] = useState("");
  const [processingProgress, setProcessingProgress] = useState(0);
  const [fileName, setFileName] = useState(persistedData.current?.fileName || "");
  const [pages, setPages] = useState<PageData[]>([]);
  const [copied, setCopied] = useState(false);
  const [pendingPdfFile, setPendingPdfFile] = useState<File | null>(null);
  const [passwordDialogOpen, setPasswordDialogOpen] = useState(false);
  const [pdfPassword, setPdfPassword] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [selectedBank, setSelectedBank] = useState(persistedData.current?.selectedBank || "");
  const [parsedResult, setParsedResult] = useState<UnifiedParseResult | null>(persistedData.current?.parsedResult || null);
  const [activeView, setActiveView] = useState<"images" | "text" | "transactions" | "categories" | "uncategorized" | "conflicts" | "saved" | "conciliacao">(
    persistedData.current?.activeView && !["images", "text"].includes(persistedData.current.activeView)
      ? persistedData.current.activeView
      : persistedData.current?.parsedResult
      ? "transactions"
      : "images"
  );
  const [regrasOpen, setRegrasOpen] = useState(false);
  const [prefilledTermo, setPrefilledTermo] = useState("");
  const [prefilledTermos, setPrefilledTermos] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [saveProgress, setSaveProgress] = useState({ value: 0, label: "Preparando lançamentos..." });
  const [expandedCategory, setExpandedCategory] = useState<string | null>(null);
  const [expandedRecipient, setExpandedRecipient] = useState<string | null>(null);
  const [categoryPage, setCategoryPage] = useState(1);
  const CATEGORIES_PER_PAGE = 15;
  const [txSearch, setTxSearch] = usePersistentFilter("ExtratoWorkspace:txSearch", "");
  const [txFilterType, setTxFilterType] = useState<"todos" | "entrada" | "saida">("todos");
  const [txLinkFilter, setTxLinkFilter] = usePersistentFilter<"todos" | "vinculados" | "nao_vinculados" | "sem_vinculo">("ExtratoWorkspace:txLinkFilter", "todos");
  const [ucSearch, setUcSearch] = usePersistentFilter("ExtratoWorkspace:ucSearch", "");
  const [ucFilterType, setUcFilterType] = useState<"todos" | "entrada" | "saida">("todos");
  const [mvSearch, setMvSearch] = usePersistentFilter("ExtratoWorkspace:mvSearch", "");
  const [mvFilterType, setMvFilterType] = useState<"todos" | "entrada" | "saida">("todos");
  const [mvLinkFilter, setMvLinkFilter] = usePersistentFilter<"todos" | "vinculados" | "nao_vinculados">("ExtratoWorkspace:mvLinkFilter", "todos");
  // Manual one-time categorizations (not rules) — key is "descricao|valor" to identify tx
  const [manualOverrides, setManualOverrides] = useState<Record<string, { categoria_id: string; categoria_nome: string; icone: string | null; cor: string | null; tipo: string }>>(persistedData.current?.manualOverrides || {});
  // Linking extrato transactions to financial transactions
  const [linkedMap, setLinkedMap] = useState<Record<number, { txId: string; txDescricao: string; txValor: number }>>(persistedData.current?.linkedMap || {});
  const [noLinkSet, setNoLinkSet] = useState<Set<number>>(new Set(persistedData.current?.noLinkSet || []));
  const [linkDialogOpen, setLinkDialogOpen] = useState(false);
  const [linkingTransaction, setLinkingTransaction] = useState<any>(null);
  const [movementLinkDialogOpen, setMovementLinkDialogOpen] = useState(false);
  const [linkingMovement, setLinkingMovement] = useState<any>(null);
  // Batch selection state
  const [selectedTxIndices, setSelectedTxIndices] = useState<Set<number>>(new Set());
  const [batchCategoryId, setBatchCategoryId] = useState<string>("");
  const [showBatchBar, setShowBatchBar] = useState(false);
  // Persistência no banco (company_bank_statement_imports) e conciliação
  const [dbImportLoadedAt, setDbImportLoadedAt] = useState<string | null>(null);
  const [isAutoConciliando, setIsAutoConciliando] = useState(false);
  const [dbHydrated, setDbHydrated] = useState(false);

  // Toggle single transaction selection
  const toggleTxSelection = useCallback((idx: number) => {
    setSelectedTxIndices(prev => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  }, []);

  // Select/deselect all visible transactions
  const toggleSelectAll = useCallback((indices: number[], checked: boolean) => {
    setSelectedTxIndices(prev => {
      const next = new Set(prev);
      if (checked) {
        indices.forEach(i => next.add(i));
      } else {
        indices.forEach(i => next.delete(i));
      }
      return next;
    });
  }, []);

  // applyBatchCategory is defined after allCategories and sortedTransactions

  // Clear selection when switching tabs
  useEffect(() => {
    setSelectedTxIndices(new Set());
  }, [activeView]);
  const hasPages = pages.length > 0;
  const hasParsedAnalysis = Boolean(parsedResult);
  const hasWorkspaceContent = hasPages || hasParsedAnalysis;

  const clearPersistedWorkData = useCallback(() => {
    try {
      localStorage.removeItem(WORKSPACE_DATA_KEY);
    } catch {
      // ignore storage errors
    }
    persistedData.current = null;
  }, [WORKSPACE_DATA_KEY]);

  const resetWorkspace = useCallback(() => {
    clearPersistedWorkData();
    setPages([]);
    setFileName("");
    setSelectedBank("");
    setParsedResult(null);
    setManualOverrides({});
    setLinkedMap({});
    setNoLinkSet(new Set());
    setActiveView("images");
  }, [clearPersistedWorkData]);

  // Persist key working state to localStorage
  useEffect(() => {
    if (!selectedBank && !parsedResult) return;
    try {
      const nextPersistedData = {
        selectedBank,
        parsedResult,
        activeView,
        manualOverrides,
        linkedMap,
        noLinkSet: Array.from(noLinkSet),
        fileName,
      };
      localStorage.setItem(WORKSPACE_DATA_KEY, JSON.stringify(nextPersistedData));
      persistedData.current = nextPersistedData;
    } catch { /* ignore */ }
  }, [selectedBank, parsedResult, activeView, manualOverrides, linkedMap, noLinkSet, fileName, WORKSPACE_DATA_KEY]);

  // Carrega o extrato persistido no banco (company_bank_statement_imports)
  const { data: dbImport } = useQuery({
    queryKey: ["bank-statement-import", companyId, competencia],
    enabled: Boolean(companyId && competencia),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_bank_statement_imports")
        .select("*")
        .eq("company_id", companyId)
        .eq("competencia", competencia)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data as any;
    },
  });

  // Hidrata a tela com o extrato salvo no banco quando não há estado local
  useEffect(() => {
    if (dbHydrated || !dbImport) return;
    if (parsedResult) { setDbHydrated(true); return; }
    const pr = dbImport.parsed_result as UnifiedParseResult | null;
    if (!pr || !Array.isArray(pr.transactions)) { setDbHydrated(true); return; }
    const ws = (dbImport.workspace_state || {}) as any;
    setSelectedBank(dbImport.bank_code || "");
    setFileName(dbImport.file_name || "");
    setParsedResult(pr);
    if (ws.manualOverrides) setManualOverrides(ws.manualOverrides);
    if (ws.linkedMap) setLinkedMap(ws.linkedMap);
    if (Array.isArray(ws.noLinkSet)) setNoLinkSet(new Set(ws.noLinkSet));
    setActiveView(ws.activeView && !["images", "text"].includes(ws.activeView) ? ws.activeView : "transactions");
    setDbImportLoadedAt(dbImport.updated_at || dbImport.created_at || null);
    setDbHydrated(true);
  }, [dbImport, dbHydrated, parsedResult]);

  // Grava o estado de trabalho no banco (debounce) para restaurar em qualquer máquina
  useEffect(() => {
    if (!parsedResult || !selectedBank) return;
    const timer = setTimeout(async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        const header = parsedResult.header;
        const totalEntradas = header.entradas ?? parsedResult.transactions.filter(t => t.valor >= 0).reduce((s, t) => s + t.valor, 0);
        const totalSaidas = header.saidas ?? parsedResult.transactions.filter(t => t.valor < 0).reduce((s, t) => s + Math.abs(t.valor), 0);
        const saldoFinal = Number(header.saldoAnterior || 0) + Number(totalEntradas || 0) - Number(totalSaidas || 0);
        const { data, error } = await supabase
          .from("company_bank_statement_imports")
          .upsert({
            company_id: companyId,
            competencia,
            bank_code: selectedBank,
            file_name: fileName || null,
            parsed_result: parsedResult as any,
            workspace_state: {
              linkedMap,
              manualOverrides,
              noLinkSet: Array.from(noLinkSet),
              activeView,
            } as any,
            saldo_inicial: header.saldoAnterior ?? null,
            total_entradas: totalEntradas,
            total_saidas: totalSaidas,
            saldo_final: saldoFinal,
            total_movimentos: parsedResult.transactions.length,
            created_by: user?.id ?? null,
          }, { onConflict: "company_id,competencia,bank_code" })
          .select("id, updated_at")
          .maybeSingle();
        if (!error && data) {
          setDbImportLoadedAt((data as any).updated_at || null);
        }
      } catch { /* persistência em segundo plano */ }
    }, 1200);
    return () => clearTimeout(timer);
  }, [companyId, competencia, selectedBank, fileName, parsedResult, linkedMap, manualOverrides, noLinkSet, activeView]);


  const { data: savedTransactions = [] } = useQuery({
    queryKey: ["saved-transactions", companyId, competencia],
    queryFn: async () => {
      // 1) Financial transactions by competência
      const { data: txData, error: txError } = await supabase
        .from("company_financial_transactions")
        .select("*, financial_categories:categoria_id(nome, icone, cor), company_members:member_id(nome)")
        .eq("company_id", companyId)
        .eq("competencia", competencia)
        .order("data_vencimento", { ascending: false })
        .limit(5000);
      if (txError) throw txError;

      // 2) Bank statements by data_transacao within the competência month
      const [year, month] = (competencia || "").split("-");
      let bankData: any[] = [];
      if (year && month) {
        const startDate = `${year}-${month}-01`;
        const lastDay = new Date(Number(year), Number(month), 0).getDate();
        const endDate = `${year}-${month}-${String(lastDay).padStart(2, "0")}`;
        const { data: bsData, error: bsError } = await supabase
          .from("company_bank_statements")
          .select("*, financial_categories:categoria_sugerida_id(nome, icone, cor)")
          .eq("company_id", companyId)
          .gte("data_transacao", startDate)
          .lte("data_transacao", endDate)
          .order("data_transacao", { ascending: false })
          .limit(5000);
        if (bsError) throw bsError;
        // Normalize bank statements to match transaction shape
        bankData = (bsData || [])
          .filter((bs: any) => !bs.transaction_id) // exclude already linked
          .map((bs: any) => ({
            id: `bs_${bs.id}`,
            descricao: bs.descricao,
            data_vencimento: bs.data_transacao,
            valor: bs.valor,
            tipo: (bs.tipo_movimento === "credito" || bs.valor > 0) ? "receita" : "despesa",
            origem: "extrato",
            status: bs.classificado ? "classificado" : "pendente",
            financial_categories: bs.financial_categories,
            natureza_contabil: null,
            _source: "bank_statement",
          }));
      }

      // 3) Employee expenses by data_despesa within the competência month
      let employeeData: any[] = [];
      if (year && month) {
        const startDate = `${year}-${month}-01`;
        const lastDay = new Date(Number(year), Number(month), 0).getDate();
        const endDate = `${year}-${month}-${String(lastDay).padStart(2, "0")}`;
        const { data: empData, error: empError } = await supabase
          .from("employee_expenses")
          .select("*, company_members:member_id(nome), financial_categories:categoria_id(nome, icone, cor)")
          .eq("company_id", companyId)
          .gte("data_despesa", startDate)
          .lte("data_despesa", endDate)
          .order("data_despesa", { ascending: false })
          .limit(5000);
        if (empError) throw empError;
        employeeData = (empData || []).map((exp: any) => {
          const cm = exp.company_members;
          const memberName = cm ? (Array.isArray(cm) ? cm[0]?.nome : cm.nome) : null;
          const fc = exp.financial_categories;
          const fcData = fc ? (Array.isArray(fc) ? fc[0] : fc) : null;
          return {
            id: `emp_${exp.id}`,
            descricao: exp.descricao,
            data_vencimento: exp.data_despesa,
            valor: exp.valor,
            tipo: "despesa",
            origem: "prestacao_contas",
            status: exp.status,
            financial_categories: fcData ? { nome: fcData.nome, icone: fcData.icone, cor: fcData.cor } : null,
            natureza_contabil: "operacional",
            _source: "employee_expense",
            _member_name: memberName,
          };
        });
      }

      // 4) Fixed expenses as virtual transactions
      let fixedExpenseData: any[] = [];
      {
        const { data: feData } = await supabase
          .from("company_fixed_expenses")
          .select("id, descricao, valor, dia_vencimento, categoria_id, ativo")
          .eq("company_id", companyId)
          .eq("ativo", true);

        const feIds = (feData || []).map((f: any) => f.id);
        let feValues: any[] = [];
        if (feIds.length > 0) {
          const { data: fvData } = await supabase
            .from("company_fixed_expense_values")
            .select("*")
            .in("fixed_expense_id", feIds)
            .order("vigencia_inicio", { ascending: false });
          feValues = fvData || [];
        }

        // Exclude fixed expenses already present as real transactions
        const existingFixedDescriptions = new Set(
          (txData || [])
            .filter((t: any) => t.origem === "despesa_fixa")
            .map((t: any) => t.descricao?.toLowerCase())
        );

        fixedExpenseData = (feData || [])
          .filter((fe: any) => !existingFixedDescriptions.has(fe.descricao?.toLowerCase()))
          .map((fe: any) => {
            // Get value for competence
            const vals = feValues.filter((v: any) => v.fixed_expense_id === fe.id);
            let valor = fe.valor || 0;
            if (vals.length > 0) {
              const vigentes = vals.filter((v: any) => v.vigencia_inicio <= competencia && (!v.vigencia_fim || v.vigencia_fim >= competencia));
              if (vigentes.length > 0) {
                vigentes.sort((a: any, b: any) => b.vigencia_inicio.localeCompare(a.vigencia_inicio));
                valor = vigentes[0].valor;
              }
            }
            if (valor <= 0) return null;
            const dia = String(fe.dia_vencimento || 10).padStart(2, "0");
            return {
              id: `fix_${fe.id}`,
              descricao: fe.descricao,
              data_vencimento: `${competencia}-${dia}`,
              valor: -Math.abs(valor),
              tipo: "despesa",
              origem: "despesa_fixa",
              status: "pendente",
              financial_categories: null,
              natureza_contabil: null,
              _source: "fixed_expense",
            };
          })
          .filter(Boolean);
      }

      // 5) Salary entries only come from payroll receipt analysis (folha_pagamento origin in transactions)
      // No virtual salary entries are generated
      const salaryData: any[] = [];

      // 6) Employee bonuses
      let bonusData: any[] = [];
      {
        const { data: bonData } = await supabase
          .from("employee_bonuses")
          .select("*, employees:employee_id(nome)")
          .eq("company_id", companyId)
          .eq("competencia", competencia);

        bonusData = (bonData || []).map((b: any) => {
          const empName = b.employees ? (Array.isArray(b.employees) ? b.employees[0]?.nome : b.employees.nome) : "";
          return {
            id: `bonus_${b.id}`,
            descricao: `${b.descricao}${empName ? ` - ${empName}` : ""}`,
            data_vencimento: `${competencia}-05`,
            valor: -Math.abs(Number(b.valor)),
            tipo: "despesa",
            origem: "bonificacao",
            status: "pendente",
            financial_categories: null,
            natureza_contabil: null,
            _source: "bonus",
          };
        });
      }

      // Formata nome amigável da forma de pagamento
      const formatPaymentMethod = (pm?: string | null) => {
        if (!pm) return null;
        const map: Record<string, string> = {
          dinheiro: "Dinheiro",
          pix: "PIX",
          cartao_credito: "Cartão de Crédito",
          cartao_debito: "Cartão de Débito",
          cartao: "Cartão",
          boleto: "Boleto",
          transferencia: "Transferência",
          cheque: "Cheque",
          fiado: "A Prazo (Fiado)",
        };
        return map[pm] || pm.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
      };

      // Resolve forma de pagamento a partir da origem (venda / recebimento)
      const sourcePm: Record<string, string> = {};
      const saleIds = [...new Set((txData || []).filter((t: any) => t.reference_type === "sale" && t.reference_id && !t.forma_pagamento).map((t: any) => t.reference_id))] as string[];
      const payIds = [...new Set((txData || []).filter((t: any) => t.reference_type === "sale_payment" && t.reference_id && !t.forma_pagamento).map((t: any) => t.reference_id))] as string[];
      for (let i = 0; i < saleIds.length; i += 500) {
        const { data } = await supabase.from("sales").select("id, payment_method").in("id", saleIds.slice(i, i + 500));
        (data || []).forEach((s: any) => { if (s.payment_method) sourcePm[`sale:${s.id}`] = s.payment_method; });
      }
      for (let i = 0; i < payIds.length; i += 500) {
        const { data } = await supabase.from("sale_receivable_payments").select("id, forma_pagamento").in("id", payIds.slice(i, i + 500));
        (data || []).forEach((p: any) => { if (p.forma_pagamento) sourcePm[`sale_payment:${p.id}`] = p.forma_pagamento; });
      }

      // Merge and sort by date descending
      const merged = [
        ...(txData || [])
          // Vendas a prazo (ainda não recebidas) não têm entrada no extrato
          .filter((t: any) => !(
            (t.reference_type === "sale" || t.origem === "venda" || t.origem === "venda_servico")
            && t.status !== "pago"
          ))
          .map((t: any) => {
            const cm = t.company_members;
            const mName = cm ? (Array.isArray(cm) ? cm[0]?.nome : cm.nome) : null;
            const pm = t.forma_pagamento || (t.reference_id ? sourcePm[`${t.reference_type}:${t.reference_id}`] : null);
            return {
              ...t,
              _source: "transaction",
              _member_name: mName,
              forma_pagamento_label: formatPaymentMethod(pm),
            };
          }),
        ...bankData,
        ...employeeData,
        ...fixedExpenseData,
        ...salaryData,
        ...bonusData,
      ];
      merged.sort((a: any, b: any) => (b.data_vencimento || "").localeCompare(a.data_vencimento || ""));
      return merged;
    },
  });



  const handleSaveTransactions = async () => {
    if (!sortedTransactions.length) return;
    
    setIsSaving(true);
    setSaveProgress({ value: 5, label: "Preparando lançamentos..." });
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Usuário não autenticado");

      // Convert dd/mm/yyyy to yyyy-mm-dd
      const toISO = (d: string) => {
        const [day, month, year] = d.split("/");
        return `${year}-${month}-${day}`;
      };

      const takenCodes = await fetchMonthCodes(companyId);
      const duplicateOccurrences = new Map<string, number>();
      const preparedRecords: any[] = [];
      const linkedUpdates: { id: string; codigo_extrato: string; status: string; data_pagamento: string }[] = [];
      const statementRows: any[] = [];

      for (let transactionIndex = 0; transactionIndex < sortedTransactions.length; transactionIndex += 1) {
        const tx = sortedTransactions[transactionIndex];
        const dateISO = toISO(tx.data);
        const sourceIdentity = [
          selectedBank,
          parsedResult?.header.agencia || "",
          parsedResult?.header.conta || "",
          dateISO,
          (tx.codigo || "").trim(),
          normalizeImportText(tx.descricao),
          Number(tx.valor).toFixed(2),
        ].join("|");
        const occurrence = duplicateOccurrences.get(sourceIdentity) || 0;
        duplicateOccurrences.set(sourceIdentity, occurrence + 1);
        const importKey = await createBankImportKey(`${companyId}|${sourceIdentity}|${occurrence}`);
        const linkInfo = linkedMap[tx._idx];
        const linkedTx = linkInfo
          ? (savedTransactions as any[]).find((t: any) => t.id === linkInfo.txId)
          : null;
        const linkedTxCat = linkedTx?.categoria_id || null;
        const categoriaId = linkedTxCat || manualOverrides[tx._idx]?.categoria_id || tx.matchedRule?.categoria_id || null;

        // Item já conciliado com um lançamento da Produção: NÃO duplica.
        // Apenas atualiza status, data de liquidação e código do extrato.
        if (linkInfo && linkedTx && linkedTx._source === "transaction") {
          linkedUpdates.push({
            id: linkInfo.txId,
            codigo_extrato: linkedTx.codigo_extrato || resolveCodeForMonth(tx.codigo || null, dateISO, takenCodes),
            status: "pago",
            data_pagamento: dateISO,
          });
          statementRows.push({
            company_id: companyId,
            data_transacao: dateISO,
            descricao: tx.descricao,
            valor: Math.abs(tx.valor),
            tipo_movimento: tx.valor >= 0 ? "credito" : "debito",
            hash_transacao: importKey,
            categoria_sugerida_id: categoriaId,
            transaction_id: linkInfo.txId,
            classificado: true,
          });
          setSaveProgress({
            value: 5 + Math.round(((transactionIndex + 1) / sortedTransactions.length) * 30),
            label: `Conciliando ${transactionIndex + 1} de ${sortedTransactions.length} lançamentos...`,
          });
          continue;
        }

        statementRows.push({
          company_id: companyId,
          data_transacao: dateISO,
          descricao: tx.descricao,
          valor: Math.abs(tx.valor),
          tipo_movimento: tx.valor >= 0 ? "credito" : "debito",
          hash_transacao: importKey,
          categoria_sugerida_id: categoriaId,
          transaction_id: null,
          classificado: false,
        });

        preparedRecords.push({
          company_id: companyId,
          competencia: dateISO.slice(0, 7),
          descricao: tx.descricao,
          valor: Math.abs(tx.valor),
          tipo: tx.valor >= 0 ? "receita" : "despesa",
          status: "pago",
          origem: "extrato",
          data_vencimento: dateISO,
          hora_lancamento: tx.hora || null,
          data_pagamento: dateISO,
          categoria_id: categoriaId,
          created_by: user.id,
          reference_type: "extrato",
          bank_statement_import_key: importKey,
          _sourceCode: (tx.codigo || "").trim(),
          observacao: tx.codigo ? `Código extrato: ${tx.codigo}` : null,
        });
        setSaveProgress({
          value: 5 + Math.round(((transactionIndex + 1) / sortedTransactions.length) * 30),
          label: `Preparando ${transactionIndex + 1} de ${sortedTransactions.length} lançamentos...`,
        });
      }

      setSaveProgress({ value: 40, label: "Verificando lançamentos já existentes..." });
      const dates = preparedRecords.map((record) => record.data_vencimento).sort();
      const { data: existingRows, error: existingError } = await supabase
        .from("company_financial_transactions")
        .select("id, bank_statement_import_key, codigo_extrato, descricao, valor, data_vencimento")
        .eq("company_id", companyId)
        .eq("origem", "extrato")
        .gte("data_vencimento", dates[0])
        .lte("data_vencimento", dates[dates.length - 1])
        .order("created_at", { ascending: true });
      if (existingError) throw existingError;

      const existingByKey = new Map(
        (existingRows || [])
          .filter((row) => row.bank_statement_import_key)
          .map((row) => [row.bank_statement_import_key as string, row])
      );
      const unmatchedLegacy = (existingRows || []).filter((row) => !row.bank_statement_import_key);
      const usedLegacyIds = new Set<string>();
      let updated = 0;
      let inserted = 0;

      const records = preparedRecords.map((record) => {
        const keyedMatch = existingByKey.get(record.bank_statement_import_key);
        const legacyMatch = keyedMatch || unmatchedLegacy.find((row) => {
          if (usedLegacyIds.has(row.id)) return false;
          const sameCore = row.data_vencimento === record.data_vencimento
            && Math.abs(Number(row.valor) - Number(record.valor)) < 0.01
            && normalizeImportText(row.descricao) === normalizeImportText(record.descricao);
          if (!sameCore) return false;
          return !record._sourceCode || row.codigo_extrato === record._sourceCode;
        });

        if (legacyMatch) {
          usedLegacyIds.add(legacyMatch.id);
          updated += 1;
        } else {
          inserted += 1;
        }

        const codigoFinal = legacyMatch?.codigo_extrato
          || resolveCodeForMonth(record._sourceCode, record.data_vencimento, takenCodes);
        const { _sourceCode, ...persistedRecord } = record;
        return {
          ...persistedRecord,
          codigo_extrato: codigoFinal,
          _legacyId: !keyedMatch ? legacyMatch?.id : undefined,
        };
      });

      if (records.length === 0 && linkedUpdates.length === 0 && statementRows.length === 0) {
        toast.info("Nenhum lançamento encontrado para salvar.");
        return;
      }

      // Vincula lançamentos antigos equivalentes à nova chave antes da sincronização.
      const legacyRecords = records.filter((record) => record._legacyId);
      let processedRecords = 0;
      for (const record of legacyRecords) {
        const { _legacyId, ...payload } = record;
        const { error } = await supabase
          .from("company_financial_transactions")
          .update(payload)
          .eq("id", _legacyId);
        if (error) throw error;
        processedRecords += 1;
        setSaveProgress({
          value: 45 + Math.round((processedRecords / records.length) * 45),
          label: `Salvando ${processedRecords} de ${records.length} lançamentos...`,
        });
      }

      // Sincroniza em lotes: a mesma linha do extrato é atualizada, nunca duplicada.
      const syncRecords = records
        .filter((record) => !record._legacyId)
        .map(({ _legacyId, ...record }) => record);
      const batchSize = 50;
      for (let i = 0; i < syncRecords.length; i += batchSize) {
        const batch = syncRecords.slice(i, i + batchSize);
        const { error } = await supabase
          .from("company_financial_transactions")
          .upsert(batch, { onConflict: "company_id,bank_statement_import_key" });
        if (error) throw error;
        processedRecords += batch.length;
        setSaveProgress({
          value: 45 + Math.round((processedRecords / records.length) * 45),
          label: `Salvando ${processedRecords} de ${records.length} lançamentos...`,
        });
      }

      // Atualiza os lançamentos já existentes que foram conciliados (sem duplicar)
      for (const upd of linkedUpdates) {
        const { error } = await supabase
          .from("company_financial_transactions")
          .update({ codigo_extrato: upd.codigo_extrato, status: upd.status, data_pagamento: upd.data_pagamento })
          .eq("id", upd.id);
        if (error) throw error;
      }

      // Persiste as linhas individuais do extrato em company_bank_statements
      if (statementRows.length > 0) {
        for (let i = 0; i < statementRows.length; i += 100) {
          const batch = statementRows.slice(i, i + 100);
          const { error } = await supabase
            .from("company_bank_statements")
            .upsert(batch, { onConflict: "company_id,hash_transacao" });
          if (error) throw error;
        }
      }

      setSaveProgress({ value: 95, label: "Atualizando a área de Produção..." });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["financial-transactions", companyId] }),
        queryClient.invalidateQueries({ queryKey: ["saved-transactions", companyId] }),
        queryClient.invalidateQueries({ queryKey: ["financeiro-has-analyzed", companyId] }),
      ]);

      setSaveProgress({ value: 100, label: `${records.length} lançamentos processados.` });
      toast.success("Lançamentos enviados para a Produção!", {
        description: `${inserted} novo(s) e ${updated} atualizado(s), sem duplicar.`,
      });
    } catch (error: any) {
      console.error("Error saving transactions:", error);
      toast.error(error.message || "Erro ao salvar lançamentos");
    } finally {
      setIsSaving(false);
      setSaveProgress({ value: 0, label: "Preparando lançamentos..." });
    }
  };

  const bankLabel = BRAZILIAN_BANKS.find(b => b.value === selectedBank)?.label ?? "";

  // Fetch categorization rules for this company
  const { data: rules = [], isLoading: rulesLoading } = useQuery({
    queryKey: ["categorization-rules", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_categorization_rules")
        .select("*, financial_categories(nome, icone, cor)")
        .eq("company_id", companyId)
        .eq("ativo", true)
        .order("prioridade", { ascending: false });
      if (error) {
        console.error("Error fetching rules:", error);
        throw error;
      }
      console.log(`[ExtratoWorkspace] Loaded ${data?.length ?? 0} rules for company ${companyId}`);
      return data as any[];
    },
  });

  // Fetch all active categories for direct categorization
  const { data: allCategories = [] } = useQuery({
    queryKey: ["financial-categories-extrato", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("financial_categories")
        .select("id, nome, tipo, icone, cor")
        .eq("ativo", true)
        .order("tipo")
        .order("nome");
      if (error) throw error;
      return data as { id: string; nome: string; tipo: string; icone: string | null; cor: string | null }[];
    },
  });


  const { data: paymentRecipients = [] } = useQuery({
    queryKey: ["payment-recipients-extrato", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("payment_recipients")
        .select("*, recipient_subcategories(*, financial_categories(nome))")
        .eq("company_id", companyId)
        .eq("ativo", true);
      if (error) throw error;
      return data as any[];
    },
  });

  // Normalize string: remove accents, extra spaces, uppercase
  const normalize = useCallback((s: string) => {
    return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/\s+/g, " ").trim();
  }, []);

  // Match a transaction description against rules — returns best match + conflict info
  const matchRuleWithConflicts = useCallback((descricao: string, valor: number) => {
    const desc = normalize(descricao);
    const txTipo = valor >= 0 ? "receita" : "despesa";
    const txMovimento = valor >= 0 ? "entrada" : "saida";

    // Step 1: find all rules whose search term matches the description
    const allTermMatches = rules.filter(r => desc.includes(normalize(r.termo_busca)));
    if (allTermMatches.length === 0) return { matchedRule: null, conflicts: [] as any[], tipoConflict: false };

    // Step 2: filter by conditional fields — only keep rules that actually apply
    const applicableRules = allTermMatches.filter(r => {
      const ct = r.condicao_tipo || "qualquer";
      const cm = r.condicao_movimento || "qualquer";
      if (ct !== "qualquer" && ct !== txTipo) return false;
      if (cm !== "qualquer" && cm !== txMovimento) return false;
      return true;
    });

    // If no rules apply after condition filtering, no match
    if (applicableRules.length === 0) return { matchedRule: null, conflicts: [] as any[], tipoConflict: false };

    // Step 3: best match is the first applicable rule (already sorted by priority)
    const bestMatch = applicableRules[0];

    // Step 4: conflicts = only among applicable rules with different categories
    const uniqueCategories = new Set(applicableRules.map(r => r.categoria_id));
    const conflicts = uniqueCategories.size > 1 ? applicableRules : [];

    // Step 5: tipo conflict — suppress when rule has a natureza_contabil that naturally
    // crosses the tipo/movement boundary (e.g. devolução, reembolso, transferência, aporte/retirada)
    const crossNaturezas = ["devolucao", "reembolso", "transferencia", "aporte_retirada"];
    const isCrossNatureza = crossNaturezas.includes(bestMatch.natureza_contabil || "");
    const tipoConflict = !isCrossNatureza && bestMatch.tipo !== txTipo && (!bestMatch.condicao_tipo || bestMatch.condicao_tipo === "qualquer");

    return { matchedRule: bestMatch, conflicts, tipoConflict };
  }, [rules, normalize]);

  // Build sorted transactions with matched categories
  const sortedTransactions = useMemo(() => {
    if (!parsedResult) return [];
    const sorted = [...parsedResult.transactions]
      .sort((a, b) => {
        const [da, ma, ya] = a.data.split("/").map(Number);
        const [db, mb, yb] = b.data.split("/").map(Number);
        return (ya - yb) || (ma - mb) || (da - db);
      })
      .map((tx, idx) => {
        const result = matchRuleWithConflicts(tx.descricao, tx.valor);
        // Check for manual override
        const overrideKey = `${idx}`;
        const override = manualOverrides[overrideKey];
        if (override && (override as any).__removed) {
          return {
            ...tx,
            _idx: idx,
            matchedRule: null,
            conflicts: [],
            tipoConflict: false,
            _wasUncategorized: true,
          };
        }
        if (override) {
          return {
            ...tx,
            _idx: idx,
            matchedRule: {
              categoria_id: override.categoria_id,
              categoria_nome: override.categoria_nome,
              tipo: override.tipo,
              termo_busca: "",
              financial_categories: { nome: override.categoria_nome, icone: override.icone, cor: override.cor },
              _manual: true,
            },
            conflicts: [],
            tipoConflict: false,
          };
        }
        return {
          ...tx,
          _idx: idx,
          matchedRule: result.matchedRule,
          conflicts: result.conflicts,
          tipoConflict: result.tipoConflict,
        };
      });
    const matched = sorted.filter(t => t.matchedRule).length;
    const withConflicts = sorted.filter(t => t.conflicts.length > 1 || t.tipoConflict).length;
    console.log(`[ExtratoWorkspace] ${matched}/${sorted.length} matched (${Object.keys(manualOverrides).length} manual). ${withConflicts} conflicts. Rules: ${rules.length}`);
    return sorted;
  }, [parsedResult, matchRuleWithConflicts, rules.length, manualOverrides]);

  // Link only on explicit request, never when data loads or refreshes.
  const handleAutoLink = useCallback(() => {
    if (sortedTransactions.length === 0 || savedTransactions.length === 0) return;

    const normText = (t: string) => (t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const financialTxs = savedTransactions.filter((t: any) => t._source === "transaction");

    // Track which financial tx IDs are already used (from existing links + new links in this batch)
    const usedFinancialTxIds = new Set<string>(
      Object.values(linkedMap).map(l => l.txId)
    );

    const newLinks: Record<number, { txId: string; txDescricao: string; txValor: number }> = {};

    sortedTransactions.forEach((extTx: any) => {
      const idx = extTx._idx;
      if (idx === undefined || linkedMap[idx] || noLinkSet.has(idx)) return;

      const absVal = Math.abs(extTx.valor);

      // Get available (not yet used) financial transactions
      const availableTxs = financialTxs.filter((ft: any) => !usedFinancialTxIds.has(ft.id));

      // 1st attempt: match by value only
      const valueMatches = availableTxs.filter((ft: any) => Math.abs(ft.valor - absVal) < 0.01);
      if (valueMatches.length === 1) {
        newLinks[idx] = { txId: valueMatches[0].id, txDescricao: valueMatches[0].descricao, txValor: valueMatches[0].valor };
        usedFinancialTxIds.add(valueMatches[0].id);
        return;
      }

      // 2nd attempt: value + name/description similarity
      if (valueMatches.length > 1) {
        const extDesc = normText(extTx.descricao);
        // Extract name after ":" if present (common pattern)
        const colonIdx = extDesc.indexOf(":");
        const nameHint = colonIdx >= 0 ? extDesc.substring(colonIdx + 1).trim() : "";
        const extWords = (nameHint || extDesc).split(/\s+/).filter((w: string) => w.length > 2);
        
        const nameMatches = valueMatches.filter((ft: any) => {
          const ftDesc = normText(ft.descricao);
          const ftMember = normText(ft._member_name || "");
          const ftCategoria = ft.financial_categories 
            ? normText((Array.isArray(ft.financial_categories) ? ft.financial_categories[0]?.nome : ft.financial_categories.nome) || "")
            : "";
          const combined = ftDesc + " " + ftMember + " " + ftCategoria;
          return extWords.some((w: string) => combined.includes(w));
        });
        if (nameMatches.length === 1) {
          newLinks[idx] = { txId: nameMatches[0].id, txDescricao: nameMatches[0].descricao, txValor: nameMatches[0].valor };
          usedFinancialTxIds.add(nameMatches[0].id);
        }
      }

      // 3rd attempt: if no value match found, try exact value match with broader search (type matching)
      if (!newLinks[idx] && valueMatches.length === 0) {
        const isNegative = extTx.valor < 0;
        const typeMatches = availableTxs.filter((ft: any) => {
          const isExpense = ft.tipo === "despesa" || ft.tipo === "saida";
          const typeOk = isNegative ? isExpense : !isExpense;
          return typeOk && Math.abs(ft.valor - absVal) < 0.01;
        });
        if (typeMatches.length === 1) {
          newLinks[idx] = { txId: typeMatches[0].id, txDescricao: typeMatches[0].descricao, txValor: typeMatches[0].valor };
          usedFinancialTxIds.add(typeMatches[0].id);
        }
      }
    });

    if (Object.keys(newLinks).length > 0) {
      setLinkedMap(prev => ({ ...prev, ...newLinks }));
      const count = Object.keys(newLinks).length;
      const details = Object.entries(newLinks)
        .slice(0, 5)
        .map(([idx, link]) => {
          const extTx = sortedTransactions.find((t: any) => t._idx === Number(idx));
          return `• ${extTx?.descricao?.substring(0, 30) || "?"} → ${link.txDescricao?.substring(0, 30) || "?"}`;
        })
        .join("\n");
      const extra = count > 5 ? `\n...e mais ${count - 5}` : "";
      toast.success(`${count} lançamento(s) vinculado(s) automaticamente`, {
        description: details + extra,
        duration: 8000,
      });
    } else {
      toast.info("Nenhum novo vínculo automático encontrado.");
    }
  }, [sortedTransactions, savedTransactions, linkedMap, noLinkSet]);


  // ===== Conciliação com a Produção =====
  const handleAutoConciliar = useCallback(() => {
    if (sortedTransactions.length === 0 || savedTransactions.length === 0) return;
    setIsAutoConciliando(true);
    try {
      const sugestoes = computeAutoConciliacao(sortedTransactions, savedTransactions, linkedMap, noLinkSet);
      if (sugestoes.length === 0) {
        toast.info("Nenhuma nova conciliação automática encontrada.");
        return;
      }
      const newLinks: Record<number, LinkInfo> = {};
      for (const s of sugestoes) {
        const tx = savedTransactions.find((t: any) => t.id === s.txId);
        if (!tx) continue;
        newLinks[s.extratoIdx] = { txId: tx.id, txDescricao: tx.descricao, txValor: tx.valor };
      }
      setLinkedMap(prev => ({ ...prev, ...newLinks }));
      setNoLinkSet(prev => {
        const next = new Set(prev);
        Object.keys(newLinks).forEach(k => next.delete(Number(k)));
        return next;
      });
      toast.success(`${Object.keys(newLinks).length} movimentações foram conciliadas automaticamente com a Produção`, {
        description: "Casamento por valor, data e palavras-chave. Revise na aba Conciliação.",
      });
    } finally {
      setIsAutoConciliando(false);
    }
  }, [sortedTransactions, savedTransactions, linkedMap, noLinkSet]);

  const handleLancarNaProducao = useCallback(async (extratoIdx: number) => {
    const tx = sortedTransactions.find((t: any) => t._idx === extratoIdx);
    if (!tx) return;
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Usuário não autenticado");
      const dateISO = extratoDateToISO(tx.data) || `${competencia}-01`;
      const takenCodes = await fetchMonthCodes(companyId);
      const codigo = resolveCodeForMonth(tx.codigo || null, dateISO, takenCodes);
      const categoriaId = manualOverrides[extratoIdx]?.categoria_id || tx.matchedRule?.categoria_id || null;
      const importKey = await hashStatementLine(`${companyId}|${dateISO}|${tx.descricao}|${Number(tx.valor).toFixed(2)}|${extratoIdx}`);
      const { data, error } = await supabase
        .from("company_financial_transactions")
        .insert({
          company_id: companyId,
          competencia: dateISO.slice(0, 7),
          descricao: tx.descricao,
          valor: Math.abs(tx.valor),
          tipo: tx.valor >= 0 ? "receita" : "despesa",
          status: "pago",
          origem: "extrato",
          data_vencimento: dateISO,
          data_pagamento: dateISO,
          hora_lancamento: tx.hora || null,
          categoria_id: categoriaId,
          codigo_extrato: codigo,
          created_by: user.id,
          reference_type: "extrato",
          bank_statement_import_key: importKey,
          observacao: tx.codigo ? `Código extrato: ${tx.codigo}` : null,
        })
        .select("id, descricao, valor")
        .single();
      if (error) throw error;
      setLinkedMap(prev => ({
        ...prev,
        [extratoIdx]: { txId: (data as any).id, txDescricao: (data as any).descricao, txValor: (data as any).valor },
      }));
      setNoLinkSet(prev => { const n = new Set(prev); n.delete(extratoIdx); return n; });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["financial-transactions", companyId] }),
        queryClient.invalidateQueries({ queryKey: ["saved-transactions", companyId] }),
      ]);
      toast.success("Lançamento criado na Produção e conciliado!");
    } catch (e: any) {
      toast.error(e?.message || "Erro ao lançar na Produção");
    }
  }, [sortedTransactions, companyId, competencia, manualOverrides, queryClient]);

  const handleIgnorarExtrato = useCallback((extratoIdx: number) => {
    setNoLinkSet(prev => { const n = new Set(prev); n.add(extratoIdx); return n; });
    toast.success("Item marcado como sem vínculo (não vai para o DRE).");
  }, []);

  const handleDesvincularExtrato = useCallback((extratoIdx: number) => {
    setLinkedMap(prev => { const n = { ...prev }; delete n[extratoIdx]; return n; });
    toast.success("Vínculo removido!");
  }, []);

  const handleBuscarNoExtrato = useCallback((valor: number) => {
    setTxSearch(formatBRL(valor));
    setActiveView("transactions");
  }, []);

  // Auto-mark transactions as "sem vínculo" when matched by rules with sem_vinculo=true
  useEffect(() => {
    if (sortedTransactions.length === 0) return;
    const newNoLink = new Set<number>();
    sortedTransactions.forEach((tx: any) => {
      if (tx.matchedRule && tx.matchedRule.sem_vinculo && !linkedMap[tx._idx] && !noLinkSet.has(tx._idx)) {
        newNoLink.add(tx._idx);
      }
    });
    if (newNoLink.size > 0) {
      setNoLinkSet(prev => {
        const next = new Set(prev);
        newNoLink.forEach(idx => next.add(idx));
        return next;
      });
    }
  }, [sortedTransactions]); // eslint-disable-line react-hooks/exhaustive-deps

  const isCategorizedTx = useCallback((tx: any) => {
    if (tx.matchedRule) return true;
    const link = linkedMap[tx._idx];
    if (!link) return false;
    const linkedTx = savedTransactions.find((t: any) => t.id === link.txId);
    const fc = linkedTx?.financial_categories;
    const fcData = fc ? (Array.isArray(fc) ? fc[0] : fc) : null;
    return Boolean(fcData?.nome);
  }, [linkedMap, savedTransactions]);

  const uncategorizedTransactions = useMemo(() => {
    return sortedTransactions.filter(tx => !linkedMap[tx._idx] && !isCategorizedTx(tx));
  }, [sortedTransactions, linkedMap, isCategorizedTx]);

  const filteredUncategorized = useMemo(() => {
    const norm = (v: string) => v.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const q = norm(ucSearch.trim());
    return uncategorizedTransactions.filter((tx: any) => {
      if (ucFilterType === "entrada" && tx.valor < 0) return false;
      if (ucFilterType === "saida" && tx.valor >= 0) return false;
      if (!q) return true;
      return [tx.descricao, tx.data, tx.codigo, formatBRL(Math.abs(tx.valor))].some((f) => norm(String(f || "")).includes(q));
    });
  }, [uncategorizedTransactions, ucSearch, ucFilterType]);

  // Apply batch category to selected transactions (defined after allCategories and sortedTransactions)
  const applyBatchCategory = useCallback((categoryId: string) => {
    const cat = allCategories.find(c => c.id === categoryId);
    if (!cat) return;
    setManualOverrides(prev => {
      const next = { ...prev };
      for (const idx of selectedTxIndices) {
        const tx = sortedTransactions.find(t => t._idx === idx);
        if (!tx) continue;
        const txTipo = tx.valor >= 0 ? "receita" : "despesa";
        next[`${idx}`] = {
          categoria_id: cat.id,
          categoria_nome: cat.nome,
          icone: cat.icone,
          cor: cat.cor,
          tipo: txTipo,
        };
      }
      return next;
    });
    toast.success(`Categoria "${cat.nome}" aplicada a ${selectedTxIndices.size} lançamentos`);
    setSelectedTxIndices(new Set());
    setBatchCategoryId("");
  }, [selectedTxIndices, allCategories, sortedTransactions]);

  // Conflict stats
  const conflictCount = useMemo(() => {
    return sortedTransactions.filter(t => t.conflicts.length > 1 || t.tipoConflict).length;
  }, [sortedTransactions]);

  // Group transactions by category for summary (includes employee expenses as subcategories of "Operacional")
  type CategorySummaryItem = {
    nome: string;
    icone: string | null;
    cor: string | null;
    total: number;
    totalReceitas: number;
    totalDespesas: number;
    count: number;
    subcategories?: CategorySummaryItem[];
  };

  const getMatchedCategoryData = (tx: any) => {
    // Priority 1: Linked transaction category
    const link = linkedMap[tx._idx];
    if (link) {
      const linkedTx = savedTransactions.find((t: any) => t.id === link.txId);
      if (linkedTx) {
        const ltFc = linkedTx.financial_categories;
        const ltFcData = ltFc ? (Array.isArray(ltFc) ? ltFc[0] : ltFc) : null;
        if (ltFcData?.nome) {
          return {
            nome: ltFcData.nome.trim(),
            icone: ltFcData.icone || null,
            cor: ltFcData.cor || null,
            hasCategory: true,
          };
        }
      }
    }

    // Priority 2: Rule-based or manual override category
    const fc = tx.matchedRule?.financial_categories;
    const fcData = fc ? (Array.isArray(fc) ? fc[0] : fc) : null;
    const nome = fcData?.nome?.trim() || null;

    return {
      nome: nome || "Sem categoria",
      icone: fcData?.icone || null,
      cor: fcData?.cor || null,
      hasCategory: Boolean(nome),
    };
  };

  const categorySummary = useMemo((): CategorySummaryItem[] => {
    const map = new Map<string, CategorySummaryItem>();
    for (const tx of sortedTransactions) {
      const category = getMatchedCategoryData(tx);
      const existing = map.get(category.nome) || {
        nome: category.nome,
        icone: category.icone,
        cor: category.cor,
        total: 0,
        totalReceitas: 0,
        totalDespesas: 0,
        count: 0,
      };
      existing.total += tx.valor;
      if (tx.valor >= 0) existing.totalReceitas += tx.valor;
      else existing.totalDespesas += tx.valor;
      existing.count += 1;
      map.set(category.nome, existing);
    }

    // Add employee expenses from savedTransactions as subcategories of "Operacional"
    const empExpenses = (savedTransactions || []).filter((tx: any) => tx._source === "employee_expense");
    if (empExpenses.length > 0) {
      const subMap = new Map<string, CategorySummaryItem>();
      let opTotal = 0, opReceitas = 0, opDespesas = 0, opCount = 0;
      for (const tx of empExpenses) {
        const fc = tx.financial_categories;
        const fcData = fc ? (Array.isArray(fc) ? fc[0] : fc) : null;
        const subName = fcData?.nome || "Sem subcategoria";
        const existing = subMap.get(subName) || {
          nome: subName,
          icone: fcData?.icone || null,
          cor: fcData?.cor || null,
          total: 0, totalReceitas: 0, totalDespesas: 0, count: 0,
        };
        const val = -(Math.abs(tx.valor)); // always expense
        existing.total += val;
        existing.totalDespesas += val;
        existing.count += 1;
        subMap.set(subName, existing);
        opTotal += val;
        opDespesas += val;
        opCount += 1;
      }

      const subcategories = Array.from(subMap.values()).sort((a, b) => a.total - b.total);
      const operacional: CategorySummaryItem = {
        nome: "Operacional (Funcionários)",
        icone: "Users",
        cor: "blue",
        total: opTotal,
        totalReceitas: opReceitas,
        totalDespesas: opDespesas,
        count: opCount,
        subcategories,
      };
      map.set("__operacional_func", operacional);
    }

    // Sort: "Sem categoria" last, then by total ascending
    return Array.from(map.values()).sort((a, b) => {
      if (a.nome === "Sem categoria") return 1;
      if (b.nome === "Sem categoria") return -1;
      return a.total - b.total;
    });
  }, [sortedTransactions, savedTransactions]);

  // Group transactions by recipient
  const recipientSummary = useMemo(() => {
    if (!paymentRecipients.length || !sortedTransactions.length) return [];
    
    return paymentRecipients.map((recipient: any) => {
      const terms = (recipient.termos_busca || []).map((t: string) => normalize(t));
      const matched = sortedTransactions.filter(tx => {
        const desc = normalize(tx.descricao);
        return terms.some((term: string) => desc.includes(term));
      });
      const total = matched.reduce((s, tx) => s + tx.valor, 0);
      const subcats = recipient.recipient_subcategories || [];
      return {
        id: recipient.id,
        nome: recipient.nome,
        documento: recipient.documento,
        tipo: recipient.tipo,
        transactions: matched,
        total,
        count: matched.length,
        subcategories: subcats,
      };
    }).filter((r: any) => r.count > 0)
      .sort((a: any, b: any) => a.total - b.total);
  }, [paymentRecipients, sortedTransactions, normalize]);

  useEffect(() => {
    if (pages.length === 0) {
      if (!persistedData.current?.parsedResult) {
        setParsedResult(null);
      }
      return;
    }
    const fullText = pages.map(p => p.text).join(" ");

    if (selectedBank === "bradesco") {
      // Try PF (Pessoa Física / mobile app) format first
      if (isBradescoPF(fullText)) {
        const pfResult = parseBradescoPFStatement(fullText);
        if (pfResult && pfResult.transactions.length > 0) {
          setParsedResult(bradescoPFToUnified(pfResult));
          setActiveView("transactions");
          setTxLinkFilter("nao_vinculados");
          toast.success(`${pfResult.transactions.length} lançamentos extraídos do Bradesco PF!`);
        } else {
          setParsedResult(null);
        }
      } else {
        // PJ format
        const result = parseBradescoStatement(fullText);
        if (result) {
          setParsedResult(bradescoToUnified(result));
          if (result.transactions.length > 0) {
            setActiveView("transactions");
            setTxLinkFilter("nao_vinculados");
            toast.success(`${result.transactions.length} lançamentos extraídos do Bradesco!`);
          }
        } else {
          setParsedResult(null);
        }
      }
    } else if (selectedBank === "mercado-pago") {
      const result = parseMercadoPagoStatement(fullText);
      if (result) {
        setParsedResult(mercadoPagoToUnified(result));
        if (result.transactions.length > 0) {
          setActiveView("transactions");
          setTxLinkFilter("nao_vinculados");
          toast.success(`${result.transactions.length} lançamentos extraídos do Mercado Pago!`);
        }
      } else {
        setParsedResult(null);
      }
    } else if (selectedBank === "pagbank") {
      const result = parsePagBankStatement(fullText);
      if (result) {
        setParsedResult(pagBankToUnified(result));
        if (result.transactions.length > 0) {
          setActiveView("transactions");
          setTxLinkFilter("nao_vinculados");
          toast.success(`${result.transactions.length} lançamentos extraídos do PagBank!`);
        }
      } else {
        setParsedResult(null);
      }
    } else if (selectedBank === "banco-do-brasil") {
      const result = parseBancoDoBrasilStatement(fullText);
      if (result) {
        setParsedResult(bbToUnified(result));
        if (result.transactions.length > 0) {
          setActiveView("transactions");
          setTxLinkFilter("nao_vinculados");
          toast.success(`${result.transactions.length} lançamentos extraídos do Banco do Brasil!`);
        }
      } else {
        setParsedResult(null);
      }
    } else if (selectedBank === "c6") {
      const result = parseC6Statement(fullText);
      if (result) {
        setParsedResult(c6ToUnified(result));
        if (result.transactions.length > 0) {
          setActiveView("transactions");
          setTxLinkFilter("nao_vinculados");
          toast.success(`${result.transactions.length} lançamentos extraídos do C6 Bank!`);
        }
      } else {
        setParsedResult(null);
      }
    } else {
      setParsedResult(null);
    }
  }, [pages, selectedBank]);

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

  const processPdf = async (file: File, password?: string): Promise<PageData[]> => {
    const pdfjsLib = await loadPdfJs();
    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({
      data: arrayBuffer,
      ...(password ? { password } : {}),
    }).promise;

    const results: PageData[] = [];
    const totalPages = pdf.numPages;

    for (let i = 1; i <= totalPages; i++) {
      setProcessingStatus(`Processando página ${i} de ${totalPages}...`);
      setProcessingProgress(Math.round((i / totalPages) * 100));

      const page = await pdf.getPage(i);

      const scale = 2;
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d");
      if (!context) continue;

      canvas.width = viewport.width;
      canvas.height = viewport.height;

      await page.render({ canvasContext: context, viewport }).promise;
      const imageUrl = canvas.toDataURL("image/jpeg", 0.9);

      const content = await page.getTextContent();
      const text = content.items
        .map((item: any) => item.str)
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();

      results.push({ imageUrl, text });
    }

    return results;
  };

  const runPdfImport = async (file: File, password?: string) => {
    setFileName(file.name);
    setIsProcessing(true);
    setPages([]);
    setParsedResult(null);
    setProcessingProgress(0);
    setActiveView("images");

    try {
      const pageData = await processPdf(file, password);

      if (pageData.length === 0) {
        toast.error("Não foi possível processar o PDF");
        return;
      }

      setPages(pageData);
      setPendingPdfFile(null);
      setPdfPassword("");
      setPasswordDialogOpen(false);
      setPasswordError("");
      toast.success(`${pageData.length} página(s) processada(s)!`);
    } catch (error: any) {
      const isPasswordIssue =
        error?.name === "PasswordException" ||
        /password/i.test(error?.message || "");

      if (isPasswordIssue) {
        setPendingPdfFile(file);
        setPasswordDialogOpen(true);
        setPasswordError(
          password ? "Senha incorreta. Tente novamente." : ""
        );
        if (!password) {
          toast.info("Este PDF é protegido por senha. Informe a senha para continuar.");
        }
        return;
      }

      console.error("Erro ao processar PDF:", error);
      toast.error(error.message || "Erro ao processar o PDF");
    } finally {
      setIsProcessing(false);
      setProcessingStatus("");
      setProcessingProgress(0);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const isPdf =
      file.type === "application/pdf" ||
      file.name.toLowerCase().endsWith(".pdf");

    if (!isPdf) {
      toast.error("Por favor, selecione um arquivo PDF");
      return;
    }

    setPdfPassword("");
    setPasswordError("");
    await runPdfImport(file);

    e.target.value = "";
  };

  const fullText = pages
    .map((p, i) => `--- Página ${i + 1} ---\n${p.text}`)
    .join("\n\n");

  const handleCopyText = useCallback(() => {
    navigator.clipboard.writeText(fullText);
    setCopied(true);
    toast.success("Texto copiado!");
    setTimeout(() => setCopied(false), 2000);
  }, [fullText]);

  return (
    <div className="scrollbar-visible flex h-full min-h-0 w-full flex-col gap-3 overflow-y-scroll overflow-x-hidden p-4 pr-3">
      {/* Header row: Back + Company + Competência + Tabs */}
      <div className="space-y-2">
        <div className="flex items-center gap-4 flex-wrap">
          <button onClick={() => { clearPersistedWorkData(); onBack(); }} className="text-xs text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1 shrink-0">
            <ArrowLeft className="h-3 w-3" />
            Voltar
          </button>
          <div className="shrink-0">
            <h2 className="text-base font-semibold leading-tight">{companyName}</h2>
            <p className="text-xs text-muted-foreground">Análise de Extrato</p>
          </div>

          {hasWorkspaceContent && (
            <>
              <div className="shrink-0">
                <Select value={selectedCompetenceId} onValueChange={(val) => onCompetenceChange?.(val)}>
                  <SelectTrigger className="h-8 w-[180px] text-sm">
                    <SelectValue placeholder="Competência" />
                  </SelectTrigger>
                  <SelectContent>
                    {competences.map((c) => {
                      const [y, m] = c.ano_mes.split("-");
                      const mo = parseInt(m);
                      const months = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
                      return (
                        <SelectItem key={c.id} value={c.id}>
                          {months[(mo || 1) - 1]}/{y}
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
              </div>

              {/* Tabs */}
              <div className="flex items-center gap-0.5 overflow-x-auto ml-auto">
                {[
                  ...(hasPages ? [
                    { key: "images", icon: ImageIcon, label: "Imagens" },
                    { key: "text", icon: FileText, label: "Texto" },
                  ] : []),
                  ...(parsedResult ? [
                    { key: "categories", icon: Tag, label: "Categorias" },
                    { key: "uncategorized", icon: Tag, label: "Sem Categoria", badge: uncategorizedTransactions.length || undefined },
                    { key: "conflicts", icon: AlertTriangle, label: "Conflitos", badge: conflictCount || undefined },
                    { key: "transactions", icon: ListChecks, label: "Lançamentos" },
                    { key: "conciliacao", icon: Link2, label: "Conciliação (De/Para)" },
                    { key: "saved", icon: Landmark, label: "Movimentações", badge: savedTransactions.length || undefined },
                  ] : []),
                ].map(({ key, icon: Icon, label, badge }) => {
                  const isActive = activeView === key;
                  return (
                    <button
                      key={key}
                      onClick={() => setActiveView(key as any)}
                      className={`relative flex items-center gap-1.5 px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                        isActive
                          ? "text-foreground"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      {label}
                      {badge != null && badge > 0 && (
                        <span className="ml-0.5 inline-flex items-center justify-center h-4 min-w-[16px] px-1 rounded-full bg-destructive text-destructive-foreground text-[10px] font-bold">
                          {badge}
                        </span>
                      )}
                      {isActive && (
                        <span className="absolute bottom-0 left-1/2 -translate-x-1/2 h-0.5 w-3/4 rounded-full bg-primary" />
                      )}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Action buttons row */}
        {hasWorkspaceContent && (
          <div className="flex items-center gap-2 flex-wrap border-b border-border pb-2">
            {parsedResult && (
              <Button variant="ghost" size="sm" className="text-xs h-7" onClick={() => setRegrasOpen(true)}>
                <Settings2 className="h-3 w-3 mr-1" />
                Regras
              </Button>
            )}
            {hasPages && (
              <Button variant="ghost" size="sm" className="text-xs h-7" onClick={handleCopyText}>
                {copied ? <Check className="h-3 w-3 mr-1" /> : <Copy className="h-3 w-3 mr-1" />}
                {copied ? "Copiado" : "Copiar texto"}
              </Button>
            )}
            <label>
              <input type="file" accept=".pdf" onChange={handleFileUpload} className="hidden" />
              <Button variant="ghost" size="sm" className="text-xs h-7" asChild>
                <span className="cursor-pointer">
                  <Upload className="h-3 w-3 mr-1" />
                  Novo PDF
                </span>
              </Button>
            </label>
            <Button
              variant="ghost"
              size="sm"
              className="text-xs h-7"
              onClick={resetWorkspace}
            >
              Trocar Banco
            </Button>
            {dbImportLoadedAt && (
              <Badge variant="outline" className="ml-auto gap-1 text-[10px] font-normal">
                <Save className="h-3 w-3" />
                Extrato salvo carregado do banco ({formatDateTimeBR(dbImportLoadedAt)})
              </Badge>
            )}
          </div>
        )}

        {/* KPIs do extrato + índice de conciliação */}
        {parsedResult && (() => {
          const header = parsedResult.header;
          const entradas = header.entradas ?? parsedResult.transactions.filter(t => t.valor >= 0).reduce((s, t) => s + t.valor, 0);
          const saidas = header.saidas ?? parsedResult.transactions.filter(t => t.valor < 0).reduce((s, t) => s + Math.abs(t.valor), 0);
          const saldoInicial = Number(header.saldoAnterior || 0);
          const saldoFinal = saldoInicial + Number(entradas || 0) - Number(saidas || 0);
          const totalItens = sortedTransactions.length;
          const conciliadosCount = Object.keys(linkedMap).length;
          const pctConc = totalItens > 0 ? Math.round((conciliadosCount / totalItens) * 100) : 0;
          return (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              <div className="rounded-lg border border-border bg-card p-2.5">
                <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Saldo Inicial</p>
                <p className="mt-0.5 font-mono text-sm font-semibold text-foreground">R$ {formatBRL(saldoInicial)}</p>
              </div>
              <div className="rounded-lg border border-border bg-card p-2.5">
                <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Entradas</p>
                <p className="mt-0.5 font-mono text-sm font-semibold text-green-600">+R$ {formatBRL(Number(entradas || 0))}</p>
              </div>
              <div className="rounded-lg border border-border bg-card p-2.5">
                <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Saídas</p>
                <p className="mt-0.5 font-mono text-sm font-semibold text-destructive">-R$ {formatBRL(Number(saidas || 0))}</p>
              </div>
              <div className="rounded-lg border border-border bg-card p-2.5">
                <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Saldo Final</p>
                <p className="mt-0.5 font-mono text-sm font-semibold text-foreground">R$ {formatBRL(saldoFinal)}</p>
              </div>
              <div className="rounded-lg border border-border bg-card p-2.5">
                <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Conciliação</p>
                <p className="mt-0.5 font-mono text-sm font-semibold text-foreground">{pctConc}%</p>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${pctConc}%` }} />
                </div>
                <p className="mt-0.5 text-[10px] text-muted-foreground">{conciliadosCount} de {totalItens} itens</p>
              </div>
              <div className="rounded-lg border border-border bg-card p-2.5">
                <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Arquivo</p>
                <p className="mt-0.5 truncate text-xs font-medium text-foreground" title={fileName || "—"}>{fileName || "—"}</p>
                <p className="text-[10px] text-muted-foreground">{selectedBank || "—"}</p>
              </div>
            </div>
          );
        })()}
      </div>

      {/* Upload area */}
      {!hasWorkspaceContent && !isProcessing && (
        <Card className="border-dashed border-2">
          <CardContent className="flex flex-col items-center justify-center py-16 gap-6">
            <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center">
              {selectedBank ? (
                <FileUp className="h-8 w-8 text-primary" />
              ) : (
                <Landmark className="h-8 w-8 text-primary" />
              )}
            </div>

            {!selectedBank ? (
              <div className="text-center space-y-4">
                <h3 className="text-lg font-semibold">Selecione o Banco</h3>
                <p className="text-sm text-muted-foreground max-w-md">
                  Cada banco tem um formato diferente de extrato. Selecione o banco para prosseguir.
                </p>
                <Select value={selectedBank} onValueChange={setSelectedBank}>
                  <SelectTrigger className="w-64 mx-auto">
                    <SelectValue placeholder="Escolha o banco..." />
                  </SelectTrigger>
                  <SelectContent>
                    {BRAZILIAN_BANKS.map((bank) => (
                      <SelectItem key={bank.value} value={bank.value}>
                        {bank.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <div className="text-center space-y-4">
                <div className="flex items-center justify-center gap-2">
                  <Badge variant="secondary">{bankLabel}</Badge>
                  <Button variant="ghost" size="sm" className="text-xs h-6" onClick={() => setSelectedBank("")}>
                    Trocar
                  </Button>
                </div>
                <h3 className="text-lg font-semibold">Importar Extrato Bancário (PDF)</h3>
                <p className="text-sm text-muted-foreground max-w-md">
                  O PDF será convertido em imagens e o texto será extraído automaticamente para análise.
                </p>
                <label>
                  <input type="file" accept=".pdf" onChange={handleFileUpload} className="hidden" />
                  <Button asChild>
                    <span className="cursor-pointer">
                      <Upload className="h-4 w-4 mr-2" />
                      Selecionar PDF
                    </span>
                  </Button>
                </label>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Loading */}
      {isProcessing && (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-16 gap-4">
            <Loader2 className="h-10 w-10 animate-spin text-primary" />
            <div className="text-center">
              <h3 className="text-lg font-semibold">Processando PDF...</h3>
              <p className="text-sm text-muted-foreground mt-1">
                {processingStatus || `Convertendo ${fileName}`}
              </p>
            </div>
            {processingProgress > 0 && (
              <Progress value={processingProgress} className="w-64 h-2" />
            )}
          </CardContent>
        </Card>
      )}

      {/* Content views */}
      {hasWorkspaceContent && (
        <>
          {/* Header info removed for cleaner UI */}

          {/* Images view */}
          {activeView === "images" && (
            <div>
              {hasPages ? (
                <>
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs text-muted-foreground">{fileName} — {pages.length} pág.</span>
                  </div>
                  <div className="space-y-4">
                    {pages.map((page, index) => (
                      <div key={index}>
                        <span className="text-xs text-muted-foreground mb-2 block">Página {index + 1}</span>
                        <img
                          src={page.imageUrl}
                          alt={`Página ${index + 1} do extrato`}
                          className="w-full"
                        />
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <Card>
                  <CardContent className="py-10 text-center text-sm text-muted-foreground">
                    As imagens do PDF original não ficam disponíveis após reabrir a sessão, mas seus lançamentos e categorias foram restaurados.
                  </CardContent>
                </Card>
              )}
            </div>
          )}

          {/* Text view */}
          {activeView === "text" && (
            <div>
              {hasPages ? (
                <div className="space-y-4">
                  {pages.map((page, index) => (
                    <div key={index}>
                      <span className="text-xs text-muted-foreground font-mono mb-2 block">Página {index + 1}</span>
                      <pre className="text-sm whitespace-pre-wrap font-mono bg-muted/50 p-3 leading-relaxed break-words">
                        {page.text || "(Página sem texto — pode conter apenas imagens)"}
                      </pre>
                    </div>
                  ))}
                </div>
              ) : (
                <Card>
                  <CardContent className="py-10 text-center text-sm text-muted-foreground">
                    O texto extraído do PDF original não está disponível nesta retomada, mas a análise anterior foi restaurada normalmente.
                  </CardContent>
                </Card>
              )}
            </div>
          )}

          {activeView === "transactions" && parsedResult && (() => {
            const searchLower = txSearch.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
            const filteredTx = sortedTransactions.filter((tx) => {
              // Type filter
              if (txFilterType === "entrada" && tx.valor < 0) return false;
              if (txFilterType === "saida" && tx.valor >= 0) return false;
              // Link filter
              if (txLinkFilter === "vinculados" && !linkedMap[tx._idx]) return false;
              if (txLinkFilter === "nao_vinculados" && (linkedMap[tx._idx] || noLinkSet.has(tx._idx))) return false;
              if (txLinkFilter === "sem_vinculo" && !noLinkSet.has(tx._idx)) return false;
              // Text search
              if (!searchLower) return true;
              const desc = (tx.descricao || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
              const code = (tx.codigo || "").toLowerCase();
              const date = (tx.data || "").toLowerCase();
              const valor = formatBRL(Math.abs(tx.valor));
              const fc = tx.matchedRule?.financial_categories;
              const catName = (fc ? (Array.isArray(fc) ? fc[0]?.nome : fc.nome) : "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
              return desc.includes(searchLower) || code.includes(searchLower) || date.includes(searchLower) || valor.includes(searchLower) || catName.includes(searchLower);
            });
            return (
            <div className="min-w-0 overflow-x-auto scrollbar-visible">
              <div className="flex justify-end mb-3">
                <Button variant="outline" size="sm" onClick={handleAutoLink} disabled={sortedTransactions.length === 0 || savedTransactions.length === 0}>
                  <Link2 className="h-4 w-4 mr-2" />
                  Vincular automaticamente
                </Button>
              </div>
              {/* Batch action bar */}
              {selectedTxIndices.size > 0 && (
                <div className="flex items-center gap-3 mb-3 p-2.5 rounded-lg bg-primary/10 border border-primary/20">
                  <CheckSquare className="h-4 w-4 text-primary shrink-0" />
                  <span className="text-xs font-medium text-foreground">
                    {selectedTxIndices.size} selecionado{selectedTxIndices.size !== 1 ? "s" : ""}
                  </span>
                  <Select value={batchCategoryId} onValueChange={(val) => setBatchCategoryId(val)}>
                    <SelectTrigger className="h-7 text-xs w-[200px]">
                      <SelectValue placeholder="Aplicar categoria..." />
                    </SelectTrigger>
                    <SelectContent>
                      {allCategories.map(cat => (
                        <SelectItem key={cat.id} value={cat.id}>
                          <span className={cat.tipo === "receita" ? "text-green-600" : "text-destructive"}>
                            {cat.nome}
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {batchCategoryId && (
                    <Button size="sm" className="h-7 text-xs" onClick={() => applyBatchCategory(batchCategoryId)}>
                      <Tag className="h-3 w-3 mr-1" />
                      Aplicar
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs"
                    onClick={() => {
                      setNoLinkSet(prev => {
                        const next = new Set(prev);
                        selectedTxIndices.forEach(idx => next.add(idx));
                        return next;
                      });
                      setSelectedTxIndices(new Set());
                      toast.success(`${selectedTxIndices.size} lançamento(s) marcado(s) como sem vínculo`);
                    }}
                  >
                    <Ban className="h-3 w-3 mr-1" />
                    Sem Vínculo ({selectedTxIndices.size})
                  </Button>
                  {Array.from(selectedTxIndices).some(idx => linkedMap[idx] || noLinkSet.has(idx)) && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs"
                      onClick={() => {
                        const ids = Array.from(selectedTxIndices).filter(idx => linkedMap[idx] || noLinkSet.has(idx));
                        setLinkedMap(prev => {
                          const next = { ...prev };
                          ids.forEach(idx => delete next[idx]);
                          return next;
                        });
                        setNoLinkSet(prev => {
                          const next = new Set(prev);
                          ids.forEach(idx => next.delete(idx));
                          return next;
                        });
                        setSelectedTxIndices(new Set());
                        toast.success(`${ids.length} lançamento(s) desvinculado(s)`);
                      }}
                    >
                      <Unlink className="h-3 w-3 mr-1" />
                      Desvincular ({Array.from(selectedTxIndices).filter(idx => linkedMap[idx] || noLinkSet.has(idx)).length})
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 text-xs"
                    onClick={() => {
                      const selectedDescs = Array.from(selectedTxIndices)
                        .map(idx => sortedTransactions.find(t => t._idx === idx)?.descricao)
                        .filter(Boolean) as string[];
                      if (selectedDescs.length > 0) {
                        setPrefilledTermo("");
                        setPrefilledTermos(selectedDescs);
                        setRegrasOpen(true);
                      }
                    }}
                  >
                    <Settings2 className="h-3 w-3 mr-1" />
                    Criar Regra em Lote ({selectedTxIndices.size})
                  </Button>
                  <div className="flex-1" />
                  <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setSelectedTxIndices(new Set())}>
                    <X className="h-3 w-3 mr-1" />
                    Limpar
                  </Button>
                </div>
              )}
              {/* Filter bar */}
              <div className="flex items-center gap-2 mb-3 flex-wrap">
                <div className="relative flex-1 min-w-[200px] max-w-md">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                  <input
                    type="text"
                    placeholder="Buscar por descrição, data, código, categoria, valor..."
                    value={txSearch}
                    onChange={(e) => setTxSearch(e.target.value)}
                    className="w-full h-8 pl-8 pr-8 text-xs rounded-md border border-border bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                  />
                  {txSearch && (
                    <button onClick={() => setTxSearch("")} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  {([
                    { key: "todos", label: "Todos" },
                    { key: "entrada", label: "Entradas" },
                    { key: "saida", label: "Saídas" },
                  ] as const).map(({ key, label }) => (
                    <button
                      key={key}
                      onClick={() => setTxFilterType(key)}
                      className={`px-2.5 py-1 text-xs rounded-md transition-colors ${
                        txFilterType === key
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2 ml-auto">
                  <span className="text-xs text-muted-foreground">
                    {filteredTx.length}/{sortedTransactions.length} lançamentos
                  </span>
                  <button
                    onClick={() => setTxLinkFilter(prev => prev === "vinculados" ? "todos" : "vinculados")}
                    className={`text-xs flex items-center gap-1 px-2 py-0.5 rounded-md transition-colors ${
                      txLinkFilter === "vinculados"
                        ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                        : "text-green-600 hover:bg-green-50 dark:hover:bg-green-900/20"
                    }`}
                  >
                    <Link2 className="h-3 w-3" />
                    {Object.keys(linkedMap).length} vinculado(s)
                  </button>
                  <button
                    onClick={() => setTxLinkFilter(prev => prev === "nao_vinculados" ? "todos" : "nao_vinculados")}
                    className={`text-xs flex items-center gap-1 px-2 py-0.5 rounded-md transition-colors ${
                      txLinkFilter === "nao_vinculados"
                        ? "bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400"
                        : "text-orange-500 hover:bg-orange-50 dark:hover:bg-orange-900/20"
                    }`}
                  >
                    <Unlink className="h-3 w-3" />
                    {sortedTransactions.length - Object.keys(linkedMap).length - noLinkSet.size} não vinculado(s)
                  </button>
                  <button
                    onClick={() => setTxLinkFilter(prev => prev === "sem_vinculo" ? "todos" : "sem_vinculo")}
                    className={`text-xs flex items-center gap-1 px-2 py-0.5 rounded-md transition-colors ${
                      txLinkFilter === "sem_vinculo"
                        ? "bg-muted text-foreground"
                        : "text-muted-foreground hover:bg-muted/50"
                    }`}
                  >
                    <Ban className="h-3 w-3" />
                    {noLinkSet.size} sem vínculo
                  </button>
                  {conflictCount > 0 && (
                    <span className="text-xs text-amber-500 flex items-center gap-1">
                      <AlertTriangle className="h-3 w-3" />
                      {conflictCount}
                    </span>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-2"
                    disabled={sortedTransactions.length === 0}
                    onClick={() => {
                      const rows = filteredTx.map(tx => {
                        const catData = getMatchedCategoryData(tx);
                        return {
                          "Data": tx.data,
                          "Hora": tx.hora || "",
                          "Descrição": tx.descricao,
                          "Código": tx.codigo || "",
                          "Tipo": tx.valor >= 0 ? "Receita" : "Despesa",
                          "Valor": Math.abs(tx.valor),
                          "Categoria": catData.nome,
                          "Saldo": tx.saldo,
                        };
                      });
                      const ws = XLSX.utils.json_to_sheet(rows);
                      ws["!cols"] = [{ wch: 12 }, { wch: 50 }, { wch: 15 }, { wch: 10 }, { wch: 15 }, { wch: 25 }, { wch: 15 }];
                      const wb = XLSX.utils.book_new();
                      XLSX.utils.book_append_sheet(wb, ws, "Lançamentos");
                      XLSX.writeFile(wb, `lancamentos-extrato-${companyName}-${competencia}.xlsx`);
                      toast.success(`${rows.length} lançamentos exportados!`);
                    }}
                  >
                    <Download className="h-4 w-4" />
                    Exportar
                  </Button>
                  <Button
                    size="sm"
                    className="gap-2"
                    onClick={handleSaveTransactions}
                    disabled={isSaving || sortedTransactions.length === 0}
                  >
                    {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                    {isSaving ? "Salvando..." : "Salvar Lançamentos"}
                  </Button>
                </div>
              </div>
              {isSaving && (
                <div className="mb-3 space-y-2 rounded-md border bg-muted/40 p-3" role="status" aria-live="polite">
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <span className="font-medium">{saveProgress.label}</span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">{saveProgress.value}%</span>
                  </div>
                  <Progress value={saveProgress.value} className="h-2" />
                </div>
              )}
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[40px]">
                      <Checkbox
                        checked={filteredTx.length > 0 && filteredTx.every(tx => selectedTxIndices.has(tx._idx))}
                        onCheckedChange={(checked) => {
                          toggleSelectAll(filteredTx.map(tx => tx._idx), !!checked);
                        }}
                      />
                    </TableHead>
                    <TableHead className="w-[100px]">Data</TableHead>
                    <TableHead>Descrição</TableHead>
                    <TableHead className="w-[100px]">Código</TableHead>
                    <TableHead className="w-[200px]">Categoria</TableHead>
                    <TableHead className="w-[130px] text-right">Valor</TableHead>
                    <TableHead className="w-[140px] text-right">Saldo</TableHead>
                    <TableHead className="w-[80px] text-center">Vincular</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredTx.map((tx, i) => (
                    <TableRow key={i} className={selectedTxIndices.has(tx._idx) ? "bg-primary/5" : ""}>
                      <TableCell>
                        <Checkbox
                          checked={selectedTxIndices.has(tx._idx)}
                          onCheckedChange={() => toggleTxSelection(tx._idx)}
                        />
                      </TableCell>
                      <TableCell className="font-mono text-xs">
                        {formatTransactionDateTime(tx.data, tx.hora)}
                      </TableCell>
                      <TableCell className="text-sm">{tx.descricao}</TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">{tx.codigo}</TableCell>
                      <TableCell>
                        {(() => {
                          // Priority 1: If linked to a movimentação, use its category
                          const link = linkedMap[tx._idx];
                          if (link) {
                            const linkedTx = savedTransactions.find((t: any) => t.id === link.txId);
                            if (linkedTx) {
                              const ltFc = linkedTx.financial_categories;
                              const ltFcData = ltFc ? (Array.isArray(ltFc) ? ltFc[0] : ltFc) : null;
                              if (ltFcData) {
                                const LtIcon = getIconComponent(ltFcData.icone);
                                const ltColor = getColorClass(ltFcData.cor);
                                return (
                                  <div className="flex items-center gap-1">
                                    <div className={`w-5 h-5 rounded-full ${ltColor} flex items-center justify-center shrink-0`}>
                                      <LtIcon className="h-3 w-3 text-white" />
                                    </div>
                                    <span className="text-xs truncate max-w-[130px]">{ltFcData.nome}</span>
                                    <TooltipProvider>
                                      <Tooltip>
                                        <TooltipTrigger>
                                          <Link2 className="h-3 w-3 text-green-600 shrink-0" />
                                        </TooltipTrigger>
                                        <TooltipContent>
                                          <p className="text-xs">Categoria da movimentação vinculada</p>
                                        </TooltipContent>
                                      </Tooltip>
                                    </TooltipProvider>
                                  </div>
                                );
                              }
                            }
                          }

                          // Priority 2: Rule-based category (fallback)
                          if (tx.matchedRule) {
                            const fc = tx.matchedRule.financial_categories;
                            const fcData = fc ? (Array.isArray(fc) ? fc[0] : fc) : null;
                            const nome = fcData?.nome || null;
                            const hasConflict = tx.conflicts.length > 1 || tx.tipoConflict;
                            const conflictMsg = tx.conflicts.length > 1
                              ? `Múltiplas regras: ${tx.conflicts.map((r: any) => {
                                  const rfc = r.financial_categories;
                                  return rfc ? (Array.isArray(rfc) ? rfc[0]?.nome : rfc.nome) : r.termo_busca;
                                }).join(", ")}`
                              : tx.tipoConflict
                              ? `Tipo conflitante: regra é "${tx.matchedRule.tipo}" mas transação é "${tx.valor >= 0 ? "receita" : "despesa"}"`
                              : "";
                            const IconComp = getIconComponent(fcData?.icone);
                            const colorCls = getColorClass(fcData?.cor);
                            return (
                              <div className="flex items-center gap-1">
                                <div className={`w-5 h-5 rounded-full ${colorCls} flex items-center justify-center shrink-0`}>
                                  <IconComp className="h-3 w-3 text-white" />
                                </div>
                                <span className="text-xs truncate max-w-[130px]">
                                  {nome || tx.matchedRule.termo_busca || "—"}
                                </span>
                                {hasConflict && (
                                  <TooltipProvider>
                                    <Tooltip>
                                      <TooltipTrigger>
                                        <AlertTriangle className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                                      </TooltipTrigger>
                                      <TooltipContent className="max-w-[300px]">
                                        <p className="text-xs">{conflictMsg}</p>
                                      </TooltipContent>
                                    </Tooltip>
                                  </TooltipProvider>
                                )}
                                <TooltipProvider>
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <Button
                                        variant="ghost"
                                        size="sm"
                                        className="h-5 w-5 p-0 text-muted-foreground hover:text-destructive shrink-0"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setManualOverrides(prev => ({
                                            ...prev,
                                            [`${tx._idx}`]: { __removed: true } as any,
                                          }));
                                          toast.success("Categoria removida");
                                        }}
                                      >
                                        <X className="h-3 w-3" />
                                      </Button>
                                    </TooltipTrigger>
                                    <TooltipContent>Descategorizar</TooltipContent>
                                  </Tooltip>
                                </TooltipProvider>
                              </div>
                            );
                          }

                          // Priority 3: Manual category selection
                          const relevantCats = allCategories;
                          return (
                            <div className="flex items-center gap-1">
                              <Select
                                onValueChange={(catId) => {
                                  const cat = allCategories.find(c => c.id === catId);
                                  if (cat) {
                                    setManualOverrides(prev => ({
                                      ...prev,
                                      [`${tx._idx}`]: {
                                        categoria_id: cat.id,
                                        categoria_nome: cat.nome,
                                        icone: cat.icone,
                                        cor: cat.cor,
                                        tipo: cat.tipo,
                                      },
                                    }));
                                    toast.success(`Categorizado como "${cat.nome}"`);
                                  }
                                }}
                              >
                                <SelectTrigger className="h-6 w-[180px] text-xs">
                                  <SelectValue placeholder="Categoria..." />
                                </SelectTrigger>
                                <SelectContent className="min-w-[280px] max-h-[300px]">
                                  {["receita", "entrada", "despesa", "saida"].map(tipo => {
                                    const cats = relevantCats.filter(c => c.tipo === tipo);
                                    if (cats.length === 0) return null;
                                    const label = tipo === "receita" ? "Receitas" : tipo === "entrada" ? "Entradas" : tipo === "despesa" ? "Despesas" : "Saídas";
                                    return (
                                      <React.Fragment key={tipo}>
                                        <SelectItem value={`_header_${tipo}`} disabled className="text-xs font-semibold opacity-60 py-1">
                                          — {label} —
                                        </SelectItem>
                                        {cats.map(cat => (
                                          <SelectItem key={cat.id} value={cat.id} wrapText className="items-start py-1.5">
                                            {cat.nome}
                                          </SelectItem>
                                        ))}
                                      </React.Fragment>
                                    );
                                  })}
                                </SelectContent>
                              </Select>
                              <TooltipProvider>
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      className="h-6 w-6 p-0"
                                      onClick={() => {
                                        setPrefilledTermo(tx.descricao);
                                        setRegrasOpen(true);
                                      }}
                                    >
                                      <Settings2 className="h-3 w-3" />
                                    </Button>
                                  </TooltipTrigger>
                                  <TooltipContent>Criar regra</TooltipContent>
                                </Tooltip>
                              </TooltipProvider>
                            </div>
                          );
                        })()}
                      </TableCell>
                      <TableCell
                        className={`text-right font-mono text-sm whitespace-nowrap ${
                          tx.valor < 0 ? "text-destructive" : "text-green-600"
                        }`}
                      >
                        {tx.valor < 0 ? "-" : "+"}R$&nbsp;{formatBRL(Math.abs(tx.valor))}
                      </TableCell>
                      <TableCell className="text-right font-mono text-sm whitespace-nowrap">
                        R$&nbsp;{formatBRL(tx.saldo)}
                      </TableCell>
                      <TableCell className="text-center">
                        {linkedMap[tx._idx] ? (
                          <TooltipProvider>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-6 w-6 p-0 text-green-600"
                                  onClick={() => {
                                    setLinkingTransaction(tx);
                                    setLinkDialogOpen(true);
                                  }}
                                >
                                  <Link2 className="h-3.5 w-3.5" />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent>
                                <p className="text-xs">Vinculado: {linkedMap[tx._idx].txDescricao}</p>
                                <p className="text-xs font-mono">R$ {formatBRL(linkedMap[tx._idx].txValor)}</p>
                              </TooltipContent>
                            </Tooltip>
                          </TooltipProvider>
                        ) : noLinkSet.has(tx._idx) ? (
                          <TooltipProvider>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-6 w-6 p-0 text-muted-foreground"
                                  onClick={() => {
                                    setLinkingTransaction(tx);
                                    setLinkDialogOpen(true);
                                  }}
                                >
                                  <Ban className="h-3.5 w-3.5" />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent>Sem vínculo (clique para alterar)</TooltipContent>
                            </Tooltip>
                          </TooltipProvider>
                        ) : (
                          <TooltipProvider>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-6 w-6 p-0 text-muted-foreground hover:text-foreground"
                                  onClick={() => {
                                    setLinkingTransaction(tx);
                                    setLinkDialogOpen(true);
                                  }}
                                >
                                  <Link2 className="h-3.5 w-3.5" />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent>Vincular com lançamento financeiro</TooltipContent>
                            </Tooltip>
                          </TooltipProvider>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            );
          })()}

          {/* Categories summary view */}
          {activeView === "categories" && parsedResult && (
            <div className="space-y-4">
              {/* Totals */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="py-4">
                  <p className="text-sm text-muted-foreground">Total Receitas</p>
                  <p className="text-xl font-bold text-green-600">
                    +R$ {formatBRL(categorySummary.reduce((s, c) => s + c.totalReceitas, 0))}
                  </p>
                </div>
                <div className="py-4">
                  <p className="text-sm text-muted-foreground">Total Despesas</p>
                  <p className="text-xl font-bold text-destructive">
                    -R$ {formatBRL(Math.abs(categorySummary.reduce((s, c) => s + c.totalDespesas, 0)))}
                  </p>
                </div>
                <div className="py-4">
                  <p className="text-sm text-muted-foreground">Categorias</p>
                  <p className="text-xl font-bold">{categorySummary.length}</p>
                </div>
                <div className="py-4">
                  <p className="text-sm text-muted-foreground">Categorizados</p>
                  <p className="text-xl font-bold">
                    {sortedTransactions.filter(t => t.matchedRule).length} / {sortedTransactions.length}
                  </p>
                </div>
              </div>

              {/* Export Demonstrativo Button */}
              <Button
                variant="outline"
                className="w-full"
                disabled={sortedTransactions.length === 0}
                onClick={() => {
                  const totalReceitas = categorySummary.reduce((s, c) => s + c.totalReceitas, 0);
                  const totalDespesas = categorySummary.reduce((s, c) => s + c.totalDespesas, 0);
                  const wb = XLSX.utils.book_new();

                  // Sheet 1: Movimentação Completa
                  const movRows = sortedTransactions.map(tx => {
                    const catData = getMatchedCategoryData(tx);
                    return {
                      "Data": tx.data,
                      "Hora": tx.hora || "",
                      "Descrição": tx.descricao,
                      "Código": tx.codigo || "",
                      "Tipo": tx.valor >= 0 ? "Receita" : "Despesa",
                      "Valor": Math.abs(tx.valor),
                      "Categoria": catData.nome,
                      "Saldo": tx.saldo,
                    };
                  });
                  const wsMov = XLSX.utils.json_to_sheet(movRows);
                  wsMov["!cols"] = [
                    { wch: 12 }, { wch: 50 }, { wch: 15 }, { wch: 10 }, { wch: 15 }, { wch: 25 }, { wch: 15 },
                  ];
                  XLSX.utils.book_append_sheet(wb, wsMov, "Movimentação");

                  // Sheet 2: Resumo por Categoria
                  const catRows = categorySummary.map(cat => ({
                    "Categoria": cat.nome,
                    "Quantidade": cat.count,
                    "Total Receitas": cat.totalReceitas > 0 ? cat.totalReceitas : 0,
                    "Total Despesas": cat.totalDespesas < 0 ? Math.abs(cat.totalDespesas) : 0,
                    "Saldo": cat.total,
                  }));
                  catRows.push({
                    "Categoria": "TOTAL GERAL",
                    "Quantidade": sortedTransactions.length,
                    "Total Receitas": totalReceitas,
                    "Total Despesas": Math.abs(totalDespesas),
                    "Saldo": totalReceitas + totalDespesas,
                  });
                  const wsCat = XLSX.utils.json_to_sheet(catRows);
                  wsCat["!cols"] = [
                    { wch: 30 }, { wch: 12 }, { wch: 18 }, { wch: 18 }, { wch: 18 },
                  ];
                  XLSX.utils.book_append_sheet(wb, wsCat, "Resumo por Categoria");

                  // Sheet 3: Resumo Geral (cabeçalho do extrato)
                  const header = parsedResult?.header;
                  const resumoRows = [
                    { "Campo": "Empresa", "Valor": header?.nomeEmpresa || companyName },
                    { "Campo": "CPF/CNPJ", "Valor": header?.cpfCnpj || "" },
                    { "Campo": "Agência", "Valor": header?.agencia || "" },
                    { "Campo": "Conta", "Valor": header?.conta || "" },
                    { "Campo": "Competência", "Valor": competencia },
                    { "Campo": "Período", "Valor": `${header?.dataInicial || ""} a ${header?.dataFinal || ""}` },
                    { "Campo": "Total de Lançamentos", "Valor": String(sortedTransactions.length) },
                    { "Campo": "Categorizados", "Valor": `${sortedTransactions.filter(t => t.matchedRule).length} de ${sortedTransactions.length}` },
                    { "Campo": "Total Receitas", "Valor": `R$ ${formatBRL(totalReceitas)}` },
                    { "Campo": "Total Despesas", "Valor": `R$ ${formatBRL(Math.abs(totalDespesas))}` },
                    { "Campo": "Resultado", "Valor": `R$ ${formatBRL(totalReceitas + totalDespesas)}` },
                  ];
                  const wsResumo = XLSX.utils.json_to_sheet(resumoRows);
                  wsResumo["!cols"] = [{ wch: 25 }, { wch: 40 }];
                  XLSX.utils.book_append_sheet(wb, wsResumo, "Resumo Geral");

                  XLSX.writeFile(wb, `demonstrativo-financeiro-${companyName}-${competencia}.xlsx`);
                  toast.success("Demonstrativo financeiro exportado com sucesso!");
                }}
              >
                <FileText className="h-4 w-4 mr-2" />
                Exportar Demonstrativo Financeiro (Excel)
              </Button>

              <div>
                <div className="flex items-center gap-2 py-3">
                  <Tag className="h-4 w-4" />
                  <span className="text-sm font-medium">Resumo por Categoria</span>
                </div>
                <Separator />
                {(() => {
                  const totalPages = Math.ceil(categorySummary.length / CATEGORIES_PER_PAGE);
                  const paginatedCategories = categorySummary.slice(
                    (categoryPage - 1) * CATEGORIES_PER_PAGE,
                    categoryPage * CATEGORIES_PER_PAGE
                  );
                  return (
                    <>
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Categoria</TableHead>
                            <TableHead className="w-[80px] text-center">Qtd</TableHead>
                            <TableHead className="w-[150px] text-right">Receitas</TableHead>
                            <TableHead className="w-[150px] text-right">Despesas</TableHead>
                            <TableHead className="w-[150px] text-right">Saldo</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {paginatedCategories.length === 0 ? (
                            <TableRow>
                              <TableCell colSpan={5} className="text-center text-muted-foreground py-8">
                                {sortedTransactions.length === 0
                                  ? "Nenhuma transação carregada. Importe um extrato primeiro."
                                  : "Nenhum lançamento encontrado nesta página."}
                              </TableCell>
                            </TableRow>
                          ) : (
                            paginatedCategories.map((cat, i) => {
                              const isExpanded = expandedCategory === cat.nome;
                              const categoryTransactions = isExpanded
                                ? sortedTransactions.filter(tx => getMatchedCategoryData(tx).nome === cat.nome)
                                : [];
                              return (
                                <React.Fragment key={i}>
                                  <TableRow
                                    className="cursor-pointer hover:bg-muted/50 transition-colors"
                                    onClick={() => setExpandedCategory(isExpanded ? null : cat.nome)}
                                  >
                                    <TableCell className="font-medium">
                                      <div className="flex items-center gap-2">
                                        <span className={`text-xs transition-transform ${isExpanded ? "rotate-90" : ""}`}>▶</span>
                                        {(() => {
                                          const IconComp = getIconComponent(cat.icone);
                                          const colorCls = getColorClass(cat.cor);
                                          return (
                                            <div className={`w-6 h-6 rounded-full ${colorCls} flex items-center justify-center shrink-0`}>
                                              <IconComp className="h-3 w-3 text-white" />
                                            </div>
                                          );
                                        })()}
                                        <span className="text-xs truncate max-w-[250px]">{cat.nome}</span>
                                      </div>
                                    </TableCell>
                                    <TableCell className="text-center font-medium">{cat.count}</TableCell>
                                    <TableCell className="text-right font-mono text-sm text-green-600">
                                      {cat.totalReceitas > 0 ? `+R$ ${formatBRL(cat.totalReceitas)}` : "—"}
                                    </TableCell>
                                    <TableCell className="text-right font-mono text-sm text-destructive">
                                      {cat.totalDespesas < 0 ? `-R$ ${formatBRL(Math.abs(cat.totalDespesas))}` : "—"}
                                    </TableCell>
                                    <TableCell
                                      className={`text-right font-mono text-sm font-medium ${
                                        cat.total < 0 ? "text-destructive" : "text-green-600"
                                      }`}
                                    >
                                      {cat.total < 0 ? "-" : "+"}R$ {formatBRL(Math.abs(cat.total))}
                                    </TableCell>
                                  </TableRow>
                                  {isExpanded && cat.subcategories && cat.subcategories.length > 0 && (
                                    cat.subcategories.map((sub, j) => {
                                      const SubIcon = getIconComponent(sub.icone);
                                      const subColor = getColorClass(sub.cor);
                                      return (
                                        <TableRow key={`${i}-sub-${j}`} className="bg-muted/30">
                                          <TableCell className="pl-10">
                                            <div className="flex items-center gap-2">
                                              <div className={`w-5 h-5 rounded-full ${subColor} flex items-center justify-center shrink-0`}>
                                                <SubIcon className="h-3 w-3 text-white" />
                                              </div>
                                              <span className="text-xs">{sub.nome}</span>
                                            </div>
                                          </TableCell>
                                          <TableCell className="text-center text-xs">{sub.count}</TableCell>
                                          <TableCell className="text-right font-mono text-xs text-green-600">
                                            {sub.totalReceitas > 0 ? `+R$ ${formatBRL(sub.totalReceitas)}` : "—"}
                                          </TableCell>
                                          <TableCell className="text-right font-mono text-xs text-destructive">
                                            {sub.totalDespesas < 0 ? `-R$ ${formatBRL(Math.abs(sub.totalDespesas))}` : "—"}
                                          </TableCell>
                                          <TableCell className={`text-right font-mono text-xs font-medium ${sub.total < 0 ? "text-destructive" : "text-green-600"}`}>
                                            {sub.total < 0 ? "-" : "+"}R$ {formatBRL(Math.abs(sub.total))}
                                          </TableCell>
                                        </TableRow>
                                      );
                                    })
                                  )}
                                  {isExpanded && !cat.subcategories && categoryTransactions.map((tx, j) => (
                                    <TableRow key={`${i}-${j}`} className="bg-muted/30">
                                      <TableCell className="pl-10 text-sm" colSpan={2}>
                                        <span className="font-mono text-xs text-muted-foreground mr-2">
                                           {formatTransactionDateTime(tx.data, tx.hora)}
                                        </span>
                                        {tx.descricao}
                                      </TableCell>
                                      <TableCell className="text-right font-mono text-xs text-muted-foreground">{tx.codigo}</TableCell>
                                      <TableCell
                                        className={`text-right font-mono text-sm ${
                                          tx.valor < 0 ? "text-destructive" : "text-green-600"
                                        }`}
                                      >
                                        {tx.valor < 0 ? "-" : "+"}R$ {formatBRL(Math.abs(tx.valor))}
                                      </TableCell>
                                      <TableCell className="text-right font-mono text-sm text-muted-foreground">
                                        R$ {formatBRL(tx.saldo)}
                                      </TableCell>
                                    </TableRow>
                                  ))}
                                </React.Fragment>
                              );
                            })
                          )}
                        </TableBody>
                      </Table>
                      {totalPages > 1 && (
                        <div className="flex items-center justify-center gap-1 py-4">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-xs h-7 px-2"
                            disabled={categoryPage <= 1}
                            onClick={() => setCategoryPage(p => p - 1)}
                          >
                            ‹
                          </Button>
                          {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
                            <Button
                              key={page}
                              variant={categoryPage === page ? "default" : "ghost"}
                              size="sm"
                              className="text-xs h-7 w-7 px-0"
                              onClick={() => setCategoryPage(page)}
                            >
                              {page}
                            </Button>
                          ))}
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-xs h-7 px-2"
                            disabled={categoryPage >= totalPages}
                            onClick={() => setCategoryPage(p => p + 1)}
                          >
                            ›
                          </Button>
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            </div>
          )}

          {activeView === "uncategorized" && parsedResult && (
            <div>
              {/* Batch action bar for uncategorized */}
              {selectedTxIndices.size > 0 && (
                <div className="flex items-center gap-3 mb-3 p-2.5 rounded-lg bg-primary/10 border border-primary/20">
                  <CheckSquare className="h-4 w-4 text-primary shrink-0" />
                  <span className="text-xs font-medium text-foreground">
                    {selectedTxIndices.size} selecionado{selectedTxIndices.size !== 1 ? "s" : ""}
                  </span>
                  <Select value={batchCategoryId} onValueChange={(val) => setBatchCategoryId(val)}>
                    <SelectTrigger className="h-7 text-xs w-[200px]">
                      <SelectValue placeholder="Aplicar categoria..." />
                    </SelectTrigger>
                    <SelectContent>
                      {allCategories.map(cat => (
                        <SelectItem key={cat.id} value={cat.id}>
                          <span className={cat.tipo === "receita" ? "text-green-600" : "text-destructive"}>
                            {cat.nome}
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {batchCategoryId && (
                    <Button size="sm" className="h-7 text-xs" onClick={() => applyBatchCategory(batchCategoryId)}>
                      <Tag className="h-3 w-3 mr-1" />
                      Aplicar
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 text-xs"
                    onClick={() => {
                      const selectedDescs = Array.from(selectedTxIndices)
                        .map(idx => sortedTransactions.find(t => t._idx === idx)?.descricao)
                        .filter(Boolean) as string[];
                      if (selectedDescs.length > 0) {
                        setPrefilledTermo("");
                        setPrefilledTermos(selectedDescs);
                        setRegrasOpen(true);
                      }
                    }}
                  >
                    <Settings2 className="h-3 w-3 mr-1" />
                    Criar Regra em Lote ({selectedTxIndices.size})
                  </Button>
                  <div className="flex-1" />
                  <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setSelectedTxIndices(new Set())}>
                    <X className="h-3 w-3 mr-1" />
                    Limpar
                  </Button>
                </div>
              )}
              <div className="flex items-center gap-2 mb-3 flex-wrap">
                <div className="relative flex-1 min-w-[200px] max-w-md">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    placeholder="Buscar por descrição, data, código, valor..."
                    value={ucSearch}
                    onChange={(e) => setUcSearch(e.target.value)}
                    className="pl-8 pr-8 h-8 text-xs"
                  />
                  {ucSearch && (
                    <button onClick={() => setUcSearch("")} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  {([
                    { key: "todos", label: "Todos" },
                    { key: "entrada", label: "Entradas" },
                    { key: "saida", label: "Saídas" },
                  ] as const).map(({ key, label }) => (
                    <Button key={key} size="sm" variant={ucFilterType === key ? "default" : "outline"} className="h-8 text-xs px-3" onClick={() => setUcFilterType(key)}>
                      {label}
                    </Button>
                  ))}
                </div>
              </div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs text-muted-foreground">{filteredUncategorized.length}/{uncategorizedTransactions.length} lançamentos sem categoria</span>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-xs h-7"
                    disabled={filteredUncategorized.length === 0}
                    onClick={() => {
                      const rows = filteredUncategorized.map((tx: any) => ({
                        Data: tx.data,
                        Descrição: tx.descricao,
                        Código: tx.codigo || "",
                        Valor: tx.valor,
                        Tipo: tx.valor >= 0 ? "Entrada" : "Saída",
                      }));
                      const ws = XLSX.utils.json_to_sheet(rows);
                      ws["!cols"] = [{ wch: 12 }, { wch: 50 }, { wch: 15 }, { wch: 15 }, { wch: 10 }];
                      const wb = XLSX.utils.book_new();
                      XLSX.utils.book_append_sheet(wb, ws, "Sem Categoria");
                      XLSX.writeFile(wb, `sem-categoria-${companyName}-${competencia}.xlsx`);
                      toast.success(`${rows.length} lançamentos exportados`);
                    }}
                  >
                    <Download className="h-3 w-3 mr-1" />
                    Exportar Excel
                  </Button>
                  <Button variant="ghost" size="sm" className="text-xs h-7" onClick={() => setRegrasOpen(true)}>
                    <Settings2 className="h-3 w-3 mr-1" />
                    Criar Regra
                  </Button>
                </div>
              </div>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[40px]">
                      <Checkbox
                        checked={filteredUncategorized.length > 0 && filteredUncategorized.every((tx: any) => selectedTxIndices.has(tx._idx))}
                        onCheckedChange={(checked) => {
                          toggleSelectAll(filteredUncategorized.map((tx: any) => tx._idx), !!checked);
                        }}
                      />
                    </TableHead>
                    <TableHead className="w-[100px]">Data</TableHead>
                    <TableHead>Descrição</TableHead>
                    <TableHead className="w-[100px]">Código</TableHead>
                    <TableHead className="w-[130px] text-right">Valor</TableHead>
                    <TableHead className="w-[200px]">Categoria</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredUncategorized.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center text-muted-foreground py-8">
                        🎉 Todos os lançamentos estão categorizados!
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredUncategorized.map((tx: any) => {
                      const relevantCategories = allCategories;
                      return (
                        <TableRow key={tx._idx} className={selectedTxIndices.has(tx._idx) ? "bg-primary/5" : ""}>
                          <TableCell>
                            <Checkbox
                              checked={selectedTxIndices.has(tx._idx)}
                              onCheckedChange={() => toggleTxSelection(tx._idx)}
                            />
                          </TableCell>
                          <TableCell className="font-mono text-xs">
                             {formatTransactionDateTime(tx.data, tx.hora)}
                          </TableCell>
                          <TableCell className="text-sm">{tx.descricao}</TableCell>
                          <TableCell className="font-mono text-xs text-muted-foreground">{tx.codigo}</TableCell>
                          <TableCell
                            className={`text-right font-mono text-sm ${
                              tx.valor < 0 ? "text-destructive" : "text-green-600"
                            }`}
                          >
                            {tx.valor < 0 ? "-" : "+"}R$ {formatBRL(Math.abs(tx.valor))}
                          </TableCell>
                          <TableCell>
                            <div className="flex gap-1">
                              <Select
                                onValueChange={(catId) => {
                                  const cat = allCategories.find(c => c.id === catId);
                                  if (cat) {
                                    setManualOverrides(prev => ({
                                      ...prev,
                                      [`${tx._idx}`]: {
                                        categoria_id: cat.id,
                                        categoria_nome: cat.nome,
                                        icone: cat.icone,
                                        cor: cat.cor,
                                        tipo: cat.tipo,
                                      },
                                    }));
                                  }
                                }}
                              >
                                <SelectTrigger className="h-7 w-[180px] text-xs">
                                  <SelectValue placeholder="Selecionar..." />
                                </SelectTrigger>
                                <SelectContent className="min-w-[280px] max-h-[300px]">
                                  {["receita", "entrada", "despesa", "saida"].map(tipo => {
                                    const cats = relevantCategories.filter(c => c.tipo === tipo);
                                    if (cats.length === 0) return null;
                                    const label = tipo === "receita" ? "Receitas" : tipo === "entrada" ? "Entradas" : tipo === "despesa" ? "Despesas" : "Saídas";
                                    return (
                                      <React.Fragment key={tipo}>
                                        <SelectItem value={`_header_${tipo}`} disabled className="text-xs font-semibold opacity-60 py-1">
                                          — {label} —
                                        </SelectItem>
                                        {cats.map(cat => (
                                          <SelectItem key={cat.id} value={cat.id} wrapText className="items-start py-1.5">
                                            {cat.nome}
                                          </SelectItem>
                                        ))}
                                      </React.Fragment>
                                    );
                                  })}
                                </SelectContent>
                              </Select>
                              <TooltipProvider>
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      className="h-7 w-7 p-0"
                                      onClick={() => {
                                        setPrefilledTermo(tx.descricao);
                                        setRegrasOpen(true);
                                      }}
                                    >
                                      <Settings2 className="h-3 w-3" />
                                    </Button>
                                  </TooltipTrigger>
                                  <TooltipContent>Criar regra recorrente</TooltipContent>
                                </Tooltip>
                              </TooltipProvider>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          )}

          {activeView === "conflicts" && parsedResult && (
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs text-muted-foreground">
                  {conflictCount} conflito{conflictCount !== 1 ? "s" : ""} de categorização
                </span>
                <Button variant="ghost" size="sm" className="text-xs h-7" onClick={() => setRegrasOpen(true)}>
                  <Settings2 className="h-3 w-3 mr-1" />
                  Editar Regras
                </Button>
              </div>
              {conflictCount === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
                  <Check className="h-8 w-8 mb-2" />
                  <p className="text-sm">Nenhum conflito encontrado!</p>
                </div>
              ) : (
                <div className="divide-y">
                  {sortedTransactions
                    .filter(t => t.conflicts.length > 1 || t.tipoConflict)
                    .map((tx, i) => {
                      const fc = tx.matchedRule?.financial_categories;
                      const catNome = fc ? (Array.isArray(fc) ? fc[0]?.nome : fc.nome) : "—";
                      return (
                        <div key={i} className="py-4 space-y-2">
                          <div className="flex items-start justify-between gap-4">
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium truncate">{tx.descricao}</p>
                              <p className="text-xs text-muted-foreground font-mono">
                                 {formatTransactionDateTime(tx.data, tx.hora)} • Código: {tx.codigo || "—"}
                              </p>
                            </div>
                            <span className={`font-mono text-sm font-medium shrink-0 ${tx.valor < 0 ? "text-destructive" : "text-green-600"}`}>
                              {tx.valor < 0 ? "-" : "+"}R$ {formatBRL(Math.abs(tx.valor))}
                            </span>
                          </div>

                          <div className="bg-muted/50 p-3 space-y-2">
                            <p className="text-xs font-medium">Categoria aplicada: <span className="text-muted-foreground">{catNome}</span></p>

                            {tx.tipoConflict && (
                              <div className="flex items-start gap-2 text-amber-600 dark:text-amber-400">
                                <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                                <p className="text-xs">
                                  <strong>Tipo conflitante:</strong> A regra define como <span className="font-medium">{tx.matchedRule?.tipo}</span>{" "}
                                  mas a transação é <span className="font-medium">{tx.valor >= 0 ? "receita" : "despesa"}</span>
                                </p>
                              </div>
                            )}

                            {tx.conflicts.length > 1 && (
                              <div className="flex items-start gap-2 text-amber-600 dark:text-amber-400">
                                <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                                <div className="text-xs space-y-1">
                                  <p><strong>Múltiplas regras encontradas:</strong></p>
                                  <ul className="list-disc pl-4 space-y-0.5">
                                    {tx.conflicts.map((rule: any, j: number) => {
                                      const rfc = rule.financial_categories;
                                      const rNome = rfc ? (Array.isArray(rfc) ? rfc[0]?.nome : rfc.nome) : "—";
                                      return (
                                        <li key={j}>
                                          Termo: <code className="bg-muted px-1">{rule.termo_busca}</code> → {rNome} ({rule.tipo}) — Prioridade: {rule.prioridade}
                                        </li>
                                      );
                                    })}
                                  </ul>
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          )}

          {/* Conciliação (De/Para) view */}
          {activeView === "conciliacao" && parsedResult && (
            <ConciliacaoPanel
              sortedTransactions={sortedTransactions}
              savedTransactions={savedTransactions}
              linkedMap={linkedMap}
              noLinkSet={noLinkSet}
              isAutoConciliando={isAutoConciliando}
              onAutoConciliar={handleAutoConciliar}
              onVincular={(extratoIdx) => {
                const tx = sortedTransactions.find((t: any) => t._idx === extratoIdx);
                if (!tx) return;
                setLinkingTransaction(tx);
                setLinkDialogOpen(true);
              }}
              onDesvincular={handleDesvincularExtrato}
              onIgnorar={handleIgnorarExtrato}
              onLancarProducao={handleLancarNaProducao}
              onBuscarNoExtrato={handleBuscarNoExtrato}
            />
          )}

          {/* Saved transactions (Movimentações) view */}
          {activeView === "saved" && (
            <div>
              {/* Search & filter bar */}
              <div className="flex flex-col sm:flex-row gap-2 mb-3">
                <div className="relative flex-1">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    placeholder="Buscar forma de pgto, descrição, data, categoria, valor..."
                    value={mvSearch}
                    onChange={(e) => setMvSearch(e.target.value)}
                    className="pl-8 h-8 text-xs"
                  />
                  {mvSearch && (
                    <button onClick={() => setMvSearch("")} className="absolute right-2 top-1/2 -translate-y-1/2">
                      <X className="h-3.5 w-3.5 text-muted-foreground hover:text-foreground" />
                    </button>
                  )}
                </div>
                <div className="flex gap-1">
                  {(["todos", "entrada", "saida"] as const).map((t) => (
                    <Button
                      key={t}
                      size="sm"
                      variant={mvFilterType === t ? "default" : "outline"}
                      className="h-8 text-xs px-3"
                      onClick={() => setMvFilterType(t)}
                    >
                      {t === "todos" ? "Todos" : t === "entrada" ? "Entradas" : "Saídas"}
                    </Button>
                  ))}
                </div>
              </div>
              {(() => {
                const normalize = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
                const searchLower = normalize(mvSearch);
                const linkedTxIds = new Set(Object.values(linkedMap).map(l => l.txId));
                const mvLinkedCount = savedTransactions.filter((tx: any) => linkedTxIds.has(tx.id)).length;
                const mvUnlinkedCount = savedTransactions.length - mvLinkedCount;
                const filtered = savedTransactions.filter((tx: any) => {
                  const isExpense = tx.tipo === "despesa" || tx.tipo === "saida";
                  if (mvFilterType === "entrada" && isExpense) return false;
                  if (mvFilterType === "saida" && !isExpense) return false;
                  if (mvLinkFilter === "vinculados" && !linkedTxIds.has(tx.id)) return false;
                  if (mvLinkFilter === "nao_vinculados" && linkedTxIds.has(tx.id)) return false;
                  if (!searchLower) return true;
                  const pmLabel = normalize(tx.forma_pagamento_label || "");
                  const pmCode = normalize((tx.forma_pagamento || "").replace(/_/g, " "));
                  // Se a busca corresponde a uma forma de pagamento, filtra somente pela forma de pagamento
                  const isPaymentSearch = savedTransactions.some((t: any) => {
                    const l = normalize(t.forma_pagamento_label || "");
                    return l && l.includes(searchLower);
                  });
                  if (isPaymentSearch) return pmLabel.includes(searchLower) || pmCode.includes(searchLower);
                  const desc = normalize(tx.descricao || "");
                  const date = tx.data_vencimento ? new Date(tx.data_vencimento + "T00:00:00").toLocaleDateString("pt-BR") : "";
                  const cat = tx.financial_categories ? normalize((Array.isArray(tx.financial_categories) ? tx.financial_categories[0]?.nome : tx.financial_categories.nome) || "") : "";
                  const val = formatBRL(tx.valor);
                  const origem = normalize(tx.origem || "");
                  const member = normalize(tx._member_name || "");
                  return desc.includes(searchLower) || date.includes(searchLower) || cat.includes(searchLower) || val.includes(searchLower) || origem.includes(searchLower) || member.includes(searchLower);
                });
                return (
                  <>
                    <div className="flex items-center justify-between mb-2 flex-wrap gap-2">
                      <span className="text-xs text-muted-foreground">
                        {filtered.length}/{savedTransactions.length} movimentaç{savedTransactions.length !== 1 ? "ões" : "ão"}
                      </span>
                      <div className="flex items-center gap-2 flex-wrap">
                      <Button variant="outline" size="sm" className="h-7 text-xs gap-1" onClick={handleAutoLink} disabled={sortedTransactions.length === 0 || savedTransactions.length === 0}>
                        <Link2 className="h-3 w-3" />
                        Vincular automaticamente
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 text-xs gap-1"
                        disabled={filtered.length === 0}
                        onClick={() => {
                          const rows = filtered.map((tx: any) => {
                            const fc = tx.financial_categories;
                            const fcData = fc ? (Array.isArray(fc) ? fc[0] : fc) : null;
                            const isExp = tx.tipo === "despesa" || tx.tipo === "saida";
                            return {
                              "Data": tx.data_vencimento ? new Date(tx.data_vencimento + "T00:00:00").toLocaleDateString("pt-BR") : "",
                              "Descrição": tx.descricao || "",
                              "Responsável": tx._member_name || "",
                              "Origem": tx.origem || "",
                              "Forma de Pagamento": tx.forma_pagamento_label || "—",
                              "Categoria": fcData?.nome || "",
                              "Tipo": tx.tipo === "receita" ? "Receita" : tx.tipo === "despesa" ? "Despesa" : tx.tipo === "entrada" ? "Entrada" : "Saída",
                              "Valor": isExp ? -Math.abs(tx.valor) : Math.abs(tx.valor),
                            };
                          });
                          const ws = XLSX.utils.json_to_sheet(rows);
                          ws["!cols"] = [{ wch: 12 }, { wch: 50 }, { wch: 20 }, { wch: 15 }, { wch: 20 }, { wch: 25 }, { wch: 10 }, { wch: 15 }];
                          const wb = XLSX.utils.book_new();
                          XLSX.utils.book_append_sheet(wb, ws, "Movimentações");
                          XLSX.writeFile(wb, `movimentacoes-${companyName}-${competencia}.xlsx`);
                          toast.success(`${rows.length} movimentações exportadas!`);
                        }}
                      >
                        <Download className="h-3 w-3" />
                        Exportar
                      </Button>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => setMvLinkFilter(prev => prev === "vinculados" ? "todos" : "vinculados")}
                          className={`text-xs flex items-center gap-1 px-2 py-0.5 rounded-md transition-colors ${
                            mvLinkFilter === "vinculados"
                              ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                              : "text-green-600 hover:bg-green-50 dark:hover:bg-green-900/20"
                          }`}
                        >
                          <Link2 className="h-3 w-3" />
                          {mvLinkedCount} vinculado(s)
                        </button>
                        <button
                          onClick={() => setMvLinkFilter(prev => prev === "nao_vinculados" ? "todos" : "nao_vinculados")}
                          className={`text-xs flex items-center gap-1 px-2 py-0.5 rounded-md transition-colors ${
                            mvLinkFilter === "nao_vinculados"
                              ? "bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400"
                              : "text-orange-500 hover:bg-orange-50 dark:hover:bg-orange-900/20"
                          }`}
                        >
                          <Unlink className="h-3 w-3" />
                          {mvUnlinkedCount} não vinculado(s)
                        </button>
                      </div>
                    </div>
                    {filtered.length === 0 ? (
                      <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
                        <Landmark className="h-8 w-8 mb-2 opacity-50" />
                        <p className="text-sm">{savedTransactions.length === 0 ? "Nenhuma movimentação para esta competência." : "Nenhum resultado para o filtro aplicado."}</p>
                      </div>
                    ) : (
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead className="w-[100px]">Data</TableHead>
                            <TableHead className="w-[130px]">Pagamento</TableHead>
                            <TableHead className="w-[140px]">Forma Pgto</TableHead>
                            <TableHead>Descrição</TableHead>
                            <TableHead className="w-[130px]">Responsável</TableHead>
                            <TableHead className="w-[120px]">Origem</TableHead>
                            <TableHead className="w-[160px]">Categoria</TableHead>
                            <TableHead className="w-[100px]">Tipo</TableHead>
                            <TableHead className="w-[130px] text-right">Valor</TableHead>
                            <TableHead className="w-[80px] text-center">Vínculo</TableHead>
                            <TableHead className="w-[80px] text-center">Anexo</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {filtered.map((tx: any) => {
                            const fc = tx.financial_categories;
                            const fcData = fc ? (Array.isArray(fc) ? fc[0] : fc) : null;
                            const IconComp = getIconComponent(fcData?.icone);
                            const colorCls = getColorClass(fcData?.cor);
                            const isExpense = tx.tipo === "despesa" || tx.tipo === "saida";
                            return (
                              <TableRow key={tx.id}>
                                <TableCell className="font-mono text-xs">
                                  {tx.data_vencimento ? new Date(tx.data_vencimento + "T00:00:00").toLocaleDateString("pt-BR") : "—"}
                                </TableCell>
                                <TableCell className="font-mono text-xs">
                                  {tx.data_pagamento ? new Date(tx.data_pagamento + "T00:00:00").toLocaleDateString("pt-BR") : "—"}
                                </TableCell>
                                <TableCell className="text-xs">{tx.forma_pagamento_label || "—"}</TableCell>
                                <TableCell className="text-sm">{tx.descricao}</TableCell>
                                <TableCell className="text-xs text-muted-foreground">{tx._member_name || "—"}</TableCell>
                                <TableCell className="text-xs text-muted-foreground">{tx.origem || "—"}</TableCell>
                                <TableCell>
                                  {fcData ? (
                                    <div className="flex items-center gap-1">
                                      <div className={`w-5 h-5 rounded-full ${colorCls} flex items-center justify-center shrink-0`}>
                                        <IconComp className="h-3 w-3 text-white" />
                                      </div>
                                      <span className="text-xs truncate max-w-[120px]">{fcData.nome}</span>
                                    </div>
                                  ) : (
                                    <span className="text-xs text-muted-foreground">—</span>
                                  )}
                                </TableCell>
                                <TableCell>
                                  <Badge variant="outline" className="text-[10px]">
                                    {tx.tipo === "receita" ? "Receita" : tx.tipo === "despesa" ? "Despesa" : tx.tipo === "entrada" ? "Entrada" : tx.tipo === "saida" ? "Saída" : tx.tipo}
                                  </Badge>
                                </TableCell>
                                <TableCell className={`text-right font-mono text-sm whitespace-nowrap ${isExpense ? "text-destructive" : "text-green-600"}`}>
                                  {isExpense ? "-" : "+"}R$&nbsp;{formatBRL(tx.valor)}
                                </TableCell>
                                 <TableCell className="text-center">
                                   {tx._source === "transaction" ? (() => {
                                     const linkedEntry = Object.entries(linkedMap).find(([, link]) => link.txId === tx.id);
                                     const linkedExtrato = linkedEntry
                                       ? sortedTransactions.find((item: any) => item._idx === Number(linkedEntry[0]))
                                       : null;
                                     return (
                                       <TooltipProvider>
                                         <Tooltip>
                                           <TooltipTrigger asChild>
                                             <Button
                                               variant="ghost"
                                               size="sm"
                                               className={`h-6 w-6 p-0 ${linkedEntry ? "text-green-600" : "text-muted-foreground hover:text-foreground"}`}
                                               onClick={() => {
                                                 setLinkingMovement(tx);
                                                 setMovementLinkDialogOpen(true);
                                               }}
                                               aria-label={linkedEntry ? "Alterar vínculo com o extrato" : "Vincular com o extrato"}
                                             >
                                               <Link2 className="h-3.5 w-3.5" />
                                             </Button>
                                           </TooltipTrigger>
                                           <TooltipContent>
                                             {linkedExtrato ? `Vinculado: ${linkedExtrato.descricao}` : "Vincular com transação do extrato"}
                                           </TooltipContent>
                                         </Tooltip>
                                       </TooltipProvider>
                                     );
                                   })() : (
                                     <span className="text-xs text-muted-foreground">—</span>
                                   )}
                                 </TableCell>
                                <TableCell className="text-center">
                                  {tx._source === "transaction" ? (() => {
                                    const realId = tx.id;
                                    const hasDoc = !!tx.comprovante_url;
                                    return (
                                      <div className="flex items-center justify-center gap-1">
                                        {hasDoc ? (
                                          <>
                                            <TooltipProvider>
                                              <Tooltip>
                                                <TooltipTrigger asChild>
                                                  <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    className="h-6 w-6 p-0 text-green-600"
                                                    onClick={() => openMedia(tx.comprovante_url!, "Comprovante")}
                                                  >
                                                    <ExternalLink className="h-3.5 w-3.5" />
                                                  </Button>
                                                </TooltipTrigger>
                                                <TooltipContent>Ver documento fiscal</TooltipContent>
                                              </Tooltip>
                                            </TooltipProvider>
                                            <TooltipProvider>
                                              <Tooltip>
                                                <TooltipTrigger asChild>
                                                  <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    className="h-6 w-6 p-0 text-muted-foreground hover:text-destructive"
                                                    onClick={async () => {
                                                      const { error } = await supabase
                                                        .from("company_financial_transactions")
                                                        .update({ comprovante_url: null })
                                                        .eq("id", realId);
                                                      if (error) { toast.error("Erro ao remover anexo"); return; }
                                                      toast.success("Anexo removido");
                                                      // Invalidate queries to update UI immediately
                                                      queryClient.invalidateQueries({ queryKey: ["financial-transactions", companyId] });
                                                      queryClient.invalidateQueries({ queryKey: ["financial-transactions-dashboard", companyId] });
                                                      window.dispatchEvent(new Event("refetch-saved-transactions"));
                                                    }}
                                                  >
                                                    <Trash2 className="h-3 w-3" />
                                                  </Button>
                                                </TooltipTrigger>
                                                <TooltipContent>Remover anexo</TooltipContent>
                                              </Tooltip>
                                            </TooltipProvider>
                                          </>
                                        ) : (
                                          <TooltipProvider>
                                            <Tooltip>
                                              <TooltipTrigger asChild>
                                                <Button
                                                  variant="ghost"
                                                  size="sm"
                                                  className="h-6 w-6 p-0 text-muted-foreground hover:text-foreground"
                                                  onClick={() => {
                                                    const input = document.createElement("input");
                                                    input.type = "file";
                                                    input.accept = ".pdf,.jpg,.jpeg,.png,.webp";
                                                    input.onchange = async (e) => {
                                                      const file = (e.target as HTMLInputElement).files?.[0];
                                                      if (!file) return;
                                                      const ext = file.name.split(".").pop() || "pdf";
                                                      const path = `${companyId}/fiscal/${realId}.${ext}`;
                                                      const { error: upErr } = await supabase.storage
                                                        .from("company-documents")
                                                        .upload(path, file, { upsert: true });
                                                      if (upErr) { toast.error("Erro ao fazer upload"); return; }
                                                      const { data: urlData } = await supabase.storage
                                                        .from("company-documents")
                                                        .createSignedUrl(path, 60 * 60 * 24 * 365);
                                                      const { error: updErr } = await supabase
                                                        .from("company_financial_transactions")
                                                        .update({ comprovante_url: urlData?.signedUrl ?? "" })
                                                        .eq("id", realId);
                                                      if (updErr) { toast.error("Erro ao salvar referência"); return; }
                                                      toast.success("Documento fiscal anexado!");
                                                      queryClient.invalidateQueries({ queryKey: ["financial-transactions", companyId] });
                                                      queryClient.invalidateQueries({ queryKey: ["financial-transactions-dashboard", companyId] });
                                                      window.dispatchEvent(new Event("refetch-saved-transactions"));
                                                    };
                                                    input.click();
                                                  }}
                                                >
                                                  <Paperclip className="h-3.5 w-3.5" />
                                                </Button>
                                              </TooltipTrigger>
                                              <TooltipContent>Anexar documento fiscal (nota, recibo, guia)</TooltipContent>
                                            </Tooltip>
                                          </TooltipProvider>
                                        )}
                                      </div>
                                    );
                                  })() : (
                                    <span className="text-xs text-muted-foreground">—</span>
                                  )}
                                </TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    )}
                  </>
                );
              })()}
            </div>
          )}
        </>
      )}
      <RegrasCategorizacaoDialog
        open={regrasOpen}
        onOpenChange={(open) => {
          setRegrasOpen(open);
          if (!open) {
            setPrefilledTermo("");
            setPrefilledTermos([]);
          }
        }}
        companyId={companyId}
        companyName={companyName}
        prefilledTermo={prefilledTermo}
        prefilledTermos={prefilledTermos.length > 0 ? prefilledTermos : undefined}
      />
      <ExtratoLinkDialog
        open={linkDialogOpen}
        onOpenChange={setLinkDialogOpen}
        extratoTransaction={linkingTransaction}
        financialTransactions={savedTransactions}
        linkedMap={linkedMap}
        prefilledSearch={(() => {
          if (!linkingTransaction) return undefined;
          const val = linkingTransaction.valor != null
            ? Math.abs(linkingTransaction.valor).toFixed(2).replace(".", ",")
            : "";
          const rawDesc = (linkingTransaction.descricao || "");
          // Extract name after ":" if present (e.g. "PIX Enviado: Sabrina Silva")
          const afterColon = rawDesc.includes(":") ? rawDesc.split(":").slice(1).join(":").trim() : "";
          const namePart = afterColon
            ? afterColon.replace(/[^a-zA-ZÀ-ÿ\s]/g, "").trim().split(/\s+/).filter((w: string) => w.length > 2).slice(0, 2).join(" ")
            : rawDesc.replace(/[^a-zA-ZÀ-ÿ\s]/g, "").trim().split(/\s+/).filter((w: string) => w.length > 2).slice(0, 2).join(" ");
          return [val, namePart].filter(Boolean).join(" ");
        })()}
        onLink={(extratoIdx, financialTxId) => {
          const tx = savedTransactions.find((t: any) => t.id === financialTxId);
          if (tx) {
            setLinkedMap(prev => ({
              ...prev,
              [extratoIdx]: {
                txId: financialTxId,
                txDescricao: tx.descricao,
                txValor: tx.valor,
              },
            }));
            toast.success("Transação vinculada com sucesso!");
          }
        }}
        onUnlink={(extratoIdx) => {
          setLinkedMap(prev => {
            const next = { ...prev };
            delete next[extratoIdx];
            return next;
          });
          toast.success("Vínculo removido!");
        }}
        onMarkNoLink={(extratoIdx) => {
          setNoLinkSet(prev => {
            const next = new Set(prev);
            if (next.has(extratoIdx)) {
              next.delete(extratoIdx);
            } else {
              next.add(extratoIdx);
            }
            return next;
          });
        }}
        isNoLink={linkingTransaction ? noLinkSet.has(linkingTransaction._idx) : false}
      />

      {/* PDF protegido por senha */}
      <Dialog
        open={passwordDialogOpen}
        onOpenChange={(open) => {
          setPasswordDialogOpen(open);
          if (!open) {
            setPendingPdfFile(null);
            setPdfPassword("");
            setPasswordError("");
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>PDF protegido por senha</DialogTitle>
            <DialogDescription>
              {pendingPdfFile?.name
                ? `O arquivo "${pendingPdfFile.name}" exige senha para ser aberto. Informe a senha do extrato para continuar a importação.`
                : "Informe a senha do extrato para continuar a importação."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2">
            <Input
              type="password"
              autoFocus
              placeholder="Senha do PDF"
              value={pdfPassword}
              onChange={(e) => {
                setPdfPassword(e.target.value);
                setPasswordError("");
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && pdfPassword && pendingPdfFile) {
                  runPdfImport(pendingPdfFile, pdfPassword);
                }
              }}
            />
            {passwordError && (
              <p className="text-xs text-destructive">{passwordError}</p>
            )}
            <p className="text-xs text-muted-foreground">
              A senha é usada apenas neste navegador para abrir o arquivo e não é armazenada.
            </p>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setPasswordDialogOpen(false);
                setPendingPdfFile(null);
                setPdfPassword("");
                setPasswordError("");
              }}
            >
              Cancelar
            </Button>
            <Button
              className="btn-gold"
              disabled={!pdfPassword || !pendingPdfFile || isProcessing}
              onClick={() => pendingPdfFile && runPdfImport(pendingPdfFile, pdfPassword)}
            >
              {isProcessing ? "Abrindo..." : "Abrir PDF"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <MovimentacaoLinkDialog
        open={movementLinkDialogOpen}
        onOpenChange={setMovementLinkDialogOpen}
        financialTransaction={linkingMovement}
        extratoTransactions={sortedTransactions}
        linkedMap={linkedMap}
        onLink={(extratoIdx, financialTxId) => {
          const movement = savedTransactions.find((item: any) => item.id === financialTxId);
          if (!movement) return;
          setLinkedMap((previous) => {
            const next = { ...previous };
            Object.entries(next).forEach(([index, link]) => {
              if (link.txId === financialTxId || Number(index) === extratoIdx) delete next[Number(index)];
            });
            next[extratoIdx] = {
              txId: financialTxId,
              txDescricao: movement.descricao,
              txValor: movement.valor,
            };
            return next;
          });
          setNoLinkSet((previous) => {
            const next = new Set(previous);
            next.delete(extratoIdx);
            return next;
          });
          toast.success("Lançamento vinculado à transação do extrato!");
        }}
        onUnlink={(financialTxId) => {
          setLinkedMap((previous) => {
            const next = { ...previous };
            Object.entries(next).forEach(([index, link]) => {
              if (link.txId === financialTxId) delete next[Number(index)];
            });
            return next;
          });
          toast.success("Vínculo removido!");
        }}
      />
    </div>
  );
}
