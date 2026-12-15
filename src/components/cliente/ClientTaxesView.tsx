import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useLanguage } from "@/contexts/LanguageContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FileUploadButton } from "@/components/app/fiscal/FileUploadButton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Receipt,
  Download,
  Loader2,
  RefreshCw,
  CheckCircle2,
  Clock,
  CreditCard,
  Search,
  FileText,
  AlertTriangle,
  X,
} from "lucide-react";
import { format, parseISO, isPast, startOfDay, differenceInDays } from "date-fns";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { useMediaViewer } from "@/components/ui/MediaViewer";
import { FinancialTransactionLinkField } from "@/components/cliente/FinancialTransactionLinkField";

export interface ClientTaxesViewProps {
  companyId: string;
  filterType?: string;
  filterTaxId?: string;
}

interface Tax {
  id: string;
  nome: string;
  codigo: string;
  tipo: string;
  periodicidade: string;
  vencimento_padrao: number;
  descricao: string | null;
}

interface CompanyTax {
  id: string;
  company_id: string;
  tax_id: string;
  habilitado: boolean;
  vencimento_especifico: number | null;
  tax_catalog: Tax;
}

interface TaxDocumentRecord {
  id: string;
  tax_id: string;
  competence_id: string;
  guia_url: string | null;
  guia_nome: string | null;
  valor_apurado: number | null;
  pago: boolean | null;
  data_pagamento: string | null;
  created_at: string;
  data_vencimento?: string | null;
  sem_imposto: boolean | null;
  client_informed_payment: boolean | null;
  competences: {
    ano_mes: string;
  };
  tax_catalog?: {
    nome: string;
    codigo: string;
    tipo?: string;
  };
  comprovante_url: string | null;
  financial_transaction_id?: string | null;
}

export function ClientTaxesView({ companyId, filterType, filterTaxId }: ClientTaxesViewProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const { isDark, theme } = useClientThemeClasses();
  const { t } = useLanguage();
  const { openMedia } = useMediaViewer();
  const queryClient = useQueryClient();

  // Abre um arquivo de guia/comprovante: links http diretos, ou caminho em bucket
  // privado (dp-documents / company-documents) assinado na hora.
  const openStoredFile = async (rawUrl: string, fileName?: string) => {
    const url = (rawUrl || "").trim();
    if (!url) return;
    if (/^https?:\/\//i.test(url)) {
      openMedia(url, fileName);
      return;
    }
    const path = url.replace(/^\/+/, "");
    for (const bucket of ["dp-documents", "company-documents"]) {
      const { data } = await supabase.storage.from(bucket).createSignedUrl(path, 60 * 60);
      if (data?.signedUrl) {
        openMedia(data.signedUrl, fileName);
        return;
      }
    }
    toast({
      title: "Erro ao abrir arquivo",
      description: "Não foi possível localizar o arquivo. Tente novamente.",
      variant: "destructive",
    });
  };
  const currentYear = new Date().getFullYear();
  const [selectedYear, setSelectedYear] = useState(currentYear.toString());
  const [statusFilter, setStatusFilter] = usePersistentFilter<"all" | "pendente" | "pago">("ClientTaxesView:statusFilter", "all");
  const [paymentDialog, setPaymentDialog] = useState<{ open: boolean; record: TaxDocumentRecord | null; taxName: string }>({
    open: false,
    record: null,
    taxName: "",
  });
  const [recalcDialog, setRecalcDialog] = useState<{ open: boolean; tax: CompanyTax | null }>({
    open: false,
    tax: null,
  });
  const [recalcMessage, setRecalcMessage] = useState("");
  const [comprovanteUrl, setComprovanteUrl] = useState("");
  const [dataPagamentoInput, setDataPagamentoInput] = useState("");
  const [observacaoPagamento, setObservacaoPagamento] = useState("");
  const [financialTransactionId, setFinancialTransactionId] = useState<string | null>(null);

  // Fetch company taxes
  const { data: companyTaxes, isLoading: isLoadingTaxes } = useQuery({
    queryKey: ["client-taxes", companyId, filterType, filterTaxId],
    queryFn: async () => {
      // First get company_taxes
      let query = supabase
        .from("company_taxes")
        .select("*")
        .eq("company_id", companyId)
        .eq("habilitado", true);

      // Filter by specific tax ID if provided
      if (filterTaxId) {
        query = query.eq("tax_id", filterTaxId);
      }

      const { data: companyTaxData, error: ctError } = await query;
      if (ctError) throw ctError;
      if (!companyTaxData || companyTaxData.length === 0) return [];

      // Then get the tax catalog info for each tax
      const taxIds = companyTaxData.map(ct => ct.tax_id);
      const { data: catalogData, error: catalogError } = await supabase
        .from("tax_catalog")
        .select("*")
        .in("id", taxIds);

      if (catalogError) throw catalogError;

      // Merge the data
      let merged = companyTaxData.map(ct => ({
        ...ct,
        tax_catalog: catalogData?.find(tc => tc.id === ct.tax_id) || null
      })).filter(t => t.tax_catalog) as CompanyTax[];
      
      // Filter by type if specified (legacy support)
      if (filterType && !filterTaxId) {
        merged = merged.filter(tax => {
          if (!tax.tax_catalog) return false;
          const codigo = tax.tax_catalog.codigo?.toUpperCase() || '';
          const nome = tax.tax_catalog.nome?.toLowerCase() || '';
          const tipo = tax.tax_catalog.tipo?.toLowerCase() || '';
          
          switch (filterType) {
            case 'pgdas':
              return codigo.includes('PGDAS') || 
                     codigo.includes('DAS') || 
                     codigo.includes('MEI') ||
                     nome.includes('simples') || 
                     nome.includes('nacional') || 
                     nome.includes('das') || 
                     nome.includes('mei') || 
                     nome.includes('pgdas') ||
                     tipo.includes('simples') ||
                     tipo.includes('mei');
            case 'inss':
              return codigo.includes('INSS') || nome.includes('inss') || tipo.includes('inss');
            case 'fgts':
              return codigo.includes('FGTS') || nome.includes('fgts') || tipo.includes('fgts');
            default:
              return true;
          }
        });
      }
      
      return merged;
    },
    enabled: !!companyId,
  });

  // Fetch tax document records
  const { data: taxRecords, isLoading: isLoadingRecords } = useQuery({
    queryKey: ["client-tax-records", companyId, selectedYear, filterTaxId],
    queryFn: async () => {
      // Step 1: Get the documents WITHOUT joins (to avoid RLS join failures)
      let query = supabase
        .from("company_tax_documents")
        .select("*")
        .eq("company_id", companyId)
        .order("created_at", { ascending: false });

      // If filtering by specific tax, add filter
      if (filterTaxId) {
        query = query.eq("tax_id", filterTaxId);
      }

      const { data: docsData, error: docsError } = await query;
      if (docsError) throw docsError;
      if (!docsData || docsData.length === 0) return [];

      // Step 2: Get unique IDs for separate queries
      const taxIds = [...new Set(docsData.map(d => d.tax_id))];
      const competenceIds = [...new Set(docsData.map(d => d.competence_id).filter(Boolean))];
      
      // Step 3: Fetch tax catalog and competences separately
      const [catalogResult, competencesResult] = await Promise.all([
        supabase.from("tax_catalog").select("id, nome, codigo, tipo").in("id", taxIds),
        competenceIds.length > 0 
          ? supabase.from("competences").select("id, ano_mes").in("id", competenceIds)
          : Promise.resolve({ data: [], error: null })
      ]);

      if (catalogResult.error) throw catalogResult.error;
      if (competencesResult.error) throw competencesResult.error;

      const catalogData = catalogResult.data || [];
      const competencesData = competencesResult.data || [];

      // Step 4: Merge data manually and filter by year
      return docsData.map(doc => {
        const competence = competencesData.find(c => c.id === doc.competence_id);
        return {
          ...doc,
          tax_catalog: catalogData.find(tc => tc.id === doc.tax_id) || null,
          competences: (doc as any).competencia_ref
            ? { ano_mes: (doc as any).competencia_ref }
            : competence
              ? { ano_mes: competence.ano_mes }
              : null
        };
      }).filter(record => {
        const anoMes = record.competences?.ano_mes || record.created_at;
        return anoMes?.startsWith(selectedYear);
      }).sort((a, b) => {
        const dateA = a.competences?.ano_mes || a.created_at;
        const dateB = b.competences?.ano_mes || b.created_at;
        return dateB.localeCompare(dateA);
      }) as TaxDocumentRecord[];
    },
    enabled: !!companyId,
  });

  // Also fetch DP-attached competence_tasks that represent tax documents (FGTS, INSS Patronal, etc.)
  // These don't live in company_tax_documents but should still appear on the client side.
  const { data: dpTaskRecords = [] } = useQuery({
    queryKey: ["client-dp-tax-tasks", companyId, selectedYear, filterTaxId, companyTaxes?.map(t => t.tax_id).join(",")],
    queryFn: async () => {
      if (!companyTaxes || companyTaxes.length === 0) return [] as TaxDocumentRecord[];

      const { data: tasksData, error } = await supabase
        .from("competence_tasks")
        .select("id, titulo, observacao, status, concluido_em, competence_id, competences(ano_mes)")
        .eq("company_id", companyId)
        .eq("departamento", "dp")
        .not("observacao", "is", null);
      if (error) throw error;
      if (!tasksData) return [];

      const normalize = (s: string) =>
        (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

      const matchTaxForTask = (titulo: string) => {
        const t = normalize(titulo);
        for (const ct of companyTaxes) {
          if (!ct.tax_catalog) continue;
          const codigo = (ct.tax_catalog.codigo || "").toLowerCase();
          const nome = normalize(ct.tax_catalog.nome || "");
          const tipo = (ct.tax_catalog.tipo || "").toLowerCase();
          // Skip empty/short names to avoid false positives
          if (!nome || nome.length < 3) continue;
          if (t.includes(nome)) return ct;
          // Custom keyword matches
          if ((nome.includes("fgts") || tipo.includes("fgts")) && t.includes("fgts")) return ct;
          if ((nome.includes("inss") || nome.includes("previdencia") || tipo.includes("inss")) && (t.includes("inss") || t.includes("dctf") || t.includes("gps"))) return ct;
          if ((nome.includes("simples") || nome.includes("nacional") || nome.includes("das") || nome.includes("mei") || tipo.includes("mei") || tipo.includes("simples")) && (t.includes("das") || t.includes("pgdas") || t.includes("simples") || t.includes("mei"))) return ct;
        }
        return null;
      };

      const synthetic: TaxDocumentRecord[] = [];
      for (const task of tasksData as any[]) {
        const obs = task.observacao;
        if (!obs) continue;
        // Skip relatórios/demonstrativos — pertencem a RH › Relatórios, não a Impostos
        const tituloNorm = normalize(task.titulo || "");
        if (
          tituloNorm.includes("relatorio") ||
          tituloNorm.includes("demonstrativo") ||
          tituloNorm.includes("demostrativo")
        )
          continue;
        let file: any = null;
        try { file = JSON.parse(obs); } catch { continue; }
        if (!file?.fileName || !file?.fileUrl) continue;
        const matched = matchTaxForTask(task.titulo || "");
        if (!matched) continue;
        if (filterTaxId && matched.tax_id !== filterTaxId) continue;
        const anoMes = (task.competences as any)?.ano_mes || "";
        if (!anoMes.startsWith(selectedYear)) continue;
        synthetic.push({
          id: `task-${task.id}`,
          tax_id: matched.tax_id,
          competence_id: task.competence_id,
          guia_url: file.isExternalLink ? file.fileUrl : (file.storagePath || file.fileUrl),
          guia_nome: file.fileName,
          valor_apurado: null,
          pago: task.status === "concluido",
          data_pagamento: null,
          created_at: task.concluido_em || new Date().toISOString(),
          sem_imposto: false,
          client_informed_payment: false,
          competences: { ano_mes: anoMes },
          tax_catalog: matched.tax_catalog ? { nome: matched.tax_catalog.nome, codigo: matched.tax_catalog.codigo, tipo: matched.tax_catalog.tipo } : undefined,
        } as TaxDocumentRecord);
      }
      return synthetic;
    },
    enabled: !!companyId && !!companyTaxes && companyTaxes.length > 0,
  });

  // Create payment notification
  const notifyPaymentMutation = useMutation({
    mutationFn: async ({ taxName, record, competence, valor, comprovante, dataPagamento, observacao, transactionId }: { taxName: string; record: TaxDocumentRecord; competence: string; valor: number | null; comprovante?: string; dataPagamento?: string; observacao?: string; transactionId?: string | null }) => {
      let recordId = record.id;

      // Registros vindos de anexos do DP (id sintético "task-...") ainda não existem
      // em company_tax_documents — cria/recupera o registro real antes de atualizar.
      if (recordId.startsWith("task-")) {
        const { data: existing } = await supabase
          .from("company_tax_documents")
          .select("id")
          .eq("company_id", companyId)
          .eq("tax_id", record.tax_id)
          .eq("competence_id", record.competence_id)
          .maybeSingle();

        if (existing?.id) {
          recordId = existing.id;
        } else {
          const { data: created, error: createError } = await supabase
            .from("company_tax_documents")
            .insert({
              company_id: companyId,
              tax_id: record.tax_id,
              competence_id: record.competence_id,
              guia_url: record.guia_url,
              guia_nome: record.guia_nome,
            })
            .select("id")
            .single();
          if (createError) throw createError;
          recordId = created.id;
        }
      }

      // Step 1: Update the record status
      const { error: updateError } = await supabase
        .from("company_tax_documents")
        .update({
          client_informed_payment: true,
          ...(comprovante ? { comprovante_url: comprovante } : {}),
          ...(dataPagamento ? { data_pagamento: dataPagamento } : {}),
          financial_transaction_id: transactionId || null,
        })
        .eq("id", recordId);

      if (updateError) throw updateError;


      // Step 2: Create the notification/request
      const protocol = `SOL-${format(new Date(), "yyyyMMdd")}-${Math.floor(Math.random() * 100000).toString().padStart(5, "0")}`;
      const valorStr = valor ? formatCurrency(valor) : "N/I";
      const message = `Informo que realizei o pagamento da guia ${taxName} referente a ${competence} no valor de ${valorStr}.${dataPagamento ? `\nData do pagamento: ${format(parseISO(dataPagamento), "dd/MM/yyyy")}` : ""}${comprovante ? `\nComprovante: ${comprovante}` : ""}${transactionId ? `\nLançamento financeiro vinculado: ${transactionId}` : ""}${observacao ? `\nObservações: ${observacao}` : ""}\n\nID do documento: ${recordId}`;
      
      const { data, error } = await supabase
        .from("client_requests")
        .insert({
          company_id: companyId,
          user_id: user?.id,
          category: "guia_paga",
          subject: `Guia Paga - ${taxName} (${competence})`,
          message,
          protocol,
          status: "aberta",
        })
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      toast({
        title: t.notificationSent,
        description: t.paymentNotificationSent,
      });
      setPaymentDialog({ open: false, record: null, taxName: "" });
      setComprovanteUrl("");
      setDataPagamentoInput("");
      setObservacaoPagamento("");
      setFinancialTransactionId(null);
      queryClient.invalidateQueries({ queryKey: ["client-requests"] });
      queryClient.invalidateQueries({ queryKey: ["client-tax-documents"] });
      queryClient.invalidateQueries({ queryKey: ["client-tax-records"] });
      queryClient.invalidateQueries({ queryKey: ["client-dp-tax-tasks"] });
      queryClient.invalidateQueries({ queryKey: ["fiscal-overview-tax-docs", companyId] });
      queryClient.invalidateQueries({ queryKey: ["fiscal-overview-dp-tax-tasks", companyId] });
    },
    onError: (error: any) => {
      toast({
        title: t.errorSending,
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // Excluir comprovante anexado
  const deleteReceiptMutation = useMutation({
    mutationFn: async (record: TaxDocumentRecord) => {
      const ref = (record.comprovante_url || "").trim();
      const { error } = await supabase
        .from("company_tax_documents")
        .update({ comprovante_url: null, client_informed_payment: false })
        .eq("id", record.id);
      if (error) throw error;
      if (ref && !/^https?:\/\//i.test(ref)) {
        const path = ref.replace(/^\/+/, "");
        for (const bucket of ["company-documents", "dp-documents"]) {
          await supabase.storage.from(bucket).remove([path]);
        }
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries();
      toast({ title: "Comprovante excluído", description: "Você já pode anexar outro." });
    },
    onError: (error: any) => {
      toast({ title: "Erro ao excluir comprovante", description: error.message, variant: "destructive" });
    },
  });

  // Create recalculation request
  const createRecalcMutation = useMutation({
    mutationFn: async ({ taxName, taxId, message }: { taxName: string; taxId: string; message: string }) => {
      const protocol = `SOL-${format(new Date(), "yyyyMMdd")}-${Math.floor(Math.random() * 100000).toString().padStart(5, "0")}`;
      const fullMessage = `${message || `Solicito recálculo da guia ${taxName}.`}\n\n[DADOS_RECALCULO]\nEmpresa ID: ${companyId}\nImposto ID: ${taxId}`;
      
      const { data, error } = await supabase
        .from("client_requests")
        .insert({
          company_id: companyId,
          user_id: user?.id,
          category: "recalculo_guia",
          subject: `Recálculo de Guia - ${taxName}`,
          message: fullMessage,
          protocol,
          status: "aberto",
        })
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      toast({
        title: t.requestSent,
        description: t.recalcRequestSent,
      });
      setRecalcDialog({ open: false, tax: null });
      setRecalcMessage("");
    },
    onError: (error: any) => {
      toast({
        title: t.errorSending,
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(value);
  };

  const formatCompetence = (anoMes: string) => {
    if (!anoMes) return "";
    const [year, month] = anoMes.split("-");
    return `${month}/${year}`;
  };

  const getGuiaTitleByFilter = () => {
    // If filtering by specific tax ID, get the name from companyTaxes
    if (filterTaxId && companyTaxes?.[0]?.tax_catalog) {
      return `Guias - ${companyTaxes[0].tax_catalog.nome}`;
    }
    switch (filterType) {
      case 'pgdas': return 'Guias - PGDAS';
      case 'inss': return 'Guias - INSS (DCTFWeb)';
      case 'fgts': return 'Guias - FGTS (Digital)';
      default: return 'Guias';
    }
  };

  const normalizeText = (value: string | null | undefined) =>
    (value || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

  const getRecordTaxGroup = (record: TaxDocumentRecord) => {
    const catalog = record.tax_catalog || companyTaxes?.find((tax) => tax.tax_id === record.tax_id)?.tax_catalog;
    const taxLabel = normalizeText(`${catalog?.codigo || ""} ${catalog?.nome || ""} ${catalog?.tipo || ""}`);
    if (taxLabel.includes("fgts")) return "fgts";
    if (taxLabel.includes("inss")) return "inss";
    if (taxLabel.includes("das") || taxLabel.includes("pgdas") || taxLabel.includes("simples") || taxLabel.includes("mei")) return "pgdas";
    return record.tax_id;
  };

  const preferRecord = (current: TaxDocumentRecord, candidate: TaxDocumentRecord) => {
    const currentHasGuide = !!current.guia_url;
    const candidateHasGuide = !!candidate.guia_url;
    if (!currentHasGuide && candidateHasGuide) return candidate;
    if (currentHasGuide && !candidateHasGuide) return current;

    const currentIsTask = current.id.startsWith("task-");
    const candidateIsTask = candidate.id.startsWith("task-");
    if (currentIsTask && !candidateIsTask) return candidate;
    if (!currentIsTask && candidateIsTask) return current;

    return new Date(candidate.created_at).getTime() > new Date(current.created_at).getTime() ? candidate : current;
  };

  // Get records for current tax type (merge official docs with DP-attached tasks) without duplicating FGTS/INSS by competence.
  const combinedRecords = [...(taxRecords || []), ...(dpTaskRecords || [])].reduce<TaxDocumentRecord[]>((acc, record) => {
    const key = `${record.competences?.ano_mes || record.competence_id || "sem-competencia"}:${getRecordTaxGroup(record)}`;
    const existingIndex = acc.findIndex((item) => {
      const itemKey = `${item.competences?.ano_mes || item.competence_id || "sem-competencia"}:${getRecordTaxGroup(item)}`;
      return itemKey === key;
    });

    if (existingIndex === -1) {
      acc.push(record);
    } else {
      acc[existingIndex] = preferRecord(acc[existingIndex], record);
    }

    return acc;
  }, []);

  const filteredRecords = combinedRecords.filter(record => {
    if (!companyTaxes || companyTaxes.length === 0) return false;
    
    // Se estivermos filtrando por um taxId específico vindo do ClienteImpostos.tsx (abas dinâmicas)
    if (filterTaxId) {
      // O activeTab no ClienteImpostos pode ser o UUID do tax_catalog
      return record.tax_id === filterTaxId;
    }
    
    // Fallback: verificar se o imposto pertence à empresa e respeita os filtros de status
    const taxIds = companyTaxes.map(t => t.tax_id);
    const matchesTax = taxIds.includes(record.tax_id);
    
    if (statusFilter === "pendente") {
      return matchesTax && !record.pago && !record.sem_imposto && !record.client_informed_payment;
    } else if (statusFilter === "pago") {
      return matchesTax && (record.pago || record.sem_imposto || record.client_informed_payment);
    }
    return matchesTax;
  }) || [];

  // Calculate stats
  const pendingCount = filteredRecords.filter(r => !r.pago && !r.sem_imposto && !r.client_informed_payment).length;
  // "Em Dia" count includes both paid, sem_imposto and informed
  const paidCount = filteredRecords.filter(r => r.pago || r.sem_imposto || r.client_informed_payment).length;

  if (isLoadingTaxes || isLoadingRecords) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const primaryTax = companyTaxes?.[0];

  const openRecords = filteredRecords.filter(r => !r.pago && !r.sem_imposto && !r.client_informed_payment);
  const openValue = openRecords.reduce((sum, r) => sum + (r.valor_apurado || 0), 0);

  return (
    <div className="space-y-4">
      {/* Resumo */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className={cn("rounded-lg border p-4", theme.border, isDark ? "bg-[#161b22]" : "bg-card")}>
          <p className={cn("text-xs uppercase tracking-wide", theme.textSecondary)}>Guias em aberto</p>
          <p className={cn("text-2xl font-semibold mt-1", openRecords.length > 0 ? "text-red-500" : theme.textPrimary)}>
            {openRecords.length}
          </p>
        </div>
        <div className={cn("rounded-lg border p-4", theme.border, isDark ? "bg-[#161b22]" : "bg-card")}>
          <p className={cn("text-xs uppercase tracking-wide", theme.textSecondary)}>Valor em aberto</p>
          <p className={cn("text-2xl font-semibold mt-1", theme.textPrimary)}>{formatCurrency(openValue)}</p>
        </div>
      </div>

      {/* Filters Row */}

      <div className="py-3">
          <div className="flex flex-wrap items-center gap-4">
            {/* Year Selector */}
            <div className="flex items-center gap-2">
              <span className={cn("text-sm", theme.textSecondary)}>{t.selectYear}</span>
              <Select value={selectedYear} onValueChange={setSelectedYear}>
                <SelectTrigger className={cn("w-24 h-9", theme.selectClass)}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className={isDark ? "bg-[#21262d] border-white/10" : ""}>
                  {[currentYear, currentYear - 1, currentYear - 2].map(year => (
                    <SelectItem key={year} value={year.toString()}>{year}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Status Filter - flat */}
            <div className="flex items-center gap-3">
              <div className="relative">
                <button
                  className={cn(
                    "px-1 py-1 text-xs font-medium transition-colors border-b-2",
                    statusFilter === "pendente"
                      ? "border-[#9b8a54] text-[#c4b478]"
                      : cn("border-transparent", theme.textSecondary, "hover:text-foreground")
                  )}
                  onClick={() => setStatusFilter(statusFilter === "pendente" ? "all" : "pendente")}
                >
                  {t.pendencies}
                  {pendingCount > 0 && (
                    <>
                      <span className="ml-1.5 text-[10px] tabular-nums opacity-80">({pendingCount})</span>
                      <span className="absolute -top-1 -right-1 flex h-2 w-2">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500"></span>
                      </span>
                    </>
                  )}
                </button>
              </div>
              <button
                className={cn(
                  "px-1 py-1 text-xs font-medium transition-colors border-b-2",
                  statusFilter === "pago"
                    ? "border-green-600 text-green-600 dark:text-green-400"
                    : cn("border-transparent", theme.textSecondary, "hover:text-foreground")
                )}
                onClick={() => setStatusFilter(statusFilter === "pago" ? "all" : "pago")}
              >
                {t.upToDate}
                {paidCount > 0 && (
                  <span className="ml-1.5 text-[10px] tabular-nums opacity-80">({paidCount})</span>
                )}
              </button>
            </div>

            {/* Recalculate Button - flat */}
            {primaryTax && (
              <button
                className={cn(
                  "px-1 py-1 text-xs font-medium transition-colors ml-auto border-b-2 border-transparent hover:border-current",
                  theme.textSecondary,
                  "hover:text-foreground"
                )}
                onClick={() => setRecalcDialog({ open: true, tax: primaryTax })}
              >
                {t.recalculate}
              </button>
            )}
          </div>
        </div>

      {/* Unpaid Alert */}
      {pendingCount > 0 && (
        <div className={cn(
          "p-3 rounded-lg border flex items-center gap-3 animate-pulse",
          isDark ? "bg-red-500/10 border-red-500/20 text-red-400" : "bg-red-50 border-red-200 text-red-700"
        )}>
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <p className="text-sm font-medium">{(t as any).taxUnpaidNotification}</p>
        </div>
      )}

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className={cn("border-b", theme.border)}>
                <th className={cn("px-4 py-3 text-left text-sm font-medium", theme.textSecondary)}>Competência</th>
                <th className={cn("px-4 py-3 text-left text-sm font-medium", theme.textSecondary)}>{t.paymentCol}</th>
                <th className={cn("px-4 py-3 text-left text-sm font-medium", theme.textSecondary)}>{(t as any).dueDate || t.dueCol}</th>
                <th className={cn("px-4 py-3 text-left text-sm font-medium", theme.textSecondary)}>{t.value}</th>
                <th className={cn("px-4 py-3 text-center text-sm font-medium", theme.textSecondary)}>Guia</th>
                <th className={cn("px-4 py-3 text-center text-sm font-medium", theme.textSecondary)}>Comprovante</th>
                <th className={cn("px-4 py-3 text-right text-sm font-medium", theme.textSecondary)}>Ações</th>
              </tr>
            </thead>
            <tbody className={cn("divide-y", theme.border)}>
              {filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={7} className={cn("px-4 py-8 text-center", theme.textSecondary)}>
                    <FileText className={cn("h-8 w-8 mx-auto mb-2 opacity-50", theme.textMuted)} />
                    <p>Nenhuma guia lançada para o período</p>
                  </td>
                </tr>
              ) : (
              filteredRecords.map((record) => {
                  const isPaid = record.pago;
                  const isInformed = record.client_informed_payment;
                  const isSemImposto = record.sem_imposto;
                  const hasGuia = !!record.guia_url;
                  
                  const renderStatusBadge = () => {
                    const today = startOfDay(new Date());
                    const tax = companyTaxes?.find(t => t.tax_id === record.tax_id);
                    const dueDay = tax?.vencimento_especifico || tax?.tax_catalog?.vencimento_padrao || 20;
                    const periodicidade = tax?.tax_catalog?.periodicidade || 'mensal';
                    const anoMes = record.competences?.ano_mes;

                    let isOverdue = false;
                    if (anoMes && !record.pago && !record.sem_imposto && !record.client_informed_payment) {
                      const [y, m] = anoMes.split("-").map(Number);
                      let dm = m;
                      if (periodicidade === 'trimestral') dm = Math.ceil(m / 3) * 3;
                      const dueDate = record.data_vencimento
                        ? new Date(`${record.data_vencimento}T00:00:00`)
                        : new Date(y, dm - 1, dueDay);
                      isOverdue = isPast(dueDate) && startOfDay(dueDate) < today;
                    }

                    if (isPaid) {
                      return (
                        <Badge className={isDark 
                          ? "bg-green-500/20 text-green-400 border border-green-500/30" 
                          : "bg-accent text-accent-foreground"
                        }>
                          {t.paid}
                        </Badge>
                      );
                    }
                    
                    if (isInformed) {
                      return (
                        <Badge className={isDark 
                          ? "bg-blue-500/20 text-blue-400 border border-blue-500/30" 
                          : "bg-blue-100 text-blue-700"
                        }>
                          Informado
                        </Badge>
                      );
                    }
                    
                    if (isSemImposto) {
                      return (
                        <Badge className={isDark 
                          ? "bg-gray-500/20 text-gray-400 border border-gray-500/30" 
                          : "bg-muted text-muted-foreground"
                        }>
                          {t.noTax}
                        </Badge>
                      );
                    }
                    
                    if (isOverdue) {
                      return (
                        <button
                          className={cn(
                            "px-2.5 py-0.5 text-xs font-medium rounded-full transition-all bg-red-500 text-white hover:bg-red-600 animate-pulse"
                          )}
                          onClick={(e) => {
                            e.stopPropagation();
                            setPaymentDialog({
                              open: true,
                              record: record,
                              taxName: record.tax_catalog?.nome || "Imposto"
                            });
                          }}
                        >
                          {(t as any).taxOverdue}
                        </button>
                      );
                    }

                    if (hasGuia) {
                      return (
                        <Badge
                          className={isDark
                            ? "bg-amber-500/20 text-amber-400 border border-amber-500/30"
                            : "bg-amber-100 text-amber-800 border border-amber-200"
                          }
                        >
                          A vencer
                        </Badge>
                      );
                    }
                    
                    return (
                      <Badge className={isDark 
                        ? "bg-blue-500/20 text-blue-400 border border-blue-500/30" 
                        : "bg-blue-100 text-blue-700"
                      }>
                        {t.awaiting}
                      </Badge>
                    );
                  };
                  
                  return (
                    <tr key={record.id} className={cn("transition-colors", theme.tableRowHover)}>
                      <td className={cn("px-4 py-3 text-sm font-medium", theme.textPrimary)}>
                        {formatCompetence(record.competences?.ano_mes)}
                      </td>
                      <td className="px-4 py-3">
                        {renderStatusBadge()}
                      </td>
                      <td className="px-4 py-3">
                        {(() => {
                          const anoMes = record.competences?.ano_mes;
                          const tax = companyTaxes?.find(t => t.tax_id === record.tax_id);
                          const dueDay = tax?.vencimento_especifico || tax?.tax_catalog?.vencimento_padrao || 20;
                          const periodicidade = tax?.tax_catalog?.periodicidade || 'mensal';
                          
                          let dueDate: Date;
                          if (record.data_vencimento) {
                            dueDate = new Date(`${record.data_vencimento}T00:00:00`);
                          } else if (anoMes) {
                            const [year, month] = anoMes.split("-").map(Number);
                            let dueMonth = periodicidade === 'trimestral' ? Math.ceil(month / 3) * 3 : month;
                            dueDate = new Date(year, dueMonth - 1, dueDay);
                          } else {
                            // Fallback to record creation date + default days
                            dueDate = new Date(record.created_at);
                            dueDate.setDate(dueDay);
                          }
                          
                          const today = startOfDay(new Date());
                          const dueStart = startOfDay(dueDate);
                          const isOverdue = !record.pago && !record.sem_imposto && !record.client_informed_payment && isPast(dueDate) && dueStart < today;
                          const daysDiff = differenceInDays(dueStart, today);
                          const isExpiringSoon = !record.pago && !record.sem_imposto && !record.client_informed_payment && !isOverdue && daysDiff <= 5 && daysDiff >= 0;

                          return (
                            <div className="flex flex-col">
                              <span className={cn(
                                "text-sm font-medium",
                                isOverdue ? "text-red-500" : isExpiringSoon ? "text-amber-500" : theme.textSecondary
                              )}>
                                {format(dueDate, "dd/MM/yyyy")}
                              </span>
                              {!record.pago && !record.sem_imposto && !record.client_informed_payment && (
                                <span className="text-[10px] opacity-70">
                                  {isOverdue 
                                    ? (t as any).taxOverdueSince.replace("{days}", Math.abs(daysDiff).toString())
                                    : daysDiff === 0 
                                      ? (t as any).taxExpiresToday 
                                      : (t as any).taxExpiresIn.replace("{days}", daysDiff.toString())
                                  }
                                </span>
                              )}
                            </div>
                          );
                        })()}
                      </td>
                      <td className={cn("px-4 py-3 text-sm", theme.textPrimary)}>
                        {record.valor_apurado 
                          ? formatCurrency(record.valor_apurado) 
                          : "-"}
                      </td>
                      <td className="px-4 py-3 text-center">
                        {record.guia_url ? (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 bg-[#9b8a54] hover:bg-[#8a7a48] text-white"
                            onClick={async (e) => {
                              e.stopPropagation();
                              await openStoredFile(record.guia_url!, record.guia_nome || t.downloadCol);
                            }}
                          >
                            <Download className="h-4 w-4" />
                          </Button>
                        ) : (
                          <Button
                            variant="secondary"
                            size="icon"
                            className={cn("h-8 w-8", isDark ? "bg-[#21262d]" : "bg-muted hover:bg-muted/80")}
                            disabled
                          >
                            <Download className="h-4 w-4" />
                          </Button>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center">
                        {record.comprovante_url ? (
                          <div className="relative inline-block">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 bg-green-600 hover:bg-green-700 text-white"
                              onClick={() => openStoredFile(record.comprovante_url!)}
                              title="Ver comprovante"
                            >
                              <FileText className="h-4 w-4" />
                            </Button>
                            <button
                              type="button"
                              title="Excluir comprovante"
                              disabled={deleteReceiptMutation.isPending}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (confirm("Excluir este comprovante? Você poderá anexar outro depois.")) {
                                  deleteReceiptMutation.mutate(record);
                                }
                              }}
                              className="absolute -top-1.5 -right-1.5 h-4 w-4 rounded-full bg-destructive text-destructive-foreground flex items-center justify-center shadow hover:scale-110 transition-transform"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        ) : (
                          <Button
                            variant="secondary"
                            size="icon"
                            className={cn("h-8 w-8", isDark ? "bg-[#21262d]" : "bg-muted hover:bg-muted/80")}
                            disabled
                          >
                            <FileText className="h-4 w-4" />
                          </Button>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {!isSemImposto && (
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8"
                            onClick={() => {
                              setComprovanteUrl(record.comprovante_url || "");
                               setFinancialTransactionId(record.financial_transaction_id || null);
                              setPaymentDialog({
                                open: true,
                                record,
                                taxName: record.tax_catalog?.nome || "Imposto",
                              });
                            }}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />
                            {record.comprovante_url ? "Atualizar comprovante" : "Informar pagamento"}
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

      {/* Payment Dialog */}
      <Dialog
        open={paymentDialog.open}
        onOpenChange={(open) => !open && setPaymentDialog({ open: false, record: null, taxName: "" })}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-accent" />
              {t.informPayment}
            </DialogTitle>
            <DialogDescription>
              {t.confirmPaymentDesc}
            </DialogDescription>
          </DialogHeader>
          
          {paymentDialog.record && (
            <div className="p-4 bg-muted/50 rounded-lg space-y-2">
              <div className="flex justify-between">
                <span className="text-sm text-muted-foreground">{t.guideLabel}:</span>
                <span className="text-sm font-medium">{paymentDialog.taxName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-sm text-muted-foreground">{t.competenceField}:</span>
                <span className="text-sm font-medium">
                  {formatCompetence(paymentDialog.record.competences?.ano_mes)}
                </span>
              </div>
              {paymentDialog.record.valor_apurado && (
                <div className="flex justify-between">
                  <span className="text-sm text-muted-foreground">{t.value}:</span>
                  <span className="text-sm font-medium text-accent">
                    {formatCurrency(paymentDialog.record.valor_apurado)}
                  </span>
                </div>
              )}
            </div>
          )}

          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="tax-data-pagamento">Data do pagamento</Label>
              <Input
                id="tax-data-pagamento"
                type="date"
                value={dataPagamentoInput}
                onChange={(e) => setDataPagamentoInput(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tax-comprovante">Comprovante de pagamento</Label>
              <div className="flex gap-2">
                <Input
                  id="tax-comprovante"
                  placeholder="Anexe o arquivo ou cole o link"
                  value={comprovanteUrl}
                  onChange={(e) => setComprovanteUrl(e.target.value)}
                  className="flex-1"
                />
                <FileUploadButton
                  companyId={companyId}
                  subfolder="comprovantes/impostos"
                  label="Anexar"
                  onUploaded={(url) => setComprovanteUrl(url)}
                />
              </div>
              <p className="text-xs text-muted-foreground">Opcional, mas ajuda o contador a confirmar o pagamento.</p>
            </div>
            <FinancialTransactionLinkField
              companyId={companyId}
              value={financialTransactionId}
              onChange={setFinancialTransactionId}
            />
            <div className="space-y-1.5">
              <Label htmlFor="tax-obs-pagamento">Observações</Label>
              <Textarea
                id="tax-obs-pagamento"
                rows={2}
                value={observacaoPagamento}
                onChange={(e) => setObservacaoPagamento(e.target.value)}
                placeholder="Informações adicionais para o escritório"
              />
            </div>
          </div>

          <DialogFooter>
            <Button 
              variant="outline" 
              onClick={() => setPaymentDialog({ open: false, record: null, taxName: "" })}
            >
              {t.cancel}
            </Button>
            <Button
              className="bg-accent hover:bg-accent/90"
              onClick={() => {
                if (paymentDialog.record) {
                  notifyPaymentMutation.mutate({
                    taxName: paymentDialog.taxName,
                    record: paymentDialog.record,
                    competence: formatCompetence(paymentDialog.record.competences?.ano_mes),
                    valor: paymentDialog.record.valor_apurado,
                    comprovante: comprovanteUrl || undefined,
                    dataPagamento: dataPagamentoInput || undefined,
                    observacao: observacaoPagamento || undefined,
                    transactionId: financialTransactionId,
                  });
                }
              }}
              disabled={notifyPaymentMutation.isPending}
            >
              {notifyPaymentMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <CheckCircle2 className="h-4 w-4 mr-2" />
              )}
              {t.confirmPaymentAction}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Recalc Dialog */}
      <Dialog
        open={recalcDialog.open}
        onOpenChange={(open) => {
          if (!open) {
            setRecalcDialog({ open: false, tax: null });
            setRecalcMessage("");
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <RefreshCw className="h-5 w-5 text-primary" />
              {t.requestRecalc}
            </DialogTitle>
            <DialogDescription>
              {t.recalcDesc}
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4">
            <div className="p-4 bg-muted/50 rounded-lg">
              <p className="text-sm font-medium">
                {recalcDialog.tax?.tax_catalog?.nome}
              </p>
              <p className="text-xs text-muted-foreground">
                Código: {recalcDialog.tax?.tax_catalog?.codigo}
              </p>
            </div>
            
            <div className="space-y-2">
              <label className="text-sm font-medium">
                {t.messageOptional}
              </label>
              <Textarea
                value={recalcMessage}
                onChange={(e) => setRecalcMessage(e.target.value)}
                placeholder={t.recalcPlaceholder}
                rows={3}
              />
            </div>
          </div>

          <DialogFooter>
            <Button 
              variant="outline" 
              onClick={() => {
                setRecalcDialog({ open: false, tax: null });
                setRecalcMessage("");
              }}
            >
              {t.cancel}
            </Button>
            <Button
              onClick={() => {
                if (recalcDialog.tax) {
                  createRecalcMutation.mutate({
                    taxName: recalcDialog.tax.tax_catalog?.nome || "Imposto",
                    taxId: recalcDialog.tax.tax_id,
                    message: recalcMessage,
                  });
                }
              }}
              disabled={createRecalcMutation.isPending}
            >
              {createRecalcMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <RefreshCw className="h-4 w-4 mr-2" />
              )}
              {t.sendRequest2}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
