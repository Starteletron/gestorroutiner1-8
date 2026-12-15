import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  FileWarning,
  Loader2,
  AlertTriangle,
  Building,
  DollarSign,
  TrendingUp,
  Calendar,
  CheckCircle2,
  CreditCard,
  FileText,
  ExternalLink,
} from "lucide-react";
import { format } from "date-fns";
import { getDateLocale } from "@/lib/date-locale";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useLanguage } from "@/contexts/LanguageContext";
import { cn } from "@/lib/utils";

interface ClientPendenciesReportProps {
  companyId: string;
  companyName: string;
  companyCnpj: string;
}

interface Pendency {
  id: string;
  orgao: string;
  competencia: string;
  tributo: string;
  valor: number;
  situacao: string;
  observacoes: string | null;
  pode_parcelar: boolean | null;
  arquivo_url: string | null;
  created_at: string;
}

const getOrgaoStyles = (isDark: boolean) => [
  { value: "pgfn", label: "PGFN", color: isDark ? "bg-emerald-500/20 text-emerald-400 border-emerald-500/30" : "bg-emerald-100 text-emerald-800", bgRow: isDark ? "bg-emerald-500/5" : "bg-emerald-50/50" },
  { value: "cadin", label: "CADIN", color: isDark ? "bg-orange-500/20 text-orange-400 border-orange-500/30" : "bg-orange-100 text-orange-800", bgRow: isDark ? "bg-orange-500/5" : "bg-orange-50/50" },
  { value: "receita_federal", label: "Receita Federal", color: isDark ? "bg-slate-500/20 text-slate-300 border-slate-500/30" : "bg-slate-100 text-slate-800", bgRow: isDark ? "bg-slate-500/5" : "bg-slate-50/50" },
  { value: "estado", label: "Estado", color: isDark ? "bg-blue-500/20 text-blue-400 border-blue-500/30" : "bg-blue-100 text-blue-800", bgRow: isDark ? "bg-blue-500/5" : "bg-blue-50/50" },
  { value: "prefeitura", label: "Prefeitura", color: isDark ? "bg-purple-500/20 text-purple-400 border-purple-500/30" : "bg-purple-100 text-purple-800", bgRow: isDark ? "bg-purple-500/5" : "bg-purple-50/50" },
  { value: "trabalhista", label: "Trabalhista", color: isDark ? "bg-rose-500/20 text-rose-400 border-rose-500/30" : "bg-rose-100 text-rose-800", bgRow: isDark ? "bg-rose-500/5" : "bg-rose-50/50" },
  { value: "fgts", label: "FGTS", color: isDark ? "bg-teal-500/20 text-teal-400 border-teal-500/30" : "bg-teal-100 text-teal-800", bgRow: isDark ? "bg-teal-500/5" : "bg-teal-50/50" },
  { value: "inss", label: "INSS", color: isDark ? "bg-cyan-500/20 text-cyan-400 border-cyan-500/30" : "bg-cyan-100 text-cyan-800", bgRow: isDark ? "bg-cyan-500/5" : "bg-cyan-50/50" },
  { value: "multa", label: "Multa Trabalhista", color: isDark ? "bg-red-500/20 text-red-400 border-red-500/30" : "bg-red-100 text-red-800", bgRow: isDark ? "bg-red-500/5" : "bg-red-50/50" },
  { value: "rescisao", label: "Rescisão", color: isDark ? "bg-amber-500/20 text-amber-400 border-amber-500/30" : "bg-amber-100 text-amber-800", bgRow: isDark ? "bg-amber-500/5" : "bg-amber-50/50" },
];

const getSituacaoStyles = (isDark: boolean) => [
  { value: "a_vencer", label: "A Vencer", color: isDark ? "bg-amber-500/20 text-amber-400 border-amber-500/30" : "bg-amber-100 text-amber-800", icon: Calendar },
  { value: "em_aberto", label: "Em Aberto", color: isDark ? "bg-red-500/20 text-red-400 border-red-500/30" : "bg-red-100 text-red-800", icon: AlertTriangle },
  { value: "parcelado", label: "Parcelado", color: isDark ? "bg-blue-500/20 text-blue-400 border-blue-500/30" : "bg-blue-100 text-blue-800", icon: Calendar },
  { value: "suspenso", label: "Suspenso", color: isDark ? "bg-yellow-500/20 text-yellow-400 border-yellow-500/30" : "bg-yellow-100 text-yellow-800", icon: Calendar },
  { value: "pago", label: "Pago", color: isDark ? "bg-green-500/20 text-green-400 border-green-500/30" : "bg-green-100 text-green-800", icon: CheckCircle2 },
];

export function ClientPendenciesReport({ companyId, companyName, companyCnpj }: ClientPendenciesReportProps) {
  const { isDark, theme } = useClientThemeClasses();
  const { t, language } = useLanguage();
  
  const ORGAOS = getOrgaoStyles(isDark);
  const SITUACOES = getSituacaoStyles(isDark);

  // Fetch fiscal pendencies
  const { data: fiscalPendencies, isLoading: isLoadingFiscal } = useQuery({
    queryKey: ["client-fiscal-pendencies", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("fiscal_pendencies")
        .select("*")
        .eq("company_id", companyId)
        .order("orgao")
        .order("competencia", { ascending: false });
      if (error) throw error;
      return data as Pendency[];
    },
  });

  // Fetch DP pendencies
  const { data: dpPendencies, isLoading: isLoadingDp } = useQuery({
    queryKey: ["client-dp-pendencies", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("dp_pendencies")
        .select("*")
        .eq("company_id", companyId)
        .order("tipo")
        .order("competencia", { ascending: false });
      if (error) throw error;
      return (data || []).map(dp => ({
        id: dp.id,
        orgao: dp.tipo || "trabalhista",
        competencia: dp.competencia || "-",
        tributo: dp.descricao || "Pendência Trabalhista",
        valor: Number(dp.valor) || 0,
        situacao: dp.situacao || "em_aberto",
        observacoes: dp.observacao,
        pode_parcelar: dp.pode_parcelar,
        arquivo_url: dp.link,
        created_at: dp.created_at,
        origem: "dp" as const,
      }));
    },
  });

  const isLoading = isLoadingFiscal || isLoadingDp;
  const pendencies = [
    ...(fiscalPendencies?.map(p => ({ ...p, origem: "fiscal" as const })) || []),
    ...(dpPendencies || []),
  ];

  const formatCurrency = (value: number) =>
    new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);

  const getOrgaoConfig = (orgao: string) =>
    ORGAOS.find(o => o.value === orgao) || { label: orgao, color: isDark ? "bg-gray-500/20 text-gray-400" : "bg-gray-100 text-gray-800", bgRow: "" };

  const getSituacaoConfig = (situacao: string) =>
    SITUACOES.find(s => s.value === situacao) || { label: situacao, color: isDark ? "bg-gray-500/20 text-gray-400" : "bg-gray-100 text-gray-800", icon: AlertTriangle };

  const activePendencies = pendencies?.filter(p => p.situacao !== "pago" && p.situacao !== "a_vencer") || [];
  const totalValue = activePendencies.reduce((sum, p) => sum + p.valor, 0);
  const totalParcelavel = activePendencies.filter(p => p.pode_parcelar !== false).reduce((sum, p) => sum + p.valor, 0);
  const totalIntegral = activePendencies.filter(p => p.pode_parcelar === false).reduce((sum, p) => sum + p.valor, 0);
  
  const totalByOrgao = ORGAOS.map(orgao => {
    const orgaoPendencies = activePendencies.filter(p => p.orgao === orgao.value);
    return { ...orgao, total: orgaoPendencies.reduce((sum, p) => sum + p.valor, 0), count: orgaoPendencies.length };
  }).filter(o => o.count > 0);

  const currentDate = format(new Date(), "dd 'de' MMMM 'de' yyyy", { locale: getDateLocale(language) });
  const currentMonthYear = format(new Date(), "MMMM/yyyy", { locale: getDateLocale(language) });

  if (isLoading) {
    return (
      <div className={cn("flex items-center justify-center py-12", theme.cardClass)}>
        <Loader2 className={cn("h-8 w-8 animate-spin", theme.textSecondary)} />
      </div>
    );
  }

  if (!pendencies || pendencies.length === 0) {
    return (
      <Card className={cn(theme.cardClass, isDark ? "border-green-500/30 bg-green-500/10" : "border-green-500/30 bg-green-500/5")}>
        <CardContent className="py-12 text-center">
          <CheckCircle2 className={cn("h-16 w-16 mx-auto mb-4", isDark ? "text-green-400" : "text-green-500")} />
          <h3 className={cn("text-xl font-semibold", isDark ? "text-green-400" : "text-green-700")}>{t.noPendency}</h3>
          <p className={cn("mt-2", theme.textSecondary)}>{t.noPendencyDesc}</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Report Header */}
      <Card className={cn(theme.cardClass, isDark ? "bg-gradient-to-r from-amber-500/10 via-orange-500/10 to-red-500/10 border-amber-500/30" : "bg-gradient-to-r from-amber-500/10 via-orange-500/10 to-red-500/10 border-amber-500/30")}>
        <CardHeader className="text-center pb-2">
          <div className="flex items-center justify-center gap-2 mb-2">
            <FileWarning className={cn("h-8 w-8", isDark ? "text-amber-400" : "text-amber-600")} />
          </div>
          <CardTitle className={cn("text-2xl uppercase tracking-wide", theme.textPrimary)}>{t.pendenciesReport}</CardTitle>
          <CardDescription className={cn("text-lg capitalize", theme.textSecondary)}>{currentMonthYear}</CardDescription>
        </CardHeader>
        <CardContent className="text-center space-y-1 pt-0">
          <p className={cn("text-lg font-semibold", theme.textPrimary)}>{companyName}</p>
          <p className={theme.textSecondary}>CNPJ: {companyCnpj}</p>
          <p className={cn("text-xs", theme.textMuted)}>{t.issuedIn}: {currentDate}</p>
        </CardContent>
      </Card>

      {/* Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className={cn(theme.cardClass, "border-l-4 border-l-red-500", isDark ? "bg-red-500/10 border-red-500/30" : "bg-gradient-to-br from-red-500/10 to-red-600/5 border-red-500/20")}>
          <CardContent className="p-5">
            <div className="flex items-center gap-4">
              <div className={cn("p-3 rounded-none", isDark ? "bg-red-500/20" : "bg-red-500/20")}>
                <DollarSign className={cn("h-6 w-6", isDark ? "text-red-400" : "text-red-600")} />
              </div>
              <div>
                <p className={cn("text-sm", theme.textSecondary)}>{t.totalDebts}</p>
                <p className={cn("text-2xl font-bold", isDark ? "text-red-400" : "text-red-600")}>{formatCurrency(totalValue)}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className={cn(theme.cardClass, "border-l-4 border-l-green-500", isDark ? "bg-green-500/10 border-green-500/30" : "bg-gradient-to-br from-green-500/10 to-green-600/5 border-green-500/20")}>
          <CardContent className="p-5">
            <div className="flex items-center gap-4">
              <div className={cn("p-3 rounded-none", isDark ? "bg-green-500/20" : "bg-green-500/20")}>
                <CreditCard className={cn("h-6 w-6", isDark ? "text-green-400" : "text-green-600")} />
              </div>
              <div>
                <p className={cn("text-sm", theme.textSecondary)}>{t.installableDebts}</p>
                <p className={cn("text-2xl font-bold", isDark ? "text-green-400" : "text-green-600")}>{formatCurrency(totalParcelavel)}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className={cn(theme.cardClass, "border-l-4 border-l-orange-500", isDark ? "bg-orange-500/10 border-orange-500/30" : "bg-gradient-to-br from-orange-500/10 to-orange-600/5 border-orange-500/20")}>
          <CardContent className="p-5">
            <div className="flex items-center gap-4">
              <div className={cn("p-3 rounded-none", isDark ? "bg-orange-500/20" : "bg-orange-500/20")}>
                <AlertTriangle className={cn("h-6 w-6", isDark ? "text-orange-400" : "text-orange-600")} />
              </div>
              <div>
                <p className={cn("text-sm", theme.textSecondary)}>{t.integralDebts}</p>
                <p className={cn("text-2xl font-bold", isDark ? "text-orange-400" : "text-orange-600")}>{formatCurrency(totalIntegral)}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className={cn(theme.cardClass, "border-l-4 border-l-blue-500", isDark ? "bg-blue-500/10 border-blue-500/30" : "bg-gradient-to-br from-blue-500/10 to-blue-600/5 border-blue-500/20")}>
          <CardContent className="p-5">
            <div className="flex items-center gap-4">
              <div className={cn("p-3 rounded-none", isDark ? "bg-blue-500/20" : "bg-blue-500/20")}>
                <TrendingUp className={cn("h-6 w-6", isDark ? "text-blue-400" : "text-blue-600")} />
              </div>
              <div>
                <p className={cn("text-sm", theme.textSecondary)}>{t.itemCount}</p>
                <p className={cn("text-2xl font-bold", isDark ? "text-blue-400" : "text-blue-600")}>{activePendencies.length}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Totals by Órgão */}
      {totalByOrgao.length > 1 && (
        <Card className={theme.cardClass}>
          <CardHeader className="pb-3">
            <CardTitle className={cn("text-base", theme.textPrimary)}>{t.summaryByAgency}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {totalByOrgao.map(orgao => (
                <div key={orgao.value} className={cn("flex items-center justify-between p-3 rounded-none border", isDark ? "border-white/5" : "border-border/50", orgao.bgRow)}>
                  <div className="flex items-center gap-2">
                    <Badge className={cn("border", orgao.color)}>{orgao.label}</Badge>
                    <span className={cn("text-sm", theme.textMuted)}>({orgao.count})</span>
                  </div>
                  <span className={cn("font-bold", theme.textPrimary)}>{formatCurrency(orgao.total)}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Pendencies Table */}
      <Card className={theme.cardClass}>
        <CardHeader className="pb-3">
          <CardTitle className={cn("text-base flex items-center gap-2", theme.textPrimary)}>
            <FileWarning className={cn("h-5 w-5", isDark ? "text-amber-400" : "text-amber-600")} />
            {t.pendencyDetails}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className={cn("hidden md:block rounded-none border overflow-hidden", theme.border)}>
            <Table>
              <TableHeader>
                <TableRow className={isDark ? "bg-[#21262d]" : "bg-muted/70"}>
                  <TableHead className={cn("font-bold", theme.textPrimary)}>{t.agencyCol}</TableHead>
                  <TableHead className={cn("font-bold text-right", theme.textPrimary)}>{t.value}</TableHead>
                  <TableHead className={cn("font-bold", theme.textPrimary)}>{t.situationCol}</TableHead>
                  <TableHead className={cn("font-bold text-center", theme.textPrimary)}>{t.actions}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pendencies.map((pendency) => {
                  const orgaoConfig = getOrgaoConfig(pendency.orgao);
                  const situacaoConfig = getSituacaoConfig(pendency.situacao);
                  const SituacaoIcon = situacaoConfig.icon;
                  return (
                    <TableRow key={pendency.id} className={cn(pendency.situacao === "pago" ? "opacity-60" : "", orgaoConfig.bgRow, theme.tableRowHover)}>
                      <TableCell><Badge className={cn("border", orgaoConfig.color)}>{orgaoConfig.label}</Badge></TableCell>
                      <TableCell className={cn("text-right font-mono font-semibold", theme.textPrimary)}>{formatCurrency(pendency.valor)}</TableCell>
                      <TableCell>
                        <Badge className={cn("border flex items-center gap-1 w-fit", situacaoConfig.color)}>
                          <SituacaoIcon className="h-3 w-3" />{situacaoConfig.label}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-center">
                        {pendency.arquivo_url ? (
                          <a href={pendency.arquivo_url} target="_blank" rel="noopener noreferrer"
                            className={cn("inline-flex items-center px-2 py-1 text-xs font-medium rounded-none transition-all", isDark ? "bg-[#9b8a54] text-white hover:bg-[#b5a366]" : "bg-blue-600 text-white hover:bg-blue-700")}>
                            <FileText className="h-3 w-3 mr-1" />{t.viewBtn}
                          </a>
                        ) : <span className={cn("text-xs", theme.textMuted)}>-</span>}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          {/* Mobile Cards */}
          <div className="md:hidden space-y-3">
            {pendencies.map((pendency) => {
              const orgaoConfig = getOrgaoConfig(pendency.orgao);
              const situacaoConfig = getSituacaoConfig(pendency.situacao);
              const SituacaoIcon = situacaoConfig.icon;
              return (
                <Card key={pendency.id} className={cn(theme.cardClass, pendency.situacao === "pago" ? "opacity-60" : "", orgaoConfig.bgRow)}>
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between mb-3">
                      <Badge className={cn("border", orgaoConfig.color)}>{orgaoConfig.label}</Badge>
                      <Badge className={cn("border flex items-center gap-1", situacaoConfig.color)}>
                        <SituacaoIcon className="h-3 w-3" />{situacaoConfig.label}
                      </Badge>
                    </div>
                    <div className="space-y-2">
                      <div className="flex justify-between">
                        <span className={cn("text-sm", theme.textSecondary)}>{t.competenceCol}:</span>
                        <span className={cn("font-medium", theme.textPrimary)}>{pendency.competencia}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className={cn("text-sm", theme.textSecondary)}>{t.tributeCol}:</span>
                        <span className={cn("font-medium", theme.textPrimary)}>{pendency.tributo}</span>
                      </div>
                      <div className={cn("flex justify-between items-center pt-2 border-t", theme.border)}>
                        <span className={cn("text-sm", theme.textSecondary)}>{t.value}:</span>
                        <span className={cn("font-bold text-lg", theme.textPrimary)}>{formatCurrency(pendency.valor)}</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className={cn("text-sm", theme.textSecondary)}>{t.paymentType}:</span>
                        <Badge variant="outline" className={cn("text-xs border", pendency.pode_parcelar !== false
                          ? isDark ? "border-green-500/30 text-green-400" : "border-green-500 text-green-700"
                          : isDark ? "border-orange-500/30 text-orange-400" : "border-orange-500 text-orange-700")}>
                          {pendency.pode_parcelar !== false ? t.installable : t.integral}
                        </Badge>
                      </div>
                      {pendency.arquivo_url && (
                        <div className={cn("flex justify-between items-center pt-2 border-t", theme.border)}>
                          <span className={cn("text-sm", theme.textSecondary)}>{t.receipt}:</span>
                          <a href={pendency.arquivo_url} target="_blank" rel="noopener noreferrer"
                            className={cn("inline-flex items-center gap-1 text-sm hover:underline", isDark ? "text-[#9b8a54] hover:text-[#b5a366]" : "text-blue-600 hover:text-blue-700")}>
                            <FileText className="h-4 w-4" />{t.viewDocument}<ExternalLink className="h-3 w-3" />
                          </a>
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Footer Note */}
      <Card className={cn(theme.cardClass, "border-dashed")}>
        <CardContent className="py-4 text-center">
          <p className={cn("text-xs", theme.textMuted)}>{t.reportDisclaimer}</p>
          <p className={cn("text-xs mt-1", theme.textMuted)}>Gestor Routiner • {currentDate}</p>
        </CardContent>
      </Card>
    </div>
  );
}
