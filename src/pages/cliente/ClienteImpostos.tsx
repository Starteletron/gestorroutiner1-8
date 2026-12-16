import { useEffect, useState, useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { ClientTaxesView } from "@/components/cliente/ClientTaxesView";
import { ClientInstallmentsView } from "@/components/cliente/ClientInstallmentsView";
import { ClientTaxPendenciesTab } from "@/components/cliente/ClientTaxPendenciesTab";
import { useLanguage } from "@/contexts/LanguageContext";
import { 
  Receipt, 
  FileText, 
  CreditCard, 
  Shield,
  ArrowLeft,
  AlertTriangle,
  Clock,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Filter,
  Landmark,
  Search,
} from "lucide-react";
import { ClientNotifications } from "@/components/cliente/ClientNotifications";
import { ClientMobileHeader, ClientMobileStat, clientMobileTone, type ClientMobileTone } from "@/components/cliente/ClientMobileOverview";
import { taxRowSummary, type TaxRowStatus } from "@/lib/client-mobile-rules";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { format, subMonths } from "date-fns";
import { cn } from "@/lib/utils";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { useClientTaxPendencies } from "@/hooks/useClientTaxPendencies";

const ClienteImpostos = () => {
  const { selectedCompany } = useClient();
  const { isDark, theme } = useClientThemeClasses();
  const { t } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const [showFilters, setShowFilters] = useState(false);
  const [activeTab, setActiveTab] = useState<string | null>(null);
  const thisYear = new Date().getFullYear();
  const currentYear = /^\d{4}$/.test(searchParams.get("ano") || "") ? searchParams.get("ano")! : thisYear.toString();
  const { stats, pendencies, paidCount } = useClientTaxPendencies(selectedCompany?.id, currentYear);
  const mobileDetail = searchParams.get("tab");
  const mobileSearch = searchParams.get("q") || "";
  const mobileStatus = searchParams.get("sit") || "all";
  const setParam = (key: string, value: string | null) => setSearchParams(prev => {
    const next = new URLSearchParams(prev);
    if (value) next.set(key, value); else next.delete(key);
    return next;
  }, { replace: key !== "tab" });

  // Fetch company taxes to determine which tabs to show
  const { data: companyTaxes, isLoading: loadingTaxes } = useQuery({
    queryKey: ["client-taxes-tabs", selectedCompany?.id],
    queryFn: async () => {
      if (!selectedCompany?.id) return [];
      
      // First get company_taxes
      const { data: companyTaxData, error: ctError } = await supabase
        .from("company_taxes")
        .select("*")
        .eq("company_id", selectedCompany.id)
        .eq("habilitado", true);
      
      if (ctError) throw ctError;
      if (!companyTaxData || companyTaxData.length === 0) return [];
      
      // Then get the tax catalog info for each tax
      const taxIds = companyTaxData.map(ct => ct.tax_id);
      const { data: catalogData, error: catalogError } = await supabase
        .from("tax_catalog")
        .select("id, nome, codigo, tipo")
        .in("id", taxIds)
        .eq("ativo", true);
      
      if (catalogError) throw catalogError;
      
      // Merge the data
      return companyTaxData.map(ct => ({
        ...ct,
        tax_catalog: catalogData?.find(tc => tc.id === ct.tax_id) || null
      })).filter(t => t.tax_catalog);
    },
    enabled: !!selectedCompany?.id,
  });

  // Fetch installments to check if tab should be shown and if there are pending guides
  const { data: installmentData } = useQuery({
    queryKey: ["client-installments-check", selectedCompany?.id],
    queryFn: async () => {
      if (!selectedCompany?.id) return { hasInstallments: false, hasPendingGuides: false };
      
      const { data: installments, error } = await supabase
        .from("company_installments")
        .select("id")
        .eq("company_id", selectedCompany.id)
        .in("status", ["ativo", "em_atraso"]);
      
      if (error) throw error;
      
      const hasInstallments = (installments || []).length > 0;
      let hasPendingGuides = false;

      if (hasInstallments) {
        const installmentIds = installments.map(i => i.id);
        const { data: docs } = await supabase
          .from("installment_documents")
          .select("id")
          .in("installment_id", installmentIds)
          .in("visibilidade", ["ambos", "cliente"])
          .is("pago", null)
          .is("client_informed_payment", null);
        
        hasPendingGuides = (docs || []).length > 0;
      }

      return { hasInstallments, hasPendingGuides };
    },
    enabled: !!selectedCompany?.id,
  });

  // Fetch fiscal_pendencies tributos (like TVI) not covered by company_taxes
  const { data: pendencyTributos } = useQuery({
    queryKey: ["client-pendency-tributos", selectedCompany?.id],
    queryFn: async () => {
      if (!selectedCompany?.id) return [] as string[];
      const { data, error } = await supabase
        .from("fiscal_pendencies")
        .select("tributo, situacao, tipo_pendencia")
        .eq("company_id", selectedCompany.id);
      if (error) throw error;
      const unique = new Set<string>();
      (data || []).forEach((p: any) => {
        if (!p?.tributo) return;
        if (p.tipo_pendencia && p.tipo_pendencia !== "fiscal") return;
        // Parcelamentos already have their own tab
        if (String(p.tributo).toLowerCase().startsWith("parcelamento")) return;
        unique.add(p.tributo);
      });
      return Array.from(unique);
    },
    enabled: !!selectedCompany?.id,
  });

  const hasInstallments = installmentData?.hasInstallments || false;
  const hasPendingGuides = installmentData?.hasPendingGuides || false;

  // Build dynamic tabs based on actual company taxes - memoized for stability
  const taxTabs = useMemo(() => {
    return (companyTaxes || []).map(tax => {
      const catalog = tax.tax_catalog as { id: string; nome: string; codigo: string; tipo: string } | null;
      if (!catalog) return null;
      
      // Determine icon based on tax type
      let icon = Receipt;
      const tipo = catalog.tipo?.toLowerCase() || '';
      if (tipo === 'folha' || catalog.codigo?.toLowerCase().includes('inss') || catalog.nome?.toLowerCase().includes('inss')) {
        icon = Shield;
      } else if (catalog.codigo?.toLowerCase().includes('fgts') || catalog.nome?.toLowerCase().includes('fgts')) {
        icon = FileText;
      } else if (catalog.codigo?.toLowerCase().includes('das') || catalog.nome?.toLowerCase().includes('simples') || catalog.nome?.toLowerCase().includes('nacional') || catalog.nome?.toLowerCase().includes('das') || catalog.nome?.toLowerCase().includes('mei') || catalog.nome?.toLowerCase().includes('pgdas') || catalog.tipo?.toLowerCase().includes('mei') || catalog.tipo?.toLowerCase().includes('simples')) {
        icon = Receipt;
      }
      
      return {
        id: catalog.id,
        label: catalog.nome,
        code: catalog.codigo,
        icon,
        taxId: catalog.id,
      };
    }).filter(Boolean) as Array<{ id: string; label: string; code?: string; icon: any; taxId?: string }>;
  }, [companyTaxes]);

  // Extra tabs from manual fiscal_pendencies (e.g. TVI) that aren't in company_taxes
  const pendencyTabs = useMemo(() => {
    const existingLabels = new Set(taxTabs.map(tt => tt.label.toLowerCase()));
    return (pendencyTributos || [])
      .filter(trib => !existingLabels.has(trib.toLowerCase()))
      .map(trib => ({
        id: `pendency:${trib}`,
        label: trib,
        icon: AlertTriangle,
        hasBadge: true,
        pendencyTributo: trib,
      }));
  }, [pendencyTributos, taxTabs]);

  const allTabs = useMemo(() => {
    return [
      ...taxTabs,
      ...pendencyTabs,
      ...(hasInstallments ? [{ id: 'parcelamentos', label: t.installmentsTab, icon: CreditCard, hasBadge: hasPendingGuides }] : []),
    ];
  }, [taxTabs, pendencyTabs, hasInstallments, hasPendingGuides, t]);

  // Set initial active tab when data loads
  useEffect(() => {
    if (allTabs.length > 0 && activeTab === null) {
      setActiveTab(allTabs[0].id);
    }
  }, [allTabs.length, activeTab]);

  // Check URL for tab parameter
  useEffect(() => {
    const tabParam = searchParams.get("tab");
    if (tabParam && allTabs.length > 0) {
      const tabExists = allTabs.some(t => t.id === tabParam);
      if (tabExists) {
        setActiveTab(tabParam);
      }
    }
  }, [searchParams, allTabs]);

  if (!selectedCompany) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-muted-foreground">{t.selectCompanyTaxes}</p>
      </div>
    );
  }

  const currentTabIndex = allTabs.findIndex(t => t.id === activeTab);

  const statusMeta: Record<TaxRowStatus | "alert", { label: string; tone: ClientMobileTone }> = {
    overdue: { label: "Pendente", tone: "danger" },
    upcoming: { label: "A vencer", tone: "neutral" },
    ok: { label: "Em dia", tone: "success" },
    alert: { label: "Pendência", tone: "danger" },
  };
  const tileTones: ClientMobileTone[] = ["info", "violet", "success", "warning"];
  const mobileRows = allTabs.map((tab, index) => {
    const isTax = taxTabs.some(tt => tt.id === tab.id);
    const summary = isTax ? taxRowSummary(tab.id, pendencies) : null;
    const status: TaxRowStatus | "alert" = summary ? summary.status : ("hasBadge" in tab && tab.hasBadge ? "alert" : "ok");
    const code = String(("code" in tab && tab.code) || "").trim().toUpperCase();
    return { tab, summary, status, code: code.length > 0 && code.length <= 4 ? code : "", tone: tileTones[index % tileTones.length] };
  });
  const visibleRows = mobileRows.filter(row =>
    (mobileStatus === "all" || row.status === mobileStatus || (mobileStatus === "overdue" && row.status === "alert")) &&
    row.tab.label.toLowerCase().includes(mobileSearch.trim().toLowerCase()));
  const okCount = mobileRows.filter(row => row.status === "ok").length;
  const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const detailTitle = mobileDetail ? allTabs.find(tab => tab.id === mobileDetail)?.label : undefined;

  return (
    <div className="space-y-4">
      <div className="space-y-4 lg:hidden">
        <ClientMobileHeader
          title={detailTitle || "Impostos"}
          subtitle={detailTitle ? "Guias e pagamentos" : "Gestão e acompanhamento fiscal"}
          icon={Landmark}
          onBack={() => (mobileDetail ? setParam("tab", null) : navigate("/cliente"))}
          actions={<ClientNotifications />}
        />
        {!mobileDetail && (
          <>
            <div className="grid grid-cols-3 gap-2">
              <ClientMobileStat label="Pendentes" value={stats.totalPending} icon={AlertTriangle} tone="danger" />
              <ClientMobileStat label="Em dia" value={okCount} icon={CalendarDays} tone="info" />
              <ClientMobileStat label="Pagos no ano" value={paidCount} icon={CheckCircle2} tone="success" />
            </div>
            <div className="flex gap-2">
              <label className="flex h-12 flex-1 items-center gap-3 rounded-2xl border border-border bg-card px-4 shadow-sm">
                <Search className="h-5 w-5 shrink-0 text-muted-foreground" />
                <input aria-label="Buscar imposto" value={mobileSearch} onChange={e => setParam("q", e.target.value)} placeholder="Buscar imposto..." className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
              </label>
              <button type="button" aria-label="Filtrar impostos" aria-pressed={showFilters} onClick={() => setShowFilters(v => !v)} className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-border bg-card shadow-sm", (showFilters || mobileStatus !== "all") && "border-primary text-primary")}><Filter className="h-5 w-5" /></button>
            </div>
            {showFilters && (
              <div className="client-mobile-segment">
                {[["all", "Todos"], ["overdue", "Pendentes"], ["upcoming", "A vencer"], ["ok", "Em dia"]].map(([value, label]) => (
                  <button key={value} type="button" data-active={mobileStatus === value} onClick={() => setParam("sit", value === "all" ? null : value)}>{label}</button>
                ))}
              </div>
            )}
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-semibold">Impostos da Empresa</h2>
              <Select value={currentYear} onValueChange={value => setParam("ano", value === thisYear.toString() ? null : value)}>
                <SelectTrigger aria-label="Ano" className="h-10 w-28 gap-2 rounded-xl bg-card"><CalendarDays className="h-4 w-4 shrink-0" /><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Array.from({ length: 5 }, (_, i) => (thisYear + 1 - i).toString()).map(year => <SelectItem key={year} value={year}>{year}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            {loadingTaxes ? (
              <p className="py-8 text-center text-sm text-muted-foreground">Carregando impostos...</p>
            ) : visibleRows.length === 0 ? (
              <div className="client-mobile-panel py-8 text-center text-sm text-muted-foreground">{mobileRows.length === 0 ? "Nenhum imposto cadastrado para esta empresa." : "Nenhum imposto encontrado com esse filtro."}</div>
            ) : (
              <ul className="space-y-2">
                {visibleRows.map(({ tab, summary, status, code, tone }) => {
                  const TabIcon = tab.icon;
                  const meta = statusMeta[status];
                  return (
                    <li key={tab.id}>
                      <button type="button" className="client-mobile-row" onClick={() => setParam("tab", tab.id)}>
                        <span className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-sm font-bold", clientMobileTone(tone))}>{code || <TabIcon className="h-5 w-5" />}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold">{tab.label}</span>
                          <span className="block truncate text-xs text-muted-foreground">{summary?.nextDue ? `Vencimento: ${format(summary.nextDue, "dd/MM/yyyy")}` : summary ? "Sem guia em aberto" : "Toque para ver os detalhes"}</span>
                          <span className={cn("client-mobile-chip mt-1", clientMobileTone(meta.tone))}>{meta.label}</span>
                        </span>
                        {summary && summary.openValue > 0 && <strong className={cn("shrink-0 text-sm tabular-nums", status === "overdue" && "text-destructive")}>{money(summary.openValue)}</strong>}
                        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </div>
      <div className={cn("space-y-4", !mobileDetail && "hidden lg:block")}>
      {stats.totalPending > 0 && (
        <div 
          onClick={() => {
            if (pendencies.length > 0) {
              const oldest = pendencies.sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime())[0];
              setActiveTab(oldest.taxId);
            }
          }}
          className={cn(
            "p-3 rounded-lg border flex items-center gap-3 cursor-pointer transition-all hover:opacity-90",
            stats.hasOverdue 
              ? isDark ? "bg-red-500/10 border-red-500/20 text-red-400" : "bg-red-50 border-red-200 text-red-700"
              : isDark ? "bg-amber-500/10 border-amber-500/20 text-amber-400" : "bg-amber-50 border-amber-200 text-amber-700"
          )}
        >
          {stats.hasOverdue ? <AlertTriangle className="h-5 w-5 shrink-0 animate-pulse" /> : <Clock className="h-5 w-5 shrink-0" />}
          <p className="text-sm font-medium">
            {(t as any).taxSummaryAlert
              .replace("{pending}", stats.totalPending.toString())
              .replace("{overdue}", stats.overdueCount.toString())}
          </p>
        </div>
      )}

      {/* Header removed per user request */}

      {/* Horizontal Scroll Tab Selector */}
      <div className="-mx-4 px-4">
        <ScrollArea className="w-full whitespace-nowrap">
          <div className="flex gap-1 pb-2">
            {allTabs.map((tab) => {
              const isActive = activeTab === tab.id;
              const TabIcon = tab.icon;
              const hasOverdue = pendencies.some(p => p.taxId === tab.id && p.isOverdue);
              const hasPending = pendencies.some(p => p.taxId === tab.id);
              
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    "flex items-center gap-1.5 px-3 py-2 transition-all whitespace-nowrap shrink-0 text-sm relative",
                    isActive
                      ? isDark
                        ? "text-[#d4c87a] border-b-2 border-[#9b8a54] font-semibold"
                        : "text-accent-foreground border-b-2 border-accent font-semibold"
                      : isDark
                        ? "text-gray-400 hover:text-gray-200"
                        : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <TabIcon className="h-4 w-4" />
                  <span>{tab.label}</span>
                  {hasPending && (
                    <span className={cn(
                      "absolute top-1 right-0 w-2 h-2 rounded-full",
                      hasOverdue ? "bg-red-500 animate-pulse" : "bg-amber-500"
                    )} />
                  )}
                  {'hasBadge' in tab && tab.hasBadge && (
                    <Badge className="h-5 px-1.5 text-[10px] bg-destructive text-destructive-foreground">!</Badge>
                  )}
                </button>
              );
            })}
          </div>
          <ScrollBar orientation="horizontal" className="invisible" />
        </ScrollArea>
      </div>

      {/* Tab Content */}
      <div className="mt-2">
        {/* Dynamic tax tabs - show ClientTaxesView with the specific tax ID */}
        {taxTabs.some(t => t.id === activeTab) && (
          <ClientTaxesView 
            companyId={selectedCompany.id} 
            filterTaxId={activeTab || undefined}
          />
        )}

        {activeTab === 'parcelamentos' && hasInstallments && (
          <ClientInstallmentsView companyId={selectedCompany.id} />
        )}

        {activeTab?.startsWith('pendency:') && (
          <ClientTaxPendenciesTab
            companyId={selectedCompany.id}
            tributo={activeTab.slice('pendency:'.length)}
          />
        )}
      </div>
      </div>
    </div>
  );
};

export default ClienteImpostos;
