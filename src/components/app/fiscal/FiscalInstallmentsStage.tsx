import { useState, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useOverdueInstallments, type OverdueInstallmentItem } from "@/hooks/useOverdueInstallments";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  CreditCard,
  CheckCircle,
  Loader2,
  ExternalLink,
  X,
  Link as LinkIcon,
  Copy,
  FolderOpen,
  Upload,
  AlertTriangle,
  Info,
  MessageCircle,
} from "lucide-react";
import { format, parseISO, addMonths, isBefore } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";
import { installmentDueDate, invalidateInstallmentQueries, resolveInstallmentPaymentStatus } from "@/lib/installment-status";
import { useAuth } from "@/contexts/AuthContext";
import { useMediaViewer } from "@/components/ui/MediaViewer";
import { SendDocumentsButton, useSendHistory } from "@/components/app/SendDocumentsButton";
import { sendWhatsAppToCompany } from "@/lib/smart-whatsapp";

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

interface InstallmentDocument {
  id: string;
  installment_id: string;
  competence_id: string;
  payment_id: string | null;
  tipo: string;
  nome: string;
  arquivo_url: string;
  pago?: boolean | null;
  data_pagamento?: string | null;
  comprovante_url?: string | null;
  competencia_ref?: string | null;
  data_vencimento?: string | null;
  visibilidade: string;
  created_at: string;
  updated_at?: string;
  valor?: number | null;
}

interface FiscalInstallmentsStageProps {
  companyId: string;
  competenceId: string;
  competenceAnoMes: string;
  diretorioRaiz?: string;
  diretorioFiscal?: string;
  diretorioParcelamentos?: string;
}

export function FiscalInstallmentsStage({ 
  companyId, 
  competenceId, 
  competenceAnoMes, 
  diretorioRaiz,
  diretorioFiscal,
  diretorioParcelamentos 
}: FiscalInstallmentsStageProps) {
  const { openMedia } = useMediaViewer();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  
  // Build full path for parcelamentos directory
  const getParcelamentosPath = () => {
    // Se tiver diretório de parcelamentos configurado, usa ele
    if (diretorioParcelamentos) {
      // Se já é um caminho absoluto, retorna direto
      if (/^[a-zA-Z]:\\/.test(diretorioParcelamentos)) {
        return diretorioParcelamentos;
      }
      // Se tiver diretório fiscal, combina fiscal + parcelamentos
      if (diretorioFiscal && diretorioRaiz) {
        return `${diretorioRaiz}\\${diretorioFiscal}\\${diretorioParcelamentos}`;
      }
      // Se tiver só raiz, combina raiz + parcelamentos
      if (diretorioRaiz) {
        return `${diretorioRaiz}\\${diretorioParcelamentos}`;
      }
      return diretorioParcelamentos;
    }
    // Fallback: usa padrão FISCAL\PARCELAMENTOS
    if (!diretorioRaiz) return "";
    if (diretorioFiscal) {
      return `${diretorioRaiz}\\${diretorioFiscal}\\PARCELAMENTOS`;
    }
    return `${diretorioRaiz}\\FISCAL\\PARCELAMENTOS`;
  };

  const handleCopyPath = () => {
    const path = getParcelamentosPath();
    if (!path) {
      toast.error("Diretório raiz não configurado");
      return;
    }
    navigator.clipboard.writeText(path);
    toast.success(`Caminho copiado: ${path}`);
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    let uploadedPath = "";
    try {
      const fileExt = file.name.split('.').pop();
      const fileName = `${companyId}/${linkDialog.targetAnoMes || competenceAnoMes}/${Date.now()}.${fileExt}`;
      uploadedPath = fileName;
      
      const { error: uploadError } = await supabase.storage
        .from('installment-files')
        .upload(fileName, file);

      if (uploadError) throw uploadError;

      setLinkDialog(prev => ({
        ...prev,
        currentUrl: `installment-files/${fileName}`,
        currentNome: file.name.replace(/\.[^/.]+$/, ""),
        pendingStoragePath: `installment-files/${fileName}`,
      }));

      toast.success("Upload concluído. Salve para confirmar o anexo.");
    } catch (error) {
      console.error("Erro ao fazer upload:", error);
      if (uploadedPath) {
        await supabase.storage.from("installment-files").remove([uploadedPath]);
      }
      toast.error(error instanceof Error ? error.message : "Erro ao enviar arquivo");
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };
  const [linkDialog, setLinkDialog] = useState<{
    open: boolean;
    installmentId: string;
    installmentName: string;
    currentUrl: string;
    currentNome: string;
    dataVencimento: string;
    valor: string;
    competenciaRef: string;
    competenciaTocada: boolean;
    targetCompetenceId?: string; // For overdue items
    targetAnoMes?: string;
    pendingStoragePath?: string;
    originalUrl?: string;
  }>({
    open: false,
    installmentId: "",
    installmentName: "",
    currentUrl: "",
    currentNome: "",
    dataVencimento: "",
    valor: "",
    competenciaRef: "",
    competenciaTocada: false,
    pendingStoragePath: "",
    originalUrl: "",
  });


  const [paymentDialog, setPaymentDialog] = useState<{
    open: boolean;
    installmentId: string;
    installmentName: string;
    dataPagamento: string;
    comprovanteUrl: string;
    targetCompetenceId?: string; // For overdue items
    targetAnoMes?: string;
    parcelaNum?: number;
  }>({
    open: false,
    installmentId: "",
    installmentName: "",
    dataPagamento: format(new Date(), "yyyy-MM-dd"),
    comprovanteUrl: "",
  });

  const queryClient = useQueryClient();
  const { user } = useAuth();

  // Fetch company data for contact info
  const { data: companyData } = useQuery({
    queryKey: ["company", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("companies")
        .select("razao_social, nome_fantasia, telefone")
        .eq("id", companyId)
        .single();
      if (error) throw error;
      return data;
    },
  });

  // Fetch installments (active or with overdue payments)
  const { data: installments, isLoading: isLoadingInstallments } = useQuery({
    queryKey: ["company-installments-full", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_installments")
        .select("*")
        .eq("company_id", companyId)
        .in("status", ["ativo", "em_atraso"]) // Include both active and overdue
        .order("data_inicio");

      if (error) throw error;
      return data as Installment[];
    },
  });

  // Fetch documents for this competence
  const { data: documents, isLoading: isLoadingDocs } = useQuery({
    queryKey: ["installment-documents-competence", companyId, competenceId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("installment_documents")
        .select("*")
        .eq("competence_id", competenceId)
        .order("updated_at", { ascending: false });

      if (error) throw error;
      return data as InstallmentDocument[];
    },
    enabled: !!competenceId,
  });

  // Fetch overdue installments from previous months
  const { data: overdueInstallments, isLoading: isLoadingOverdue } = useOverdueInstallments(
    companyId,
    competenceAnoMes
  );

  // Fetch all documents for all installments of this company to show on overdue items
  const { data: allInstallmentDocuments } = useQuery({
    queryKey: ["installment-documents-all", companyId],
    queryFn: async () => {
      if (!companyId) return [];
      // Get all installment IDs for this company
      const { data: companyInstallments } = await supabase
        .from("company_installments")
        .select("id")
        .eq("company_id", companyId)
        .in("status", ["ativo", "em_atraso"]);
      
      if (!companyInstallments || companyInstallments.length === 0) return [];
      
      const ids = companyInstallments.map(i => i.id);
      
      const { data: docs, error } = await supabase
        .from("installment_documents")
        .select("*, competence:competences(id, ano_mes)")
        .in("installment_id", ids)
        .order("updated_at", { ascending: false });
      
      if (error) throw error;
      return docs as (InstallmentDocument & { competence: { id: string; ano_mes: string } | null })[];
    },
    enabled: !!companyId,
  });

  // Comprovantes informados pelo cliente (installment_payments)
  const { data: installmentPayments } = useQuery({
    queryKey: ["installment-payments-all", companyId],
    queryFn: async () => {
      if (!companyId) return [];
      const { data: companyInstallments } = await supabase
        .from("company_installments")
        .select("id")
        .eq("company_id", companyId)
        .in("status", ["ativo", "em_atraso"]);

      if (!companyInstallments || companyInstallments.length === 0) return [];
      const ids = companyInstallments.map((i) => i.id);

      const { data, error } = await supabase
        .from("installment_payments")
        .select("id, installment_id, numero_parcela, data_pagamento, comprovante_url, status")
        .in("installment_id", ids);
      if (error) throw error;
      return (data || []) as {
        id: string;
        installment_id: string;
        numero_parcela: number;
        data_pagamento: string | null;
        comprovante_url: string | null;
        status: string | null;
      }[];
    },
    enabled: !!companyId,
  });

  // Comprovante da parcela: prioriza o informado pelo cliente na parcela,
  // caindo para o comprovante gravado no documento da guia.
  const getComprovante = (
    installmentId: string,
    parcelaNum: number,
    doc?: { comprovante_url?: string | null; data_pagamento?: string | null } | null
  ) => {
    const pay = installmentPayments?.find(
      (p) => p.installment_id === installmentId && p.numero_parcela === parcelaNum && p.comprovante_url
    );
    return {
      url: pay?.comprovante_url || doc?.comprovante_url || null,
      dataPagamento: pay?.data_pagamento || doc?.data_pagamento || null,
      fromClient: !!pay?.comprovante_url,
    };
  };



  // Get or create competence for a given ano_mes
  const getOrCreateCompetence = async (anoMes: string): Promise<string> => {
    // Tabela competences é global por ano_mes (não possui company_id)
    const { data: existing, error: findError } = await supabase
      .from("competences")
      .select("id")
      .eq("ano_mes", anoMes)
      .maybeSingle();

    if (findError) throw findError;
    if (existing?.id) return existing.id;

    // Create new competence (ano_mes é UNIQUE)
    const { data: created, error: createError } = await supabase
      .from("competences")
      .insert({ ano_mes: anoMes })
      .select("id")
      .single();

    // Se alguém criou ao mesmo tempo, apenas busca de novo
    if (createError) {
      const { data: retry, error: retryError } = await supabase
        .from("competences")
        .select("id")
        .eq("ano_mes", anoMes)
        .single();
      if (retryError) throw createError;
      return (retry as { id: string }).id;
    }

    return (created as { id: string }).id;
  };

  // Get document for overdue item by searching all documents
  const getOverdueDocument = (installmentId: string, anoMes: string) => {
    return allInstallmentDocuments?.find(
      (d) => d.installment_id === installmentId && d.competence?.ano_mes === anoMes
    );
  };

  // Save document (link) mutation - supports both current and overdue competences
  const saveDocumentMutation = useMutation({
    mutationFn: async ({
      installmentId,
      guiaUrl,
      guiaNome,
      dataVencimento,
      valor,
      competenciaRef,
      targetCompetenceId,
      targetAnoMes,
    }: {
      installmentId: string;
      guiaUrl: string;
      guiaNome: string;
      dataVencimento: string;
      valor: number | null;
      competenciaRef: string;
      targetCompetenceId?: string;
      targetAnoMes?: string;
    }) => {

      // Determine which competence to use
      let useCompetenceId = targetCompetenceId || competenceId;
      
      // If we have a target ano_mes but no competence ID, get or create it
      if (!targetCompetenceId && targetAnoMes) {
        useCompetenceId = await getOrCreateCompetence(targetAnoMes);
      }

      // Check if document exists for this installment and competence
      // O mês da parcela (competence_id) e a competência fiscal da guia
      // (competencia_ref) são dados diferentes. Nunca use competencia_ref para
      // localizar o documento, pois isso pode sobrescrever a parcela anterior.
      const existingCurrent = documents?.find(
        (d) => d.installment_id === installmentId && d.competence_id === useCompetenceId
      );
      const existingOverdue = allInstallmentDocuments?.find(
        (d) => d.installment_id === installmentId && d.competence_id === useCompetenceId
      );
      const existing = existingCurrent || existingOverdue;

      let savedDocument: InstallmentDocument;
      if (existing) {
        const { data, error } = await supabase
          .from("installment_documents")
          .update({
            arquivo_url: guiaUrl,
            nome: guiaNome || "Guia",
            data_vencimento: dataVencimento || null,
            valor: valor,
            competencia_ref: competenciaRef || null,
          })
          .eq("id", existing.id)
          .select("*")
          .single();
        if (error) throw error;
        savedDocument = data as InstallmentDocument;
      } else {
        const { data, error } = await supabase
          .from("installment_documents")
          .upsert({
            installment_id: installmentId,
            competence_id: useCompetenceId,
            tipo: "guia",
            nome: guiaNome || "Guia",
            arquivo_url: guiaUrl,
            data_vencimento: dataVencimento || null,
            valor: valor,
            competencia_ref: competenciaRef || null,
            visibilidade: "ambos",
            created_by: user?.id,
          }, { onConflict: "installment_id,competence_id" })
          .select("*")
          .single();
        if (error) throw error;
        savedDocument = data as InstallmentDocument;
      }

      return savedDocument;
    },
    onSuccess: async (savedDocument) => {
      queryClient.setQueryData<InstallmentDocument[]>(
        ["installment-documents-competence", companyId, savedDocument.competence_id],
        (current = []) => [...current.filter((doc) => doc.id !== savedDocument.id), savedDocument],
      );
      await invalidateInstallmentQueries(queryClient);
      setLinkDialog((current) => ({ ...current, open: false, pendingStoragePath: "" }));
      toast.success("Guia anexada com sucesso!");
    },
    onError: async (error: Error) => {
      const pendingPath = linkDialog.pendingStoragePath?.replace(/^installment-files\//, "");
      if (pendingPath) {
        const { error: cleanupError } = await supabase.storage.from("installment-files").remove([pendingPath]);
        if (cleanupError) console.error("Erro ao remover guia sem vínculo:", cleanupError);
        setLinkDialog((current) => ({
          ...current,
          currentUrl: current.originalUrl || "",
          pendingStoragePath: "",
        }));
      }
      toast.error(error.message || "Erro ao salvar guia");
    },
  });

  // Remove document link mutation - supports both current and overdue competences
  const removeGuiaMutation = useMutation({
    mutationFn: async ({ installmentId, targetAnoMes }: { installmentId: string; targetAnoMes?: string }) => {
      let existing;
      
      if (targetAnoMes) {
        // Find in all installment documents
        existing = allInstallmentDocuments?.find(
          (d) => d.installment_id === installmentId && d.competence?.ano_mes === targetAnoMes
        );
      } else {
        // Find in current competence documents
        existing = documents?.find(
          (d) => d.installment_id === installmentId && d.competence_id === competenceId
        );
      }
      
      if (existing) {
        const { error } = await supabase
          .from("installment_documents")
          .delete()
          .eq("id", existing.id);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["installment-documents-competence"] });
      queryClient.invalidateQueries({ queryKey: ["installment-documents-all"] });
      toast.success("Link removido!");
    },
    onError: () => {
      toast.error("Erro ao remover link");
    },
  });

  // Mark installment as paid - supports both current and overdue competences
  const markAsPaidMutation = useMutation({
    mutationFn: async ({
      installmentId,
      pago,
      dataPagamento,
      comprovanteUrl,
      targetAnoMes,
      parcelaNum,
    }: {
      installmentId: string;
      pago: boolean;
      dataPagamento?: string;
      comprovanteUrl?: string;
      targetAnoMes?: string;
      parcelaNum?: number;
    }) => {
      const installment = installments?.find((i) => i.id === installmentId);
      if (!installment) throw new Error("Parcelamento não encontrado");

      // Determine which competence to use
      let useCompetenceId = competenceId;
      if (targetAnoMes) {
        useCompetenceId = await getOrCreateCompetence(targetAnoMes);
      }

       const currentPaidCount = installment.parcelas_pagas || 0;

       // Quando marcamos pago, precisamos alinhar o contador ao número da parcela daquela competência.
       // Ex: se estou marcando pago a parcela 12, parcelas_pagas precisa ir para 12 (não apenas +1),
       // senão o sistema continua considerando meses anteriores como atrasados.
       const nextPaidCount = pago
         ? Math.max(currentPaidCount, parcelaNum ?? currentPaidCount + 1)
         : Math.max(0, Math.min(currentPaidCount, (parcelaNum ? parcelaNum - 1 : currentPaidCount - 1)));

       if (pago) {
         // Update parcelas_pagas
        const { error } = await supabase
          .from("company_installments")
          .update({
             parcelas_pagas: nextPaidCount,
          })
          .eq("id", installmentId);
        if (error) throw error;

        // Find existing document
         const paymentCompetence = targetAnoMes || competenceAnoMes;
         const existingCurrent = documents?.find(
           (d) => d.installment_id === installmentId &&
             (d.competence_id === useCompetenceId || d.competencia_ref === paymentCompetence)
        );
        const existingOverdue = allInstallmentDocuments?.find(
           (d) => d.installment_id === installmentId &&
             (d.competence_id === useCompetenceId || d.competencia_ref === paymentCompetence)
        );
        const existing = existingCurrent || existingOverdue;
        
        if (existing) {
          const { error: docError } = await supabase
            .from("installment_documents")
            .update({
              pago: true,
               client_informed_payment: false,
              data_pagamento: dataPagamento,
              comprovante_url: comprovanteUrl,
              })
            .eq("id", existing.id);
          if (docError) throw docError;
        } else {
          // Create document record with payment info
           const { error: insertError } = await supabase.from("installment_documents").upsert({
            installment_id: installmentId,
            competence_id: useCompetenceId,
            tipo: "guia",
            nome: "Guia Paga",
            arquivo_url: comprovanteUrl || "",
            visibilidade: "ambos",
            pago: true,
             client_informed_payment: false,
            data_pagamento: dataPagamento,
            comprovante_url: comprovanteUrl,
             competencia_ref: paymentCompetence,
            created_by: user?.id,
             }, { onConflict: "installment_id,competence_id" });
          if (insertError) throw insertError;
        }

         const resolvedParcelaNum = parcelaNum ?? nextPaidCount;
         const resolvedDueDate = installmentDueDate(
           installment.data_inicio,
           resolvedParcelaNum,
           installment.dia_vencimento,
         );
         const { error: paymentError } = await supabase
           .from("installment_payments")
           .upsert(
             {
               installment_id: installmentId,
               numero_parcela: resolvedParcelaNum,
               valor: installment.valor_parcela,
               data_vencimento: format(resolvedDueDate, "yyyy-MM-dd"),
               status: "pago",
               data_pagamento: dataPagamento || format(new Date(), "yyyy-MM-dd"),
               ...(comprovanteUrl ? { comprovante_url: comprovanteUrl } : {}),
               pago_por: user?.id,
               pago_em: new Date().toISOString(),
             },
             { onConflict: "installment_id,numero_parcela" },
           );
         if (paymentError) throw paymentError;
      } else {
        const paymentCompetence = targetAnoMes || competenceAnoMes;
         // Update parcelas_pagas
        const { error } = await supabase
          .from("company_installments")
          .update({
             parcelas_pagas: nextPaidCount,
          })
          .eq("id", installmentId);
        if (error) throw error;

        // Find and update document
        const existingCurrent = documents?.find(
          (d) => d.installment_id === installmentId &&
            (d.competence_id === useCompetenceId || d.competencia_ref === paymentCompetence)
        );
        const existingOverdue = allInstallmentDocuments?.find(
          (d) => d.installment_id === installmentId &&
            (d.competence_id === useCompetenceId || d.competencia_ref === paymentCompetence)
        );
        const existing = existingCurrent || existingOverdue;
        
        if (existing) {
          const { error: docError } = await supabase
            .from("installment_documents")
            .update({
              pago: false,
              client_informed_payment: false,
              data_pagamento: null,
              comprovante_url: null,
              })
            .eq("id", existing.id);
          if (docError) throw docError;
        }

         const resolvedParcelaNum = parcelaNum ?? currentPaidCount;
           if (resolvedParcelaNum > 0) {
           const { data: payment, error: paymentReadError } = await supabase
             .from("installment_payments")
             .select("id, comprovante_url")
             .eq("installment_id", installmentId)
             .eq("numero_parcela", resolvedParcelaNum)
             .maybeSingle();
           if (paymentReadError) throw paymentReadError;
           if (payment?.id) {
             const { error: paymentError } = await supabase
               .from("installment_payments")
               .update({
                 status: payment.comprovante_url ? "informado" : "pendente",
                 pago_por: null,
                 pago_em: null,
               })
               .eq("id", payment.id);
             if (paymentError) throw paymentError;
            } else {
              const resolvedDueDate = installmentDueDate(
                installment.data_inicio,
                resolvedParcelaNum,
                installment.dia_vencimento,
              );
              const { error: paymentError } = await supabase
                .from("installment_payments")
                .upsert(
                  {
                    installment_id: installmentId,
                    numero_parcela: resolvedParcelaNum,
                    valor: installment.valor_parcela,
                    data_vencimento: format(resolvedDueDate, "yyyy-MM-dd"),
                    status: "pendente",
                    pago_por: null,
                    pago_em: null,
                  },
                  { onConflict: "installment_id,numero_parcela" },
                );
              if (paymentError) throw paymentError;
           }
         }
      }
    },
    onSuccess: (_, variables) => {
      void invalidateInstallmentQueries(queryClient);
      setPaymentDialog({ ...paymentDialog, open: false });
      toast.success(variables.pago ? "Parcela marcada como paga!" : "Pagamento removido!");
    },
     onError: (err) => {
       console.error("[FiscalInstallmentsStage] Erro ao confirmar pagamento:", err);
       const anyErr = err as any;
       const msg = anyErr?.message || anyErr?.error?.message || "Erro ao atualizar pagamento";
       toast.error(msg);
    },
  });

  // Get document for installment in current competence
  const getDocument = (installmentId: string) => {
    return documents?.find(
      (d) => d.installment_id === installmentId && d.competence_id === competenceId
    );
  };

  // Check if installment's current competence payment is due
  // The start date (data_inicio) represents the first payment month
  const isCurrentParcelaApplicable = (installment: Installment) => {
    const startDate = parseISO(installment.data_inicio);
    const competenceDate = parseISO(competenceAnoMes + "-01");
    
    // Compare year and month only
    const startYear = startDate.getFullYear();
    const startMonth = startDate.getMonth();
    const competenceYear = competenceDate.getFullYear();
    const competenceMonth = competenceDate.getMonth();
    
    // Calculate the parcela number for this competence
    // Parcela 1 = data_inicio month
    const monthsDiff =
      (competenceYear - startYear) * 12 + (competenceMonth - startMonth);
    
    const currentParcelaNum = monthsDiff + 1;
    
    // Only applicable if within the range of total parcelas
    return currentParcelaNum >= 1 && currentParcelaNum <= installment.total_parcelas;
  };

  // Get current parcela number for competence
  // Parcela 1 is the data_inicio month (first payment)
  const getCurrentParcelaNum = (installment: Installment) => {
    const startDate = parseISO(installment.data_inicio);
    const competenceDate = parseISO(competenceAnoMes + "-01");
    
    const monthsDiff =
      (competenceDate.getFullYear() - startDate.getFullYear()) * 12 +
      (competenceDate.getMonth() - startDate.getMonth());
    
    return monthsDiff + 1;
  };

  // Check if current parcela is paid
  // parcelas_pagas = number of payments already made
  // If parcelas_pagas >= currentParcelaNum, this month's parcela is paid
  const isParcelaPaid = (installment: Installment) => {
    const parcelaNum = getCurrentParcelaNum(installment);
    const paidCount = installment.parcelas_pagas || 0;
    const doc = getDocument(installment.id);
    const payment = installmentPayments?.find(
      (item) => item.installment_id === installment.id && item.numero_parcela === parcelaNum,
    );
    return resolveInstallmentPaymentStatus({
      document: doc,
      payment,
      paidByCounter: !doc && !payment && paidCount >= parcelaNum,
    }).pago;
  };

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(value);
  };

  // Filter installments applicable to current competence
  const applicableInstallments =
    installments?.filter((inst) => isCurrentParcelaApplicable(inst)) || [];

  // Calculate progress: cada parcelamento vale 2 tarefas (anexar guia + pagar)
  // 50% quando anexar guia, 100% quando pagar
  // + 1 ponto da etapa "Envio por e-mail" quando houver parcelamentos aplicáveis
  const { data: sendHistory = [] } = useSendHistory(companyId, competenceId, "parcelamento");
  let totalPoints = applicableInstallments.length * 2;
  let completedPoints = 0;
  
  applicableInstallments.forEach((inst) => {
    const doc = getDocument(inst.id);
    const hasGuia = !!doc?.arquivo_url;
    const isPaid = isParcelaPaid(inst);
    
    if (hasGuia) completedPoints += 1; // 50% por anexar guia
    if (isPaid) completedPoints += 1;  // 50% por pagar
  });
  if (applicableInstallments.length > 0) {
    totalPoints += 1;
    if (sendHistory.length > 0) completedPoints += 1;
  }
  
  const progress = totalPoints > 0
    ? Math.round((completedPoints / totalPoints) * 100)
    : 0;
  const resolvedInstallments = applicableInstallments.filter((inst) => {
    const doc = getDocument(inst.id);
    return !!doc?.arquivo_url && isParcelaPaid(inst);
  }).length;
  const isComplete = resolvedInstallments === applicableInstallments.length && applicableInstallments.length > 0;

  const installmentsWithGuia = applicableInstallments.filter((inst) => {
    const doc = getDocument(inst.id);
    return doc?.arquivo_url;
  }).length;

  const installmentsPaid = applicableInstallments.filter((inst) =>
    isParcelaPaid(inst)
  ).length;

  const suggestDueDate = (installment: Installment, anoMes?: string) => {
    const base = anoMes || competenceAnoMes;
    if (!base) return "";
    const [year, month] = base.split("-").map(Number);
    if (!year || !month) return "";
    const lastDay = new Date(year, month, 0).getDate();
    const day = Math.min(installment.dia_vencimento || 20, lastDay);
    return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  };

  const handleOpenLinkDialog = (installment: Installment, targetAnoMes?: string) => {
    const doc = targetAnoMes 
      ? getOverdueDocument(installment.id, targetAnoMes)
      : getDocument(installment.id);
    const venc =
      (doc as any)?.data_vencimento || suggestDueDate(installment, targetAnoMes);
    setLinkDialog({
      open: true,
      installmentId: installment.id,
      installmentName: installment.descricao,
      currentUrl: doc?.arquivo_url || "",
      currentNome: doc?.nome || "",
      dataVencimento: venc,
      competenciaRef:
        (venc ? venc.slice(0, 7) : (doc as any)?.competencia_ref || ""),
      competenciaTocada: false,
      valor:
        (doc as any)?.valor != null
          ? String((doc as any).valor)
          : installment.valor_parcela != null
            ? String(installment.valor_parcela)
            : "",
      targetAnoMes,
      pendingStoragePath: "",
      originalUrl: doc?.arquivo_url || "",
    });
  };

  const closeLinkDialog = async () => {
    if (saveDocumentMutation.isPending) return;
    const pendingPath = linkDialog.pendingStoragePath?.replace(/^installment-files\//, "");
    if (pendingPath) {
      const shouldDiscard = window.confirm("O arquivo enviado ainda não foi salvo na parcela. Deseja descartá-lo?");
      if (!shouldDiscard) return;
      const { error } = await supabase.storage.from("installment-files").remove([pendingPath]);
      if (error) {
        toast.error("Não foi possível descartar o arquivo. Tente novamente.");
        return;
      }
    }
    setLinkDialog((current) => ({ ...current, open: false, pendingStoragePath: "" }));
  };


  const handleOpenPaymentDialog = (installment: Installment, targetAnoMes?: string, parcelaNum?: number) => {
    const doc = targetAnoMes 
      ? getOverdueDocument(installment.id, targetAnoMes)
      : getDocument(installment.id);
    setPaymentDialog({
      open: true,
      installmentId: installment.id,
      installmentName: installment.descricao,
      dataPagamento: (doc as any)?.data_pagamento || format(new Date(), "yyyy-MM-dd"),
      comprovanteUrl: (doc as any)?.comprovante_url || "",
      targetAnoMes,
      parcelaNum,
    });
  };

  const handleSaveLink = () => {
    if (!linkDialog.installmentId) return;
    if (!linkDialog.dataVencimento) {
      toast.error("Informe a data de vencimento da guia");
      return;
    }
    const valor = linkDialog.valor
      ? parseFloat(linkDialog.valor.replace(",", "."))
      : null;
    if (valor == null || isNaN(valor) || valor <= 0) {
      toast.error("Informe o valor da guia");
      return;
    }
    if (!linkDialog.competenciaRef) {
      toast.error("Informe a competência da guia");
      return;
    }
    saveDocumentMutation.mutate({
      installmentId: linkDialog.installmentId,
      guiaUrl: linkDialog.currentUrl,
      guiaNome: linkDialog.currentNome,
      dataVencimento: linkDialog.dataVencimento,
      valor,
      competenciaRef: linkDialog.competenciaRef,
      targetAnoMes: linkDialog.targetAnoMes,
    });
  };


  const handleSavePayment = () => {
    if (!paymentDialog.installmentId) return;
    markAsPaidMutation.mutate({
      installmentId: paymentDialog.installmentId,
      pago: true,
      dataPagamento: paymentDialog.dataPagamento,
      comprovanteUrl: paymentDialog.comprovanteUrl,
      targetAnoMes: paymentDialog.targetAnoMes,
      parcelaNum: paymentDialog.parcelaNum,
    });
  };

  const handleRemovePayment = (installmentId: string, targetAnoMes?: string) => {
    const installment = installments?.find((item) => item.id === installmentId);
    const parcelaNum = installment
      ? targetAnoMes
        ? (() => {
            const [year, month] = targetAnoMes.split("-").map(Number);
            const start = parseISO(installment.data_inicio);
            return (year - start.getFullYear()) * 12 + (month - (start.getMonth() + 1)) + 1;
          })()
        : getCurrentParcelaNum(installment)
      : undefined;
    markAsPaidMutation.mutate({
      installmentId,
      pago: false,
      targetAnoMes,
      parcelaNum,
    });
  };

  const overdueCount = overdueInstallments?.length || 0;

  const isLoading = isLoadingInstallments || isLoadingDocs || isLoadingOverdue;

  // Evita “sumir tudo” enquanto ainda está carregando.
  if (isLoading) {
    return (
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <CreditCard className="h-5 w-5 text-primary" />
            <CardTitle className="text-base font-medium">Parcelamentos</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="p-4 text-center text-muted-foreground text-sm">
          Carregando parcelamentos...
        </CardContent>
      </Card>
    );
  }

  // Show component if there are applicable installments OR overdue ones
  if (applicableInstallments.length === 0 && overdueCount === 0) {
    return null;
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        {/* Header com resumo */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 flex-wrap">
            <CreditCard className="h-5 w-5 text-primary" />
            <CardTitle className="text-base font-medium">Parcelamentos</CardTitle>
            {applicableInstallments.length > 0 && (
              <Badge variant="outline" className="text-xs bg-amber-500/10 text-amber-700 border-amber-500/30">
                {applicableInstallments.length} ativo(s)
              </Badge>
            )}
            {overdueCount > 0 && (
              <Badge variant="destructive" className="text-xs">
                <AlertTriangle className="h-3 w-3 mr-1" />
                {overdueCount} atrasado(s)
              </Badge>
            )}
            {installmentsWithGuia > 0 && (
              <Badge variant="outline" className="text-xs bg-blue-500/10 text-blue-700 border-blue-500/30">
                {installmentsWithGuia} guia(s)
              </Badge>
            )}
            {installmentsPaid > 0 && (
              <Badge variant="default" className="bg-green-600 text-xs">
                {installmentsPaid} pago(s)
              </Badge>
            )}
          </div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <SendDocumentsButton companyId={companyId} competenceId={competenceId} scope="parcelamento" />
            <Progress value={progress} className="w-24 h-2" />
            <span>
              {completedPoints}/{totalPoints}
            </span>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Seção de Parcelas Atrasadas */}
        {overdueCount > 0 && (
          <div className="border border-destructive/30 rounded-lg bg-destructive/5 overflow-hidden">
            <div className="bg-destructive/10 px-4 py-2 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-destructive" />
              <span className="font-medium text-sm text-destructive">
                Parcelas Atrasadas de Meses Anteriores
              </span>
            </div>
            <div className="divide-y divide-destructive/20">
              {overdueInstallments?.map((item: OverdueInstallmentItem) => {
                const { installment, parcelaNum, competenceAnoMes: itemAnoMes } = item;
                
                // Format the month
                const [year, month] = itemAnoMes.split("-");
                const monthLabel = format(new Date(parseInt(year), parseInt(month) - 1), "MMMM/yyyy", { locale: ptBR });
                
                // Get document for this overdue item
                const overdueDoc = getOverdueDocument(installment.id, itemAnoMes);
                const hasGuia = !!overdueDoc?.arquivo_url;

                return (
                  <div
                    key={`${installment.id}-${parcelaNum}`}
                    className={`flex items-center gap-4 p-3 transition-colors ${
                      hasGuia ? "bg-blue-500/5" : "hover:bg-destructive/5"
                    }`}
                  >
                    <div className={`flex items-center justify-center w-6 h-6 rounded-full text-white text-xs font-medium ${
                      hasGuia ? "bg-blue-600" : "bg-destructive"
                    }`}>
                      {hasGuia ? <LinkIcon className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-medium text-sm">{installment.descricao}</span>
                        <Badge variant="outline" className="text-xs">
                          {installment.orgao}
                        </Badge>
                        <Badge variant="outline" className="text-xs bg-destructive/10 text-destructive border-destructive/30">
                          Parcela {parcelaNum}/{installment.total_parcelas}
                        </Badge>
                        <Badge variant="outline" className="text-xs bg-muted">
                          {monthLabel}
                        </Badge>
                        <Badge variant="outline" className="text-xs bg-primary/10 text-primary border-primary/30">
                          {formatCurrency(installment.valor_parcela)}
                        </Badge>
                        {installment.observacao && (
                          <TooltipProvider>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button variant="ghost" size="icon" className="h-6 w-6 text-muted-foreground hover:text-destructive">
                                  <Info className="h-3 w-3" />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent className="max-w-[300px] break-words">
                                <p className="text-xs font-medium mb-1">Observações do Cadastro:</p>
                                <p className="text-xs">{installment.observacao}</p>
                              </TooltipContent>
                            </Tooltip>
                          </TooltipProvider>
                        )}
                      </div>
                      {hasGuia && overdueDoc?.nome && (
                        <p className="text-xs text-muted-foreground mt-1">
                          Guia: {overdueDoc.nome}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 flex-wrap justify-end">
                      <Badge variant="outline" className="text-xs">
                        Dia {installment.dia_vencimento}
                      </Badge>

                      {/* Guia buttons */}
                      {hasGuia ? (
                        <div className="flex items-center gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-blue-600 border-blue-600"
                            onClick={() => openMedia(overdueDoc?.arquivo_url!)}
                          >
                            <ExternalLink className="h-3 w-3 mr-1" />
                            Ver Guia
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleOpenLinkDialog(installment, itemAnoMes)}
                          >
                            <LinkIcon className="h-3 w-3" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-destructive"
                            onClick={() => removeGuiaMutation.mutate({ installmentId: installment.id, targetAnoMes: itemAnoMes })}
                            disabled={removeGuiaMutation.isPending}
                          >
                            <X className="h-3 w-3" />
                          </Button>
                        </div>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleOpenLinkDialog(installment, itemAnoMes)}
                        >
                          <LinkIcon className="h-3 w-3 mr-1" />
                          Anexar Guia
                        </Button>
                      )}

                      {/* Comprovante de pagamento */}
                      {(() => {
                        const comp = getComprovante(installment.id, parcelaNum, overdueDoc);
                        if (!comp.url) return null;
                        return (
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-green-600 border-green-600"
                            onClick={() => openMedia(comp.url!)}
                          >
                            <ExternalLink className="h-3 w-3 mr-1" />
                            Ver Comprovante
                          </Button>
                        );
                      })()}

                      {/* Payment button */}

                      <div className="flex items-center gap-1">
                        <Button
                          size="sm"
                          className="btn-gold"
                          onClick={() => handleOpenPaymentDialog(installment, itemAnoMes, parcelaNum)}
                        >
                          <CheckCircle className="h-3 w-3 mr-1" />
                          Marcar Pago
                        </Button>
                        
                        {companyData?.telefone && (
                          <TooltipProvider>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  variant="outline"
                                  size="icon"
                                  className="h-8 w-8 text-green-600 border-green-200 bg-green-50 hover:bg-green-100"
                                  onClick={() => {
                                    const nome = companyData.nome_fantasia || companyData.razao_social;
                                    const valor = formatCurrency(installment.valor_parcela);
                                    const msg = `Olá ${nome}, você ainda não pagou a parcela ${parcelaNum} do parcelamento ${installment.descricao} no valor de ${valor}.`;
                                    sendWhatsAppToCompany(companyId, msg, `parcelamento:${installment.id}:${parcelaNum}`, overdueDoc?.id && overdueDoc?.arquivo_url ? { type: "installment", id: overdueDoc.id } : undefined);
                                  }}
                                >
                                  <MessageCircle className="h-4 w-4" />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent>Cobrar via WhatsApp</TooltipContent>
                            </Tooltip>
                          </TooltipProvider>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Lista de parcelamentos do mês atual */}
        {applicableInstallments.length > 0 && (
          <div className="border rounded-lg divide-y">
        {isLoading ? (
          <div className="p-4 text-center text-muted-foreground text-sm">
            Carregando parcelamentos...
          </div>
        ) : (
          applicableInstallments.map((installment, index) => {
            const doc = getDocument(installment.id);
            const hasGuia = !!doc?.arquivo_url;
            const isPaid = isParcelaPaid(installment);
            const parcelaNum = getCurrentParcelaNum(installment);

            return (
              <div
                key={installment.id}
                className={`flex items-center gap-4 p-3 transition-colors ${
                  isPaid
                    ? "bg-green-500/5"
                    : hasGuia
                    ? "bg-blue-500/5"
                    : "hover:bg-muted/30"
                }`}
              >
                <div
                  className={`flex items-center justify-center w-6 h-6 rounded-full text-xs font-medium ${
                    isPaid
                      ? "bg-green-600 text-white"
                      : hasGuia
                      ? "bg-blue-600 text-white"
                      : "bg-muted text-muted-foreground"
                  }`}
                >
                  {isPaid ? (
                    <CheckCircle className="h-3 w-3" />
                  ) : hasGuia ? (
                    <LinkIcon className="h-3 w-3" />
                  ) : (
                    index + 1
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-medium text-sm">{installment.descricao}</span>
                    <Badge variant="outline" className="text-xs">
                      {installment.orgao}
                    </Badge>
                    <Badge variant="outline" className="text-xs">
                      Parcela {parcelaNum}/{installment.total_parcelas}
                    </Badge>
                    <Badge variant="outline" className="text-xs bg-amber-500/10 text-amber-700 border-amber-500/30">
                      {(installment.parcelas_pagas || 0)} pagas · {installment.total_parcelas - (installment.parcelas_pagas || 0)} restante(s)
                    </Badge>
                    <Badge variant="outline" className="text-xs bg-primary/10 text-primary border-primary/30">
                      {formatCurrency(installment.valor_parcela)}
                    </Badge>
                    {installment.observacao && (
                      <TooltipProvider>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-6 w-6 text-muted-foreground hover:text-primary">
                              <Info className="h-3 w-3" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent className="max-w-[300px] break-words">
                            <p className="text-xs font-medium mb-1">Observações do Cadastro:</p>
                            <p className="text-xs">{installment.observacao}</p>
                          </TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                    )}
                    {installment.numero_processo && (
                      <Badge variant="outline" className="text-xs bg-purple-500/10 text-purple-700 border-purple-500/30">
                        Protocolo: {installment.numero_processo}
                      </Badge>
                    )}
                  </div>
                  {hasGuia && (
                    <div className="flex items-center gap-2 mt-1 flex-wrap">
                      {doc?.nome && (
                        <span className="text-xs text-muted-foreground">
                          Guia: {doc.nome}
                        </span>
                      )}
                      {(doc as any)?.created_at && (
                        <span className="text-xs text-muted-foreground">
                          • Enviada em {format(new Date((doc as any).created_at), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}
                        </span>
                      )}
                    </div>
                  )}
                  {isPaid && (doc as any)?.data_pagamento && (
                    <p className="text-xs text-green-600 mt-1">
                      Pago em: {format(new Date((doc as any).data_pagamento), "dd/MM/yyyy", { locale: ptBR })}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 flex-wrap justify-end">
                  <Badge variant="outline" className="text-xs">
                    Dia {installment.dia_vencimento}
                  </Badge>

                  {/* Guia buttons */}
                  {hasGuia ? (
                    <div className="flex items-center gap-1">
                      <Button
                        size="sm"
                        variant="outline"
                        className="text-blue-600 border-blue-600"
                        onClick={() => openMedia(doc?.arquivo_url!)}
                      >
                        <ExternalLink className="h-3 w-3 mr-1" />
                        Ver Guia
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleOpenLinkDialog(installment)}
                      >
                        <LinkIcon className="h-3 w-3" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-destructive"
                        onClick={() => removeGuiaMutation.mutate({ installmentId: installment.id })}
                        disabled={removeGuiaMutation.isPending}
                      >
                        <X className="h-3 w-3" />
                      </Button>
                    </div>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleOpenLinkDialog(installment)}
                    >
                      <LinkIcon className="h-3 w-3 mr-1" />
                      Anexar Guia
                    </Button>
                  )}

                  {/* Comprovante de pagamento */}
                  {(() => {
                    const comp = getComprovante(installment.id, parcelaNum, doc);
                    if (!comp.url) return null;
                    return (
                      <Button
                        size="sm"
                        variant="outline"
                        className="text-green-600 border-green-600"
                        onClick={() => openMedia(comp.url!)}
                      >
                        <ExternalLink className="h-3 w-3 mr-1" />
                        Ver Comprovante
                      </Button>
                    );
                  })()}



                  {/* Payment buttons */}
                  {isPaid ? (
                    <div className="flex items-center gap-1">
                      <Badge variant="default" className="bg-green-600 text-xs">
                        <CheckCircle className="h-3 w-3 mr-1" />
                        Pago
                      </Badge>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-destructive"
                        onClick={() => handleRemovePayment(installment.id)}
                        disabled={markAsPaidMutation.isPending}
                      >
                        <X className="h-3 w-3" />
                      </Button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1">
                      <Button
                        size="sm"
                        className="btn-gold"
                        onClick={() => handleOpenPaymentDialog(installment, undefined, parcelaNum)}
                      >
                        <CheckCircle className="h-3 w-3 mr-1" />
                        Marcar Pago
                      </Button>

                      {companyData?.telefone && (
                        <TooltipProvider>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                variant="outline"
                                size="icon"
                                className="h-8 w-8 text-green-600 border-green-200 bg-green-50 hover:bg-green-100"
                                onClick={() => {
                                  const nome = companyData.nome_fantasia || companyData.razao_social;
                                  const valor = formatCurrency(installment.valor_parcela);
                                  const msg = `Olá ${nome}, você ainda não pagou a parcela ${parcelaNum} do parcelamento ${installment.descricao} no valor de ${valor}.`;
                                  sendWhatsAppToCompany(companyId, msg, `parcelamento:${installment.id}:${parcelaNum}`, doc?.id && doc?.arquivo_url ? { type: "installment", id: doc.id } : undefined);
                                }}
                              >
                                <MessageCircle className="h-4 w-4" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>Cobrar via WhatsApp</TooltipContent>
                          </Tooltip>
                        </TooltipProvider>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
          </div>
        )}
      </CardContent>

      {/* Link Dialog */}
      <Dialog open={linkDialog.open} onOpenChange={(open) => { if (!open) void closeLinkDialog(); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Anexar Link da Guia</DialogTitle>
            <DialogDescription>{linkDialog.installmentName}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Nome do arquivo</Label>
              <Input
                value={linkDialog.currentNome}
                onChange={(e) =>
                  setLinkDialog({ ...linkDialog, currentNome: e.target.value })
                }
                placeholder="Ex: Guia PGFN Dezembro"
              />
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Anexar arquivo ou colar URL</Label>
              </div>
              
              {/* Hidden file input */}
              <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                accept=".pdf,.png,.jpg,.jpeg,.doc,.docx"
                onChange={handleFileSelect}
              />
              
              <div className="flex gap-2">
                <Input
                  value={linkDialog.currentUrl}
                  onChange={(e) =>
                    setLinkDialog({ ...linkDialog, currentUrl: e.target.value })
                  }
                  placeholder="https://... ou clique em Procurar"
                  className="flex-1"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="shrink-0"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isUploading}
                >
                  {isUploading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <>
                      <Upload className="h-4 w-4 mr-1" />
                      Procurar
                    </>
                  )}
                </Button>
              </div>
              
              {diretorioRaiz && (
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span>Pasta local:</span>
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    className="h-auto p-0 text-xs"
                    onClick={handleCopyPath}
                  >
                    <Copy className="h-3 w-3 mr-1" />
                    Copiar caminho
                  </Button>
                </div>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>
                  Data de vencimento <span className="text-destructive">*</span>
                </Label>
                <Input
                  type="date"
                  value={linkDialog.dataVencimento}
                  onChange={(e) =>
                    setLinkDialog((prev) => ({
                      ...prev,
                      dataVencimento: e.target.value,
                      competenciaRef: prev.competenciaTocada
                        ? prev.competenciaRef
                        : (e.target.value || "").slice(0, 7),
                    }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label>
                  Valor da guia (R$) <span className="text-destructive">*</span>
                </Label>
                <Input
                  inputMode="decimal"
                  value={linkDialog.valor}
                  onChange={(e) => setLinkDialog({ ...linkDialog, valor: e.target.value })}
                  placeholder="0,00"
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>
                  Competência (mês/ano) <span className="text-destructive">*</span>
                </Label>
                <Input
                  type="month"
                  value={linkDialog.competenciaRef}
                  onChange={(e) =>
                    setLinkDialog((prev) => ({
                      ...prev,
                      competenciaRef: e.target.value,
                      competenciaTocada: true,
                    }))
                  }
                />
                <p className="text-xs text-muted-foreground">
                  Mês trabalhado pela empresa — por padrão, o mês anterior ao vencimento.
                </p>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => void closeLinkDialog()}
              disabled={saveDocumentMutation.isPending}
            >
              Cancelar
            </Button>
            <Button
              onClick={handleSaveLink}
              disabled={
                !linkDialog.currentUrl ||
                !linkDialog.dataVencimento ||
                !linkDialog.valor ||
                !linkDialog.competenciaRef ||
                saveDocumentMutation.isPending
              }
            >

              {saveDocumentMutation.isPending ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <LinkIcon className="h-4 w-4 mr-2" />
              )}
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Payment Dialog */}
      <Dialog
        open={paymentDialog.open}
        onOpenChange={(open) => setPaymentDialog({ ...paymentDialog, open })}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirmar Pagamento</DialogTitle>
            <DialogDescription>{paymentDialog.installmentName}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Data do Pagamento</Label>
              <Input
                type="date"
                value={paymentDialog.dataPagamento}
                onChange={(e) =>
                  setPaymentDialog({ ...paymentDialog, dataPagamento: e.target.value })
                }
              />
            </div>
            <div className="space-y-2">
              <Label>Link do Comprovante (opcional)</Label>
              <Input
                value={paymentDialog.comprovanteUrl}
                onChange={(e) =>
                  setPaymentDialog({ ...paymentDialog, comprovanteUrl: e.target.value })
                }
                placeholder="https://..."
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setPaymentDialog({ ...paymentDialog, open: false })}
            >
              Cancelar
            </Button>
            <Button
              className="btn-gold"
              onClick={handleSavePayment}
              disabled={markAsPaidMutation.isPending}
            >
              {markAsPaidMutation.isPending ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <CheckCircle className="h-4 w-4 mr-2" />
              )}
              Confirmar Pagamento
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
