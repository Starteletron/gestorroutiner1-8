import { useState, useEffect, useRef, useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ShoppingCart, History, UserCheck, Building2, Truck, BarChart3, ScanLine, GitBranch, FileText } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import PDVVendas from "./PDVVendas";
import PDVHistorico from "./PDVHistorico";
import PDVVendedores from "./PDVVendedores";
import PDVFiliais from "./PDVFiliais";
import PDVEntregas from "./PDVEntregas";
import PDVAnalytics from "./PDVAnalytics";
import QuotesTab from "@/components/cliente/pdv/QuotesTab";
import { OfflineStatusBadge } from "@/components/pdv/OfflineStatusBadge";


import { useClient } from "@/contexts/ClientContext";
import { useAuth } from "@/contexts/AuthContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useLanguage } from "@/contexts/LanguageContext";
import { useBranchModules } from "@/hooks/useBranchModules";
import { BranchCompanyProvider } from "@/components/cliente/BranchCompanyProvider";
import { ClientThemeOverride } from "@/contexts/ClientThemeContext";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { ReorderableTabsList } from "@/components/ui/reorderable-tabs-list";

const PDVLayout = () => {
  const { isPdvOnly, selectedCompany, memberModules } = useClient();
  const { roles, profile } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const { isDark, theme } = useClientThemeClasses();
  const { t } = useLanguage();

  // Branch modules for vendas/entregas
  const { branches: vendasBranches } = useBranchModules(["vendas"]);
  const { branches: entregasBranches } = useBranchModules(["entregas"]);

  const isAdmin = roles.includes("cliente_admin");
  const hasPdvAccess = isAdmin || roles.includes("cliente_pdv");

  // --- Global USB scanner detection (always mounted) ---
  const [scannerDetected, setScannerDetected] = useState(false);
  const [pendingScanCode, setPendingScanCode] = useState<string | null>(null);
  const scannerTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingScanCodeRef = useRef(pendingScanCode);
  pendingScanCodeRef.current = pendingScanCode;

  const consumePendingScan = useCallback(() => {
    const code = pendingScanCodeRef.current;
    setPendingScanCode(null);
    return code;
  }, []);

  useEffect(() => {
    let scanBuffer = "";
    let scanTimeout: ReturnType<typeof setTimeout> | null = null;
    let lastKeyAt = 0;
    let rapidCount = 0;

    const handleKeyDown = (e: KeyboardEvent) => {
      const active = document.activeElement;
      const isInputFocused =
        active instanceof HTMLInputElement ||
        active instanceof HTMLTextAreaElement ||
        active instanceof HTMLSelectElement;

      if (isInputFocused && (active as HTMLElement).dataset?.barcodeInput === "true") return;
      if (isInputFocused) return;

      const now = Date.now();
      const isPrintable = e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey;
      const isScanTerminator = e.key === "Enter" || e.key === "NumpadEnter" || e.key === "Tab";

      if (isScanTerminator && scanBuffer.length >= 4) {
        e.preventDefault();
        const code = scanBuffer.trim();
        scanBuffer = "";
        setScannerDetected(true);
        if (scannerTimeoutRef.current) clearTimeout(scannerTimeoutRef.current);
        scannerTimeoutRef.current = setTimeout(() => setScannerDetected(false), 30000);
        setPendingScanCode(code);
        setActiveTab("vendas");
        setSearchParams({}, { replace: true });
        return;
      }

      if (isPrintable) {
        e.preventDefault();
        scanBuffer += e.key;
        rapidCount = now - lastKeyAt < 60 ? rapidCount + 1 : 1;
        lastKeyAt = now;
        if (rapidCount >= 4) {
          setScannerDetected(true);
          if (scannerTimeoutRef.current) clearTimeout(scannerTimeoutRef.current);
          scannerTimeoutRef.current = setTimeout(() => setScannerDetected(false), 30000);
        }
        if (scanTimeout) clearTimeout(scanTimeout);
        scanTimeout = setTimeout(() => { scanBuffer = ""; }, 200);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      if (scanTimeout) clearTimeout(scanTimeout);
    };
  }, []);

  const pdvConfigMap: Record<string, string> = {
    pdv_vendas: "pdv_habilitado_vendas",
    pdv_clientes: "pdv_habilitado_clientes",
    pdv_entregas: "pdv_habilitado_entregas",
    pdv_vendedores: "pdv_habilitado_vendedores",
    pdv_analytics: "pdv_habilitado_analytics",
    pdv_historico: "pdv_habilitado_historico",
    pdv_pedidos_site: "pdv_habilitado_pedidos_site",
    pdv_filiais: "pdv_habilitado_filiais",
  };

  const hasPdvSubmodule = (subKey: string): boolean => {
    // 1. Check company configuration
    const configKey = pdvConfigMap[subKey];
    if (configKey) {
      const config = selectedCompany?.configuracoes as Record<string, boolean> | null;
      // Default to true if not explicitly disabled
      if (config && config[configKey] === false) return false;
    }

    // 2. Check user permissions
    if (memberModules === null) return true;
    const hasPdvSubKeys = memberModules.some((m) => m.startsWith("pdv_"));
    if (!hasPdvSubKeys) return true;
    if (memberModules.includes(subKey)) return true;
    // Cotações é submódulo novo: quem já pode vender no PDV também acessa cotações
    if (subKey === "pdv_cotacoes") return isAdmin || memberModules.includes("pdv_vendas");
    return false;
  };


  const getFirstAvailableTab = (): string => {
    const tabChecks: [string, boolean][] = [
      ["vendas", hasPdvSubmodule("pdv_vendas")],
      ["entregas", hasPdvAccess && hasPdvSubmodule("pdv_entregas")],
      ["filiais", (isAdmin || hasPdvSubmodule("pdv_filiais"))],
      ["vendedores", isAdmin && hasPdvSubmodule("pdv_vendedores")],
      
      ["historico", hasPdvSubmodule("pdv_historico")],
    ];
    const first = tabChecks.find(([, allowed]) => allowed);
    return first ? first[0] : "vendas";
  };

  const defaultTab = searchParams.get("tab") || getFirstAvailableTab();
  const [activeTab, setActiveTab] = useState(defaultTab);

  const { data: hasFiliais } = useQuery({
    queryKey: ["company-has-filiais", selectedCompany?.id],
    queryFn: async () => {
      const { count, error } = await supabase
        .from("companies")
        .select("id", { count: "exact", head: true })
        .eq("matriz_id", selectedCompany!.id);
      if (error) throw error;
      return (count || 0) > 0;
    },
    enabled: !!selectedCompany?.id,
  });

  useEffect(() => {
    const tab = searchParams.get("tab");
    if (tab && tab !== activeTab) {
      setActiveTab(tab);
    }
  }, [searchParams]);

  const handleTabChange = (value: string) => {
    setActiveTab(value);
    setSearchParams(value === "vendas" ? {} : { tab: value }, { replace: true });
  };

  return (
    <ClientThemeOverride theme="dark">
      <div className="font-pdv-body -m-6 lg:-m-8 min-h-[calc(100vh-0px)] bg-[#050505] text-white">
        <Tabs value={activeTab} onValueChange={handleTabChange}>
          {/* Header — balcão style: compact, tabular, status-driven */}
          <header className="sticky top-0 z-30 border-b border-white/10 bg-[#050505]">
            <div className="flex items-center justify-between gap-4 px-4 sm:px-6 h-14">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[#e85d3a]">
                  <ShoppingCart className="h-4 w-4 text-white" strokeWidth={2.6} />
                </div>
                <div className="leading-tight min-w-0">
                  <h1 className="font-pdv-heading text-sm font-semibold uppercase tracking-wider text-white truncate">
                    PDV · Balcão
                  </h1>
                  <p className="text-[11px] text-white/50 truncate font-mono">
                    {selectedCompany?.nome_fantasia ?? "—"}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <OfflineStatusBadge companyId={selectedCompany?.id} />
                {scannerDetected && (
                  <div className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1">
                    <ScanLine className="h-3 w-3 animate-pulse text-emerald-400" />
                    <span className="text-[11px] font-mono uppercase tracking-wide text-emerald-300">Leitor</span>
                  </div>
                )}
              </div>
            </div>

            {/* Tab bar — supermarket-style flat shortcuts */}
            <div className="border-t border-white/5 px-2 sm:px-4 overflow-x-auto">
              <ReorderableTabsList groupKey="PDVLayout" className="inline-flex h-auto items-stretch gap-0 rounded-none bg-transparent p-0">
                {hasPdvSubmodule("pdv_vendas") && (
                  <CounterTab value="vendas" icon={ShoppingCart} label={t.sales} activeTab={activeTab} />
                )}
                {hasPdvSubmodule("pdv_cotacoes") && (
                  <CounterTab value="cotacoes" icon={FileText} label="Cotações" activeTab={activeTab} />
                )}

                {(isAdmin || hasPdvSubmodule("pdv_filiais")) && hasFiliais && (
                  <CounterTab value="filiais" icon={Building2} label={t.branches} activeTab={activeTab} />
                )}
                {hasPdvSubmodule("pdv_historico") && (
                  <CounterTab value="historico" icon={History} label={t.history} activeTab={activeTab} />
                )}
                {vendasBranches.map((branch) => (
                  <CounterTab
                    key={`vendas-${branch.branchId}`}
                    value={`vendas-${branch.branchId}`}
                    icon={GitBranch}
                    label={`${t.sales} · ${branch.branchName}`}
                    activeTab={activeTab}
                  />
                ))}
              </ReorderableTabsList>
            </div>
          </header>

          {/* Content area */}
          <div className="px-3 sm:px-5 py-4">
            {hasPdvSubmodule("pdv_vendas") && (
              <TabsContent value="vendas" className="mt-0 focus-visible:outline-none">
                <PDVVendas
                  scannerDetected={scannerDetected}
                  pendingScanCode={pendingScanCode}
                  consumePendingScan={consumePendingScan}
                />
              </TabsContent>
            )}

            {hasPdvSubmodule("pdv_cotacoes") && (
              <TabsContent value="cotacoes" className="mt-0 focus-visible:outline-none">
                <QuotesTab />
              </TabsContent>
            )}



            {(isAdmin || hasPdvSubmodule("pdv_filiais")) && hasFiliais && (
              <TabsContent value="filiais" className="mt-0 focus-visible:outline-none">
                <PDVFiliais />
              </TabsContent>
            )}


            {hasPdvSubmodule("pdv_historico") && (
              <TabsContent value="historico" className="mt-0 focus-visible:outline-none">
                <PDVHistorico />
              </TabsContent>
            )}

            {vendasBranches.map((branch) => (
              <TabsContent
                key={`vendas-${branch.branchId}`}
                value={`vendas-${branch.branchId}`}
                className="mt-0 focus-visible:outline-none"
              >
                <BranchCompanyProvider branchId={branch.branchId} branchName={branch.branchName}>
                  <PDVVendas scannerDetected={false} pendingScanCode={null} consumePendingScan={() => null} />
                </BranchCompanyProvider>
              </TabsContent>
            ))}
          </div>
        </Tabs>
      </div>
    </ClientThemeOverride>
  );
};

/* ---- Reusable counter-style tab trigger (supermarket POS) ---- */
interface CounterTabProps {
  value: string;
  icon: React.ElementType;
  label: string;
  activeTab: string;
}

const CounterTab = ({ value, icon: Icon, label, activeTab }: CounterTabProps) => {
  const isActive = activeTab === value;
  return (
    <TabsTrigger
      value={value}
      title={label}
      className={cn(
        "group relative flex items-center gap-2 rounded-none border-b-2 px-4 py-2.5 text-[12px] font-semibold uppercase tracking-wide transition-colors",
        isActive
          ? "border-[#e85d3a] text-white bg-white/[0.03]"
          : "border-transparent text-white/50 hover:text-white hover:bg-white/[0.03]"
      )}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={2.4} />
      <span className="hidden sm:inline whitespace-nowrap">{label}</span>
    </TabsTrigger>
  );
};


export default PDVLayout;
