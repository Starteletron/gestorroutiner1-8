import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useLanguage } from "@/contexts/LanguageContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  CreditCard,
  Check,
  Clock,
  AlertTriangle,
  Loader2,
  Building,
  CalendarDays,
  FileText,
  TrendingDown,
  Wallet,
  Receipt,
  CircleDot,
  FileSpreadsheet,
} from "lucide-react";
import { format, parseISO, addMonths, isBefore } from "date-fns";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { getDateLocale } from "@/lib/date-locale";
import { cn } from "@/lib/utils";
import { useEffect, useRef, useState } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import { type InstallmentDocumentClient } from "@/components/cliente/installments/InstallmentAttachments";
import {
  InstallmentPaymentsTable,
  type DbInstallmentPayment,
} from "@/components/cliente/installments/InstallmentPaymentsTable";
import {
  installmentDocumentCompetence,
  installmentDueDate,
  resolveInstallmentPaymentStatus,
} from "@/lib/installment-status";

interface ClientInstallmentsViewProps {
  companyId: string;
}

interface Installment {
  id: string;
  company_id: string;
  descricao: string;
  orgao: string;
  tipo: string;
  total_parcelas: number;
  parcelas_pagas: number | null;
  valor_parcela: number;
  valor_total: number;
  dia_vencimento: number;
  data_inicio: string;
  status: string;
  numero_processo: string | null;
  observacao: string | null;
}

type InstallmentDocumentsByInstallment = Record<string, InstallmentDocumentClient[]>;

export function ClientInstallmentsView({ companyId }: ClientInstallmentsViewProps) {
  const { isDark, theme } = useClientThemeClasses();
  const { language } = useLanguage();
  const currentYear = new Date().getFullYear();
  const [yearFilter, setYearFilter] = useState<string>(currentYear.toString());
  const [statusFilter, setStatusFilter] = useState<"all" | "pendente" | "pago">("all");
  const [page, setPage] = useState(1);
  const [openItems, setOpenItems] = useState<string[]>([]);
  const listRef = useRef<HTMLDivElement>(null);
  const PAGE_SIZE = 5;

  useEffect(() => {
    setPage(1);
    setOpenItems([]);
  }, [yearFilter, statusFilter, companyId]);

  // Fetch active and overdue installments
  const { data: installments, isLoading } = useQuery({
    queryKey: ["client-installments", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_installments")
        .select("*")
        .eq("company_id", companyId)
        .in("status", ["ativo", "em_atraso"])
        .order("data_inicio");
      
      if (error) throw error;
      return data as Installment[];
    },
    enabled: !!companyId,
  });

  const installmentIds = installments?.map((i) => i.id) || [];

  const { data: installmentDocsByInstallment } = useQuery({
    queryKey: ["client-installment-documents", companyId, installmentIds.join(",")],
    queryFn: async () => {
      if (!companyId || installmentIds.length === 0) return {} as InstallmentDocumentsByInstallment;

      const { data, error } = await supabase
        .from("installment_documents")
        .select(
          `
          id,
          installment_id,
          competence_id,
          tipo,
          nome,
          arquivo_url,
          comprovante_url,
          visibilidade,
          pago,
          data_pagamento,
          data_vencimento,
          competencia_ref,
          valor,

          created_at,
          updated_at,
          enviado_cliente_em,
          client_informed_payment,
          competence:competences(ano_mes)
        `
        )
        .in("installment_id", installmentIds)
        .in("visibilidade", ["ambos", "cliente"])
        .order("updated_at", { ascending: false });

      if (error) throw error;

      const docs = (data || []) as unknown as InstallmentDocumentClient[];

      const extractInstallmentStoragePath = (url: string | null | undefined) => {
        if (!url) return null;
        // Ex: https://.../storage/v1/object/public/installment-files/<PATH>
        const marker = "/installment-files/";
        const idx = url.indexOf(marker);
        if (idx !== -1) return url.slice(idx + marker.length);
        // Some code may store the raw path already
        if (!/^https?:\/\//i.test(url)) {
          return url.startsWith("installment-files/")
            ? url.replace(/^installment-files\//, "")
            : url;
        }
        return null;
      };

      const signedDocs = await Promise.all(
        docs.map(async (d) => {
          const arquivoPath = extractInstallmentStoragePath(d.arquivo_url);
          const comprovantePath = extractInstallmentStoragePath(d.comprovante_url || undefined);

          let client_arquivo_url = d.arquivo_url;
          let client_comprovante_url = d.comprovante_url || undefined;

          if (arquivoPath) {
            const { data: signed } = await supabase.storage
              .from("installment-files")
              .createSignedUrl(arquivoPath, 60 * 60 * 24 * 7);
            if (signed?.signedUrl) client_arquivo_url = signed.signedUrl;
          }

          if (comprovantePath) {
            const { data: signed } = await supabase.storage
              .from("installment-files")
              .createSignedUrl(comprovantePath, 60 * 60 * 24 * 7);
            if (signed?.signedUrl) client_comprovante_url = signed.signedUrl;
          }

          return {
            ...d,
            client_arquivo_url,
            client_comprovante_url,
          };
        })
      );

      return signedDocs.reduce((acc, doc) => {
        const key = doc.installment_id;
        acc[key] = acc[key] ? [...acc[key], doc] : [doc];
        return acc;
      }, {} as InstallmentDocumentsByInstallment);
    },
    enabled: !!companyId && installmentIds.length > 0,
  });

  const { data: installmentPayments = [] } = useQuery({
    queryKey: ["client-installment-payments-all", companyId, installmentIds.join(",")],
    queryFn: async () => {
      if (installmentIds.length === 0) return [] as DbInstallmentPayment[];
      const { data, error } = await supabase
        .from("installment_payments")
        .select("id, installment_id, numero_parcela, valor, data_vencimento, data_pagamento, status, comprovante_url, observacao")
        .in("installment_id", installmentIds)
        .order("numero_parcela");
      if (error) throw error;
      return (data || []) as DbInstallmentPayment[];
    },
    enabled: installmentIds.length > 0,
  });

  const getInstallmentState = (installment: Installment) => {
    const docs = installmentDocsByInstallment?.[installment.id] || [];
    const payments = installmentPayments.filter((payment) => payment.installment_id === installment.id);
    const paidCounter = installment.parcelas_pagas || 0;
    const rows = Array.from({ length: installment.total_parcelas }, (_, index) => {
      const parcelaNum = index + 1;
      const competence = format(addMonths(parseISO(installment.data_inicio), index), "yyyy-MM");
      const document = docs.find((doc) => installmentDocumentCompetence(doc) === competence);
      const payment = payments.find((item) => item.numero_parcela === parcelaNum);
      const status = resolveInstallmentPaymentStatus({
        document,
        payment,
        paidByCounter: !payment && !document && parcelaNum <= paidCounter,
      });
      const dueDate = document?.data_vencimento
        ? parseISO(document.data_vencimento)
        : payment?.data_vencimento
          ? parseISO(payment.data_vencimento)
          : installmentDueDate(installment.data_inicio, parcelaNum, installment.dia_vencimento);
      return { parcelaNum, document, payment, dueDate, ...status };
    });
    const paidCount = rows.filter((row) => row.pago).length;
    const nextOpen = rows.find((row) => !row.pago);
    return {
      rows,
      paidCount,
      pendingCount: installment.total_parcelas - paidCount,
      nextDue: nextOpen?.dueDate || null,
      overdue: !!nextOpen && isBefore(nextOpen.dueDate, new Date()),
    };
  };

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(value);
  };

  const handleGenerateSummary = () => {
    if (!installments || installments.length === 0) return;

    const doc = new jsPDF();
    const now = new Date();
    const dateStr = format(now, "dd/MM/yyyy HH:mm");

    // Header
    doc.setFontSize(20);
    doc.setTextColor(40);
    doc.text("Resumo de Parcelamentos", 14, 22);
    
    doc.setFontSize(10);
    doc.setTextColor(100);
    doc.text(`Gerado em: ${dateStr}`, 14, 30);
    doc.text(`Empresa ID: ${companyId}`, 14, 35);

    // Totals Section
    doc.setDrawColor(200);
    doc.line(14, 40, 196, 40);
    
    doc.setFontSize(12);
    doc.setTextColor(40);
    doc.text("Resumo Financeiro", 14, 50);
    
    doc.setFontSize(10);
    doc.text(`Total de Contratos: ${installments.length}`, 14, 60);
    doc.text(`Valor Mensal Total: ${formatCurrency(valorMensalTotal)}`, 14, 65);
    doc.text(`Saldo Devedor Total: ${formatCurrency(totalRestante)}`, 14, 70);
    doc.text(`Parcelas Pagas: ${totalPagas} de ${totalParcelas}`, 14, 75);
    
    if (totalPendingGuides > 0) {
      doc.setTextColor(200, 100, 0); // Orange for pending guides
      doc.text(`Guias Pendentes de Pagamento: ${totalPendingGuides}`, 14, 80);
      doc.setTextColor(40);
    }

    // Table
    const tableData = installments.map((inst, index) => {
      const state = getInstallmentState(inst);
      const paidCount = state.paidCount;
      const pendingCount = state.pendingCount;
      const remainingValue = pendingCount * inst.valor_parcela;
      
      const docs = installmentDocsByInstallment?.[inst.id] || [];
      const pendingInThis = docs.filter(d => d.arquivo_url && !d.pago && !d.client_informed_payment).length;
      
      return [
        inst.descricao,
        getOrgaoLabel(inst.orgao),
        formatCurrency(inst.valor_parcela),
        `${paidCount}/${inst.total_parcelas}`,
        formatCurrency(remainingValue),
        pendingInThis > 0 ? `${pendingInThis} guia(s) pend.` : "OK"
      ];
    });

    autoTable(doc, {
      startY: 90,
      head: [["Descrição", "Órgão", "Vl. Parcela", "Progresso", "Saldo Restante", "Guias"]],
      body: tableData,
      theme: 'striped',
      headStyles: { fillColor: [59, 130, 246] }, // Primary blue color
      styles: { fontSize: 8 },
    });

    // Footer
    const pageCount = doc.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      doc.setFontSize(8);
      doc.setTextColor(150);
      doc.text(
        `Gestor Routiner - Relatório de Parcelamentos - Página ${i} de ${pageCount}`,
        14,
        doc.internal.pageSize.height - 10
      );
    }

    doc.save(`resumo_parcelamentos_${format(now, "yyyyMMdd")}.pdf`);
  };

  const getNextDueDate = (installment: Installment) => getInstallmentState(installment).nextDue;

  const isOverdue = (installment: Installment) => getInstallmentState(installment).overdue;

  const getOrgaoLabel = (orgao: string) => {
    const labels: Record<string, string> = {
      "PGFN": "Procuradoria Geral da Fazenda Nacional",
      "Prefeitura": "Prefeitura Municipal",
      "SEFAZ": "Secretaria da Fazenda Estadual",
    };
    return labels[orgao] || orgao;
  };

  const getTipoLabel = (tipo: string) => {
    const labels: Record<string, string> = {
      "federal": "Federal",
      "estadual": "Estadual",
      "municipal": "Municipal",
    };
    return labels[tipo] || tipo;
  };

  const getTipoBadgeVariant = (tipo: string) => {
    switch (tipo) {
      case "federal": return "default";
      case "estadual": return "secondary";
      case "municipal": return "outline";
      default: return "outline";
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!installments || installments.length === 0) {
    return (
      <div className={cn(theme.cardClass, "p-6")}>
        <div className="py-12 text-center">
          <CreditCard className={cn("h-12 w-12 mx-auto mb-4", theme.textSecondary)} />
          <p className={cn("text-lg font-medium mb-2", theme.textPrimary)}>
            Nenhum parcelamento ativo
          </p>
          <p className={theme.textSecondary}>
            Sua empresa não possui parcelamentos de impostos ativos no momento.
          </p>
        </div>
      </div>
    );
  }

  // Calculate totals
  const totalRestante = installments.reduce((acc, inst) => {
    const remaining = getInstallmentState(inst).pendingCount;
    return acc + (remaining * inst.valor_parcela);
  }, 0);

  const totalParcelas = installments.reduce((acc, inst) => acc + inst.total_parcelas, 0);
  const totalPagas = installments.reduce((acc, inst) => acc + getInstallmentState(inst).paidCount, 0);
  const parcelasRestantes = totalParcelas - totalPagas;
  
  const overdueInstallments = installments.filter(isOverdue);
  const overdueValue = overdueInstallments.reduce((acc, inst) => acc + inst.valor_parcela, 0);

  const percentPago = totalParcelas > 0 ? (totalPagas / totalParcelas) * 100 : 0;
  const valorMensalTotal = installments.reduce((acc, i) => acc + i.valor_parcela, 0);

  // Calculate pending guides
  const allDocs = Object.values(installmentDocsByInstallment || {}).flat();
  const pendingGuides = allDocs.filter(doc => doc.arquivo_url && !doc.pago && !doc.client_informed_payment);
  const totalPendingGuides = pendingGuides.length;
  const pendingGuidesValue = pendingGuides.reduce((acc, doc) => {
    const inst = installments.find((i) => i.id === doc.installment_id);
    return acc + (inst?.valor_parcela || 0);
  }, 0);

  const years = Array.from(
    new Set([
      currentYear,
      ...installments.map((i) => (i.data_inicio ? Number(i.data_inicio.slice(0, 4)) : currentYear)),
      ...installments.map((i) => {
        const start = i.data_inicio ? parseISO(i.data_inicio) : new Date();
        return addMonths(start, Math.max(i.total_parcelas - 1, 0)).getFullYear();
      }),
    ])
  ).sort((a, b) => b - a);

  const totalPages = Math.max(1, Math.ceil(installments.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedInstallments = installments.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const goToPage = (p: number) => {
    setPage(p);
    setOpenItems([]);
    listRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };



  return (
    <div className="space-y-6">
      {/* Hero section removed per user request */}

      {/* Mini KPIs - flat, sem fundo nem bordas */}
      <div className={cn(
        "grid gap-px grid-cols-2 lg:grid-cols-4 border-y",
        isDark ? "border-white/10 bg-white/5" : "border-border bg-border"
      )}>
        <div className={cn("p-4", isDark ? "bg-[#050505]" : "bg-background")}>
          <div className="flex items-center gap-2 mb-1">
            <FileText className={cn("h-3.5 w-3.5", totalPendingGuides > 0 ? "text-amber-500" : theme.textSecondary)} />
            <span className={cn("text-xs", totalPendingGuides > 0 ? "text-amber-500" : theme.textSecondary)}>Guias em aberto</span>
          </div>
          <div className={cn("text-2xl font-semibold", totalPendingGuides > 0 ? "text-amber-500" : theme.textPrimary)}>
            {totalPendingGuides}
          </div>
        </div>

        <div className={cn("p-4", isDark ? "bg-[#050505]" : "bg-background")}>
          <div className="flex items-center gap-2 mb-1">
            <AlertTriangle className={cn("h-3.5 w-3.5", pendingGuidesValue > 0 ? "text-amber-500" : theme.textSecondary)} />
            <span className={cn("text-xs", pendingGuidesValue > 0 ? "text-amber-500" : theme.textSecondary)}>Valor em aberto</span>
          </div>
          <div className={cn("text-2xl font-semibold", pendingGuidesValue > 0 ? "text-amber-500" : theme.textPrimary)}>
            {formatCurrency(pendingGuidesValue)}
          </div>
        </div>

        <div className={cn("p-4", isDark ? "bg-[#050505]" : "bg-background")}>
          <div className="flex items-center gap-2 mb-1">
            <CalendarDays className={cn("h-3.5 w-3.5", theme.textSecondary)} />
            <span className={cn("text-xs", theme.textSecondary)}>Parcela mensal</span>
          </div>
          <div className={cn("text-2xl font-semibold", theme.textPrimary)}>{formatCurrency(valorMensalTotal)}</div>
        </div>

        <div className={cn("p-4", isDark ? "bg-[#050505]" : "bg-background")}>
          <div className="flex items-center gap-2 mb-1">
            <Receipt className={cn("h-3.5 w-3.5", theme.textSecondary)} />
            <span className={cn("text-xs", theme.textSecondary)}>Saldo devedor</span>
          </div>
          <div className={cn("text-2xl font-semibold", theme.textPrimary)}>{formatCurrency(totalRestante)}</div>
          <div className={cn("text-[11px] mt-0.5", theme.textSecondary)}>{parcelasRestantes} parcelas restantes</div>
        </div>
      </div>

      {/* Filtros */}
      <div className="flex flex-wrap items-center gap-3">
        <Select value={yearFilter} onValueChange={setYearFilter}>
          <SelectTrigger className="w-[140px] h-9">
            <SelectValue placeholder="Ano" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os anos</SelectItem>
            {years.map((y) => (
              <SelectItem key={y} value={y.toString()}>
                {y}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as "all" | "pendente" | "pago")}>
          <SelectTrigger className="w-[170px] h-9">
            <SelectValue placeholder="Situação" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas as parcelas</SelectItem>
            <SelectItem value="pendente">Pendências</SelectItem>
            <SelectItem value="pago">Pagas</SelectItem>
          </SelectContent>
        </Select>
      </div>


      {totalPendingGuides > 0 && (
        <div className={cn(
          "p-4 rounded-lg border flex items-start gap-4 animate-in fade-in slide-in-from-top-4 duration-500",
          isDark ? "bg-amber-500/10 border-amber-500/20" : "bg-amber-50 border-amber-200"
        )}>
          <div className="bg-amber-500 rounded-full p-2 shrink-0">
            <FileText className="h-5 w-5 text-white" />
          </div>
          <div className="flex-1">
            <h4 className={cn("font-semibold text-sm", isDark ? "text-amber-400" : "text-amber-800")}>
              Atenção: Guias anexadas aguardando pagamento
            </h4>
            <p className={cn("text-xs mt-1 leading-relaxed", isDark ? "text-amber-400/80" : "text-amber-700")}>
              Existem {totalPendingGuides} guias de parcelamento disponíveis para download que ainda não tiveram o pagamento confirmado. 
              Baixe as guias abaixo e, após pagar, clique em "Informar Pagamento".
            </p>
          </div>
        </div>
      )}

      {/* Lista de Contratos - estilo extrato bancário */}
      <div ref={listRef}>
        <div className="flex items-center justify-between mb-4 bg-muted/30 p-4 rounded-lg border border-border/50">
          <div>
            <h3 className={cn("text-sm font-semibold uppercase tracking-wider", theme.textSecondary)}>
              Meus contratos
            </h3>
            <p className="text-xs text-muted-foreground mt-1">Visualize e exporte o resumo de seus parcelamentos</p>
          </div>
          <button
            onClick={handleGenerateSummary}
            className={cn(
              "flex items-center gap-2 text-sm font-medium px-4 py-2 rounded-full transition-all shadow-sm hover:shadow-md",
              isDark 
                ? "bg-primary text-primary-foreground hover:bg-primary/90" 
                : "bg-primary text-primary-foreground hover:bg-primary/90"
            )}
          >
            <FileSpreadsheet className="h-4 w-4" />
            Exportar PDF
          </button>
        </div>
        <Accordion type="multiple" value={openItems} onValueChange={setOpenItems} className="space-y-3">
          {pagedInstallments.map((installment) => {
            const installmentState = getInstallmentState(installment);
            const paidCount = installmentState.paidCount;
            const pendingCount = installmentState.pendingCount;
            const progress = (paidCount / installment.total_parcelas) * 100;
            const nextDue = installmentState.nextDue;
            const overdue = installmentState.overdue;
            const valorRestante = pendingCount * installment.valor_parcela;
            const isQuitado = pendingCount === 0;

            return (
              <AccordionItem
                key={installment.id}
                value={installment.id}
                className={cn(
                  "border-b px-1 md:px-2 transition-colors",
                  isDark ? "border-white/10" : "border-border"
                )}
              >
                <AccordionTrigger className="hover:no-underline py-4">
                  <div className="flex items-center gap-4 text-left w-full pr-2">
                    {/* Ícone - sem fundo */}
                    <div className="h-8 w-8 flex items-center justify-center shrink-0">
                      {isQuitado ? (
                        <Check className={cn("h-5 w-5", theme.successText)} />
                      ) : overdue ? (
                        <AlertTriangle className="h-5 w-5 text-red-500" />
                      ) : (
                        <Building className={cn("h-5 w-5", theme.accent)} />
                      )}
                    </div>

                    {/* Descrição */}
                    <div className="flex-1 min-w-0">
                      <div className={cn("font-semibold truncate", theme.textPrimary)}>
                        {installment.descricao}
                      </div>
                      <div className={cn("text-xs flex items-center gap-2 mt-0.5", theme.textSecondary)}>
                        <span>{installment.orgao}</span>
                        <span>·</span>
                        <span className="capitalize">{getTipoLabel(installment.tipo)}</span>
                        {nextDue && !isQuitado && (
                          <>
                            <span>·</span>
                            <span className={overdue ? theme.errorText : ""}>
                              Próx. {format(nextDue, "dd/MM/yyyy")}
                            </span>
                          </>
                        )}
                      </div>
                      <div className="mt-2 flex items-center gap-2">
                        <div className={cn(
                          "h-1.5 flex-1 rounded-full overflow-hidden",
                          isDark ? "bg-white/10" : "bg-muted"
                        )}>
                          <div
                            className={cn(
                              "h-full rounded-full transition-all",
                              isQuitado ? "bg-green-500" : overdue ? "bg-red-500" : "bg-primary"
                            )}
                            style={{ width: `${Math.min(Math.max(progress, 0), 100)}%` }}
                          />
                        </div>
                        <span className={cn("text-[10px] tabular-nums shrink-0", theme.textSecondary)}>
                          {paidCount} de {installment.total_parcelas} parcelas pagas
                        </span>
                      </div>
                    </div>

                    {/* Valor */}
                    <div className="text-right shrink-0 hidden sm:block">
                      <div className={cn("font-semibold tabular-nums", theme.textPrimary)}>
                        {formatCurrency(installment.valor_parcela)}
                      </div>
                      <div className={cn("text-xs mt-0.5", theme.textSecondary)}>
                        /mês · {paidCount}/{installment.total_parcelas}
                      </div>
                    </div>


                    {/* Status - flat texto colorido */}
                    <span className={cn(
                      "shrink-0 text-[11px] font-medium uppercase tracking-wider",
                      isQuitado
                        ? theme.successText
                        : overdue
                          ? theme.errorText
                          : theme.textSecondary
                    )}>
                      {isQuitado ? "Quitado" : overdue ? "Atrasado" : "Ativo"}
                    </span>
                  </div>
                </AccordionTrigger>
                <AccordionContent className="pt-2 pb-5">
                  <div className="space-y-5">
                    {/* Resumo financeiro - flat */}
                    <div className={cn(
                      "border-y divide-x grid grid-cols-2 md:grid-cols-4",
                      isDark ? "border-white/10 divide-white/10" : "border-border divide-border"
                    )}>
                      <div className="p-4">
                        <div className={cn("text-xs", theme.textSecondary)}>Parcela</div>
                        <div className={cn("text-lg font-semibold tabular-nums mt-1", theme.textPrimary)}>
                          {formatCurrency(installment.valor_parcela)}
                        </div>
                      </div>
                      <div className="p-4">
                        <div className={cn("text-xs", theme.textSecondary)}>Saldo restante</div>
                        <div className={cn("text-lg font-semibold tabular-nums mt-1", theme.accent)}>
                          {formatCurrency(valorRestante)}
                        </div>
                      </div>
                      <div className="p-4">
                        <div className={cn("text-xs", theme.textSecondary)}>Próx. vencimento</div>
                        <div className={cn("text-lg font-semibold mt-1", overdue ? theme.errorText : theme.textPrimary)}>
                          {nextDue ? format(nextDue, "dd/MM/yy") : "—"}
                        </div>
                      </div>
                      <div className="p-4">
                        <div className={cn("text-xs", theme.textSecondary)}>Valor original</div>
                        <div className={cn("text-lg font-semibold tabular-nums mt-1", theme.textPrimary)}>
                          {formatCurrency(installment.valor_total)}
                        </div>
                      </div>
                    </div>

                    {/* Cronograma de parcelas (mini-dots) */}
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className={cn("text-xs font-medium", theme.textSecondary)}>
                          Cronograma de parcelas
                        </span>
                        <span className={cn("text-xs tabular-nums", theme.textSecondary)}>
                          {paidCount} pagas · {pendingCount} pendentes
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {installmentState.rows.map((row, idx) => {
                          const paid = row.pago;
                          const isNext = !paid && installmentState.rows.slice(0, idx).every((previous) => previous.pago);
                          return (
                            <div
                              key={idx}
                              title={`Parcela ${idx + 1}`}
                              className={cn(
                                "h-2 flex-1 min-w-[8px] max-w-[20px] rounded-full transition-all",
                                paid
                                  ? "bg-green-500"
                                  : isNext
                                    ? overdue
                                      ? "bg-red-500"
                                      : "bg-primary"
                                    : (isDark ? "bg-white/10" : "bg-muted")
                              )}
                            />
                          );
                        })}
                      </div>
                      <div className="mt-2 flex items-center gap-3 text-[10px]">
                        <span className="flex items-center gap-1">
                          <CircleDot className="h-2.5 w-2.5 text-green-500" />
                          <span className={theme.textSecondary}>Paga</span>
                        </span>
                        <span className="flex items-center gap-1">
                          <CircleDot className={cn("h-2.5 w-2.5", overdue ? "text-red-500" : "text-primary")} />
                          <span className={theme.textSecondary}>Próxima</span>
                        </span>
                        <span className="flex items-center gap-1">
                          <CircleDot className={cn("h-2.5 w-2.5", isDark ? "text-white/30" : "text-muted-foreground")} />
                          <span className={theme.textSecondary}>Futura</span>
                        </span>
                      </div>
                    </div>

                    {/* Detalhes do contrato - faixa de informações */}
                    <div className={cn(
                      "grid grid-cols-2 md:grid-cols-4 gap-px border-y",
                      isDark ? "border-white/10 bg-white/5" : "border-border bg-border"
                    )}>
                      <div className={cn("p-3", isDark ? "bg-[#050505]" : "bg-background")}>
                        <div className={cn("text-[10px] uppercase tracking-wider", theme.textSecondary)}>Órgão</div>
                        <div className={cn("text-sm font-medium mt-1", theme.textPrimary)}>{getOrgaoLabel(installment.orgao)}</div>
                      </div>
                      <div className={cn("p-3", isDark ? "bg-[#050505]" : "bg-background")}>
                        <div className={cn("text-[10px] uppercase tracking-wider", theme.textSecondary)}>Dia de vencimento</div>
                        <div className={cn("text-sm font-medium mt-1", theme.textPrimary)}>Todo dia {installment.dia_vencimento}</div>
                      </div>
                      <div className={cn("p-3", isDark ? "bg-[#050505]" : "bg-background")}>
                        <div className={cn("text-[10px] uppercase tracking-wider", theme.textSecondary)}>Início</div>
                        <div className={cn("text-sm font-medium mt-1", theme.textPrimary)}>
                          {format(parseISO(installment.data_inicio), "dd/MM/yyyy", { locale: getDateLocale(language) })}
                        </div>
                      </div>
                      <div className={cn("p-3", isDark ? "bg-[#050505]" : "bg-background")}>
                        <div className={cn("text-[10px] uppercase tracking-wider", theme.textSecondary)}>Processo</div>
                        <div className={cn("text-sm font-medium font-mono mt-1 break-all", theme.textPrimary)}>
                          {installment.numero_processo || "—"}
                        </div>
                      </div>
                    </div>

                    {/* Observação - flat */}
                    {installment.observacao && (
                      <div className={cn(
                        "py-3 border-l-2 pl-4",
                        isDark ? "border-primary/60" : "border-primary"
                      )}>
                        <div className={cn("text-xs uppercase tracking-wider mb-1", theme.textSecondary)}>Observações</div>
                        <p className={cn("text-sm", theme.textPrimary)}>{installment.observacao}</p>
                      </div>
                    )}

                    {/* Parcelas, guias e comprovantes */}
                    <div className="pt-2">
                      <h4 className={cn("text-sm font-semibold", theme.textPrimary)}>
                        Parcelas, guias e comprovantes
                      </h4>
                      <p className={cn("text-xs mt-0.5 mb-3", theme.textSecondary)}>
                        Baixe a guia e informe o pagamento com o comprovante.
                      </p>
                      <InstallmentPaymentsTable
                        installment={installment}
                        documents={installmentDocsByInstallment?.[installment.id] || []}
                        isDark={isDark}
                        theme={theme}
                        statusFilter={statusFilter}
                        yearFilter={yearFilter}
                        payments={installmentPayments.filter((payment) => payment.installment_id === installment.id)}
                      />
                    </div>



                    {/* Status footer - flat */}
                    {isQuitado ? (
                      <div className="flex items-center gap-2 py-2">
                        <Check className={cn("h-4 w-4", theme.successText)} />
                        <span className={cn("text-sm font-medium", theme.successText)}>Parcelamento quitado</span>
                      </div>
                    ) : overdue ? (
                      <div className="flex items-center gap-2 py-2">
                        <AlertTriangle className={cn("h-4 w-4", theme.errorText)} />
                        <span className={cn("text-sm font-medium", theme.errorText)}>
                          Parcela vencida — entre em contato
                        </span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 py-2">
                        <Clock className={cn("h-4 w-4", theme.accent)} />
                        <span className={cn("text-sm font-medium", theme.accent)}>
                          Próxima parcela em {format(nextDue!, "dd 'de' MMMM", { locale: getDateLocale(language) })}
                        </span>
                      </div>
                    )}
                  </div>
                </AccordionContent>
              </AccordionItem>
            );
          })}
        </Accordion>

        {totalPages > 1 && (
          <div className="mt-4 flex flex-col items-center gap-2">
            <Pagination>
              <PaginationContent>
                <PaginationItem>
                  <PaginationPrevious
                    href="#"
                    aria-disabled={safePage === 1}
                    className={safePage === 1 ? "pointer-events-none opacity-50" : ""}
                    onClick={(e) => {
                      e.preventDefault();
                      if (safePage > 1) goToPage(safePage - 1);
                    }}
                  />
                </PaginationItem>
                {Array.from({ length: totalPages }).map((_, idx) => (
                  <PaginationItem key={idx}>
                    <PaginationLink
                      href="#"
                      isActive={safePage === idx + 1}
                      onClick={(e) => {
                        e.preventDefault();
                        goToPage(idx + 1);
                      }}
                    >
                      {idx + 1}
                    </PaginationLink>
                  </PaginationItem>
                ))}
                <PaginationItem>
                  <PaginationNext
                    href="#"
                    aria-disabled={safePage === totalPages}
                    className={safePage === totalPages ? "pointer-events-none opacity-50" : ""}
                    onClick={(e) => {
                      e.preventDefault();
                      if (safePage < totalPages) goToPage(safePage + 1);
                    }}
                  />
                </PaginationItem>
              </PaginationContent>
            </Pagination>
            <p className={cn("text-xs", theme.textSecondary)}>
              Mostrando {pagedInstallments.length} de {installments.length} contratos
            </p>
          </div>
        )}
      </div>

    </div>
  );
}