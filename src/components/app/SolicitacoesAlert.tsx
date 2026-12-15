import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  MessageSquare,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Send,
  FileText,
  ExternalLink,
  Loader2,
} from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";

interface SolicitacoesAlertProps {
  companyId: string;
  companyName?: string;
  compact?: boolean;
}

interface ClientRequest {
  id: string;
  protocol: string;
  subject: string;
  category: string;
  message: string;
  status: string;
  created_at: string;
  attachment_url: string | null;
}

const CATEGORY_LABELS: Record<string, string> = {
  alteracao_cadastral: "Alteração Cadastral",
  segunda_via: "Segunda Via",
  duvida_fiscal: "Dúvida Fiscal",
  duvida_dp: "Dúvida DP",
  nota_fiscal: "Nota Fiscal",
  nota_fiscal_servico: "Nota Fiscal de Serviço",
  recalculo_guia: "Recálculo de Guia",
  duvida_contabil: "Dúvida Contábil",
  melhoria_sistema: "Melhoria do Sistema",
  financeiro: "Financeiro",
  outros: "Outros",
};

const STATUS_LABELS: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
  aberta: { label: "Aberta", variant: "destructive" },
  em_andamento: { label: "Em andamento", variant: "secondary" },
  concluida: { label: "Concluída", variant: "default" },
  cancelada: { label: "Cancelada", variant: "outline" },
};

export const SolicitacoesAlert = ({ companyId, companyName, compact = false }: SolicitacoesAlertProps) => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [isOpen, setIsOpen] = useState(!compact);
  const [selectedRequest, setSelectedRequest] = useState<ClientRequest | null>(null);
  const [showReplyDialog, setShowReplyDialog] = useState(false);
  const [replyMessage, setReplyMessage] = useState("");
  const [invoiceLink, setInvoiceLink] = useState("");

  // Fetch pending requests for this company
  const { data: pendingRequests, isLoading } = useQuery({
    queryKey: ["pending-requests", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("client_requests")
        .select("*")
        .eq("company_id", companyId)
        .in("status", ["aberta", "em_andamento"])
        .order("created_at", { ascending: false });

      if (error) throw error;
      return data as ClientRequest[];
    },
    enabled: !!companyId,
  });

  // Fetch messages for selected request
  const { data: messages } = useQuery({
    queryKey: ["request-messages", selectedRequest?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("client_request_messages")
        .select("*, profiles:user_id(full_name)")
        .eq("request_id", selectedRequest!.id)
        .order("created_at", { ascending: true });

      if (error) throw error;
      return data;
    },
    enabled: !!selectedRequest?.id,
  });

  // Send reply mutation
  const sendReplyMutation = useMutation({
    mutationFn: async ({ requestId, message, isNota, link }: { requestId: string; message: string; isNota: boolean; link?: string }) => {
      // Build message with optional invoice link
      let fullMessage = message;
      if (isNota && link) {
        fullMessage = `${message}\n\n📄 **Link da Nota Fiscal:** ${link}`;
      }

      // Insert message
      const { error: msgError } = await supabase
        .from("client_request_messages")
        .insert({
          request_id: requestId,
          user_id: user?.id,
          message: fullMessage,
          is_internal: false, // Visible to client
        });

      if (msgError) throw msgError;

      // Update request status to em_andamento if it was aberta
      const { error: updateError } = await supabase
        .from("client_requests")
        .update({ status: "em_andamento" })
        .eq("id", requestId)
        .eq("status", "aberta");

      if (updateError) throw updateError;
    },
    onSuccess: () => {
      toast.success("Resposta enviada com sucesso!");
      queryClient.invalidateQueries({ queryKey: ["pending-requests", companyId] });
      queryClient.invalidateQueries({ queryKey: ["request-messages", selectedRequest?.id] });
      setShowReplyDialog(false);
      setReplyMessage("");
      setInvoiceLink("");
    },
    onError: (error: any) => {
      toast.error(error.message || "Erro ao enviar resposta");
    },
  });

  // Mark as resolved mutation
  const resolveRequestMutation = useMutation({
    mutationFn: async (requestId: string) => {
      const { error } = await supabase
        .from("client_requests")
        .update({ status: "concluida" })
        .eq("id", requestId);

      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Solicitação concluída!");
      queryClient.invalidateQueries({ queryKey: ["pending-requests", companyId] });
      setSelectedRequest(null);
    },
    onError: (error: any) => {
      toast.error(error.message || "Erro ao concluir solicitação");
    },
  });

  const handleSendReply = () => {
    if (!selectedRequest || !replyMessage.trim()) return;

    const isNotaFiscal = selectedRequest.category === "nota_fiscal";
    sendReplyMutation.mutate({
      requestId: selectedRequest.id,
      message: replyMessage,
      isNota: isNotaFiscal,
      link: invoiceLink || undefined,
    });
  };

  if (isLoading) return null;
  if (!pendingRequests || pendingRequests.length === 0) return null;

  const hasNotaFiscal = pendingRequests.some(r => r.category === "nota_fiscal");

  if (compact) {
    return (
      <div className="flex items-center gap-2 text-destructive">
        <MessageSquare className="h-4 w-4" />
        <span className="text-sm font-medium">{pendingRequests.length} solicitação(ões)</span>
      </div>
    );
  }

  return (
    <>
      <Card className="border-destructive/50 bg-destructive/5">
        <Collapsible open={isOpen} onOpenChange={setIsOpen}>
          <CollapsibleTrigger asChild>
            <CardHeader className="cursor-pointer hover:bg-destructive/10 transition-colors py-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-full bg-destructive/10">
                    <AlertTriangle className="h-5 w-5 text-destructive" />
                  </div>
                  <div>
                    <CardTitle className="text-base text-destructive">
                      {pendingRequests.length} Solicitação(ões) Pendente(s)
                    </CardTitle>
                    {hasNotaFiscal && (
                      <p className="text-sm text-muted-foreground flex items-center gap-1">
                        <FileText className="h-3 w-3" />
                        Inclui pedido(s) de nota fiscal
                      </p>
                    )}
                  </div>
                </div>
                {isOpen ? <ChevronUp className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
              </div>
            </CardHeader>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <CardContent className="pt-0 space-y-3">
              {pendingRequests.map((request) => (
                <div
                  key={request.id}
                  className="p-3 rounded-lg border bg-background hover:bg-muted/50 cursor-pointer transition-colors"
                  onClick={() => setSelectedRequest(request)}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs text-muted-foreground">{request.protocol}</span>
                        <Badge variant={STATUS_LABELS[request.status]?.variant || "outline"}>
                          {STATUS_LABELS[request.status]?.label || request.status}
                        </Badge>
                        <Badge variant="outline">
                          {CATEGORY_LABELS[request.category] || request.category}
                        </Badge>
                      </div>
                      <p className="font-medium mt-1 truncate">{request.subject}</p>
                      <p className="text-sm text-muted-foreground">
                        {format(new Date(request.created_at), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}
                      </p>
                    </div>
                    <Button size="sm" variant="outline" onClick={(e) => {
                      e.stopPropagation();
                      setSelectedRequest(request);
                      setShowReplyDialog(true);
                    }}>
                      <Send className="h-4 w-4 mr-1" />
                      Responder
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </CollapsibleContent>
        </Collapsible>
      </Card>

      {/* Request Detail Dialog */}
      <Dialog open={!!selectedRequest && !showReplyDialog} onOpenChange={(open) => !open && setSelectedRequest(null)}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <span className="font-mono text-sm text-muted-foreground">{selectedRequest?.protocol}</span>
              <Badge variant={STATUS_LABELS[selectedRequest?.status || ""]?.variant || "outline"}>
                {STATUS_LABELS[selectedRequest?.status || ""]?.label || selectedRequest?.status}
              </Badge>
            </DialogTitle>
          </DialogHeader>

          {selectedRequest && (
            <div className="space-y-4">
              <div>
                <p className="text-sm text-muted-foreground">Assunto</p>
                <p className="font-medium">{selectedRequest.subject}</p>
              </div>

              <div>
                <p className="text-sm text-muted-foreground">Categoria</p>
                <Badge variant="outline">
                  {CATEGORY_LABELS[selectedRequest.category] || selectedRequest.category}
                </Badge>
              </div>

              <div>
                <p className="text-sm text-muted-foreground">Mensagem Original</p>
                <p className="p-3 bg-muted rounded-lg whitespace-pre-wrap">{selectedRequest.message}</p>
              </div>

              {selectedRequest.attachment_url && (
                <div>
                  <p className="text-sm text-muted-foreground">Anexo</p>
                  <a
                    href={selectedRequest.attachment_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 text-primary hover:underline"
                  >
                    <ExternalLink className="h-4 w-4" />
                    Ver anexo
                  </a>
                </div>
              )}

              {/* Messages */}
              {messages && messages.length > 0 && (
                <div>
                  <p className="text-sm text-muted-foreground mb-2">Histórico de Mensagens</p>
                  <div className="space-y-2">
                    {messages.map((msg: any) => (
                      <div key={msg.id} className="p-3 bg-muted/50 rounded-lg">
                        <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                          <span className="font-medium">{msg.profiles?.full_name || "Usuário"}</span>
                          <span>•</span>
                          <span>{format(new Date(msg.created_at), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}</span>
                        </div>
                        <p className="whitespace-pre-wrap">{msg.message}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <DialogFooter className="flex-col sm:flex-row gap-2">
                <Button
                  variant="outline"
                  onClick={() => resolveRequestMutation.mutate(selectedRequest.id)}
                  disabled={resolveRequestMutation.isPending}
                >
                  Marcar como Concluída
                </Button>
                <Button
                  className="btn-gold"
                  onClick={() => setShowReplyDialog(true)}
                >
                  <Send className="h-4 w-4 mr-2" />
                  Responder
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Reply Dialog */}
      <Dialog open={showReplyDialog} onOpenChange={setShowReplyDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Responder Solicitação</DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            <div className="p-3 bg-muted rounded-lg">
              <p className="text-sm text-muted-foreground">{selectedRequest?.protocol}</p>
              <p className="font-medium">{selectedRequest?.subject}</p>
            </div>

            <div className="space-y-2">
              <Label>Sua Resposta</Label>
              <Textarea
                placeholder="Digite sua resposta..."
                value={replyMessage}
                onChange={(e) => setReplyMessage(e.target.value)}
                rows={4}
              />
            </div>

            {selectedRequest?.category === "nota_fiscal" && (
              <div className="space-y-2">
                <Label className="flex items-center gap-2">
                  <FileText className="h-4 w-4" />
                  Link da Nota Fiscal (opcional)
                </Label>
                <Input
                  type="url"
                  placeholder="https://..."
                  value={invoiceLink}
                  onChange={(e) => setInvoiceLink(e.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  O link será exibido para o cliente na área de solicitações.
                </p>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowReplyDialog(false)}>
              Cancelar
            </Button>
            <Button
              className="btn-gold"
              onClick={handleSendReply}
              disabled={!replyMessage.trim() || sendReplyMutation.isPending}
            >
              {sendReplyMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <Send className="h-4 w-4 mr-2" />
              )}
              Enviar Resposta
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};

// Compact badge component for company list
export const SolicitacoesBadge = ({ companyId }: { companyId: string }) => {
  const { data: count } = useQuery({
    queryKey: ["pending-requests-count", companyId],
    queryFn: async () => {
      const { count, error } = await supabase
        .from("client_requests")
        .select("*", { count: "exact", head: true })
        .eq("company_id", companyId)
        .in("status", ["aberta", "em_andamento"]);

      if (error) throw error;
      return count || 0;
    },
    enabled: !!companyId,
  });

  if (!count || count === 0) return null;

  return (
    <Badge variant="destructive" className="gap-1">
      <MessageSquare className="h-3 w-3" />
      {count}
    </Badge>
  );
};
