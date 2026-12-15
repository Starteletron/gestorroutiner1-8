import { cn } from "@/lib/utils";
import { CheckCircle2, Download, FileText, Receipt, ShieldAlert } from "lucide-react";
import { format, parseISO } from "date-fns";
import { Button } from "@/components/ui/button";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { useMediaViewer } from "@/components/ui/MediaViewer";
import { resolveStorageUrl } from "@/lib/storage-urls";
import { invalidateInstallmentQueries, resolveInstallmentPaymentStatus } from "@/lib/installment-status";

export type InstallmentDocumentClient = {
  id: string;
  installment_id: string;
  competence_id: string;
  tipo: string;
  nome: string | null;
  arquivo_url: string;
  comprovante_url: string | null;
  visibilidade: string;
  pago: boolean | null;
  client_informed_payment: boolean | null;
  data_pagamento: string | null;
  data_vencimento?: string | null;
  competencia_ref?: string | null;
  valor?: number | null;

  created_at?: string | null;
  updated_at?: string | null;
  enviado_cliente_em?: string | null;
  competence?: { ano_mes: string } | null;
  client_arquivo_url?: string;
  client_comprovante_url?: string;
};

type ThemeLike = {
  textPrimary: string;
  textSecondary: string;
  cardClass: string;
  accent: string;
  border: string;
};

type InstallmentLike = {
  company_id: string;
  dia_vencimento?: number | null;
  data_inicio?: string | null;
  parcelas_pagas?: number | null;
};

function formatAnoMes(anoMes?: string | null) {
  if (!anoMes) return null;
  const [y, m] = anoMes.split("-");
  if (!y || !m) return anoMes;
  return `${m}/${y}`;
}

export function InstallmentAttachments({
  documents,
  isDark,
  theme,
  installment,
}: {
  documents: InstallmentDocumentClient[];
  isDark: boolean;
  theme: ThemeLike;
  installment: InstallmentLike;
}) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { openMedia } = useMediaViewer();

  const openInstallmentFile = async (url: string, title: string) => {
    const resolved = await resolveStorageUrl(url, "installment-files");
    openMedia(resolved || url, title);
  };

  const togglePaymentMutation = useMutation({
    mutationFn: async ({ docId, informed, docName, competence }: { docId: string; informed: boolean; docName: string; competence: string }) => {
      // Update the inform status
      const { error: updateError } = await supabase
        .from("installment_documents")
        .update({
          client_informed_payment: informed,
        })
        .eq("id", docId);

      if (updateError) throw updateError;

      // If marked as informed, create a client request (internal message)
      if (informed) {
        const protocol = `SOL-${format(new Date(), "yyyyMMdd")}-${Math.floor(Math.random() * 100000).toString().padStart(5, "0")}`;
        const message = `Informo que realizei o pagamento da guia de parcelamento: ${docName}${competence ? ` referente a ${competence}` : ""}.\n\nID do documento: ${docId}`;
        
        const { error: requestError } = await supabase
          .from("client_requests")
          .insert({
            company_id: installment.company_id,
            user_id: user?.id,
            category: "guia_paga",
            subject: `Guia Paga (Parcelamento) - ${docName}`,
            message,
            protocol,
            status: "aberta",
          });

        if (requestError) console.error("Erro ao criar solicitação de pagamento:", requestError);
      }
    },
    onSuccess: () => {
      void invalidateInstallmentQueries(queryClient);
      toast({
        title: "Status atualizado",
        description: "O status de pagamento foi atualizado e o setor interno notificado.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Erro ao atualizar",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  if (!documents || documents.length === 0) return null;

  return (
    <div className="py-4 border-t">
      <div className={cn("text-sm font-medium mb-1", theme.textPrimary)}>
        Guias e comprovantes
      </div>
      <p className={cn("text-xs mb-4", theme.textSecondary)}>
        Arquivos anexados pelo fiscal por competência.
      </p>

      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className={cn("border-b", theme.border)}>
              <th className={cn("px-2 py-2 text-left text-xs font-medium uppercase tracking-wider", theme.textSecondary)}>Guia</th>
              <th className={cn("px-2 py-2 text-left text-xs font-medium uppercase tracking-wider", theme.textSecondary)}>Vencimento</th>
              <th className={cn("px-2 py-2 text-center text-xs font-medium uppercase tracking-wider", theme.textSecondary)}>Ações</th>
              <th className={cn("px-2 py-2 text-right text-xs font-medium uppercase tracking-wider", theme.textSecondary)}>Status</th>
            </tr>
          </thead>
          <tbody className={cn("divide-y", theme.border)}>
            {documents.map((doc) => {
              const competence = doc.competence?.ano_mes;
              const dueDay = installment.dia_vencimento || 20;
              let dueDateStr = "-";
              let parcelaNum: number | null = null;

              if (competence) {
                const [y, m] = competence.split("-").map(Number);
                dueDateStr = `${String(dueDay).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
                if (installment?.data_inicio) {
                  const [sy, sm] = String(installment.data_inicio).split("-").map(Number);
                  if (sy && sm) parcelaNum = (y - sy) * 12 + (m - sm) + 1;
                }
              }

              // Considera pago se o documento estiver marcado OU se o contador de
              // parcelas pagas do parcelamento já cobriu essa parcela (caso o fiscal
              // tenha avançado o contador sem atualizar este documento específico).
              const paidByCounter =
                parcelaNum !== null &&
                typeof installment?.parcelas_pagas === "number" &&
                parcelaNum <= installment.parcelas_pagas;
              const isPaid = resolveInstallmentPaymentStatus({
                document: doc,
                paidByCounter,
              }).pago;

              const guiaHref = doc.client_arquivo_url || doc.arquivo_url;
              const comprovanteHref = doc.client_comprovante_url || doc.comprovante_url;

              const isPending = doc.arquivo_url && !isPaid && !doc.client_informed_payment;

              return (
                <tr key={doc.id} className={cn(
                  "transition-colors",
                  isPending 
                    ? (isDark ? "bg-amber-500/5 hover:bg-amber-500/10" : "bg-amber-50/50 hover:bg-amber-50")
                    : "hover:bg-black/5 dark:hover:bg-white/5"
                )}>
                  <td className="px-2 py-3">
                    <div className="flex items-center gap-3">
                      {isPending && (
                        <div className="h-2 w-2 rounded-full bg-amber-500 animate-pulse shrink-0" title="Pendente de ação" />
                      )}
                      <div className="flex flex-col">
                        <span className={cn("text-sm font-medium", theme.textPrimary)}>{doc.nome || "Guia"}</span>
                        <span className={cn("text-[10px]", theme.textSecondary)}>Ref: {formatAnoMes(competence)}</span>
                        {(doc.enviado_cliente_em || doc.created_at) && (
                          <span className={cn("text-[10px]", theme.textSecondary)}>
                            Enviada em {format(parseISO(doc.enviado_cliente_em || doc.created_at!), "dd/MM/yyyy 'às' HH:mm")}
                          </span>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className={cn("px-2 py-3 text-sm tabular-nums", isPending ? "text-amber-600 font-medium" : theme.textSecondary)}>
                    {dueDateStr}
                  </td>
                  <td className="px-2 py-3">
                    <div className="flex items-center justify-center gap-2">
                      {guiaHref && (
                        <button
                          type="button"
                          onClick={() => openInstallmentFile(guiaHref, doc.nome || "Guia")}
                          title="Visualizar Guia"
                          className={cn("p-1.5 rounded-md transition-colors", isDark ? "hover:bg-white/10" : "hover:bg-black/5")}
                        >
                          <Download className={cn("h-4 w-4", theme.accent)} />
                        </button>
                      )}
                      {comprovanteHref && (
                        <button
                          type="button"
                          onClick={() => openInstallmentFile(comprovanteHref, "Comprovante")}
                          title="Ver Comprovante"
                          className={cn("p-1.5 rounded-md transition-colors", isDark ? "hover:bg-white/10" : "hover:bg-black/5")}
                        >
                          <Receipt className={cn("h-4 w-4", theme.accent)} />
                        </button>
                      )}
                    </div>
                  </td>
                  <td className="px-2 py-3 text-right">
                    <button
                      onClick={() => togglePaymentMutation.mutate({ 
                        docId: doc.id, 
                        informed: !doc.client_informed_payment,
                        docName: doc.nome || "Guia",
                        competence: formatAnoMes(competence) || ""
                      })}
                      disabled={togglePaymentMutation.isPending || isPaid}
                      className={cn(
                        "inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider transition-opacity hover:opacity-80",
                        isPaid
                          ? "text-emerald-500"
                      : doc.client_informed_payment
                            ? "text-blue-500"
                            : "text-amber-500"
                      )}
                    >
                      {isPaid ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Pago
                        </>
                      ) : doc.client_informed_payment ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Notificado
                        </>
                      ) : (
                        <>
                          <ShieldAlert className="h-3.5 w-3.5" />
                          Informar Pagamento
                        </>
                      )}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
