import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { useMediaViewer } from "@/components/ui/MediaViewer";
import { resolveStorageUrl } from "@/lib/storage-urls";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FileUploadButton } from "@/components/app/fiscal/FileUploadButton";
import { CheckCircle2, Download, FileText, Loader2, X } from "lucide-react";
import { addMonths, differenceInDays, format, getDaysInMonth, parseISO, setDate, startOfDay } from "date-fns";
import { cn } from "@/lib/utils";
import type { InstallmentDocumentClient } from "@/components/cliente/installments/InstallmentAttachments";
import {
  invalidateInstallmentQueries,
  installmentDocumentCompetence,
  resolveInstallmentPaymentStatus,
} from "@/lib/installment-status";
import { FinancialTransactionLinkField } from "@/components/cliente/FinancialTransactionLinkField";

type ThemeLike = {
  textPrimary: string;
  textSecondary: string;
  cardClass: string;
  accent: string;
  border: string;
  tableRowHover?: string;
};

export type InstallmentLike = {
  id: string;
  company_id: string;
  descricao: string;
  total_parcelas: number;
  parcelas_pagas?: number | null;
  valor_parcela: number;
  dia_vencimento?: number | null;
  data_inicio?: string | null;
};

interface InstallmentPaymentRow {
  key: string;
  paymentId: string | null;
  documentId: string | null;
  parcelaNum: number;
  competencia: string; // yyyy-MM
  dueDate: Date;
  valor: number;
  pago: boolean;
  informado: boolean;
  guiaUrl: string | null;
  guiaNome: string | null;
  comprovanteUrl: string | null;
  dataPagamento: string | null;
  financialTransactionId: string | null;
}

export interface DbInstallmentPayment {
  id: string;
  installment_id: string;
  numero_parcela: number;
  valor: number | null;
  data_vencimento: string | null;
  data_pagamento: string | null;
  status: string | null;
  comprovante_url: string | null;
  observacao: string | null;
  financial_transaction_id?: string | null;
  guia_url?: string | null;
  file_url?: string | null;
}

const formatCurrency = (value: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value || 0);

const formatCompetence = (anoMes: string) => {
  const [y, m] = anoMes.split("-");
  if (!y || !m) return anoMes;
  return `${m}/${y}`;
};

export function InstallmentPaymentsTable({
  installment,
  documents,
  isDark,
  theme,
  statusFilter = "all",
  yearFilter = "all",
  payments: providedPayments,
}: {
  installment: InstallmentLike;
  documents: InstallmentDocumentClient[];
  isDark: boolean;
  theme: ThemeLike;
  statusFilter?: "all" | "pendente" | "pago";
  yearFilter?: string;
  payments?: DbInstallmentPayment[];
}) {
  const { user } = useAuth();
  const { toast } = useToast();
  const { openMedia } = useMediaViewer();
  const queryClient = useQueryClient();

  const [dialogRow, setDialogRow] = useState<InstallmentPaymentRow | null>(null);
  const [comprovanteUrl, setComprovanteUrl] = useState("");
  const [dataPagamentoInput, setDataPagamentoInput] = useState("");
  const [observacaoPagamento, setObservacaoPagamento] = useState("");
  const [financialTransactionId, setFinancialTransactionId] = useState<string | null>(null);

  const { data: queriedPayments } = useQuery({
    queryKey: ["client-installment-payments", installment.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("installment_payments")
        .select(
          "id, installment_id, numero_parcela, valor, data_vencimento, data_pagamento, status, comprovante_url, observacao, financial_transaction_id, guia_url, file_url"
        )
        .eq("installment_id", installment.id)
        .order("numero_parcela");
      if (error) throw error;
      return (data || []) as DbInstallmentPayment[];
    },
    enabled: !!installment.id && providedPayments === undefined,
  });
  const payments = providedPayments ?? queriedPayments;

  const rows = useMemo<InstallmentPaymentRow[]>(() => {
    const dueDay = installment.dia_vencimento || 20;
    const paidCount = installment.parcelas_pagas || 0;
    const startDate = installment.data_inicio ? parseISO(installment.data_inicio) : null;

    const docByCompetence = new Map<string, InstallmentDocumentClient>();
    const docById = new Map<string, InstallmentDocumentClient>();
    (documents || []).forEach((d) => {
      if (d.id) docById.set(d.id, d);
      const anoMes = installmentDocumentCompetence(d);
      if (anoMes && !docByCompetence.has(anoMes)) docByCompetence.set(anoMes, d);
      if (d.competencia_ref && !docByCompetence.has(d.competencia_ref)) {
        docByCompetence.set(d.competencia_ref, d);
      }
      if (d.data_vencimento) {
        const dueComp = d.data_vencimento.slice(0, 7);
        if (dueComp && !docByCompetence.has(dueComp)) {
          docByCompetence.set(dueComp, d);
        }
      }
    });

    const buildRow = (
      parcelaNum: number,
      dueDate: Date,
      valor: number,
      payment: DbInstallmentPayment | null,
      competenciaOverride?: string
    ): InstallmentPaymentRow => {
      // A referência (competência) segue a ordem cronológica do contrato: cada
      // parcela ocupa exatamente um mês, sem pular nem repetir.
      const competencia = competenciaOverride || format(dueDate, "yyyy-MM");
      // Procura documento por competência calculada, competência do vencimento original, ou pelo índice da parcela
      let doc = docByCompetence.get(competencia) || null;
      if (!doc && format(dueDate, "yyyy-MM") !== competencia) {
        doc = docByCompetence.get(format(dueDate, "yyyy-MM")) || null;
      }
      if (!doc && payment?.id && docById.has(payment.id)) {
        doc = docById.get(payment.id) || null;
      }
      if (!doc && documents && documents.length > 0) {
        // Fallback: se o documento tem o número da parcela no nome ("Parcela X" ou "X/total")
        doc = (documents.find((d) => {
          const name = (d.nome || "").toLowerCase();
          return (
            name.includes(`parcela ${parcelaNum}`) ||
            name.includes(`parcela ${String(parcelaNum).padStart(2, "0")}`) ||
            name.includes(`${parcelaNum}/${installment.total_parcelas}`)
          );
        }) as InstallmentDocumentClient | undefined) || null;
      }

      const paidByCounter = !payment && parcelaNum <= paidCount;
      const { pago, informado } = resolveInstallmentPaymentStatus({
        document: doc,
        payment,
        paidByCounter,
      });

      // Vencimentos salvos/anexados só podem ajustar o dia dentro do mês da
      // parcela. Datas de outro mês são ignoradas para não deslocar a sequência.
      const candidateDue = doc?.data_vencimento ? parseISO(doc.data_vencimento) : dueDate;
      const effectiveDueDate =
        format(candidateDue, "yyyy-MM") === competencia ? candidateDue : dueDate;
      const effectiveValor =
        doc?.valor != null ? Number(doc.valor) : valor || installment.valor_parcela;

      const resolvedGuiaUrl =
        payment?.guia_url ||
        payment?.file_url ||
        doc?.client_arquivo_url ||
        doc?.arquivo_url ||
        null;

      return {
        key: payment?.id || doc?.id || `${installment.id}-${parcelaNum}`,
        paymentId: payment?.id || null,
        documentId: doc?.id || null,
        parcelaNum,
        competencia,
        dueDate: effectiveDueDate,
        valor: effectiveValor,

        pago,
        informado: informado && !pago,
        guiaUrl: resolvedGuiaUrl,
        guiaNome: doc?.nome || null,
        comprovanteUrl:
          payment?.comprovante_url ||
          doc?.client_comprovante_url ||
          doc?.comprovante_url ||
          null,
        dataPagamento: payment?.data_pagamento || doc?.data_pagamento || null,
        financialTransactionId: payment?.financial_transaction_id || null,
      };
    };


    if (!startDate) {
      return (payments || []).map((payment) => {
        const dueDate = payment.data_vencimento ? parseISO(payment.data_vencimento) : new Date();
        return buildRow(
          payment.numero_parcela,
          dueDate,
          payment.valor ?? installment.valor_parcela,
          payment
        );
      });
    }

    // Uma parcela pode ter um registro salvo antes das demais (por exemplo, ao
    // anexar seu comprovante). Mescle esses registros com o cronograma completo
    // em vez de substituir a lista inteira somente pelas parcelas já persistidas.
    const paymentByNumber = new Map(
      (payments || []).map((payment) => [payment.numero_parcela, payment])
    );

    return Array.from({ length: installment.total_parcelas }).map((_, idx) => {
      const parcelaNum = idx + 1;
      const payment = paymentByNumber.get(parcelaNum) || null;
      const scheduled = addMonths(startDate, idx);
      const competencia = format(scheduled, "yyyy-MM");
      const fallbackDue = setDate(scheduled, Math.min(dueDay, getDaysInMonth(scheduled)));
      const savedDue = payment?.data_vencimento ? parseISO(payment.data_vencimento) : null;
      // O vencimento salvo só vale se pertencer ao mês da parcela; caso contrário
      // a sequência mensal pularia ou repetiria referências.
      const dueDate =
        savedDue && format(savedDue, "yyyy-MM") === competencia ? savedDue : fallbackDue;

      return buildRow(
        parcelaNum,
        dueDate,
        payment?.valor ?? installment.valor_parcela,
        payment,
        competencia
      );
    });

  }, [payments, documents, installment]);

  const filteredRows = useMemo(() => {
    let list = rows;
    if (yearFilter !== "all") list = list.filter((r) => r.competencia.startsWith(yearFilter));
    if (statusFilter === "pago") return list.filter((r) => r.pago);
    if (statusFilter === "pendente") return list.filter((r) => !r.pago);
    return list;
  }, [rows, statusFilter, yearFilter]);

  const openFile = async (url: string, title: string) => {
    const resolved = await resolveStorageUrl(url, "installment-files");
    openMedia(resolved || url, title);
  };

  const saveUploadedProofMutation = useMutation({
    mutationFn: async ({ row, url }: { row: InstallmentPaymentRow; url: string }) => {
      if (row.paymentId) {
        const { data, error } = await supabase
          .from("installment_payments")
          .update({ comprovante_url: url })
          .eq("id", row.paymentId)
          .select("id")
          .single();
        if (error) throw error;
        if (!data) throw new Error("Não foi possível vincular o comprovante à parcela.");
      } else {
        const { error } = await supabase
          .from("installment_payments")
          .upsert(
            {
              installment_id: installment.id,
              numero_parcela: row.parcelaNum,
              valor: row.valor,
              data_vencimento: format(row.dueDate, "yyyy-MM-dd"),
              status: "pendente",
              comprovante_url: url,
            },
            { onConflict: "installment_id,numero_parcela" }
          );
        if (error) throw error;
      }

      if (row.documentId) {
        const { error } = await supabase
          .from("installment_documents")
          .update({ comprovante_url: url })
          .eq("id", row.documentId);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      void invalidateInstallmentQueries(queryClient);
      toast({
        title: "Comprovante anexado",
        description: "O arquivo já foi vinculado a esta parcela.",
      });
    },
    onError: (error: Error) => {
      setComprovanteUrl("");
      toast({
        title: "Erro ao anexar comprovante",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const deleteProofMutation = useMutation({
    mutationFn: async (row: InstallmentPaymentRow) => {
      if (row.paymentId) {
        const { error } = await supabase
          .from("installment_payments")
          .update({ comprovante_url: null })
          .eq("id", row.paymentId);
        if (error) throw error;
      }
      if (row.documentId) {
        const { error } = await supabase
          .from("installment_documents")
          .update({ comprovante_url: null })
          .eq("id", row.documentId);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      void invalidateInstallmentQueries(queryClient);
      setComprovanteUrl("");
      toast({
        title: "Comprovante removido",
        description: "Você já pode anexar outro arquivo nesta parcela.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Erro ao remover comprovante",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const confirmDeleteProof = (row: InstallmentPaymentRow) => {
    if (confirm("Excluir este comprovante? Você poderá anexar outro depois.")) {
      deleteProofMutation.mutate(row);
    }
  };



  const informPaymentMutation = useMutation({
    mutationFn: async ({
      row,
      comprovante,
      dataPagamento,
      observacao,
      transactionId,
    }: {
      row: InstallmentPaymentRow;
      comprovante?: string;
      dataPagamento?: string;
      observacao?: string;
      transactionId?: string | null;
    }) => {
      if (row.paymentId) {
        const { error } = await supabase
          .from("installment_payments")
          .update({
            status: "informado",
            ...(comprovante ? { comprovante_url: comprovante } : {}),
            ...(dataPagamento ? { data_pagamento: dataPagamento } : {}),
            ...(observacao ? { observacao } : {}),
            financial_transaction_id: transactionId || null,
          })
          .eq("id", row.paymentId);
        if (error) throw error;
      } else {
        // Ainda não existe registro da parcela: cria já com o comprovante
        const { error } = await supabase
          .from("installment_payments")
          .upsert(
            {
              installment_id: installment.id,
              numero_parcela: row.parcelaNum,
              valor: row.valor,
              data_vencimento: format(row.dueDate, "yyyy-MM-dd"),
              status: "informado",
              comprovante_url: comprovante || null,
              data_pagamento: dataPagamento || null,
              observacao: observacao || null,
              financial_transaction_id: transactionId || null,
            },
            { onConflict: "installment_id,numero_parcela" }
          );
        if (error) throw error;
      }

      if (row.documentId) {
        const { error } = await supabase
          .from("installment_documents")
          .update({
            client_informed_payment: true,
            ...(comprovante ? { comprovante_url: comprovante } : {}),
            ...(dataPagamento ? { data_pagamento: dataPagamento } : {}),
          })
          .eq("id", row.documentId);
        if (error) throw error;
      }

      const protocol = `SOL-${format(new Date(), "yyyyMMdd")}-${Math.floor(Math.random() * 100000)
        .toString()
        .padStart(5, "0")}`;
      const competencia = formatCompetence(row.competencia);
      const message = `Informo que realizei o pagamento da parcela ${row.parcelaNum}/${installment.total_parcelas} do parcelamento ${installment.descricao} (competência ${competencia}) no valor de ${formatCurrency(
        row.valor
      )}.${dataPagamento ? `\nData do pagamento: ${format(parseISO(dataPagamento), "dd/MM/yyyy")}` : ""}${
        comprovante ? `\nComprovante: ${comprovante}` : ""
      }${transactionId ? `\nLançamento financeiro vinculado: ${transactionId}` : ""}${observacao ? `\nObservações: ${observacao}` : ""}`;

      const { error: reqError } = await supabase.from("client_requests").insert({
        company_id: installment.company_id,
        user_id: user?.id,
        category: "guia_paga",
        subject: `Guia Paga (Parcelamento) - ${installment.descricao} (${competencia})`,
        message,
        protocol,
        status: "aberta",
      });
      if (reqError) throw reqError;
    },
    onSuccess: () => {
      toast({
        title: "Pagamento informado",
        description: "O escritório foi notificado e o comprovante registrado.",
      });
      setDialogRow(null);
      setComprovanteUrl("");
      setDataPagamentoInput("");
      setObservacaoPagamento("");
      setFinancialTransactionId(null);
      void invalidateInstallmentQueries(queryClient);
      queryClient.invalidateQueries({ queryKey: ["client-requests"] });
    },
    onError: (error: Error) => {
      toast({
        title: "Erro ao informar pagamento",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const openDialog = (row: InstallmentPaymentRow) => {
    setComprovanteUrl(row.comprovanteUrl || "");
    setDataPagamentoInput(row.dataPagamento ? row.dataPagamento.slice(0, 10) : "");
    setObservacaoPagamento("");
    setFinancialTransactionId(row.financialTransactionId);
    setDialogRow(row);
  };

  const renderStatus = (row: InstallmentPaymentRow) => {
    if (row.pago) {
      return (
        <Badge
          className={
            isDark
              ? "bg-green-500/20 text-green-400 border border-green-500/30"
              : "bg-accent text-accent-foreground"
          }
        >
          Pago
        </Badge>
      );
    }
    if (row.informado) {
      return (
        <Badge
          className={
            isDark ? "bg-blue-500/20 text-blue-400 border border-blue-500/30" : "bg-blue-100 text-blue-700"
          }
        >
          Informado
        </Badge>
      );
    }
    const days = differenceInDays(startOfDay(row.dueDate), startOfDay(new Date()));
    if (days < 0) {
      return (
        <Badge className={isDark ? "bg-red-500/20 text-red-400 border border-red-500/30" : "bg-red-100 text-red-700"}>
          Vencida
        </Badge>
      );
    }
    return (
      <Badge className={row.guiaUrl
        ? isDark ? "bg-amber-500/20 text-amber-400 border border-amber-500/30" : "bg-amber-100 text-amber-800 border border-amber-200"
        : isDark ? "bg-white/10 text-white/70 border border-white/10" : "bg-muted text-muted-foreground"
      }>
        {row.guiaUrl ? "A vencer" : "Em aberto"}
      </Badge>
    );
  };

  const renderDueDate = (row: InstallmentPaymentRow) => {
    const days = differenceInDays(startOfDay(row.dueDate), startOfDay(new Date()));
    const overdue = !row.pago && !row.informado && days < 0;
    const soon = !row.pago && !row.informado && days >= 0 && days <= 5;
    return (
      <div className="flex flex-col">
        <span
          className={cn(
            "text-sm font-medium",
            overdue ? "text-red-500" : soon ? "text-amber-500" : theme.textSecondary
          )}
        >
          {format(row.dueDate, "dd/MM/yyyy")}
        </span>
        {!row.pago && !row.informado && (
          <span className="text-[10px] opacity-70">
            {overdue
              ? `vencida há ${Math.abs(days)} dia(s)`
              : days === 0
                ? "vence hoje"
                : `vence em ${days} dia(s)`}
          </span>
        )}
      </div>
    );
  };

  if (filteredRows.length === 0) {
    return (
      <div className={cn("py-8 text-center text-sm", theme.textSecondary)}>
        Nenhuma parcela para exibir neste filtro.
      </div>
    );
  }

  return (
    <div className="py-2">
      {/* Desktop */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className={cn("border-b", theme.border)}>
              {["Parcela", "Vencimento", "Valor", "Situação", "Guia", "Comprovante", ""].map((h, i) => (
                <th
                  key={i}
                  className={cn(
                    "px-3 py-2 text-xs font-medium uppercase tracking-wider",
                    i >= 4 ? "text-center" : "text-left",
                    theme.textSecondary
                  )}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className={cn("divide-y", theme.border)}>
            {filteredRows.map((row) => (
              <tr key={row.key} className={cn("transition-colors", theme.tableRowHover || "hover:bg-black/5 dark:hover:bg-white/5")}>
                <td className={cn("px-3 py-3 text-sm font-medium", theme.textPrimary)}>
                  <div className="flex flex-col">
                    <span>
                      {row.parcelaNum}/{installment.total_parcelas}
                    </span>
                    <span className={cn("text-[10px]", theme.textSecondary)}>
                      Ref: {formatCompetence(row.competencia)}
                    </span>
                  </div>
                </td>
                <td className="px-3 py-3">{renderDueDate(row)}</td>
                <td className={cn("px-3 py-3 text-sm tabular-nums", theme.textPrimary)}>
                  {formatCurrency(row.valor)}
                </td>
                <td className="px-3 py-3">{renderStatus(row)}</td>
                <td className="px-3 py-3 text-center">
                  <Button
                    variant="ghost"
                    size="icon"
                    className={cn(
                      "h-8 w-8",
                      row.guiaUrl
                        ? "bg-[#9b8a54] hover:bg-[#8a7a48] text-white"
                        : isDark
                          ? "bg-[#21262d]"
                          : "bg-muted"
                    )}
                    disabled={!row.guiaUrl}
                    onClick={() => row.guiaUrl && openFile(row.guiaUrl, row.guiaNome || "Guia")}
                  >
                    <Download className="h-4 w-4" />
                  </Button>
                </td>
                <td className="px-3 py-3 text-center">
                  <div className="relative inline-block">
                    <Button
                      variant="ghost"
                      size="icon"
                      className={cn(
                        "h-8 w-8",
                        row.comprovanteUrl
                          ? "bg-green-600 hover:bg-green-700 text-white"
                          : isDark
                            ? "bg-[#21262d]"
                            : "bg-muted"
                      )}
                      disabled={!row.comprovanteUrl}
                      onClick={() => row.comprovanteUrl && openFile(row.comprovanteUrl, "Comprovante")}
                      title={row.comprovanteUrl ? "Ver comprovante" : "Sem comprovante"}
                    >
                      <FileText className="h-4 w-4" />
                    </Button>
                    {row.comprovanteUrl && (
                      <button
                        type="button"
                        title="Excluir comprovante"
                        disabled={deleteProofMutation.isPending}
                        onClick={(e) => {
                          e.stopPropagation();
                          confirmDeleteProof(row);
                        }}
                        className="absolute -top-1.5 -right-1.5 h-4 w-4 rounded-full bg-destructive text-destructive-foreground flex items-center justify-center shadow hover:scale-110 transition-transform"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </td>
                <td className="px-3 py-3 text-right">
                  <Button variant="outline" size="sm" className="h-8" onClick={() => openDialog(row)}>
                    <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />
                    {row.comprovanteUrl
                      ? "Atualizar comprovante"
                      : row.pago
                        ? "Anexar comprovante"
                        : "Informar pagamento"}
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile */}
      <div className="md:hidden space-y-3">
        {filteredRows.map((row) => (
          <div key={row.key} className={cn("p-3 rounded-lg border", theme.border)}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className={cn("text-sm font-semibold", theme.textPrimary)}>
                  Parcela {row.parcelaNum}/{installment.total_parcelas}
                </div>
                <div className={cn("text-[11px]", theme.textSecondary)}>
                  Ref: {formatCompetence(row.competencia)}
                </div>
              </div>
              {renderStatus(row)}
            </div>
            <div className="mt-2 flex items-center justify-between">
              {renderDueDate(row)}
              <span className={cn("text-sm font-semibold tabular-nums", theme.textPrimary)}>
                {formatCurrency(row.valor)}
              </span>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {row.guiaUrl && (
                <Button size="sm" variant="outline" className="h-8" onClick={() => openFile(row.guiaUrl!, row.guiaNome || "Guia")}>
                  <Download className="h-3.5 w-3.5 mr-1.5" />
                  Guia
                </Button>
              )}
              {row.comprovanteUrl && (
                <>
                  <Button size="sm" variant="outline" className="h-8" onClick={() => openFile(row.comprovanteUrl!, "Comprovante")}>
                    <FileText className="h-3.5 w-3.5 mr-1.5" />
                    Comprovante
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 text-destructive border-destructive/40"
                    disabled={deleteProofMutation.isPending}
                    onClick={() => confirmDeleteProof(row)}
                  >
                    <X className="h-3.5 w-3.5 mr-1.5" />
                    Excluir
                  </Button>
                </>
              )}
              <Button size="sm" className="h-8" onClick={() => openDialog(row)}>
                <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />
                {row.comprovanteUrl ? "Atualizar" : row.pago ? "Anexar comprovante" : "Informar pagamento"}
              </Button>
            </div>
          </div>
        ))}
      </div>

      <Dialog open={!!dialogRow} onOpenChange={(open) => !open && setDialogRow(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-accent" />
              Informar Pagamento
            </DialogTitle>
            <DialogDescription>
              Confirme o pagamento da parcela e anexe o comprovante para o escritório.
            </DialogDescription>
          </DialogHeader>

          {dialogRow && (
            <div className="p-4 bg-muted/50 rounded-lg space-y-2">
              <div className="flex justify-between">
                <span className="text-sm text-muted-foreground">Parcelamento:</span>
                <span className="text-sm font-medium">{installment.descricao}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-sm text-muted-foreground">Parcela:</span>
                <span className="text-sm font-medium">
                  {dialogRow.parcelaNum}/{installment.total_parcelas} · {formatCompetence(dialogRow.competencia)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-sm text-muted-foreground">Valor:</span>
                <span className="text-sm font-medium text-accent">{formatCurrency(dialogRow.valor)}</span>
              </div>
            </div>
          )}

          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="inst-data-pagamento">Data do pagamento</Label>
              <Input
                id="inst-data-pagamento"
                type="date"
                value={dataPagamentoInput}
                onChange={(e) => setDataPagamentoInput(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="inst-comprovante">Comprovante de pagamento</Label>
              <div className="flex gap-2">
                <Input
                  id="inst-comprovante"
                  placeholder="Anexe o arquivo ou cole o link"
                  value={comprovanteUrl}
                  onChange={(e) => setComprovanteUrl(e.target.value)}
                  className="flex-1"
                />
                <FileUploadButton
                  companyId={installment.company_id}
                  subfolder="comprovantes/parcelamentos"
                  label="Anexar"
                  onUploaded={(url) => {
                    setComprovanteUrl(url);
                    if (dialogRow) saveUploadedProofMutation.mutate({ row: dialogRow, url });
                  }}
                />
              </div>
              {dialogRow?.comprovanteUrl && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 px-2 text-destructive hover:text-destructive"
                  disabled={deleteProofMutation.isPending}
                  onClick={() => {
                    if (dialogRow) confirmDeleteProof(dialogRow);
                  }}
                >
                  <X className="h-3.5 w-3.5 mr-1.5" />
                  Remover comprovante atual
                </Button>
              )}
              <p className="text-xs text-muted-foreground">
                Opcional, mas ajuda o contador a confirmar o pagamento.
              </p>
            </div>
            <FinancialTransactionLinkField
              companyId={installment.company_id}
              value={financialTransactionId}
              onChange={setFinancialTransactionId}
            />
            <div className="space-y-1.5">
              <Label htmlFor="inst-obs-pagamento">Observações</Label>
              <Textarea
                id="inst-obs-pagamento"
                rows={2}
                value={observacaoPagamento}
                onChange={(e) => setObservacaoPagamento(e.target.value)}
                placeholder="Informações adicionais para o escritório"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogRow(null)}>
              Cancelar
            </Button>
            <Button
              className="bg-accent hover:bg-accent/90"
              disabled={informPaymentMutation.isPending || saveUploadedProofMutation.isPending}
              onClick={() => {
                if (!dialogRow) return;
                informPaymentMutation.mutate({
                  row: dialogRow,
                  comprovante: comprovanteUrl || undefined,
                  dataPagamento: dataPagamentoInput || undefined,
                  observacao: observacaoPagamento || undefined,
                  transactionId: financialTransactionId,
                });
              }}
            >
              {informPaymentMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <CheckCircle2 className="h-4 w-4 mr-2" />
              )}
              Confirmar pagamento
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
