import { useState, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useOverdueTaxes, type OverdueTaxItem } from "@/hooks/useOverdueTaxes";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Calculator,
  Link as LinkIcon,
  ExternalLink,
  X,
  DollarSign,
  CheckCircle,
  Copy,
  FolderOpen,
  Ban,
  MessageCircle,
} from "lucide-react";
import { toast } from "sonner";
import { competenciaFromVencimento } from "@/lib/competencia";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useMediaViewer } from "@/components/ui/MediaViewer";
import { FileUploadButton } from "./FileUploadButton";
import { SendDocumentsButton, useSendHistory } from "@/components/app/SendDocumentsButton";
import { sendWhatsAppToCompany } from "@/lib/smart-whatsapp";

interface Tax {
  id: string;
  codigo: string;
  nome: string;
  tipo: string;
  periodicidade: string;
  vencimento_padrao: number | null;
  is_declaracao?: boolean | null;
}

interface CompanyTax {
  id: string;
  tax_id: string;
  habilitado: boolean;
  vencimento_especifico: number | null;
  tax_catalog: Tax;
}

interface TaxDocument {
  id: string;
  competence_id: string;
  tax_id: string;
  guia_url: string | null;
  guia_nome: string | null;
  valor_apurado: number | null;
  observacao: string | null;
  pago: boolean | null;
  data_pagamento: string | null;
  comprovante_url: string | null;
  sem_imposto?: boolean | null;
  data_vencimento?: string | null;
}

const EMPTY_LINK_DIALOG = {
  open: false,
  taxId: null as string | null,
  taxName: "",
  currentUrl: "",
  currentNome: "",
  valorApurado: "",
  dataVencimento: "",
  competenciaRef: "",
  competenciaTocada: false,
  vencimentoDia: null as number | null,
  targetCompetenceId: "",
  pendingStoragePath: "",
  originalUrl: "",
};

interface FiscalTaxesStageProps {
  companyId: string;
  competenceId: string;
  diretorioImpostos?: string | null;
  diretorioObrigacoes?: string | null;
  isMei?: boolean;
}

export function FiscalTaxesStage({ companyId, competenceId, diretorioImpostos, diretorioObrigacoes, isMei }: FiscalTaxesStageProps) {
  const { openMedia } = useMediaViewer();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  const MEI_PORTAL_URL = "https://www8.receita.fazenda.gov.br/SimplesNacional/Aplicacoes/ATSPO/pgmei.app/Identificacao";

  const copyDirectory = async (path: string, label: string = "Diretório") => {
    if (!path) {
      toast.info(`${label} não configurado`);
      return;
    }
    try {
      await navigator.clipboard.writeText(path);
      toast.success("Caminho copiado! Cole na barra de endereço do Explorador", {
        duration: 4000,
      });
    } catch {
      toast.info(path);
    }
  };

  const openExplorer = () => {
    fileInputRef.current?.click();
  };

  const [linkDialog, setLinkDialog] = useState<{
    open: boolean;
    taxId: string | null;
    taxName: string;
    currentUrl: string;
    currentNome: string;
    valorApurado: string;
    dataVencimento: string;
    competenciaRef: string;
    competenciaTocada: boolean;
    vencimentoDia: number | null;
    targetCompetenceId: string;
    pendingStoragePath: string;
    originalUrl: string;
  }>({ ...EMPTY_LINK_DIALOG });

  
  const [paymentDialog, setPaymentDialog] = useState<{
    open: boolean;
    taxId: string | null;
    taxName: string;
    dataPagamento: string;
    comprovanteUrl: string;
    targetCompetenceId: string;
  }>({
    open: false,
    taxId: null,
    taxName: "",
    dataPagamento: format(new Date(), "yyyy-MM-dd"),
    comprovanteUrl: "",
    targetCompetenceId: "",
  });

  // Fetch competence data
  const { data: competence } = useQuery({
    queryKey: ["competence", competenceId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("competences")
        .select("ano_mes")
        .eq("id", competenceId)
        .single();

      if (error) throw error;
      return data;
    },
    enabled: !!competenceId,
  });

  const { data: sendHistory = [] } = useSendHistory(companyId, competenceId, "fiscal");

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

  // Fetch company taxes
  const { data: companyTaxes, isLoading: isLoadingTaxes } = useQuery({
    queryKey: ["company-fiscal-taxes", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_taxes")
        .select(`
          id,
          tax_id,
          habilitado,
          vencimento_especifico,
          tax_catalog (*)
        `)
        .eq("company_id", companyId)
        .eq("habilitado", true);

      if (error) throw error;
      // Exclude payroll-related taxes (FGTS, INSS Patronal) — they belong to the DP module
      return (data as unknown as CompanyTax[]).filter(ct => ct.tax_catalog?.tipo !== "folha");
    },
  });

  // Fetch tax documents for this competence
  const { data: taxDocuments, isLoading: isLoadingDocs } = useQuery({
    queryKey: ["company-tax-documents", companyId, competenceId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_tax_documents")
        .select("*")
        .eq("company_id", companyId)
        .eq("competence_id", competenceId);

      if (error) throw error;
      return data as TaxDocument[];
    },
  });

  // Fetch pending annual taxes from January (for Alvará etc.)
  // If we're past January and there's an unpaid annual tax, show it
  const { data: pendingAnnualTaxDocs } = useQuery({
    queryKey: ["pending-annual-taxes", companyId, competence?.ano_mes],
    queryFn: async (): Promise<{
      januaryCompetenceId: string;
      unpaidTaxIds: string[];
      janDocs: TaxDocument[];
    } | null> => {
      if (!competence?.ano_mes) return null;
      
      const currentYear = competence.ano_mes.split("-")[0];
      const currentMonth = parseInt(competence.ano_mes.split("-")[1]);
      
      // Only check if we're past January
      if (currentMonth <= 1) return null;
      
      // Get January competence for this year
      const januaryAnoMes = `${currentYear}-01`;
      
      // Get the January competence ID
      const { data: januaryCompetence } = await supabase
        .from("competences")
        .select("id")
        .eq("ano_mes", januaryAnoMes)
        .maybeSingle();
      
      if (!januaryCompetence) return null;
      
      // Get annual taxes that are enabled for this company
      const annualTaxes = companyTaxes?.filter(
        ct => ct.tax_catalog.periodicidade === "anual"
      ) || [];
      
      if (annualTaxes.length === 0) return null;
      
      // Get tax documents from January for these annual taxes
      const { data: janDocs, error } = await supabase
        .from("company_tax_documents")
        .select("*")
        .eq("company_id", companyId)
        .eq("competence_id", januaryCompetence.id)
        .in("tax_id", annualTaxes.map(t => t.tax_id));
      
      if (error) throw error;
      
      // Return only unpaid/unresolved annual taxes
      const unpaidAnnualTaxIds = new Set<string>();
      
      for (const annualTax of annualTaxes) {
        const janDoc = janDocs?.find(d => d.tax_id === annualTax.tax_id);
        // If no doc, or doc exists but not paid and not sem_imposto, it's pending
        if (!janDoc || (!janDoc.pago && !janDoc.sem_imposto)) {
          unpaidAnnualTaxIds.add(annualTax.tax_id);
        }
      }
      
      return {
        januaryCompetenceId: januaryCompetence.id,
        unpaidTaxIds: Array.from(unpaidAnnualTaxIds),
        janDocs: (janDocs || []) as TaxDocument[],
      };
    },
    enabled: !!competence?.ano_mes && !!companyTaxes,
  });

  // Fetch overdue monthly taxes from previous months
  const { data: overdueTaxes } = useOverdueTaxes(companyId, competence?.ano_mes, companyTaxes);

  // Mutation to save/update tax document
  const saveTaxDocumentMutation = useMutation({
    mutationFn: async ({ 
      taxId, 
      guiaUrl, 
      guiaNome,
      valorApurado,
      dataVencimento,
      competenciaRef,
      taxName,
      vencimentoDia,
      targetCompetenceId,
    }: { 
      taxId: string; 
      guiaUrl: string; 
      guiaNome: string;
      valorApurado: number | null;
      dataVencimento: string;
      competenciaRef: string;
      taxName: string;
      vencimentoDia: number | null;
      targetCompetenceId: string;
    }) => {
      const effectiveCompetenceId = targetCompetenceId || competenceId;
      const docsSource: TaxDocument[] =
        effectiveCompetenceId === competenceId
          ? (taxDocuments || [])
          : ((pendingAnnualTaxDocs?.janDocs || []) as TaxDocument[]);
      const existingDoc = docsSource.find(d => d.tax_id === taxId);
      let taxDocId: string | null = null;

      let savedDocument: TaxDocument;
      if (existingDoc) {
        const { data, error } = await supabase
          .from("company_tax_documents")
          .update({
            guia_url: guiaUrl || null,
            guia_nome: guiaNome || null,
            valor_apurado: valorApurado,
            data_vencimento: dataVencimento || null,
            competencia_ref: competenciaRef || null,
            updated_at: new Date().toISOString(),
          })
          .eq("id", existingDoc.id)
          .select("*")
          .single();

        if (error) throw error;
        savedDocument = data as TaxDocument;
        taxDocId = existingDoc.id;
      } else {
        const { data, error } = await supabase
          .from("company_tax_documents")
          .insert({
            company_id: companyId,
            competence_id: effectiveCompetenceId,
            tax_id: taxId,
            guia_url: guiaUrl || null,
            guia_nome: guiaNome || null,
            valor_apurado: valorApurado,
            data_vencimento: dataVencimento || null,
            competencia_ref: competenciaRef || null,
          })
          .select("*")
          .single();

        if (error) throw error;
        savedDocument = data as TaxDocument;
        taxDocId = data.id;
      }

      // Create or update financial transaction if value is provided
      // Mantém comportamento atual: transação financeira é criada com base na competência atual carregada.
      // (Para anuais pendentes de Janeiro, essa transação normalmente já existe do lançamento original.)
      if (valorApurado && valorApurado > 0 && competence?.ano_mes && taxDocId) {
        const IMPOSTOS_CATEGORY_ID = "d48257f2-d45c-4921-a8d5-007ca0f5f498";
        
        // Usa a data de vencimento informada; se ausente, calcula pela competência
        const [year, month] = competence.ano_mes.split("-").map(Number);
        const dueDay = vencimentoDia || 20;
        const dueDate = dataVencimento || `${year}-${String(month).padStart(2, '0')}-${String(dueDay).padStart(2, '0')}`;
        const competenciaLancamento = competenciaRef || competence.ano_mes;

        // Check if transaction already exists for this tax document
        const { data: existingTransaction } = await supabase
          .from("company_financial_transactions")
          .select("id")
          .eq("company_id", companyId)
          .eq("reference_type", "tax_document")
          .eq("reference_id", taxDocId)
          .maybeSingle();

        if (existingTransaction) {
          // Update existing transaction
          const { error: updateError } = await supabase
            .from("company_financial_transactions")
            .update({
              valor: valorApurado,
              descricao: `${taxName} - ${competenciaLancamento}`,
              data_vencimento: dueDate,
              competencia: competenciaLancamento,
              updated_at: new Date().toISOString(),
            })
            .eq("id", existingTransaction.id);

          if (updateError) {
            console.error("Error updating financial transaction:", updateError);
          }
        } else {
          // Create new financial transaction
          const { error: insertError } = await supabase
            .from("company_financial_transactions")
            .insert({
              company_id: companyId,
              competencia: competenciaLancamento,
              tipo: "despesa",
              origem: "imposto",
              descricao: `${taxName} - ${competenciaLancamento}`,
              valor: valorApurado,
              data_vencimento: dueDate,
              categoria_id: IMPOSTOS_CATEGORY_ID,
              status: "pendente",
              reference_type: "tax_document",
              reference_id: taxDocId,
            });

          if (insertError) {
            console.error("Error creating financial transaction:", insertError);
          }
        }
      }

      return { savedDocument, effectiveCompetenceId };
    },
    onSuccess: async ({ savedDocument, effectiveCompetenceId }) => {
      if (effectiveCompetenceId === competenceId) {
        queryClient.setQueryData<TaxDocument[]>(
          ["company-tax-documents", companyId, competenceId],
          (current = []) => {
            const withoutSaved = current.filter((doc) => doc.id !== savedDocument.id);
            return [...withoutSaved, savedDocument];
          },
        );
      }
      await queryClient.invalidateQueries({ queryKey: ["company-tax-documents", companyId, competenceId] });
      // Atualiza também progressos (FiscalWorkflow)
      queryClient.invalidateQueries({ queryKey: ["company-tax-documents-progress", companyId] });
      queryClient.invalidateQueries({ queryKey: ["company-tax-documents-january-progress", companyId] });
      // Atualiza lista de anuais pendentes (janDocs)
      queryClient.invalidateQueries({ queryKey: ["pending-annual-taxes", companyId] });
      queryClient.invalidateQueries({ queryKey: ["fiscal-overview-tax-docs", companyId] });
      queryClient.invalidateQueries({ queryKey: ["client-tax-records", companyId] });
      queryClient.invalidateQueries({ queryKey: ["client-tax-docs-pendencies", companyId] });
      queryClient.invalidateQueries({ queryKey: ["company-transactions"] });
      toast.success("Guia anexada com sucesso!");
      setLinkDialog({ ...EMPTY_LINK_DIALOG });
    },
    onError: async (error: Error) => {
      console.error("Error saving tax document:", error);
      const pendingPath = linkDialog.pendingStoragePath.replace(/^company-documents\//, "");
      if (pendingPath) {
        const { error: cleanupError } = await supabase.storage.from("company-documents").remove([pendingPath]);
        if (cleanupError) console.error("Error cleaning unsaved fiscal guide:", cleanupError);
        setLinkDialog((current) => ({
          ...current,
          currentUrl: current.originalUrl,
          currentNome: "",
          pendingStoragePath: "",
        }));
      }
      toast.error(error.message || "Erro ao salvar guia");
    },
  });

  // Mutation to remove guia
  const removeGuiaMutation = useMutation({
    mutationFn: async ({ taxId, targetCompetenceId }: { taxId: string; targetCompetenceId: string }) => {
      const effectiveCompetenceId = targetCompetenceId || competenceId;
      const docsSource: TaxDocument[] =
        effectiveCompetenceId === competenceId
          ? (taxDocuments || [])
          : ((pendingAnnualTaxDocs?.janDocs || []) as TaxDocument[]);
      const existingDoc = docsSource.find(d => d.tax_id === taxId);
      if (existingDoc) {
        const { error } = await supabase
          .from("company_tax_documents")
          .update({
            guia_url: null,
            guia_nome: null,
            updated_at: new Date().toISOString(),
          })
          .eq("id", existingDoc.id);

        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["company-tax-documents", companyId, competenceId] });
      queryClient.invalidateQueries({ queryKey: ["company-tax-documents-progress", companyId] });
      queryClient.invalidateQueries({ queryKey: ["company-tax-documents-january-progress", companyId] });
      queryClient.invalidateQueries({ queryKey: ["pending-annual-taxes", companyId] });
      toast.success("Guia removida!");
    },
    onError: () => {
      toast.error("Erro ao remover guia");
    },
  });

  // Mutation to mark as paid
  const markAsPaidMutation = useMutation({
    mutationFn: async ({ 
      taxId, 
      pago, 
      dataPagamento, 
      comprovanteUrl,
      taxName,
      targetCompetenceId,
    }: { 
      taxId: string; 
      pago: boolean; 
      dataPagamento?: string;
      comprovanteUrl?: string;
      taxName?: string;
      targetCompetenceId: string;
    }) => {
      const effectiveCompetenceId = targetCompetenceId || competenceId;
      const docsSource: TaxDocument[] =
        effectiveCompetenceId === competenceId
          ? (taxDocuments || [])
          : ((pendingAnnualTaxDocs?.janDocs || []) as TaxDocument[]);
      const existingDoc = docsSource.find(d => d.tax_id === taxId);
      let taxDocId = existingDoc?.id;

      if (existingDoc) {
        const { error } = await supabase
          .from("company_tax_documents")
          .update({
            pago,
            data_pagamento: pago ? dataPagamento : null,
            comprovante_url: pago ? comprovanteUrl : null,
            sem_imposto: false, // Reset sem_imposto when marking as paid
            updated_at: new Date().toISOString(),
          })
          .eq("id", existingDoc.id);

        if (error) throw error;
      } else {
        const { data: insertedDoc, error } = await supabase
          .from("company_tax_documents")
          .insert({
            company_id: companyId,
            competence_id: effectiveCompetenceId,
            tax_id: taxId,
            pago,
            data_pagamento: pago ? dataPagamento : null,
            comprovante_url: pago ? comprovanteUrl : null,
            sem_imposto: false,
          })
          .select("id")
          .single();

        if (error) throw error;
        taxDocId = insertedDoc.id;
      }

      // Keep related financial transaction synchronized with fiscal payment status
      if (taxDocId) {
        const { data: relatedTransaction, error: txFindError } = await supabase
          .from("company_financial_transactions")
          .select("id")
          .eq("company_id", companyId)
          .eq("reference_type", "tax_document")
          .eq("reference_id", taxDocId)
          .maybeSingle();

        if (txFindError) throw txFindError;

        if (relatedTransaction) {
          const { error: txUpdateError } = await supabase
            .from("company_financial_transactions")
            .update({
              status: pago ? "pago" : "pendente",
              data_pagamento: pago ? dataPagamento || format(new Date(), "yyyy-MM-dd") : null,
              updated_at: new Date().toISOString(),
            })
            .eq("id", relatedTransaction.id);

          if (txUpdateError) throw txUpdateError;
        }
      }

      // If marking as paid, send confirmation message to client
      if (pago) {
        const { data: { user } } = await supabase.auth.getUser();
        
        if (user) {
          const confirmationMessage = `✅ Confirmamos que o pagamento do imposto ${taxName || ""} foi verificado no sistema da Receita Federal. A baixa foi registrada com sucesso${dataPagamento ? ` em ${format(new Date(dataPagamento), "dd/MM/yyyy", { locale: ptBR })}` : ""}.`;
          
          // Find pending client requests for this tax payment (guia_paga category)
          const { data: pendingRequests } = await supabase
            .from("client_requests")
            .select("id, user_id")
            .eq("company_id", companyId)
            .eq("category", "guia_paga")
            .in("status", ["aberta", "aberto", "em_andamento"]);

          if (pendingRequests && pendingRequests.length > 0) {
            // Reply to existing request
            const relevantRequest = pendingRequests[0];
            
            await supabase
              .from("client_request_messages")
              .insert({
                request_id: relevantRequest.id,
                user_id: user.id,
                message: confirmationMessage,
                is_internal: false,
              });

            // Mark the request as concluded
            await supabase
              .from("client_requests")
              .update({ 
                status: "concluida",
                updated_at: new Date().toISOString()
              })
              .eq("id", relevantRequest.id);
          } else {
            // Create a new confirmation request so the client sees the payment was confirmed
            const protocol = `SOL-${format(new Date(), "yyyyMMdd")}-${Math.floor(Math.random() * 100000).toString().padStart(5, "0")}`;
            
            // Get a user_id from company members to associate the request
            const { data: companyMember } = await supabase
              .from("company_members")
              .select("user_id")
              .eq("company_id", companyId)
              .eq("status", "ativo")
              .not("user_id", "is", null)
              .limit(1)
              .maybeSingle();

            if (companyMember?.user_id) {
              const { data: newRequest } = await supabase
                .from("client_requests")
                .insert({
                  company_id: companyId,
                  user_id: companyMember.user_id,
                  category: "guia_paga",
                  subject: `Confirmação de Pagamento - ${taxName || "Imposto"}`,
                  message: `Pagamento do imposto ${taxName || ""} confirmado pela contabilidade.`,
                  protocol,
                  status: "concluida",
                })
                .select("id")
                .single();

              if (newRequest) {
                await supabase
                  .from("client_request_messages")
                  .insert({
                    request_id: newRequest.id,
                    user_id: user.id,
                    message: confirmationMessage,
                    is_internal: false,
                  });
              }
            }
          }
        }
      }
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["company-tax-documents", companyId, competenceId] });
      queryClient.invalidateQueries({ queryKey: ["company-tax-documents-progress", companyId] });
      queryClient.invalidateQueries({ queryKey: ["company-tax-documents-january-progress", companyId] });
      queryClient.invalidateQueries({ queryKey: ["pending-annual-taxes", companyId] });
      queryClient.invalidateQueries({ queryKey: ["overdue-monthly-taxes", companyId] }); // Invalidate overdue taxes
      queryClient.invalidateQueries({ queryKey: ["financial-transactions", companyId] });
      queryClient.invalidateQueries({ queryKey: ["company-transactions"] });
      queryClient.invalidateQueries({ queryKey: ["client-requests"] });
      queryClient.invalidateQueries({ queryKey: ["pending-conversations"] });
      queryClient.invalidateQueries({ queryKey: ["fiscal-overview-tax-docs", companyId] });
      queryClient.invalidateQueries({ queryKey: ["client-tax-records", companyId] });
      queryClient.invalidateQueries({ queryKey: ["client-tax-docs-pendencies", companyId] });
      toast.success(variables.pago ? "Imposto marcado como pago!" : "Status de pagamento removido!");
      setPaymentDialog({ open: false, taxId: null, taxName: "", dataPagamento: format(new Date(), "yyyy-MM-dd"), comprovanteUrl: "", targetCompetenceId: "" });
    },
    onError: () => {
      toast.error("Erro ao atualizar status de pagamento");
    },
  });

  // Mutation to mark as sem imposto
  const markAsSemImpostoMutation = useMutation({
    mutationFn: async ({ 
      taxId, 
      semImposto,
      targetCompetenceId,
    }: { 
      taxId: string; 
      semImposto: boolean;
      targetCompetenceId: string;
    }) => {
      const effectiveCompetenceId = targetCompetenceId || competenceId;
      const docsSource: TaxDocument[] =
        effectiveCompetenceId === competenceId
          ? (taxDocuments || [])
          : ((pendingAnnualTaxDocs?.janDocs || []) as TaxDocument[]);
      const existingDoc = docsSource.find(d => d.tax_id === taxId);

      if (existingDoc) {
        const { error } = await supabase
          .from("company_tax_documents")
          .update({
            sem_imposto: semImposto,
            pago: false, // Reset paid status when marking as sem imposto
            data_pagamento: null,
            comprovante_url: null,
            guia_url: semImposto ? null : existingDoc.guia_url,
            guia_nome: semImposto ? null : existingDoc.guia_nome,
            valor_apurado: semImposto ? null : existingDoc.valor_apurado,
            updated_at: new Date().toISOString(),
          })
          .eq("id", existingDoc.id);

        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("company_tax_documents")
          .insert({
            company_id: companyId,
            competence_id: effectiveCompetenceId,
            tax_id: taxId,
            sem_imposto: semImposto,
            pago: false,
          });

        if (error) throw error;
      }
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["company-tax-documents", companyId, competenceId] });
      queryClient.invalidateQueries({ queryKey: ["company-tax-documents-progress", companyId] });
      queryClient.invalidateQueries({ queryKey: ["company-tax-documents-january-progress", companyId] });
      queryClient.invalidateQueries({ queryKey: ["pending-annual-taxes", companyId] });
      toast.success(variables.semImposto ? "Marcado como sem imposto neste mês!" : "Status removido!");
    },
    onError: () => {
      toast.error("Erro ao atualizar status");
    },
  });

  // Filter monthly taxes and add pending annual taxes
  const monthlyTaxes = (companyTaxes || []).filter(
    ct => ct.tax_catalog.periodicidade !== "anual"
  );
  
  // Get annual taxes only if we're in January OR if there are unpaid annual taxes from January
  const annualTaxes = (companyTaxes || []).filter(
    ct => ct.tax_catalog.periodicidade === "anual"
  );
  
  const currentMonth = competence?.ano_mes ? parseInt(competence.ano_mes.split("-")[1]) : 0;
  const isJanuary = currentMonth === 1;
  
  // Determine which annual taxes to show
  const visibleAnnualTaxes = annualTaxes.filter(at => {
    if (isJanuary) return true; // Always show in January
    
    // For other months, check if there's an unpaid annual tax from January
    if (pendingAnnualTaxDocs && pendingAnnualTaxDocs.unpaidTaxIds?.includes(at.tax_id)) {
      return true; // Show pending annual taxes
    }
    
    return false;
  });
  
  const taxes = [...monthlyTaxes, ...visibleAnnualTaxes];
  
  // Helper to get tax document - for annual taxes past January, get from January competence
  const getTaxDocument = (taxId: string, isAnnual: boolean = false) => {
    // First check current competence
    const currentDoc = taxDocuments?.find(d => d.tax_id === taxId);
    if (currentDoc) return currentDoc;
    
    // For annual taxes past January, check January's documents
    if (isAnnual && !isJanuary && pendingAnnualTaxDocs?.janDocs) {
      return pendingAnnualTaxDocs.janDocs.find(d => d.tax_id === taxId);
    }
    
    return undefined;
  };
  
  // Helper to check if a tax is an annual tax shown as pending
  const isPendingAnnualTax = (taxId: string) => {
    if (isJanuary) return false;
    return pendingAnnualTaxDocs?.unpaidTaxIds?.includes(taxId) || false;
  };

  const taxesWithGuia = taxes.filter(t => {
    const isAnnual = t.tax_catalog.periodicidade === "anual";
    const doc = getTaxDocument(t.tax_id, isAnnual);
    return doc?.guia_url;
  }).length;

  const taxesPaid = taxes.filter(t => {
    const isAnnual = t.tax_catalog.periodicidade === "anual";
    const doc = getTaxDocument(t.tax_id, isAnnual);
    return doc?.pago;
  }).length;

  const taxesSemImposto = taxes.filter(t => {
    const isAnnual = t.tax_catalog.periodicidade === "anual";
    const doc = getTaxDocument(t.tax_id, isAnnual);
    return doc?.sem_imposto;
  }).length;

  // Progresso: 50% quando anexar guia, 100% quando marcar como pago.
  // Observação: "Sem imposto" conta como 100% (resolved) mesmo sem guia.
  let totalPoints = 0;
  let completedPoints = 0;
  
  taxes.forEach((t) => {
    const isAnnual = t.tax_catalog.periodicidade === "anual";
    const doc = getTaxDocument(t.tax_id, isAnnual);
    const hasGuia = !!doc?.guia_url;
    const isPaid = !!doc?.pago;
    const isSemImposto = !!doc?.sem_imposto;
    const isDeclaracao = !!t.tax_catalog.is_declaracao;

    if (isDeclaracao) {
      totalPoints += 1;
      if (hasGuia) completedPoints += 1;
      return;
    }

    // Se não tem imposto, considera 100% (2 pontos) diretamente
    if (isSemImposto) {
      totalPoints += 2;
      completedPoints += 2;
      return;
    }

    totalPoints += 2;
    if (hasGuia) completedPoints += 1;
    if (isPaid) completedPoints += 1;
  });
  // Etapa "Envio por e-mail" das guias ao cliente
  if (taxes.length > 0) {
    totalPoints += 1;
    if (sendHistory.length > 0) completedPoints += 1;
  }
  
  const progress = totalPoints > 0 ? Math.round((completedPoints / totalPoints) * 100) : 0;
  const isComplete = totalPoints > 0 && completedPoints === totalPoints;

  const getTipoLabel = (tipo: string) => {
    const labels: Record<string, string> = {
      federal: "Federal",
      estadual: "Estadual",
      municipal: "Municipal",
      folha: "Folha",
    };
    return labels[tipo] || tipo;
  };

  const getTipoColor = (tipo: string) => {
    const colors: Record<string, string> = {
      federal: "bg-blue-500/10 text-blue-700 border-blue-500/30",
      estadual: "bg-green-500/10 text-green-700 border-green-500/30",
      municipal: "bg-purple-500/10 text-purple-700 border-purple-500/30",
      folha: "bg-orange-500/10 text-orange-700 border-orange-500/30",
    };
    return colors[tipo] || "";
  };

  // Sugestão de vencimento: mês de trabalho atual, no dia padrão do imposto
  // (a competência da guia é o mês anterior — mês efetivamente trabalhado pela empresa)
  const suggestDueDate = (dia: number | null) => {
    if (!competence?.ano_mes) return "";
    const [year, month] = competence.ano_mes.split("-").map(Number);
    if (!year || !month) return "";
    const lastDay = new Date(year, month, 0).getDate();
    const day = Math.min(dia || 20, lastDay);
    return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  };

  const handleOpenLinkDialog = (tax: CompanyTax, isAnnual: boolean = false) => {
    const doc = getTaxDocument(tax.tax_id, isAnnual);
    const targetCompetenceId =
      isAnnual && !isJanuary && isPendingAnnualTax(tax.tax_id) && pendingAnnualTaxDocs?.januaryCompetenceId
        ? pendingAnnualTaxDocs.januaryCompetenceId
        : competenceId;
    const vencDia = tax.vencimento_especifico || tax.tax_catalog.vencimento_padrao;
    const venc = doc?.data_vencimento || suggestDueDate(vencDia);
    setLinkDialog({
      open: true,
      taxId: tax.tax_id,
      taxName: tax.tax_catalog.nome,
      currentUrl: doc?.guia_url || "",
      currentNome: doc?.guia_nome || "",
      valorApurado: doc?.valor_apurado?.toString() || "",
      dataVencimento: venc,
      competenciaRef:
        (doc as any)?.competencia_ref || competenciaFromVencimento(venc),
      competenciaTocada: false,
      vencimentoDia: vencDia,
      targetCompetenceId,
      pendingStoragePath: "",
      originalUrl: doc?.guia_url || "",
    });
  };

  const closeLinkDialog = async () => {
    if (saveTaxDocumentMutation.isPending) return;
    if (linkDialog.pendingStoragePath) {
      const shouldDiscard = window.confirm("O arquivo enviado ainda não foi salvo na guia. Deseja descartá-lo?");
      if (!shouldDiscard) return;
      const path = linkDialog.pendingStoragePath.replace(/^company-documents\//, "");
      const { error } = await supabase.storage.from("company-documents").remove([path]);
      if (error) {
        toast.error("Não foi possível descartar o arquivo. Tente novamente.");
        return;
      }
    }
    setLinkDialog({ ...EMPTY_LINK_DIALOG });
  };

  const handleOpenPaymentDialog = (tax: CompanyTax, isAnnual: boolean = false) => {
    const doc = getTaxDocument(tax.tax_id, isAnnual);
    const targetCompetenceId =
      isAnnual && !isJanuary && isPendingAnnualTax(tax.tax_id) && pendingAnnualTaxDocs?.januaryCompetenceId
        ? pendingAnnualTaxDocs.januaryCompetenceId
        : competenceId;
    setPaymentDialog({
      open: true,
      taxId: tax.tax_id,
      taxName: tax.tax_catalog.nome,
      dataPagamento: doc?.data_pagamento || format(new Date(), "yyyy-MM-dd"),
      comprovanteUrl: doc?.comprovante_url || "",
      targetCompetenceId,
    });
  };

  const handleSaveLink = () => {
    if (!linkDialog.taxId) return;
    const valor = linkDialog.valorApurado ? parseFloat(linkDialog.valorApurado.replace(/\./g, '').replace(',', '.')) : null;
    if (!valor || valor <= 0) {
      toast.error("Informe o valor da guia");
      return;
    }
    if (!linkDialog.dataVencimento) {
      toast.error("Informe a data de vencimento da guia");
      return;
    }
    if (!linkDialog.competenciaRef) {
      toast.error("Informe a competência da guia");
      return;
    }
    saveTaxDocumentMutation.mutate({
      taxId: linkDialog.taxId,
      guiaUrl: linkDialog.currentUrl,
      guiaNome: linkDialog.currentNome,
      valorApurado: valor,
      dataVencimento: linkDialog.dataVencimento,
      competenciaRef: linkDialog.competenciaRef,
      taxName: linkDialog.taxName,
      vencimentoDia: linkDialog.vencimentoDia,
      targetCompetenceId: linkDialog.targetCompetenceId || competenceId,
    });
  };

  const handleSavePayment = () => {
    if (!paymentDialog.taxId) return;
    markAsPaidMutation.mutate({
      taxId: paymentDialog.taxId,
      pago: true,
      dataPagamento: paymentDialog.dataPagamento,
      comprovanteUrl: paymentDialog.comprovanteUrl,
      taxName: paymentDialog.taxName,
      targetCompetenceId: paymentDialog.targetCompetenceId || competenceId,
    });
  };

  const handleRemovePayment = (taxId: string, isAnnual: boolean) => {
    const targetCompetenceId =
      isAnnual && !isJanuary && isPendingAnnualTax(taxId) && pendingAnnualTaxDocs?.januaryCompetenceId
        ? pendingAnnualTaxDocs.januaryCompetenceId
        : competenceId;
    markAsPaidMutation.mutate({
      taxId,
      pago: false,
      targetCompetenceId,
    });
  };

  if (taxes.length === 0) {
    return null;
  }

  const isLoading = isLoadingTaxes || isLoadingDocs;

  return (
    <>
      {/* Header com resumo */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Calculator className="h-4 w-4 text-primary" />
          <span className="font-medium text-sm">Impostos</span>
          <Badge variant="outline" className="text-xs bg-amber-500/10 text-amber-700 border-amber-500/30">
            {taxes.length} imposto(s)
          </Badge>
          {taxesWithGuia > 0 && (
            <Badge variant="outline" className="text-xs bg-blue-500/10 text-blue-700 border-blue-500/30">
              {taxesWithGuia} guia(s)
            </Badge>
          )}
          {taxesPaid > 0 && (
            <Badge variant="default" className="bg-green-600 text-xs">
              {taxesPaid} pago(s)
            </Badge>
          )}
          {taxesSemImposto > 0 && (
            <Badge variant="outline" className="text-xs bg-gray-500/10 text-gray-600 border-gray-500/30">
              {taxesSemImposto} sem imposto
            </Badge>
          )}
          {overdueTaxes && overdueTaxes.length > 0 && (
            <Badge variant="destructive" className="text-xs">
              {overdueTaxes.length} atrasado(s)
            </Badge>
          )}
          {isMei && (
            <Button
              variant="outline"
              size="sm"
              className="h-6 text-xs ml-2"
              onClick={() => window.open(MEI_PORTAL_URL, "_blank")}
            >
              <ExternalLink className="h-3 w-3 mr-1" />
              Portal MEI
            </Button>
          )}
        </div>
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <SendDocumentsButton companyId={companyId} competenceId={competenceId} scope="fiscal" />
          <Progress value={progress} className="w-24 h-2" />
          <span>{completedPoints}/{totalPoints}</span>
        </div>
      </div>

      {/* Lista de impostos */}
      <div className="border rounded-lg divide-y">
        {isLoading ? (
          <div className="p-4 text-center text-muted-foreground text-sm">
            Carregando impostos...
          </div>
        ) : (
          taxes.map((companyTax, index) => {
            const tax = companyTax.tax_catalog;
            const isAnnual = tax.periodicidade === "anual";
            const isDeclaracao = !!tax.is_declaracao;
            const isPendingFromJan = isPendingAnnualTax(companyTax.tax_id);
            const targetCompetenceId =
              isAnnual && !isJanuary && isPendingFromJan && pendingAnnualTaxDocs?.januaryCompetenceId
                ? pendingAnnualTaxDocs.januaryCompetenceId
                : competenceId;
            const doc = getTaxDocument(companyTax.tax_id, isAnnual);
            const hasGuia = !!doc?.guia_url;
            const isPaid = !!doc?.pago;
            const isSemImposto = !!doc?.sem_imposto;
            // For declarations, having attachment means resolved
            const isDeclaracaoResolved = isDeclaracao && hasGuia;

            return (
              <div
                key={companyTax.id}
                className={`flex items-center gap-4 p-3 transition-colors ${
                  isDeclaracaoResolved
                    ? "bg-green-500/5"
                    : isPaid 
                      ? "bg-green-500/5" 
                      : isSemImposto
                        ? "bg-gray-500/5"
                        : isPendingFromJan
                          ? "bg-red-500/5"
                          : hasGuia
                            ? "bg-blue-500/5"
                            : "hover:bg-muted/30"
                }`}
              >
                <div className={`flex items-center justify-center w-6 h-6 rounded-full text-xs font-medium ${
                  isDeclaracaoResolved
                    ? "bg-green-600 text-white"
                    : isPaid 
                      ? "bg-green-600 text-white" 
                      : isSemImposto
                        ? "bg-gray-500 text-white"
                        : isPendingFromJan
                          ? "bg-red-500 text-white"
                          : hasGuia
                            ? "bg-blue-600 text-white"
                            : "bg-muted text-muted-foreground"
                }`}>
                  {isDeclaracaoResolved || isPaid ? (
                    <CheckCircle className="h-3 w-3" />
                  ) : isSemImposto ? (
                    <Ban className="h-3 w-3" />
                  ) : hasGuia ? (
                    <LinkIcon className="h-3 w-3" />
                  ) : (
                    index + 1
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-medium text-sm">{tax.nome}</span>
                    <Badge variant="outline" className="text-xs">
                      {tax.codigo}
                    </Badge>
                    <Badge variant="outline" className={`text-xs ${getTipoColor(tax.tipo)}`}>
                      {getTipoLabel(tax.tipo)}
                    </Badge>
                    {isDeclaracao && (
                      <Badge variant="outline" className="text-xs bg-indigo-500/10 text-indigo-700 border-indigo-500/30">
                        Declaração
                      </Badge>
                    )}
                    {isAnnual && (
                      <Badge variant="outline" className="text-xs bg-amber-500/10 text-amber-700 border-amber-500/30">
                        Anual
                      </Badge>
                    )}
                    {isPendingFromJan && !isPaid && !isSemImposto && !isDeclaracaoResolved && (
                      <Badge variant="destructive" className="text-xs">
                        Pendente desde Janeiro
                      </Badge>
                    )}
                    {/* Badge para indicar aguardando pagamento do cliente */}
                    {!isDeclaracao && hasGuia && !isPaid && !isSemImposto && (
                      <Badge variant="outline" className="text-xs bg-amber-500/10 text-amber-700 border-amber-500/30">
                        Aguardando pagamento do cliente
                      </Badge>
                    )}
                  </div>
                  {hasGuia && !isSemImposto && (
                    <div className="flex items-center gap-2 mt-1 flex-wrap">
                      {doc?.guia_nome && (
                        <span className="text-xs text-muted-foreground">
                          Guia: {doc.guia_nome}
                        </span>
                      )}
                      {doc?.valor_apurado && (
                        <Badge variant="outline" className="text-xs bg-primary/10 text-primary border-primary/30">
                          {new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(doc.valor_apurado)}
                        </Badge>
                      )}
                    </div>
                  )}
                  {isSemImposto && (
                    <p className="text-xs text-gray-500 mt-1">
                      Sem imposto neste mês
                    </p>
                  )}
                  {isPaid && doc?.data_pagamento && (
                    <p className="text-xs text-green-600 mt-1">
                      Pago em: {format(new Date(doc.data_pagamento), "dd/MM/yyyy", { locale: ptBR })}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 flex-wrap justify-end">
                  {tax.vencimento_padrao && !isSemImposto && !tax.is_declaracao && (
                    <Badge variant="outline" className="text-xs">
                      Dia {companyTax.vencimento_especifico || tax.vencimento_padrao}
                    </Badge>
                  )}
                  
                  {/* Declaration handling (no payment controls) */}
                  {tax.is_declaracao ? (
                    <div className="flex items-center gap-1 flex-wrap">
                      {/* Directory buttons for declarations */}
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => copyDirectory(diretorioObrigacoes || "", "Diretório de Obrigações")}
                        title="Copiar diretório de obrigações"
                      >
                        <Copy className="h-3 w-3" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={openExplorer}
                        title="Abrir Explorador"
                      >
                        <FolderOpen className="h-3 w-3" />
                      </Button>
                      
                      {hasGuia ? (
                        <>
                          <Badge variant="default" className="bg-green-600 text-xs">
                            <CheckCircle className="h-3 w-3 mr-1" />
                            Concluída
                          </Badge>
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-blue-600 border-blue-600"
                            onClick={() => openMedia(doc?.guia_url!)}
                          >
                            <ExternalLink className="h-3 w-3 mr-1" />
                            Ver
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleOpenLinkDialog(companyTax, isAnnual)}
                          >
                            <LinkIcon className="h-3 w-3" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-destructive"
                             onClick={() => removeGuiaMutation.mutate({ taxId: companyTax.tax_id, targetCompetenceId })}
                            disabled={removeGuiaMutation.isPending}
                          >
                            <X className="h-3 w-3" />
                          </Button>
                        </>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleOpenLinkDialog(companyTax, isAnnual)}
                        >
                          <LinkIcon className="h-3 w-3 mr-1" />
                          Anexar Declaração
                        </Button>
                      )}
                    </div>
                  ) : (
                    <>
                      {/* Sem Imposto state */}
                      {isSemImposto ? (
                        <div className="flex items-center gap-1">
                          <Badge variant="outline" className="text-xs bg-gray-500/10 text-gray-600 border-gray-500/30">
                            <Ban className="h-3 w-3 mr-1" />
                            Sem Imposto
                          </Badge>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-destructive"
                             onClick={() => markAsSemImpostoMutation.mutate({ taxId: companyTax.tax_id, semImposto: false, targetCompetenceId })}
                            disabled={markAsSemImpostoMutation.isPending}
                          >
                            <X className="h-3 w-3" />
                          </Button>
                        </div>
                      ) : (
                        <>
                          {/* Directory buttons for taxes */}
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => copyDirectory(diretorioImpostos || "", "Diretório de Impostos")}
                            title="Copiar diretório de impostos"
                          >
                            <Copy className="h-3 w-3" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={openExplorer}
                            title="Abrir Explorador"
                          >
                            <FolderOpen className="h-3 w-3" />
                          </Button>

                          {/* Guia buttons */}
                          {hasGuia ? (
                            <div className="flex items-center gap-1">
                              <Button
                                size="sm"
                                variant="outline"
                                className="text-blue-600 border-blue-600"
                                onClick={() => openMedia(doc?.guia_url!)}
                              >
                                <ExternalLink className="h-3 w-3 mr-1" />
                                Ver Guia
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleOpenLinkDialog(companyTax, isAnnual)}
                              >
                                <LinkIcon className="h-3 w-3" />
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="text-destructive"
                                onClick={() => removeGuiaMutation.mutate({ taxId: companyTax.tax_id, targetCompetenceId })}
                                disabled={removeGuiaMutation.isPending}
                              >
                                <X className="h-3 w-3" />
                              </Button>
                            </div>
                          ) : (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleOpenLinkDialog(companyTax, isAnnual)}
                            >
                              <LinkIcon className="h-3 w-3 mr-1" />
                              Anexar Guia
                            </Button>
                          )}

                          {/* Comprovante de pagamento */}
                          {doc?.comprovante_url && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="text-green-600 border-green-600"
                              onClick={() => openMedia(doc.comprovante_url!)}
                            >
                              <ExternalLink className="h-3 w-3 mr-1" />
                              Ver Comprovante
                            </Button>
                          )}



                          {/* Payment buttons */}
                          {isPaid ? (
                            <div className="flex items-center gap-1">
                              <Badge variant="default" className="bg-green-600 text-xs">
                                <CheckCircle className="h-3 w-3 mr-1" />
                                Pago
                              </Badge>
                              {doc?.comprovante_url && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => openMedia(doc.comprovante_url!)}
                                >
                                  <ExternalLink className="h-3 w-3" />
                                </Button>
                              )}
                              <Button
                                size="sm"
                                variant="ghost"
                                className="text-destructive"
                                onClick={() => handleRemovePayment(companyTax.tax_id, isAnnual)}
                                disabled={markAsPaidMutation.isPending}
                              >
                                <X className="h-3 w-3" />
                              </Button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1">
                              {companyData?.telefone && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="border-green-500 text-green-600 hover:bg-green-50"
                                  title="Enviar lembrete via WhatsApp"
                                  onClick={() => {
                                    const nome = companyData.nome_fantasia || companyData.razao_social;
                                    const valor = doc?.valor_apurado 
                                      ? new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(doc.valor_apurado)
                                      : "valor a definir";
                                    const message = `Olá ${nome}, você ainda não pagou essa dívida: ${tax.nome} no valor de ${valor}.`;
                                    sendWhatsAppToCompany(companyId, message, `imposto:${tax.nome}`, doc?.id && doc?.guia_url && !doc?.pago ? { type: "tax", id: doc.id } : undefined);
                                  }}
                                >
                                  <MessageCircle className="h-3 w-3" />
                                </Button>
                              )}
                              <Button
                                size="sm"
                                className="btn-gold"
                                onClick={() => handleOpenPaymentDialog(companyTax, isAnnual)}
                              >
                                <DollarSign className="h-3 w-3 mr-1" />
                                Marcar Pago
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="text-gray-500 border-gray-400"
                                onClick={() => markAsSemImpostoMutation.mutate({ taxId: companyTax.tax_id, semImposto: true, targetCompetenceId })}
                                disabled={markAsSemImpostoMutation.isPending}
                              >
                                <Ban className="h-3 w-3 mr-1" />
                                Sem Imposto
                              </Button>
                            </div>
                          )}
                        </>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Seção de Impostos Atrasados de Meses Anteriores */}
      {overdueTaxes && overdueTaxes.length > 0 && (
        <div className="mt-6">
          <div className="flex items-center gap-2 mb-3">
            <Calculator className="h-4 w-4 text-destructive" />
            <span className="font-medium text-sm text-destructive">Impostos Atrasados</span>
            <Badge variant="destructive" className="text-xs">
              {overdueTaxes.length} atrasado(s)
            </Badge>
          </div>
          
          <div className="border border-destructive/30 rounded-lg divide-y bg-red-500/5">
            {overdueTaxes.map((overdueItem) => {
              const companyTax = companyTaxes?.find(ct => ct.tax_id === overdueItem.taxId);
              if (!companyTax) return null;
              
              const tax = companyTax.tax_catalog;
              const doc = overdueItem.doc;
              
              return (
                <div
                  key={`${overdueItem.competenceId}-${overdueItem.taxId}`}
                  className="flex items-center gap-4 p-3 transition-colors"
                >
                  <div className="flex items-center justify-center w-6 h-6 rounded-full text-xs font-medium bg-red-500 text-white">
                    !
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-medium text-sm">{tax.nome}</span>
                      <Badge variant="outline" className="text-xs">
                        {tax.codigo}
                      </Badge>
                      <Badge variant="outline" className={`text-xs ${getTipoColor(tax.tipo)}`}>
                        {getTipoLabel(tax.tipo)}
                      </Badge>
                      <Badge variant="destructive" className="text-xs">
                        Atrasado desde {overdueItem.competenceAnoMes}
                      </Badge>
                    </div>
                    {doc.guia_url && (
                      <div className="flex items-center gap-2 mt-1 flex-wrap">
                        {doc.guia_nome && (
                          <span className="text-xs text-muted-foreground">
                            Guia: {doc.guia_nome}
                          </span>
                        )}
                        {doc.valor_apurado && (
                          <Badge variant="outline" className="text-xs bg-primary/10 text-primary border-primary/30">
                            {new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(doc.valor_apurado)}
                          </Badge>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 flex-wrap justify-end">
                    {doc.guia_url && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="text-blue-600 border-blue-600"
                        onClick={() => openMedia(doc.guia_url!)}
                      >
                        <ExternalLink className="h-3 w-3 mr-1" />
                        Ver Guia
                      </Button>
                    )}
                    <Button
                      size="sm"
                      className="btn-gold"
                      onClick={() => {
                        setPaymentDialog({
                          open: true,
                          taxId: overdueItem.taxId,
                          taxName: tax.nome,
                          dataPagamento: format(new Date(), "yyyy-MM-dd"),
                          comprovanteUrl: doc.comprovante_url || "",
                          targetCompetenceId: overdueItem.competenceId,
                        });
                      }}
                    >
                      <DollarSign className="h-3 w-3 mr-1" />
                      Marcar Pago
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Dialog to add/edit link */}
      <Dialog open={linkDialog.open} onOpenChange={(open) => { if (!open) void closeLinkDialog(); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Anexar Guia - {linkDialog.taxName}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            {/* Input escondido para abrir explorador */}
            <input
              type="file"
              ref={fileInputRef}
              className="hidden"
              onChange={() => {}} // Não precisa fazer nada, só queremos abrir o explorador
            />
            
            {/* Botões para diretório de impostos */}
            <div className="flex gap-2">
              {diretorioImpostos && (
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={() => copyDirectory(diretorioImpostos)}
                >
                  <Copy className="h-4 w-4 mr-2" />
                  Copiar Diretório
                </Button>
              )}
              <Button
                variant="outline"
                className={diretorioImpostos ? "" : "w-full"}
                onClick={openExplorer}
              >
                <FolderOpen className="h-4 w-4 mr-2" />
                Abrir Explorador
              </Button>
            </div>
            <div className="space-y-2">
              <Label htmlFor="guia-url">Link da Guia de Pagamento</Label>
              <div className="flex gap-2">
                <Input
                  id="guia-url"
                  placeholder="https://..."
                  value={linkDialog.currentUrl}
                  onChange={(e) => setLinkDialog({ ...linkDialog, currentUrl: e.target.value })}
                  className="flex-1"
                />
                <FileUploadButton
                  companyId={companyId}
                  subfolder={`fiscal/impostos/${linkDialog.taxName || "geral"}`}
                  label="Upload"
                  onUploaded={(url, name, storagePath) =>
                    setLinkDialog((prev) => ({
                      ...prev,
                      currentUrl: storagePath || url,
                      currentNome: prev.currentNome || name,
                      pendingStoragePath: storagePath || "",
                    }))
                  }
                />
              </div>
              <p className="text-xs text-muted-foreground">
                Cole o link ou faça upload da guia de pagamento
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="guia-nome">Nome do Arquivo (opcional)</Label>
              <Input
                id="guia-nome"
                placeholder="Ex: DAS Janeiro 2024"
                value={linkDialog.currentNome}
                onChange={(e) => setLinkDialog({ ...linkDialog, currentNome: e.target.value })}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="valor-apurado">Valor do Imposto (R$) *</Label>
                <Input
                  id="valor-apurado"
                  type="text"
                  placeholder="0,00"
                  value={linkDialog.valorApurado}
                  onChange={(e) => setLinkDialog({ ...linkDialog, valorApurado: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="data-vencimento">Data de Vencimento *</Label>
                <Input
                  id="data-vencimento"
                  type="date"
                  value={linkDialog.dataVencimento}
                  onChange={(e) =>
                    setLinkDialog((prev) => ({
                      ...prev,
                      dataVencimento: e.target.value,
                      competenciaRef: prev.competenciaTocada
                        ? prev.competenciaRef
                        : competenciaFromVencimento(e.target.value),
                    }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="competencia-ref">Competência (mês/ano) *</Label>
                <Input
                  id="competencia-ref"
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
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              O valor, o vencimento e a competência informados aqui são os exibidos para o cliente.
              A competência é o mês trabalhado pela empresa (por padrão, o mês anterior ao vencimento) — ajuste se necessário.
            </p>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => void closeLinkDialog()}
              disabled={saveTaxDocumentMutation.isPending}
            >
              Cancelar
            </Button>
            <Button
              onClick={handleSaveLink}
              disabled={!linkDialog.currentUrl || !linkDialog.valorApurado || !linkDialog.dataVencimento || !linkDialog.competenciaRef || saveTaxDocumentMutation.isPending}
            >
              {saveTaxDocumentMutation.isPending ? "Salvando..." : "Salvar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog to mark as paid */}
      <Dialog open={paymentDialog.open} onOpenChange={(open) => !open && setPaymentDialog({ ...paymentDialog, open: false })}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Marcar como Pago - {paymentDialog.taxName}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="data-pagamento">Data do Pagamento</Label>
              <Input
                id="data-pagamento"
                type="date"
                value={paymentDialog.dataPagamento}
                onChange={(e) => setPaymentDialog({ ...paymentDialog, dataPagamento: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="comprovante-url">Link do Comprovante (opcional)</Label>
              <div className="flex gap-2">
                <Input
                  id="comprovante-url"
                  placeholder="https://..."
                  value={paymentDialog.comprovanteUrl}
                  onChange={(e) => setPaymentDialog({ ...paymentDialog, comprovanteUrl: e.target.value })}
                  className="flex-1"
                />
                <FileUploadButton
                  companyId={companyId}
                  subfolder={`fiscal/comprovantes/${paymentDialog.taxName || "geral"}`}
                  label="Upload"
                  onUploaded={(url) =>
                    setPaymentDialog((prev) => ({ ...prev, comprovanteUrl: url }))
                  }
                />
              </div>
              <p className="text-xs text-muted-foreground">
                Cole o link ou faça upload do comprovante de pagamento
              </p>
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
              onClick={handleSavePayment}
              disabled={!paymentDialog.dataPagamento || markAsPaidMutation.isPending}
              className="bg-green-600 hover:bg-green-700"
            >
              {markAsPaidMutation.isPending ? "Salvando..." : "Confirmar Pagamento"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
