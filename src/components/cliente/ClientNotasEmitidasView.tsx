import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useClient } from "@/contexts/ClientContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useLanguage } from "@/contexts/LanguageContext";
import { useMediaViewer } from "@/components/ui/MediaViewer";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import {
  Receipt,
  ExternalLink,
  DollarSign,
  TrendingUp,
  FileText,
  Calendar,
  Pencil,
  Trash2,
  Save,
  X,
} from "lucide-react";


interface ClientNotasEmitidasViewProps {
  competencia: string;
}

const formatCurrency = (value: number | null | undefined) => {
  if (value == null) return "—";
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value);
};

export function ClientNotasEmitidasView({ competencia }: ClientNotasEmitidasViewProps) {
  const { selectedCompany } = useClient();
  const { isDark, theme } = useClientThemeClasses();
  const { t } = useLanguage();
  const { openMedia } = useMediaViewer();
  const queryClient = useQueryClient();

  const [editingNota, setEditingNota] = useState<any | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleEdit = (nota: any) => {
    setEditingNota({
      id: nota.id,
      descricao: nota.descricao || nota.arquivo_nome || "",
      numero_nota: nota.numero_nota || "",
      valor_total: nota.valor_total || nota.valor || 0,
      data_emissao: nota.data_emissao ? nota.data_emissao.split("T")[0] : "",
      tipo_fiscal: nota.tipo_fiscal || "servico",
      tipo_operacao: nota.tipo_operacao || "saida",
    });
  };

  const handleSave = async () => {
    if (!editingNota) return;

    try {
      const { error } = await supabase
        .from("company_unsolicited_invoices")
        .update({
          descricao: editingNota.descricao,
          numero_nota: editingNota.numero_nota,
          valor_total: editingNota.valor_total,
          data_emissao: editingNota.data_emissao,
          tipo_fiscal: editingNota.tipo_fiscal,
          tipo_operacao: editingNota.tipo_operacao,
        })
        .eq("id", editingNota.id);

      if (error) throw error;

      toast.success("Nota atualizada com sucesso");
      queryClient.invalidateQueries({ queryKey: ["client-unsolicited-invoices"] });
      setEditingNota(null);
    } catch (error: any) {
      toast.error("Erro ao atualizar nota: " + error.message);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Tem certeza que deseja excluir esta nota?")) return;

    try {
      setIsDeleting(true);
      const { error } = await supabase
        .from("company_unsolicited_invoices")
        .delete()
        .eq("id", id);

      if (error) throw error;

      toast.success("Nota excluída com sucesso");
      queryClient.invalidateQueries({ queryKey: ["client-unsolicited-invoices"] });
    } catch (error: any) {
      toast.error("Erro ao excluir nota: " + error.message);
    } finally {
      setIsDeleting(false);
    }
  };


  // Buscar notas fixas emitidas do workflow fiscal
  const { data: notasFixas = [], isLoading: loadingFixas } = useQuery({
    queryKey: ["client-notas-fixas", selectedCompany?.id, competencia],
    queryFn: async () => {
      if (!selectedCompany?.id) return [];

      // Buscar subetapa de nota fixa
      const { data: substage } = await supabase
        .from("fiscal_workflow_substages")
        .select("id")
        .eq("codigo", "EMITIR_NOTA_FIXA")
        .single();

      if (!substage) return [];

      // Buscar competência pelo ano_mes
      const { data: competenceData } = await supabase
        .from("competences")
        .select("id")
        .eq("ano_mes", competencia)
        .single();

      if (!competenceData) return [];

      // Buscar execuções concluídas (com arquivo OU com valor)
      const { data, error } = await supabase
        .from("fiscal_workflow_executions")
        .select("id, arquivo_url, arquivo_nome, valor_nota_fixa, concluido_em, updated_at, status")
        .eq("company_id", selectedCompany.id)
        .eq("competence_id", competenceData.id)
        .eq("substage_id", substage.id)
        .eq("status", "concluido");

      if (error) throw error;

      return (data || []).map((exec) => ({
        id: exec.id,
        tipo: "nfse_fixa" as const,
        descricao: "Nota Fiscal de Serviço - Honorários",
        valor: exec.valor_nota_fixa ?? null,
        competencia,
        arquivo_url: exec.arquivo_url,
        arquivo_nome: exec.arquivo_nome,
        data_emissao: exec.concluido_em || exec.updated_at,
      }));
    },
    enabled: !!selectedCompany?.id,
  });

  // Buscar valor de NFS-e prestadas (do VERIFICAR_NFSE)
  const { data: valorNfseVariavel = 0, isLoading: loadingVariavel } = useQuery({
    queryKey: ["client-nfse-variavel", selectedCompany?.id, competencia],
    queryFn: async () => {
      if (!selectedCompany?.id) return 0;

      // Buscar subetapa de verificação NFS-e
      const { data: substage } = await supabase
        .from("fiscal_workflow_substages")
        .select("id")
        .eq("codigo", "VERIFICAR_NFSE")
        .single();

      if (!substage) return 0;

      // Buscar competência pelo ano_mes
      const { data: competenceData } = await supabase
        .from("competences")
        .select("id")
        .eq("ano_mes", competencia)
        .single();

      if (!competenceData) return 0;

      // Buscar execução com valor
      const { data, error } = await supabase
        .from("fiscal_workflow_executions")
        .select("valor_notas_emitidas")
        .eq("company_id", selectedCompany.id)
        .eq("competence_id", competenceData.id)
        .eq("substage_id", substage.id)
        .maybeSingle();

      if (error) throw error;

      return data?.valor_notas_emitidas || 0;
    },
    enabled: !!selectedCompany?.id,
  });

  // Buscar TODAS as solicitações de NFS-e (abertas, em andamento e concluídas)
  const { data: nfseRequests = [], isLoading: loadingRequests } = useQuery({
    queryKey: ["client-nfse-requests", selectedCompany?.id, competencia],
    queryFn: async () => {
      if (!selectedCompany?.id) return [];
      const { data, error } = await supabase
        .from("client_requests")
        .select(`
          id, protocol, subject, message, status, attachment_url, created_at, updated_at,
          client_request_messages ( id, message, attachment_url, attachment_type )
        `)
        .eq("company_id", selectedCompany.id)
        .eq("category", "nota_fiscal_servico")
        .order("created_at", { ascending: false });
      if (error) throw error;

      return (data || [])
        .map((req: any) => {
          // Use created_at to bind the request to its competence (when it was opened)
          const compCreated = format(parseISO(req.created_at), "yyyy-MM");
          const compUpdated = req.updated_at ? format(parseISO(req.updated_at), "yyyy-MM") : compCreated;

          // Find proof url (link in chat -> attachment in chat -> request attachment)
          const messages = req.client_request_messages || [];
          let url = "";
          const linkMsg = messages.find((m: any) => m.message?.match(/(https?:\/\/[^\s]+)/));
          if (linkMsg) url = linkMsg.message.match(/(https?:\/\/[^\s]+)/)[1];
          if (!url) url = messages.find((m: any) => m.attachment_url)?.attachment_url || "";
          if (!url) url = req.attachment_url || "";

          // Extract tomador and value from request message
          let tomador = "";
          const tMatch = req.message?.match(/(?:Nome\/Razão Social|Tomador):\s*(.+?)(?:\n|$)/i);
          if (tMatch) tomador = tMatch[1].trim();

          let valor = 0;
          const vMatch = req.message?.match(/Valor(?:\s+do\s+Serviço)?:\s*R?\$?\s*([\d.,]+)/i);
          if (vMatch) valor = parseFloat(vMatch[1].replace(/\./g, "").replace(",", ".")) || 0;

          return {
            id: req.id,
            protocol: req.protocol,
            tomador,
            subject: req.subject,
            status: req.status as string,
            valor,
            arquivo_url: url,
            data_emissao: req.updated_at || req.created_at,
            competencia: compCreated,
            competenciaUpdated: compUpdated,
          };
        })
        // Only show requests that have a real invoice link/attachment (proof of issuance)
        .filter((n) => !!n.arquivo_url)
        // Match competence by either created or concluded date
        .filter((n) => n.competencia === competencia || n.competenciaUpdated === competencia);
    },
    enabled: !!selectedCompany?.id,
  });

  // Buscar notas fiscais "não solicitadas" — anexadas pelo escritório
  const { data: notasNaoSolicitadas = [], isLoading: loadingNaoSolicitadas } = useQuery({
    queryKey: ["client-unsolicited-invoices", selectedCompany?.id, competencia],
    queryFn: async () => {
      if (!selectedCompany?.id) return [];
      const { data, error } = await supabase
        .from("company_unsolicited_invoices" as any)
        .select("id, descricao, numero_nota, valor_total, arquivo_url, arquivo_nome, data_emissao, created_at, tipo_fiscal, tipo_operacao")
        .eq("company_id", selectedCompany.id)
        .eq("competencia", competencia)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []) as any[];
    },
    enabled: !!selectedCompany?.id,
  });

  const isLoading = loadingFixas || loadingVariavel || loadingRequests || loadingNaoSolicitadas;

  // Calcular totais
  const totalNotasFixas = notasFixas.reduce((sum, n) => sum + (n.valor ?? 0), 0);
  const totalRequests = nfseRequests.reduce((sum, n) => sum + (n.valor ?? 0), 0);
  const totalNaoSolicitadas = notasNaoSolicitadas.reduce((sum: number, n: any) => sum + (Number(n.valor_total) || 0), 0);
  const totalGeral = totalNotasFixas + valorNfseVariavel + totalRequests + totalNaoSolicitadas;

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <p className={theme.textSecondary}>{t.loadingIssuedInvoices}</p>
      </div>
    );
  }

  const hasNotas = notasFixas.length > 0 || valorNfseVariavel > 0 || nfseRequests.length > 0 || notasNaoSolicitadas.length > 0;

  return (
    <div className="space-y-6">
      {/* Cards de resumo */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className={cn(theme.cardClass)}>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className={cn("text-sm font-medium", theme.textSecondary)}>
              {t.fixedInvoices}
            </CardTitle>
            <div className={cn("p-1.5 rounded-lg", isDark ? "bg-blue-500/20" : "bg-blue-50")}>
              <FileText className={cn("h-4 w-4", isDark ? "text-blue-400" : "text-blue-600")} />
            </div>
          </CardHeader>
          <CardContent>
            <div className={cn("text-lg font-bold", isDark ? "text-blue-400" : "text-blue-600")}>
              {formatCurrency(totalNotasFixas)}
            </div>
            <p className={cn("text-xs mt-1", theme.textSecondary)}>
              {notasFixas.length} {t.invoicesEmitted}
            </p>
          </CardContent>
        </Card>

        <Card className={cn(theme.cardClass)}>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className={cn("text-sm font-medium", theme.textSecondary)}>
              {t.servicesProvided}
            </CardTitle>
            <div className={cn("p-1.5 rounded-lg", isDark ? "bg-green-500/20" : "bg-green-50")}>
              <TrendingUp className={cn("h-4 w-4", isDark ? "text-green-400" : "text-green-600")} />
            </div>
          </CardHeader>
          <CardContent>
            <div className={cn("text-lg font-bold", isDark ? "text-green-400" : "text-green-600")}>
              {formatCurrency(valorNfseVariavel)}
            </div>
            <p className={cn("text-xs mt-1", theme.textSecondary)}>
              {t.nfseVariables}
            </p>
          </CardContent>
        </Card>

        <Card className={cn(theme.cardClass)}>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className={cn("text-sm font-medium", theme.textSecondary)}>
              {t.totalBilled}
            </CardTitle>
            <div className={cn("p-1.5 rounded-lg", isDark ? "bg-[#9b8a54]/20" : "bg-accent/10")}>
              <DollarSign className={cn("h-4 w-4", isDark ? "text-[#9b8a54]" : "text-accent")} />
            </div>
          </CardHeader>
          <CardContent>
            <div className={cn("text-lg font-bold", isDark ? "text-[#c4b478]" : "text-accent")}>
              {formatCurrency(totalGeral)}
            </div>
            <p className={cn("text-xs mt-1", theme.textSecondary)}>
              {t.competenceLabel} {competencia}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Lista de notas */}
      <Card className={cn(theme.cardClass)}>
        <CardHeader>
          <CardTitle className={cn("text-base flex items-center gap-2", theme.textPrimary)}>
            <Receipt className="h-5 w-5" />
            {t.issuedFiscalInvoices}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {!hasNotas ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Receipt className={cn("h-12 w-12 mb-4", isDark ? "text-gray-600" : "text-muted-foreground/30")} />
              <h3 className={cn("text-lg font-semibold mb-2", theme.textPrimary)}>
                {t.noInvoiceEmitted}
              </h3>
              <p className={cn("max-w-md", theme.textSecondary)}>
                {t.noInvoiceEmittedDesc}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Notas Fixas */}
              {notasFixas.map((nota) => (
                <div
                  key={nota.id}
                  className={cn(
                    "flex items-center justify-between p-4 rounded-lg border",
                    isDark ? "bg-[#21262d] border-white/10" : "bg-muted/30 border-border"
                  )}
                >
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <div className={cn(
                      "flex h-10 w-10 items-center justify-center rounded-lg",
                      isDark ? "bg-blue-500/20" : "bg-blue-100"
                    )}>
                      <FileText className={cn("h-5 w-5", isDark ? "text-blue-400" : "text-blue-600")} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className={cn("font-medium text-sm sm:text-base", theme.textPrimary)}>
                        {nota.descricao}
                      </p>
                      <div className="flex items-center gap-2 mt-1">
                        <Badge variant="outline" className={cn("text-[10px] sm:text-xs font-mono uppercase", isDark && "border-white/20")}>
                          {t.fixedInvoice}
                        </Badge>

                        {nota.data_emissao && (
                          <span className={cn("text-xs flex items-center gap-1", theme.textSecondary)}>
                            <Calendar className="h-3 w-3" />
                            {format(parseISO(nota.data_emissao), "dd/MM/yyyy", { locale: ptBR })}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={cn("font-semibold", isDark ? "text-[#c4b478]" : "text-accent")}>
                      {formatCurrency(nota.valor)}
                    </span>
                    {nota.arquivo_url && (
                      <Button
                        size="sm"
                        variant="outline"
                        className={cn(
                          "gap-1",
                          isDark && "border-white/20 hover:bg-white/5"
                        )}
                        onClick={() => openMedia(nota.arquivo_url!, nota.descricao)}
                      >
                        <ExternalLink className="h-3 w-3" />
                        {t.view}
                      </Button>
                    )}
                  </div>
                </div>
              ))}

              {/* Resumo de NFS-e Variáveis (se houver) */}
              {valorNfseVariavel > 0 && (
                <div
                  className={cn(
                    "flex items-center justify-between p-4 rounded-lg border",
                    isDark ? "bg-[#21262d] border-white/10" : "bg-muted/30 border-border"
                  )}
                >
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <div className={cn(
                      "flex h-10 w-10 items-center justify-center rounded-lg",
                      isDark ? "bg-green-500/20" : "bg-green-100"
                    )}>
                      <TrendingUp className={cn("h-5 w-5", isDark ? "text-green-400" : "text-green-600")} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className={cn("font-medium text-sm", theme.textPrimary)}>
                        {t.serviceInvoicesFull}
                      </p>
                      <Badge variant="outline" className={cn("text-xs mt-0.5", isDark && "border-white/20")}>
                        {t.nfseVariablesLabel}
                      </Badge>
                    </div>
                  </div>
                  <span className={cn("font-semibold", isDark ? "text-green-400" : "text-green-600")}>
                    {formatCurrency(valorNfseVariavel)}
                  </span>
                </div>
              )}

              {/* NFS-e atendidas pelo escritório (client_requests) */}
              {nfseRequests.map((nota) => (
                <div
                  key={nota.id}
                  className={cn(
                    "flex items-center justify-between p-4 rounded-lg border",
                    isDark ? "bg-[#21262d] border-white/10" : "bg-muted/30 border-border"
                  )}
                >
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <div className={cn(
                      "flex h-10 w-10 items-center justify-center rounded-lg",
                      isDark ? "bg-green-500/20" : "bg-green-100"
                    )}>
                      <Receipt className={cn("h-5 w-5", isDark ? "text-green-400" : "text-green-600")} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className={cn("font-medium text-sm truncate", theme.textPrimary)}>
                        {nota.tomador || nota.subject}
                      </p>
                      <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                        <Badge variant="outline" className={cn("text-xs", isDark && "border-white/20")}>
                          {nota.protocol}
                        </Badge>
                        <Badge
                          variant={nota.status === "concluida" ? "default" : "secondary"}
                          className="text-xs"
                        >
                          {nota.status === "concluida"
                            ? "Emitida"
                            : nota.status === "em_andamento"
                            ? "Em andamento"
                            : "Aguardando"}
                        </Badge>
                        {nota.data_emissao && (
                          <span className={cn("text-xs flex items-center gap-1", theme.textSecondary)}>
                            <Calendar className="h-3 w-3" />
                            {format(parseISO(nota.data_emissao), "dd/MM/yyyy", { locale: ptBR })}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    {nota.valor > 0 && (
                      <span className={cn("font-semibold", isDark ? "text-green-400" : "text-green-600")}>
                        {formatCurrency(nota.valor)}
                      </span>
                    )}
                    {nota.arquivo_url && (
                      <Button
                        size="sm"
                        variant="outline"
                        className={cn("gap-1", isDark && "border-white/20 hover:bg-white/5")}
                        onClick={() => openMedia(nota.arquivo_url!, nota.tomador || nota.subject)}
                      >
                        <ExternalLink className="h-3 w-3" />
                        {t.view}
                      </Button>
                    )}
                  </div>
                </div>
              ))}

              {/* Notas Fiscais Não Solicitadas (anexadas pelo escritório) */}
              {notasNaoSolicitadas.map((nota: any) => (
                <div
                  key={nota.id}
                  className={cn(
                    "flex items-center justify-between p-4 rounded-lg border",
                    isDark ? "bg-[#21262d] border-white/10" : "bg-muted/30 border-border"
                  )}
                >
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <div className={cn(
                      "flex h-10 w-10 items-center justify-center rounded-lg",
                      isDark ? "bg-purple-500/20" : "bg-purple-100"
                    )}>
                      <FileText className={cn("h-5 w-5", isDark ? "text-purple-400" : "text-purple-600")} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className={cn("font-medium text-sm sm:text-base truncate", theme.textPrimary)}>
                        {nota.descricao || nota.arquivo_nome || "Nota Fiscal"}
                      </p>
                      <div className="flex items-center gap-2 mt-1 flex-wrap">
                        <Badge variant="outline" className={cn("text-[10px] sm:text-xs font-mono uppercase", isDark && "border-white/20")}>
                         Não solicitada
                        </Badge>
                        {nota.tipo_fiscal && (
                          <Badge variant="outline" className={cn("text-[10px] sm:text-xs font-mono uppercase", isDark && "border-white/20")}>
                            {nota.tipo_fiscal === 'servico' ? 'Serviço' : 'Comércio'}
                          </Badge>
                        )}
                        {nota.tipo_operacao && (
                          <Badge variant="outline" className={cn("text-[10px] sm:text-xs font-mono uppercase", isDark && "border-white/20", nota.tipo_operacao === 'saida' ? "text-green-500" : "text-blue-500")}>
                            {nota.tipo_operacao === 'saida' ? 'Saída' : 'Entrada'}
                          </Badge>
                        )}
                        {nota.numero_nota && (
                          <Badge variant="outline" className={cn("text-[10px] sm:text-xs font-mono", isDark && "border-white/20")}>
                            Nº {nota.numero_nota}
                          </Badge>
                        )}

                        {nota.data_emissao && (
                          <span className={cn("text-xs flex items-center gap-1", theme.textSecondary)}>
                            <Calendar className="h-3 w-3" />
                            {format(parseISO(nota.data_emissao), "dd/MM/yyyy", { locale: ptBR })}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    {nota.valor_total != null && (
                      <span className={cn("font-semibold", isDark ? "text-purple-400" : "text-purple-600")}>
                        {formatCurrency(Number(nota.valor_total))}
                      </span>
                    )}
                    {nota.arquivo_url && (
                      <div className="flex items-center gap-1 sm:gap-2">
                        <Button
                          size="icon"
                          variant="ghost"
                          className={cn("h-8 w-8", isDark ? "hover:bg-white/5 text-gray-400" : "hover:bg-gray-100")}
                          onClick={() => handleEdit(nota)}
                          title="Editar nota"
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className={cn("h-8 w-8", isDark ? "hover:bg-red-500/10 text-red-400" : "hover:bg-red-50 text-red-500")}
                          onClick={() => handleDelete(nota.id)}
                          disabled={isDeleting}
                          title="Excluir nota"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className={cn("gap-1 h-8 px-2 sm:px-3 text-xs sm:text-sm", isDark && "border-white/20 hover:bg-white/5")}
                          onClick={() => openMedia(nota.arquivo_url, nota.descricao || nota.arquivo_nome || "Nota Fiscal")}
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          <span className="hidden sm:inline">{t.view}</span>
                        </Button>
                      </div>
                    )}

                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Dialog de Edição */}
      <Dialog open={!!editingNota} onOpenChange={(open) => !open && setEditingNota(null)}>
        <DialogContent className={cn("sm:max-w-[425px]", isDark ? "bg-[#1c2128] border-white/10" : "")}>
          <DialogHeader>
            <DialogTitle className={theme.textPrimary}>Editar Nota Fiscal</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="descricao" className={theme.textPrimary}>Descrição</Label>
              <Input
                id="descricao"
                value={editingNota?.descricao}
                onChange={(e) => setEditingNota({ ...editingNota, descricao: e.target.value })}
                className={cn(isDark && "bg-[#0d1117] border-white/10 text-white")}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="numero" className={theme.textPrimary}>Número da Nota</Label>
              <Input
                id="numero"
                value={editingNota?.numero_nota}
                onChange={(e) => setEditingNota({ ...editingNota, numero_nota: e.target.value })}
                className={cn(isDark && "bg-[#0d1117] border-white/10 text-white")}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-2">
                <Label className={theme.textPrimary}>Tipo Fiscal</Label>
                <Select 
                  value={editingNota?.tipo_fiscal} 
                  onValueChange={(v) => setEditingNota({ ...editingNota, tipo_fiscal: v })}
                >
                  <SelectTrigger className={cn(isDark && "bg-[#0d1117] border-white/10 text-white")}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="servico">Serviço</SelectItem>
                    <SelectItem value="comercio">Comércio</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label className={theme.textPrimary}>Operação</Label>
                <Select 
                  value={editingNota?.tipo_operacao} 
                  onValueChange={(v) => setEditingNota({ ...editingNota, tipo_operacao: v })}
                >
                  <SelectTrigger className={cn(isDark && "bg-[#0d1117] border-white/10 text-white")}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="saida">Saída</SelectItem>
                    <SelectItem value="entrada">Entrada</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="valor" className={theme.textPrimary}>Valor Total</Label>
              <Input
                id="valor"
                type="number"
                step="0.01"
                value={editingNota?.valor_total}
                onChange={(e) => setEditingNota({ ...editingNota, valor_total: parseFloat(e.target.value) })}
                className={cn(isDark && "bg-[#0d1117] border-white/10 text-white")}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="data" className={theme.textPrimary}>Data de Emissão</Label>
              <Input
                id="data"
                type="date"
                value={editingNota?.data_emissao}
                onChange={(e) => setEditingNota({ ...editingNota, data_emissao: e.target.value })}
                className={cn(isDark && "bg-[#0d1117] border-white/10 text-white")}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingNota(null)} className={isDark ? "border-white/10 hover:bg-white/5" : ""}>
              Cancelar
            </Button>
            <Button onClick={handleSave} className="gap-2">
              <Save className="h-4 w-4" />
              Salvar Alterações
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </div>
  );
}
