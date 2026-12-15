import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  Receipt,
  FileText,
  Download,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Loader2,
  Calendar,
  History,
  Trash2,
} from "lucide-react";
import { format, parseISO, subMonths } from "date-fns";
import { getDateLocale } from "@/lib/date-locale";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useLanguage } from "@/contexts/LanguageContext";
import { resolveStorageUrl } from "@/lib/storage-urls";
import { toast } from "sonner";

async function openStorageDoc(url: string, bucket: string) {
  try {
    const resolved = await resolveStorageUrl(url, bucket);
    if (!resolved) throw new Error("URL indisponível");
    window.open(resolved, "_blank", "noopener,noreferrer");
  } catch (e: any) {
    toast.error(e?.message || "Não foi possível abrir o arquivo");
  }
}

interface ClientTaxHistoryViewProps {
  companyId: string;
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

interface TaxDocument {
  id: string;
  company_id: string;
  tax_id: string;
  competence_id: string;
  guia_url: string | null;
  guia_nome: string | null;
  valor_apurado: number | null;
  pago: boolean | null;
  data_pagamento: string | null;
  comprovante_url: string | null;
  observacao: string | null;
  competences: {
    ano_mes: string;
  };
  tax_catalog: Tax;
}

export function ClientTaxHistoryView({ companyId }: ClientTaxHistoryViewProps) {
  const [selectedPeriod, setSelectedPeriod] = useState("all");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const { isDark, theme } = useClientThemeClasses();
  const { language } = useLanguage();
  const queryClient = useQueryClient();

  const deleteComprovante = async (doc: TaxDocument) => {
    if (!doc.comprovante_url) return;
    if (!window.confirm("Excluir este comprovante? Você poderá anexar outro depois.")) return;
    try {
      setDeletingId(doc.id);
      // Remove o arquivo do storage quando a referência é um caminho do bucket
      const ref = doc.comprovante_url;
      if (!ref.startsWith("http")) {
        const path = ref.startsWith("company-documents/") ? ref.slice("company-documents/".length) : ref;
        await supabase.storage.from("company-documents").remove([path]);
      }
      const { error } = await supabase
        .from("company_tax_documents")
        .update({ comprovante_url: null })
        .eq("id", doc.id);
      if (error) throw error;
      toast.success("Comprovante excluído");
      queryClient.invalidateQueries({ queryKey: ["client-tax-documents-history"] });
    } catch (e: any) {
      toast.error(e?.message || "Não foi possível excluir o comprovante");
    } finally {
      setDeletingId(null);
    }
  };

  // Fetch company taxes
  const { data: companyTaxes, isLoading: isLoadingTaxes } = useQuery({
    queryKey: ["client-taxes-list", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_taxes")
        .select(`
          *,
          tax_catalog (*)
        `)
        .eq("company_id", companyId)
        .eq("habilitado", true);

      if (error) throw error;
      return data as CompanyTax[];
    },
    enabled: !!companyId,
  });

  // Fetch tax documents (history)
  const { data: taxDocuments, isLoading: isLoadingDocs } = useQuery({
    queryKey: ["client-tax-documents-history", companyId, selectedPeriod],
    queryFn: async () => {
      let query = supabase
        .from("company_tax_documents")
        .select(`
          *,
          competences!inner (ano_mes),
          tax_catalog!inner (*)
        `)
        .eq("company_id", companyId)
        .order("created_at", { ascending: false });

      // Filter by period
      if (selectedPeriod !== "all") {
        const monthsBack = parseInt(selectedPeriod);
        const cutoffDate = format(subMonths(new Date(), monthsBack), "yyyy-MM");
        query = query.gte("competences.ano_mes", cutoffDate);
      }

      const { data, error } = await query;
      if (error) throw error;
      // A competência gravada na guia (mês trabalhado) tem prioridade sobre a do fluxo
      return (data || []).map((doc: any) => ({
        ...doc,
        competences: {
          ano_mes: doc.competencia_ref || doc.competences?.ano_mes,
        },
      })) as TaxDocument[];
    },
    enabled: !!companyId,
  });

  const formatCurrency = (value: number | null) => {
    if (value === null) return "-";
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(value);
  };

  const formatCompetence = (anoMes: string) => {
    const [year, month] = anoMes.split("-");
    const date = new Date(parseInt(year), parseInt(month) - 1);
    return format(date, "MMMM/yyyy", { locale: getDateLocale(language) });
  };

  const getTipoLabel = (tipo: string) => {
    const tipos: Record<string, string> = {
      federal: "Federal",
      estadual: "Estadual",
      municipal: "Municipal",
    };
    return tipos[tipo] || tipo;
  };

  const getStatusBadge = (doc: TaxDocument) => {
    if (doc.pago) {
      return (
        <Badge variant="outline" className={`${theme.successBg} ${theme.successText} ${theme.successBorder}`}>
          <CheckCircle2 className="h-3 w-3 mr-1" />
          Pago
        </Badge>
      );
    }
    
    // Check if overdue (current month past due date)
    const now = new Date();
    const [year, month] = doc.competences.ano_mes.split("-");
    const competenceDate = new Date(parseInt(year), parseInt(month) - 1);
    const dueDay = doc.tax_catalog.vencimento_padrao;
    const dueDate = new Date(competenceDate.getFullYear(), competenceDate.getMonth() + 1, dueDay);
    
    if (now > dueDate) {
      return (
        <Badge variant="outline" className={`${theme.errorBg} ${theme.errorText} ${theme.errorBorder}`}>
          <AlertTriangle className="h-3 w-3 mr-1" />
          Vencido
        </Badge>
      );
    }
    
    return (
      <Badge variant="outline" className={`${theme.warningBg} ${theme.warningText} ${theme.warningBorder}`}>
        <Clock className="h-3 w-3 mr-1" />
        Pendente
      </Badge>
    );
  };

  // Calculate summary stats
  const stats = {
    total: taxDocuments?.length || 0,
    paid: taxDocuments?.filter(d => d.pago).length || 0,
    pending: taxDocuments?.filter(d => !d.pago).length || 0,
    totalValue: taxDocuments?.reduce((sum, d) => sum + (d.valor_apurado || 0), 0) || 0,
    paidValue: taxDocuments?.filter(d => d.pago).reduce((sum, d) => sum + (d.valor_apurado || 0), 0) || 0,
  };

  // Group documents by competence
  const documentsByCompetence = taxDocuments?.reduce((acc, doc) => {
    const competence = doc.competences.ano_mes;
    if (!acc[competence]) acc[competence] = [];
    acc[competence].push(doc);
    return acc;
  }, {} as Record<string, TaxDocument[]>) || {};

  const sortedCompetences = Object.keys(documentsByCompetence).sort((a, b) => b.localeCompare(a));

  if (isLoadingTaxes || isLoadingDocs) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header with filter */}
      <div className="flex flex-col sm:flex-row justify-end items-start sm:items-center gap-4">
        <Select value={selectedPeriod} onValueChange={setSelectedPeriod}>
          <SelectTrigger className={`w-[180px] ${theme.selectClass}`}>
            <SelectValue placeholder="Período" />
          </SelectTrigger>
          <SelectContent className={isDark ? "bg-[#21262d] border-white/10" : ""}>
            <SelectItem value="3">Últimos 3 meses</SelectItem>
            <SelectItem value="6">Últimos 6 meses</SelectItem>
            <SelectItem value="12">Último ano</SelectItem>
            <SelectItem value="all">Todos</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Summary Cards */}
      <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
        <Card className={theme.cardClass}>
          <CardHeader className="pb-2">
            <CardTitle className={`text-sm font-medium ${theme.textSecondary}`}>Total de Guias</CardTitle>
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${theme.textPrimary}`}>{stats.total}</div>
            <p className={`text-xs ${theme.textMuted}`}>guias geradas</p>
          </CardContent>
        </Card>

        <Card className={theme.cardClass}>
          <CardHeader className="pb-2">
            <CardTitle className={`text-sm font-medium flex items-center gap-2 ${theme.textSecondary}`}>
              <CheckCircle2 className={`h-4 w-4 ${theme.successText}`} />
              Pagas
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${theme.successText}`}>{stats.paid}</div>
            <p className={`text-xs ${theme.textMuted}`}>{formatCurrency(stats.paidValue)}</p>
          </CardContent>
        </Card>

        <Card className={theme.cardClass}>
          <CardHeader className="pb-2">
            <CardTitle className={`text-sm font-medium flex items-center gap-2 ${theme.textSecondary}`}>
              <Clock className={`h-4 w-4 ${theme.warningText}`} />
              Pendentes
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${theme.warningText}`}>{stats.pending}</div>
            <p className={`text-xs ${theme.textMuted}`}>{formatCurrency(stats.totalValue - stats.paidValue)}</p>
          </CardContent>
        </Card>

        <Card className={theme.cardClass}>
          <CardHeader className="pb-2">
            <CardTitle className={`text-sm font-medium ${theme.textSecondary}`}>Valor Total</CardTitle>
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${theme.accent}`}>{formatCurrency(stats.totalValue)}</div>
            <p className={`text-xs ${theme.textMuted}`}>no período</p>
          </CardContent>
        </Card>
      </div>


      {/* History by Competence */}
      {sortedCompetences.length > 0 ? (
        <Accordion type="multiple" defaultValue={[sortedCompetences[0]]} className="space-y-2">
          {sortedCompetences.map((competence) => {
            const docs = documentsByCompetence[competence];
            const paidCount = docs.filter(d => d.pago).length;
            const totalDocs = docs.length;
            const allPaid = paidCount === totalDocs;

            return (
              <AccordionItem
                key={competence}
                value={competence}
                className={`rounded-lg px-4 ${theme.cardClass}`}
              >
                <AccordionTrigger className="hover:no-underline">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 text-left w-full pr-4">
                    <div className="flex items-center gap-2">
                      <Calendar className={`h-4 w-4 ${theme.accent}`} />
                      <span className={`font-semibold capitalize ${theme.textPrimary}`}>
                        {formatCompetence(competence)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge 
                        variant={allPaid ? "default" : "secondary"}
                        className={allPaid 
                          ? `${theme.successBg} ${theme.successText} ${theme.successBorder}` 
                          : isDark ? "bg-[#21262d] text-gray-300" : ""
                        }
                      >
                        {paidCount}/{totalDocs} pagas
                      </Badge>
                      {allPaid ? (
                        <CheckCircle2 className={`h-4 w-4 ${theme.successText}`} />
                      ) : (
                        <Clock className={`h-4 w-4 ${theme.warningText}`} />
                      )}
                    </div>
                  </div>
                </AccordionTrigger>
                <AccordionContent className="pt-4 pb-6">
                  <div className={`rounded-md border ${theme.border} ${theme.cardBg} overflow-x-auto`}>
                    <Table>
                      <TableHeader>
                        <TableRow className={isDark ? "border-white/5 hover:bg-transparent" : ""}>
                          <TableHead className={`text-right ${theme.textSecondary}`}>Valor</TableHead>
                          <TableHead className={theme.textSecondary}>Status</TableHead>
                          <TableHead className={`text-right ${theme.textSecondary}`}>Ações</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {docs.map((doc) => (
                          <TableRow key={doc.id} className={isDark ? "border-white/5 hover:bg-[#21262d]" : ""}>
                            <TableCell className={`text-right font-medium ${theme.textPrimary}`}>
                              {formatCurrency(doc.valor_apurado)}
                            </TableCell>
                            <TableCell>
                              {getStatusBadge(doc)}
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="flex justify-end gap-1">
                                {doc.guia_url && (
                                  <button
                                    type="button"
                                    onClick={() => openStorageDoc(doc.guia_url!, "company-documents")}
                                    className={`inline-flex items-center px-2 py-1 text-xs font-medium rounded-md transition-all ${
                                      isDark 
                                        ? "bg-[#9b8a54] text-white hover:bg-[#8a7a48]" 
                                        : "bg-[#9b8a54] text-white hover:bg-[#8a7a48]"
                                    }`}
                                  >
                                    <Download className="h-3 w-3 mr-1" />
                                    Guia
                                  </button>
                                )}
                                {doc.comprovante_url && (
                                  <button
                                    type="button"
                                    onClick={() => openStorageDoc(doc.comprovante_url!, "company-documents")}
                                    className={`inline-flex items-center px-2 py-1 text-xs font-medium rounded-md transition-all ${
                                      isDark 
                                        ? "bg-[#21262d] text-gray-300 hover:bg-[#30363d] border border-white/10" 
                                        : "bg-muted text-muted-foreground hover:bg-muted/80"
                                    }`}
                                  >
                                    <FileText className="h-3 w-3 mr-1" />
                                    Comp.
                                  </button>
                                )}
                                {doc.comprovante_url && (
                                  <button
                                    type="button"
                                    title="Excluir comprovante"
                                    disabled={deletingId === doc.id}
                                    onClick={() => deleteComprovante(doc)}
                                    className={`inline-flex items-center px-2 py-1 text-xs font-medium rounded-md transition-all ${
                                      isDark
                                        ? "bg-red-500/10 text-red-400 hover:bg-red-500/20 border border-red-500/20"
                                        : "bg-red-50 text-red-600 hover:bg-red-100 border border-red-200"
                                    }`}
                                  >
                                    {deletingId === doc.id ? (
                                      <Loader2 className="h-3 w-3 animate-spin" />
                                    ) : (
                                      <Trash2 className="h-3 w-3" />
                                    )}
                                  </button>
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </AccordionContent>
              </AccordionItem>
            );
          })}
        </Accordion>
      ) : (
        <Card className={theme.cardClass}>
          <CardContent className="py-12 text-center">
            <Receipt className={`h-12 w-12 mx-auto mb-4 ${theme.textMuted}`} />
            <p className={theme.textSecondary}>
              Nenhuma guia de imposto disponível no período selecionado.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export default ClientTaxHistoryView;
