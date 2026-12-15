import { useNavigate } from "react-router-dom";
import { useClient } from "@/contexts/ClientContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/contexts/LanguageContext";
import {
  Building2,
  Users,
  Briefcase,
  Layers,
  MapPin,
  Mail,
  Phone,
  Calendar,
  ShieldCheck,
  FileText,
  DollarSign,
  CheckCircle2,
  XCircle,
  Edit,
  AlertTriangle,
  Loader2,
  Building,
  Hash,
} from "lucide-react";

const ClienteMeuCadastro = () => {
  const navigate = useNavigate();
  const { selectedCompany, loading: clientLoading } = useClient();
  const { isDark, theme } = useClientThemeClasses();
  const { t } = useLanguage();

  const { data: modules, isLoading: loadingModules } = useQuery({
    queryKey: ["company-modules", selectedCompany?.id],
    queryFn: async () => {
      if (!selectedCompany?.id) return [];
      const { data, error } = await supabase
        .from("company_modules")
        .select("*")
        .eq("company_id", selectedCompany.id);
      if (error) throw error;
      return data;
    },
    enabled: !!selectedCompany?.id,
  });

  const { data: socios, isLoading: loadingSocios } = useQuery({
    queryKey: ["company-socios", selectedCompany?.id],
    queryFn: async () => {
      if (!selectedCompany?.id) return [];
      const { data, error } = await supabase
        .from("company_members")
        .select("*")
        .eq("company_id", selectedCompany.id)
        .eq("funcao", "socio");
      if (error) throw error;
      return data;
    },
    enabled: !!selectedCompany?.id,
  });

  const formatCNPJ = (cnpj: string) =>
    cnpj?.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5") || "-";

  const formatCPF = (cpf: string) =>
    cpf?.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4") || cpf || "-";

  const DEPARTMENT_LABELS: Record<string, string> = {
    processual: t.deptProcessual,
    fiscal: t.deptFiscal,
    contabil: t.deptContabil,
    dp: t.deptDP,
    financeiro: t.deptFinanceiro,
  };
  const REGIME_LABELS: Record<string, string> = {
    lucro_real: t.regimeLucroReal,
    lucro_presumido: t.regimeLucroPresumido,
    simples_nacional: t.regimeSimplesNacional,
    mei: t.regimeMEI,
  };
  const PLAN_LABELS: Record<string, string> = {
    personalizado: t.planCustom,
    essencial: t.planEssential,
    basico: t.planBasic,
    básico: t.planBasic,
    profissional: t.planPro,
    empresarial: t.planEnterprise,
  };

  if (clientLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <span className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  if (!selectedCompany) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-4">
        <AlertTriangle className="h-8 w-8 text-red-500" />
        <p className={cn("font-semibold", isDark ? "text-red-400" : "text-destructive")}>
          {t.userNotLinkedCompany}
        </p>
        <p className={theme.textSecondary}>{t.contactAccounting}</p>
      </div>
    );
  }

  const certVencimento = selectedCompany.certificado_digital_vencimento;
  const certValido = certVencimento ? new Date(certVencimento) > new Date() : false;
  const activeModules = modules?.filter((m) => m.status === "ativo").length || 0;

  const tipoAtividade =
    selectedCompany.tipo_atividade === "comercio"
      ? t.commerce
      : selectedCompany.tipo_atividade === "servico"
      ? t.service
      : selectedCompany.tipo_atividade
      ? t.mixed
      : null;

  const enderecoFormatado = [
    selectedCompany.endereco_rua
      ? `${selectedCompany.endereco_rua}, ${selectedCompany.endereco_numero || "S/N"}${selectedCompany.endereco_complemento ? ` - ${selectedCompany.endereco_complemento}` : ""}`
      : null,
    selectedCompany.endereco_bairro,
    [selectedCompany.endereco_cidade, selectedCompany.endereco_uf].filter(Boolean).join(" - "),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-12">
      {/* Hero Header */}
      <div
        className={cn(
          "relative overflow-hidden rounded-2xl border p-6 sm:p-8 backdrop-blur transition-all shadow-sm",
          isDark
            ? "bg-gradient-to-br from-slate-900/90 via-slate-900/70 to-slate-950 border-white/10"
            : "bg-gradient-to-br from-white via-sky-50/40 to-slate-50 border-slate-200/80"
        )}
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5 relative z-10">
          <div className="flex items-start gap-4 min-w-0">
            <div
              className={cn(
                "h-14 w-14 shrink-0 rounded-2xl flex items-center justify-center font-bold text-xl shadow-sm border",
                isDark
                  ? "bg-sky-500/10 text-sky-300 border-sky-500/20"
                  : "bg-sky-500 text-white border-sky-400 shadow-sky-500/20"
              )}
            >
              <Building2 className="h-7 w-7" />
            </div>
            <div className="min-w-0 space-y-1.5">
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className={cn(
                    "text-[11px] uppercase tracking-wider font-semibold px-2 py-0.5 rounded-full",
                    isDark ? "bg-white/10 text-slate-300" : "bg-slate-100 text-slate-600"
                  )}
                >
                  {t.myRegistration}
                </span>
                <Badge
                  variant="outline"
                  className={cn(
                    "text-xs font-medium",
                    selectedCompany.status === "ativo"
                      ? "border-emerald-500/30 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10"
                      : "border-amber-500/30 text-amber-600 dark:text-amber-400 bg-amber-500/10"
                  )}
                >
                  <span
                    className={cn(
                      "w-1.5 h-1.5 rounded-full mr-1.5 inline-block",
                      selectedCompany.status === "ativo" ? "bg-emerald-500" : "bg-amber-500"
                    )}
                  />
                  {selectedCompany.status === "ativo" ? t.activeStatus : selectedCompany.status}
                </Badge>
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground truncate">
                {selectedCompany.razao_social}
              </h1>
              <div className="flex items-center gap-2 text-sm text-muted-foreground flex-wrap font-medium">
                {selectedCompany.nome_fantasia && (
                  <span className="text-foreground font-semibold">{selectedCompany.nome_fantasia}</span>
                )}
                {selectedCompany.nome_fantasia && <span>•</span>}
                <span className="font-mono tracking-wide">{formatCNPJ(selectedCompany.cnpj)}</span>
              </div>
            </div>
          </div>

          <Button
            onClick={() => navigate("/cliente/solicitacoes")}
            className="gap-2 self-start md:self-center shadow-sm shrink-0"
          >
            <Edit className="h-4 w-4" />
            {t.requestChange}
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          icon={Users}
          value={socios?.length || 0}
          label={t.partners}
          helper="Quadro de sócios registrados"
          accent="sky"
          isDark={isDark}
        />
        <StatCard
          icon={Briefcase}
          value={selectedCompany.funcionarios_contratados || 0}
          label={t.employees}
          helper="Colaboradores contratados"
          accent="indigo"
          isDark={isDark}
        />
        <StatCard
          icon={Layers}
          value={activeModules}
          label={t.contractedServices}
          helper="Módulos integrados ao seu plano"
          accent="emerald"
          isDark={isDark}
        />
      </div>

      {/* Grid Principal */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Coluna 1 & 2: Dados cadastrais + Atividades */}
        <div className="lg:col-span-2 space-y-6">
          {/* Dados Gerais & Fiscais */}
          <Card className={cn("shadow-sm transition-all", isDark ? "bg-slate-900/60 border-white/10" : "bg-card border-slate-200/80")}>
            <CardHeader className="pb-4 border-b border-border/50">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Building className="h-4 w-4 text-sky-500" />
                {t.companyDataSection}
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-4 gap-x-6">
                <InfoField
                  label={t.taxRegime}
                  value={
                    selectedCompany.regime_tributario ? (
                      <Badge variant="secondary" className="font-medium capitalize">
                        {REGIME_LABELS[selectedCompany.regime_tributario] || selectedCompany.regime_tributario}
                      </Badge>
                    ) : null
                  }
                />
                <InfoField
                  label={t.activityType}
                  value={
                    tipoAtividade ? (
                      <Badge variant="outline" className="font-medium capitalize">
                        {tipoAtividade}
                      </Badge>
                    ) : null
                  }
                />
                <InfoField
                  label={t.stateRegistration}
                  value={selectedCompany.inscricao_estadual}
                  mono
                />
                <InfoField
                  label={t.municipalRegistration}
                  value={selectedCompany.inscricao_municipal}
                  mono
                />
                <InfoField
                  label={t.initialCapital}
                  value={
                    selectedCompany.capital_inicial
                      ? `R$ ${Number(selectedCompany.capital_inicial).toLocaleString("pt-BR", {
                          minimumFractionDigits: 2,
                        })}`
                      : null
                  }
                />
                <InfoField
                  label="CNPJ"
                  value={formatCNPJ(selectedCompany.cnpj)}
                  mono
                />
              </div>
            </CardContent>
          </Card>

          {/* Atividades Econômicas (CNAE) */}
          {(selectedCompany.cnae_principal || (selectedCompany.cnaes_secundarios && selectedCompany.cnaes_secundarios.length > 0)) && (
            <Card className={cn("shadow-sm transition-all", isDark ? "bg-slate-900/60 border-white/10" : "bg-card border-slate-200/80")}>
              <CardHeader className="pb-4 border-b border-border/50">
                <CardTitle className="text-base font-semibold flex items-center gap-2">
                  <FileText className="h-4 w-4 text-indigo-500" />
                  {t.economicActivitiesSection}
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-5 space-y-4">
                {selectedCompany.cnae_principal && (
                  <div>
                    <p className="text-xs uppercase tracking-wider font-semibold text-muted-foreground mb-1.5">
                      {t.mainActivityLabel}
                    </p>
                    <div className="p-3.5 rounded-xl border bg-muted/30 flex items-start gap-3">
                      <Hash className="h-4 w-4 text-indigo-500 shrink-0 mt-0.5" />
                      <span className="font-mono text-sm font-medium leading-relaxed text-foreground">
                        {selectedCompany.cnae_principal}
                      </span>
                    </div>
                  </div>
                )}

                {selectedCompany.cnaes_secundarios && selectedCompany.cnaes_secundarios.length > 0 && (
                  <div className="pt-2">
                    <p className="text-xs uppercase tracking-wider font-semibold text-muted-foreground mb-2">
                      {t.secondaryActivitiesLabel} ({selectedCompany.cnaes_secundarios.length})
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {selectedCompany.cnaes_secundarios.map((c, i) => (
                        <div
                          key={i}
                          className="p-2.5 rounded-lg border bg-muted/20 text-xs font-mono text-foreground flex items-center gap-2"
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 shrink-0" />
                          <span className="truncate">{c}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Endereço e Contato */}
          <Card className={cn("shadow-sm transition-all", isDark ? "bg-slate-900/60 border-white/10" : "bg-card border-slate-200/80")}>
            <CardHeader className="pb-4 border-b border-border/50">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <MapPin className="h-4 w-4 text-emerald-500" />
                {t.addressContactSection}
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-5 space-y-4">
              <div className="flex items-start gap-3 p-3.5 rounded-xl border bg-muted/30">
                <MapPin className="h-5 w-5 text-emerald-500 shrink-0 mt-0.5" />
                <div className="min-w-0 space-y-0.5">
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    Localização / Endereço
                  </p>
                  <p className="text-sm font-medium text-foreground leading-snug">
                    {enderecoFormatado || "—"}
                  </p>
                  {selectedCompany.endereco_cep && (
                    <p className="text-xs font-mono text-muted-foreground pt-0.5">
                      CEP: {selectedCompany.endereco_cep}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="flex items-center gap-3 p-3 rounded-xl border bg-muted/20">
                  <div className="p-2 rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400 shrink-0">
                    <Mail className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] uppercase tracking-wider font-semibold text-muted-foreground">
                      {t.email}
                    </p>
                    <p className="text-sm font-medium text-foreground truncate">
                      {selectedCompany.email || "—"}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 p-3 rounded-xl border bg-muted/20">
                  <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 shrink-0">
                    <Phone className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] uppercase tracking-wider font-semibold text-muted-foreground">
                      {t.phone}
                    </p>
                    <p className="text-sm font-medium font-mono text-foreground truncate">
                      {selectedCompany.telefone || "—"}
                    </p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Coluna 3: Quadro de Sócios + Plano + Certificado */}
        <div className="space-y-6">
          {/* Sócios */}
          <Card className={cn("shadow-sm transition-all", isDark ? "bg-slate-900/60 border-white/10" : "bg-card border-slate-200/80")}>
            <CardHeader className="pb-3 border-b border-border/50 flex flex-row items-center justify-between">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Users className="h-4 w-4 text-sky-500" />
                {t.partnersSection}
              </CardTitle>
              <Badge variant="outline" className="text-xs font-mono">
                {socios?.length || 0}
              </Badge>
            </CardHeader>
            <CardContent className="pt-4">
              {loadingSocios ? (
                <div className="flex items-center justify-center py-6">
                  <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                </div>
              ) : socios && socios.length > 0 ? (
                <div className="divide-y divide-border/60">
                  {socios.map((s) => (
                    <div key={s.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-semibold text-foreground truncate">{s.nome}</p>
                        {s.cpf && (
                          <span className="text-xs font-mono text-muted-foreground shrink-0">
                            {formatCPF(s.cpf)}
                          </span>
                        )}
                      </div>
                      {s.email && (
                        <p className="text-xs text-muted-foreground truncate flex items-center gap-1.5">
                          <Mail className="h-3 w-3 shrink-0" />
                          {s.email}
                        </p>
                      )}
                      {s.telefone && (
                        <p className="text-xs text-muted-foreground truncate flex items-center gap-1.5">
                          <Phone className="h-3 w-3 shrink-0" />
                          {s.telefone}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-6 text-sm text-muted-foreground">
                  {t.noPartnersRegistered}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Plano Contratado */}
          <Card className={cn("shadow-sm transition-all", isDark ? "bg-slate-900/60 border-white/10" : "bg-card border-slate-200/80")}>
            <CardHeader className="pb-3 border-b border-border/50">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <DollarSign className="h-4 w-4 text-emerald-500" />
                {t.contractedPlanSection}
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4 space-y-4">
              <div className="p-3.5 rounded-xl border bg-gradient-to-r from-sky-500/10 via-emerald-500/5 to-transparent flex items-center justify-between">
                <div>
                  <p className="text-[11px] uppercase tracking-wider font-semibold text-muted-foreground">
                    {t.currentPlanLabel}
                  </p>
                  <p className="text-base font-bold text-foreground capitalize mt-0.5">
                    {PLAN_LABELS[(selectedCompany.plano_nome || "essencial").toLowerCase()] ||
                      selectedCompany.plano_nome ||
                      t.planEssential}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] uppercase tracking-wider font-semibold text-muted-foreground">
                    {t.monthlyLabel}
                  </p>
                  <p className="text-base font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                    {selectedCompany.valor_plano
                      ? `R$ ${Number(selectedCompany.valor_plano).toLocaleString("pt-BR", {
                          minimumFractionDigits: 2,
                        })}`
                      : "—"}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-2.5 rounded-lg border bg-muted/20">
                  <span className="text-muted-foreground block">{t.partnersIncludedLabel}</span>
                  <span className="font-bold text-sm text-foreground">
                    {selectedCompany.socios_inclusos || 1}
                  </span>
                </div>
                <div className="p-2.5 rounded-lg border bg-muted/20">
                  <span className="text-muted-foreground block">{t.employeesLabel}</span>
                  <span className="font-bold text-sm text-foreground">
                    {selectedCompany.funcionarios_contratados || 0}
                  </span>
                </div>
              </div>

              <div className="pt-2 border-t border-border/60">
                <p className="text-xs uppercase tracking-wider font-semibold text-muted-foreground mb-3">
                  {t.contractedServicesSection}
                </p>
                {loadingModules ? (
                  <div className="flex items-center justify-center py-4">
                    <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                  </div>
                ) : modules && modules.length > 0 ? (
                  <div className="space-y-2">
                    {modules.map((mod) => (
                      <div
                        key={mod.id}
                        className="flex items-center justify-between text-xs py-1.5 px-2 rounded-md hover:bg-muted/30 transition-colors"
                      >
                        <span className="font-medium text-foreground">
                          {DEPARTMENT_LABELS[mod.departamento] || mod.departamento}
                        </span>
                        {mod.status === "ativo" ? (
                          <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Ativo
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-muted-foreground">
                            <XCircle className="h-3.5 w-3.5" /> Inativo
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">{t.noModulesConfigured}</p>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Certificado Digital */}
          {certVencimento && (
            <Card className={cn("shadow-sm transition-all", isDark ? "bg-slate-900/60 border-white/10" : "bg-card border-slate-200/80")}>
              <CardHeader className="pb-3 border-b border-border/50">
                <CardTitle className="text-base font-semibold flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-sky-500" />
                  {t.certificateDigitalSection}
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-4 space-y-3">
                <div className="flex items-center justify-between text-sm py-1">
                  <span className="text-muted-foreground">{t.typeLabel}</span>
                  <Badge variant="outline" className="font-mono font-medium">
                    {selectedCompany.certificado_digital_tipo || "A1"}
                  </Badge>
                </div>
                <div className="flex items-center justify-between text-sm py-1 border-t border-border/60">
                  <span className="text-muted-foreground">{t.expirationLabel}</span>
                  <Badge
                    variant="outline"
                    className={cn(
                      "font-mono font-medium",
                      certValido
                        ? "border-emerald-500/30 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10"
                        : "border-red-500/30 text-red-600 dark:text-red-400 bg-red-500/10"
                    )}
                  >
                    <Calendar className="h-3 w-3 mr-1 inline" />
                    {new Date(certVencimento).toLocaleDateString("pt-BR")}
                  </Badge>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
};

const StatCard = ({
  icon: Icon,
  value,
  label,
  helper,
  accent,
  isDark,
}: {
  icon: React.ElementType;
  value: number | string;
  label: string;
  helper?: string;
  accent: "sky" | "indigo" | "emerald";
  isDark: boolean;
}) => {
  const colors = {
    sky: {
      bg: isDark ? "bg-sky-500/10 border-sky-500/20" : "bg-sky-50 border-sky-100",
      text: "text-sky-500 dark:text-sky-400",
    },
    indigo: {
      bg: isDark ? "bg-indigo-500/10 border-indigo-500/20" : "bg-indigo-50 border-indigo-100",
      text: "text-indigo-500 dark:text-indigo-400",
    },
    emerald: {
      bg: isDark ? "bg-emerald-500/10 border-emerald-500/20" : "bg-emerald-50 border-emerald-100",
      text: "text-emerald-500 dark:text-emerald-400",
    },
  }[accent];

  return (
    <Card className={cn("border shadow-sm transition-all", isDark ? "bg-slate-900/60 border-white/10" : "bg-card border-slate-200/80")}>
      <CardContent className="p-5 flex items-center gap-4">
        <div className={cn("p-3 rounded-2xl border shrink-0", colors.bg, colors.text)}>
          <Icon className="h-6 w-6" />
        </div>
        <div className="min-w-0">
          <p className="text-2xl font-bold tracking-tight text-foreground tabular-nums">
            {value}
          </p>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mt-0.5 truncate">
            {label}
          </p>
          {helper && (
            <p className="text-[11px] text-muted-foreground/80 truncate hidden sm:block mt-0.5">
              {helper}
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
};

const InfoField = ({
  label,
  value,
  mono,
}: {
  label: string;
  value: React.ReactNode;
  mono?: boolean;
}) => (
  <div className="space-y-1">
    <span className="text-[11px] uppercase tracking-wider font-semibold text-muted-foreground block">
      {label}
    </span>
    {typeof value === "string" || typeof value === "number" ? (
      <p className={cn("text-sm font-medium text-foreground", mono && "font-mono")}>
        {value || "—"}
      </p>
    ) : (
      <div className="text-sm font-medium">{value || "—"}</div>
    )}
  </div>
);

export default ClienteMeuCadastro;
