import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { AlertTriangle, FileText, ExternalLink, Loader2, CheckCircle2 } from "lucide-react";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { FinancialTransactionLinkField } from "@/components/cliente/FinancialTransactionLinkField";

interface Props {
  companyId: string;
  tributo: string;
}

interface Pendency {
  id: string;
  orgao: string;
  competencia: string;
  tributo: string;
  valor: number;
  situacao: string;
  observacoes: string | null;
  arquivo_url: string | null;
  pode_parcelar: boolean | null;
  numero_nota: string | null;
  valor_nota: number | null;
  comprovante_url?: string | null;
  client_informed_payment?: boolean | null;
  data_pagamento?: string | null;
  data_vencimento?: string | null;
  financial_transaction_id?: string | null;
  tipo_pendencia: string | null;
  created_at: string;
}

const ORGAO_LABELS: Record<string, string> = {
  federal: "Federal",
  estadual: "Estado",
  municipal: "Município",
  estado: "Estado",
  municipio: "Município",
};

const TIPO_LABELS: Record<string, string> = {
  fiscal: "Fiscal",
  contabil: "Contábil",
  dp: "DP",
};


const formatCurrency = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

const formatCompetencia = (c: string) => {
  if (!c) return "-";
  // Try yyyy-MM
  const m = c.match(/^(\d{4})-(\d{2})/);
  if (m) {
    try {
      return format(parseISO(`${m[1]}-${m[2]}-01`), "MMM/yyyy", { locale: ptBR });
    } catch { /* noop */ }
  }
  return c;
};

const getPendencyStatus = (p: Pendency) => {
  if (p.situacao === "pago") return "pago";
  if (p.client_informed_payment) return "informado";
  if (!["em_aberto", "a_vencer"].includes(p.situacao)) return p.situacao;
  // Sem vencimento informado: guia anexada indica "A vencer"
  if (!p.data_vencimento) return p.arquivo_url ? "a_vencer" : p.situacao;
  const due = parseISO(p.data_vencimento);
  due.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return due < today ? "em_aberto" : "a_vencer";
};

export function ClientTaxPendenciesTab({ companyId, tributo }: Props) {
  const { isDark, theme } = useClientThemeClasses();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [payDialog, setPayDialog] = useState<{ open: boolean; pendency: Pendency | null }>({
    open: false,
    pendency: null,
  });
  const [dataPagamento, setDataPagamento] = useState("");
  const [comprovanteUrl, setComprovanteUrl] = useState("");
  const [observacaoPagamento, setObservacaoPagamento] = useState("");
  const [financialTransactionId, setFinancialTransactionId] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["client-tributo-pendencies", companyId, tributo],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("fiscal_pendencies")
        .select("*")
        .eq("company_id", companyId)
        .eq("tributo", tributo)
        .order("competencia", { ascending: false });
      if (error) throw error;
      return (data || []) as unknown as Pendency[];
    },
  });

  const openPayDialog = (p: Pendency) => {
    setPayDialog({ open: true, pendency: p });
    setDataPagamento(p.data_pagamento || format(new Date(), "yyyy-MM-dd"));
    setComprovanteUrl(p.comprovante_url || "");
    setObservacaoPagamento("");
    setFinancialTransactionId(p.financial_transaction_id || null);
  };

  const informPaymentMutation = useMutation({
    mutationFn: async () => {
      const p = payDialog.pendency;
      if (!p) throw new Error("Débito inválido");

      const { error } = await supabase
        .from("fiscal_pendencies")
        .update({
          client_informed_payment: true,
          client_informed_at: new Date().toISOString(),
          data_pagamento: dataPagamento || null,
          comprovante_url: comprovanteUrl || null,
          financial_transaction_id: financialTransactionId,
        } as any)
        .eq("id", p.id);
      if (error) throw error;

      const protocol = `SOL-${format(new Date(), "yyyyMMdd")}-${Math.floor(Math.random() * 100000).toString().padStart(5, "0")}`;
      const message = [
        `Informo que realizei o pagamento do débito ${p.tributo} (${formatCompetencia(p.competencia)}) no valor de ${formatCurrency(Number(p.valor || 0))}.`,
        dataPagamento ? `Data do pagamento: ${format(parseISO(dataPagamento), "dd/MM/yyyy")}` : "",
        comprovanteUrl ? `Comprovante: ${comprovanteUrl}` : "",
        financialTransactionId ? `Lançamento financeiro vinculado: ${financialTransactionId}` : "",
        observacaoPagamento ? `Observações: ${observacaoPagamento}` : "",
        `\nID do débito: ${p.id}`,
      ].filter(Boolean).join("\n");

      const { error: reqError } = await supabase.from("client_requests").insert({
        company_id: companyId,
        user_id: user?.id,
        category: "guia_paga",
        subject: `Débito Pago - ${p.tributo} (${formatCompetencia(p.competencia)})`,
        message,
        protocol,
        status: "aberta",
      });
      if (reqError) throw reqError;
    },
    onSuccess: () => {
      toast.success("Pagamento informado ao escritório");
      setPayDialog({ open: false, pendency: null });
      setFinancialTransactionId(null);
      queryClient.invalidateQueries({ queryKey: ["client-tributo-pendencies"] });
      queryClient.invalidateQueries({ queryKey: ["client-requests"] });
      queryClient.invalidateQueries({ queryKey: ["fiscal-pendencies", companyId] });
    },
    onError: (err: any) => toast.error(err.message || "Erro ao informar pagamento"),
  });



  if (isLoading) {
    return (
      <div className="flex justify-center py-8">
        <Loader2 className={cn("h-6 w-6 animate-spin", theme.textSecondary)} />
      </div>
    );
  }

  const pendencies = data || [];
  const active = pendencies.filter((p) => getPendencyStatus(p) !== "pago");
  const totalAtivo = active.reduce((s, p) => s + Number(p.valor || 0), 0);

  if (pendencies.length === 0) {
    return (
      <Card className={theme.cardClass}>
        <CardContent className="py-10 text-center space-y-2">
          <CheckCircle2 className={cn("h-10 w-10 mx-auto", isDark ? "text-green-400" : "text-green-600")} />
          <p className={cn("font-medium", theme.textPrimary)}>Nenhuma pendência de {tributo}</p>
          <p className={cn("text-sm", theme.textSecondary)}>
            Não há débitos registrados para este tributo.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {/* Summary */}
      <div className="grid gap-3 sm:grid-cols-2">
        <Card className={theme.cardClass}>
          <CardContent className="p-4 flex items-center gap-3">
            <AlertTriangle className={cn("h-6 w-6", isDark ? "text-amber-400" : "text-amber-600")} />
            <div>
              <p className={cn("text-xs uppercase tracking-wide", theme.textSecondary)}>Pendências ativas</p>
              <p className={cn("text-2xl font-bold", theme.textPrimary)}>{active.length}</p>
            </div>
          </CardContent>
        </Card>
        <Card className={theme.cardClass}>
          <CardContent className="p-4 flex items-center gap-3">
            <FileText className={cn("h-6 w-6", isDark ? "text-[#d4c87a]" : "text-blue-600")} />
            <div>
              <p className={cn("text-xs uppercase tracking-wide", theme.textSecondary)}>Valor total em aberto</p>
              <p className={cn("text-2xl font-bold", theme.textPrimary)}>{formatCurrency(totalAtivo)}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* List */}
      <Card className={theme.cardClass}>
        <CardHeader className="pb-3">
          <CardTitle className={cn("text-base flex items-center gap-2", theme.textPrimary)}>
            <AlertTriangle className={cn("h-5 w-5", isDark ? "text-amber-400" : "text-amber-600")} />
            Débitos de {tributo}
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {/* Desktop table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className={cn("border-b", theme.border)}>
                  {["Tipo", "Origem", "Órgão", "Competência", "Descrição", "Valor", "Situação", "Pagamento", "Arquivo", "Comprovante", "Ações"].map((h) => (
                    <th key={h} className={cn("text-left font-medium text-xs uppercase tracking-wide px-3 py-2 whitespace-nowrap", theme.textSecondary)}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {pendencies.map((p) => {
                  const status = getPendencyStatus(p);
                  const isPaid = status === "pago";
                  return (
                    <tr key={p.id} className={cn("border-b last:border-0", theme.border, isPaid && "opacity-60")}>
                      <td className={cn("px-3 py-2 whitespace-nowrap", theme.textPrimary)}>
                        {TIPO_LABELS[p.tipo_pendencia || ""] || p.tipo_pendencia || "Fiscal"}
                      </td>
                      <td className={cn("px-3 py-2 whitespace-nowrap", theme.textSecondary)}>Manual</td>
                      <td className={cn("px-3 py-2 whitespace-nowrap", theme.textSecondary)}>
                        {ORGAO_LABELS[(p.orgao || "").toLowerCase()] || p.orgao || "-"}
                      </td>
                      <td className={cn("px-3 py-2 whitespace-nowrap", theme.textSecondary)}>
                        {formatCompetencia(p.competencia)}
                        {p.data_vencimento && (
                          <div className={cn("text-xs mt-0.5", theme.textMuted)}>
                            Vence {format(parseISO(p.data_vencimento), "dd/MM/yyyy")}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2 min-w-[220px]">
                        <p className={cn("font-medium", theme.textPrimary)}>{p.tributo}</p>
                        <p className={cn("text-xs", theme.textSecondary)}>
                          {[
                            p.numero_nota ? `Nota: ${p.numero_nota}` : null,
                            p.valor_nota ? formatCurrency(Number(p.valor_nota)) : null,
                          ].filter(Boolean).join(" • ") || p.observacoes || "-"}
                        </p>
                        {p.observacoes && (p.numero_nota || p.valor_nota) && (
                          <p className={cn("text-xs mt-0.5", theme.textMuted)}>{p.observacoes}</p>
                        )}
                      </td>
                      <td className={cn("px-3 py-2 font-mono font-semibold whitespace-nowrap", theme.textPrimary)}>
                        {formatCurrency(Number(p.valor || 0))}
                      </td>
                      <td className="px-3 py-2">
                        <Badge
                          className={cn(
                            "text-[10px] border",
                            isPaid
                              ? isDark ? "bg-green-500/20 text-green-400 border-green-500/30" : "bg-green-100 text-green-800"
                              : status === "a_vencer"
                                ? isDark ? "bg-amber-500/20 text-amber-400 border-amber-500/30" : "bg-amber-100 text-amber-800"
                                : isDark ? "bg-red-500/20 text-red-400 border-red-500/30" : "bg-red-100 text-red-800"
                          )}
                        >
                          {isPaid ? "Pago" : status === "informado" ? "Informado" : status === "a_vencer" ? "A vencer" : p.data_vencimento ? "Vencido" : "Em aberto"}
                        </Badge>
                      </td>
                      <td className={cn("px-3 py-2 whitespace-nowrap text-xs", theme.textSecondary)}>
                        {p.pode_parcelar ? "Parcelável" : "Integral"}
                      </td>
                      <td className={cn("px-3 py-2 whitespace-nowrap text-xs", theme.textSecondary)}>
                        {p.arquivo_url ? "Guia anexada" : "Sem guia"}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        {p.arquivo_url ? (
                          <a
                            href={p.arquivo_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={cn(
                              "inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded transition-colors",
                              isDark ? "bg-[#9b8a54] text-white hover:bg-[#b5a366]" : "bg-blue-600 text-white hover:bg-blue-700"
                            )}
                          >
                            <FileText className="h-3.5 w-3.5" />
                            Ver
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        ) : (
                          <span className={cn("text-xs", theme.textMuted)}>-</span>
                        )}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        {p.comprovante_url ? (
                          <a
                            href={p.comprovante_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={cn(
                              "inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded transition-colors",
                              "bg-green-600 text-white hover:bg-green-700"
                            )}
                          >
                            <FileText className="h-3.5 w-3.5" />
                            Ver
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        ) : (
                          <span className={cn("text-xs", theme.textMuted)}>-</span>
                        )}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        {isPaid ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-500">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Pago
                          </span>
                        ) : p.client_informed_payment ? (
                          <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => openPayDialog(p)}>
                            <CheckCircle2 className="h-3.5 w-3.5 mr-1 text-blue-500" /> Informado
                          </Button>
                        ) : (
                          <Button size="sm" className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white" onClick={() => openPayDialog(p)}>
                            Informar pagamento
                          </Button>
                        )}
                      </td>
                    </tr>

                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className="md:hidden space-y-2 p-3">
            {pendencies.map((p) => {
              const status = getPendencyStatus(p);
              const isPaid = status === "pago";
              return (
                <div key={p.id} className={cn("p-3 border rounded-md space-y-1.5", theme.border, isPaid && "opacity-60")}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={cn("font-semibold", theme.textPrimary)}>{p.tributo}</span>
                    <Badge variant="outline" className="text-[10px] uppercase">
                      {formatCompetencia(p.competencia)}
                    </Badge>
                    <Badge
                      className={cn(
                        "text-[10px] border",
                          isPaid
                            ? isDark ? "bg-green-500/20 text-green-400 border-green-500/30" : "bg-green-100 text-green-800"
                            : status === "a_vencer"
                              ? isDark ? "bg-amber-500/20 text-amber-400 border-amber-500/30" : "bg-amber-100 text-amber-800"
                              : isDark ? "bg-red-500/20 text-red-400 border-red-500/30" : "bg-red-100 text-red-800"
                      )}
                    >
                      {isPaid ? "Pago" : status === "informado" ? "Informado" : status === "a_vencer" ? "A vencer" : p.data_vencimento ? "Vencido" : "Em aberto"}
                    </Badge>
                  </div>
                  <p className={cn("text-xs", theme.textSecondary)}>
                    {TIPO_LABELS[p.tipo_pendencia || ""] || "Fiscal"} • Manual •{" "}
                    {ORGAO_LABELS[(p.orgao || "").toLowerCase()] || p.orgao || "-"} •{" "}
                    {p.pode_parcelar ? "Parcelável" : "Integral"}
                  </p>
                  {p.data_vencimento && (
                    <p className={cn("text-xs", theme.textSecondary)}>
                      Vence em {format(parseISO(p.data_vencimento), "dd/MM/yyyy")}
                    </p>
                  )}
                  {(p.numero_nota || p.valor_nota) && (
                    <p className={cn("text-xs", theme.textSecondary)}>
                      {[p.numero_nota ? `Nota: ${p.numero_nota}` : null, p.valor_nota ? formatCurrency(Number(p.valor_nota)) : null]
                        .filter(Boolean).join(" • ")}
                    </p>
                  )}
                  {p.observacoes && <p className={cn("text-xs", theme.textMuted)}>{p.observacoes}</p>}
                  <div className="flex items-center justify-between pt-1">
                    <span className={cn("text-lg font-bold font-mono", theme.textPrimary)}>
                      {formatCurrency(Number(p.valor || 0))}
                    </span>
                    {p.arquivo_url ? (
                      <a
                        href={p.arquivo_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={cn(
                          "inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded transition-colors",
                          isDark ? "bg-[#9b8a54] text-white hover:bg-[#b5a366]" : "bg-blue-600 text-white hover:bg-blue-700"
                        )}
                      >
                        Guia
                      </a>
                    ) : (
                      <span className={cn("text-xs", theme.textMuted)}>Sem guia</span>
                    )}
                    {p.comprovante_url ? (
                      <a
                        href={p.comprovante_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={cn(
                          "inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded transition-colors",
                          "bg-green-600 text-white hover:bg-green-700"
                        )}
                      >
                        Comp.
                      </a>
                    ) : null}
                    {!isPaid && (
                      <Button
                        size="sm"
                        className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                        onClick={() => openPayDialog(p)}
                      >
                        {p.client_informed_payment ? "Atualizar pagamento" : "Informar pagamento"}
                      </Button>
                    )}
                  </div>

                </div>
              );
            })}
          </div>
        </CardContent>

      </Card>

      <Dialog open={payDialog.open} onOpenChange={(o) => !o && setPayDialog({ open: false, pendency: null })}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-emerald-500" />
              Informar pagamento
            </DialogTitle>
            <DialogDescription>
              {payDialog.pendency
                ? `${payDialog.pendency.tributo} • ${formatCompetencia(payDialog.pendency.competencia)} • ${formatCurrency(Number(payDialog.pendency.valor || 0))}`
                : ""}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="pend-data">Data do pagamento</Label>
              <Input id="pend-data" type="date" value={dataPagamento} onChange={(e) => setDataPagamento(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pend-comprovante">Comprovante de pagamento</Label>
              <div className="flex gap-2">
                <Input
                  id="pend-comprovante"
                  placeholder="Anexe o arquivo ou cole o link"
                  value={comprovanteUrl}
                  onChange={(e) => setComprovanteUrl(e.target.value)}
                  className="flex-1"
                />
                <FileUploadButton
                  companyId={companyId}
                  subfolder="comprovantes/pendencias"
                  label="Anexar"
                  onUploaded={(url) => setComprovanteUrl(url)}
                />
              </div>
            </div>
            <FinancialTransactionLinkField
              companyId={companyId}
              value={financialTransactionId}
              onChange={setFinancialTransactionId}
            />
            <div className="space-y-1.5">
              <Label htmlFor="pend-obs">Observações</Label>
              <Textarea
                id="pend-obs"
                rows={2}
                value={observacaoPagamento}
                onChange={(e) => setObservacaoPagamento(e.target.value)}
                placeholder="Informações adicionais para o escritório"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setPayDialog({ open: false, pendency: null })}>
              Cancelar
            </Button>
            <Button
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
              disabled={informPaymentMutation.isPending}
              onClick={() => informPaymentMutation.mutate()}
            >
              {informPaymentMutation.isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <CheckCircle2 className="h-4 w-4 mr-2" />}
              Confirmar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>

  );
}
