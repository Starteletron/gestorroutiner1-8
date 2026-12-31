import { useState, useEffect, useMemo } from "react";
import DraggableDeliveryIcon from "@/components/cliente/DraggableDeliveryIcon";
import BranchSelector from "@/components/cliente/BranchSelector";
import { Outlet, useNavigate, useLocation, Link } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useClient } from "@/contexts/ClientContext";
import { useClientTheme } from "@/contexts/ClientThemeContext";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { ChangePasswordModal } from "@/components/ChangePasswordModal";
import { RouteErrorBoundary } from "@/components/RouteErrorBoundary";
import { ContractFormEnhancer } from "@/components/cliente/ContractFormEnhancer";
import { ClientNotifications } from "@/components/cliente/ClientNotifications";
import { QuickRequestDialog } from "@/components/cliente/QuickRequestDialog";
import TransactionCreateDialog from "@/components/cliente/TransactionCreateDialog";
import { FloatingChat } from "@/components/cliente/FloatingChat";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAccessLogger } from "@/hooks/useAccessLogger";
import { useUnreadClientMessages } from "@/hooks/useUnreadClientMessages";
import { useUnreadSolicitacoes } from "@/hooks/useUnreadSolicitacoes";
import { useModulePendingCounts } from "@/hooks/useModulePendingCounts";
import {
  CLIENTE_FINANCEIRO_PATH,
  isClienteFinanceiroPath,
  isClienteFinanceiroSubActive,
  filterClienteFinanceiroSubmenu,
} from "@/components/cliente/financeiro/ClienteFinanceiroSubnav";
import { useLavaJatoSettings } from "@/hooks/useLavaJatoApp";
import {
  RH_PATH,
  isRhPath,
  isRhSubActive,
  filterRhSubmenu,
} from "@/components/cliente/rh/RhSubnav";
import { INTERNAL_HOME_PATH, isMasterAccountingUser } from "@/lib/auth-routing";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Progress } from "@/components/ui/progress";
import { useReceivingTask } from "@/hooks/useReceivingTask";
import { cn } from "@/lib/utils";

import {
  Home,
  ChevronLeft,
  ChevronRight,
  DollarSign,
  FileText,
  ShoppingCart,
  MessageSquare,
  User,
  LogOut,
  Menu,
  Loader2,
  Calculator,
  Briefcase,


  Store,
  Building2,
  ClipboardList,
  Receipt,
  FileCheck,
  Plus,
  Sun,
  Moon,
  Droplets,
  Wallet,
  Truck,
  Warehouse,
  Layers,
  BarChart3,

  Settings,
  Globe,
  PanelLeftClose,
  PanelLeft,
  Users,
  UserCheck,
  GitBranch,
  FileSignature,
  Book,
  ChevronDown,
  Activity,
  MessageSquareText,
  Send,
} from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import startcLogo from "@/assets/startc-logo.png";

type ClientMenuItem = { icon: typeof Home; title: string; path: string };

const CLIENT_MENU_GROUPS: Array<{ label: string; match: (path: string) => boolean }> = [
  {
    label: "Principal",
    match: (p) => p === "/cliente" || p.startsWith("/cliente/perfil") || p.startsWith("/cliente/manual"),
  },
  {
    label: "Fiscal e Contábil",
    match: (p) =>
      p.startsWith("/cliente/meu-cadastro") ||
      p.startsWith("/cliente/financeiro") ||
      p.startsWith("/cliente/impostos") ||
      p.startsWith("/cliente/declaracoes") ||
      p.startsWith("/cliente/documentos") ||
      p.startsWith("/cliente/processos"),
  },
  {
    label: "Operação",
    match: (p) =>
      p.startsWith("/cliente/pdv") ||
      p.startsWith("/cliente/pedidos") ||
      p.startsWith("/cliente/clientes") ||
      p.startsWith("/cliente/logistica") ||
      p.startsWith("/cliente/armazem") ||
      p.startsWith("/cliente/relatorio-gerencial") ||
      p.startsWith("/cliente/servicos") ||
      p.startsWith("/cliente/contratos") ||
      p.startsWith("/cliente/site") ||
      p.startsWith("/cliente/solicitacoes"),
  },
  {
    label: "Pessoas e Gestão",
    match: (p) =>
      p.startsWith("/cliente/funcionarios") ||
      p.startsWith("/cliente/rh") ||
      p.startsWith("/cliente/salarios") ||
      p.startsWith("/cliente/rescisao") ||
      p.startsWith("/cliente/vendedores") ||
      p.startsWith("/cliente/demandas") ||
      p.startsWith("/cliente/filiais"),
  },
  {
    label: "Sistema",
    match: (p) => p.startsWith("/cliente/configuracoes"),
  },
];

const CLIENTES_PATH = "/cliente/clientes";

const isClientesPath = (p: string) =>
  p === CLIENTES_PATH || p.startsWith(`${CLIENTES_PATH}/`) || p.startsWith("/cliente/pdv/clientes");

const CLIENTES_SUBMENU: Array<{ title: string; path: string; icon: typeof Home }> = [
  { title: "Gestão de Clientes", path: "/cliente/clientes", icon: Users },
  { title: "Ciclo de Vida & Retenção", path: "/cliente/clientes/ciclo-de-vida", icon: Activity },
  { title: "Templates WhatsApp", path: "/cliente/clientes/templates-whatsapp", icon: MessageSquareText },
  { title: "Disparo em Massa", path: "/cliente/clientes/disparo-em-massa", icon: Send },
];

const groupClientMenu = (items: ClientMenuItem[]) => {
  const groups: Array<{ label: string; items: ClientMenuItem[] }> = [];
  const used = new Set<string>();
  for (const group of CLIENT_MENU_GROUPS) {
    const matched = items.filter((item) => !used.has(item.path) && group.match(item.path));
    matched.forEach((item) => used.add(item.path));
    if (matched.length > 0) groups.push({ label: group.label, items: matched });
  }
  const rest = items.filter((item) => !used.has(item.path));
  if (rest.length > 0) groups.push({ label: "Outros", items: rest });
  return groups;
};

const ClientLayout = () => {
  const { user, profile, loading, signOut, roles } = useAuth();
  const { selectedCompany, companies, setSelectedCompany, loading: clientLoading, permissionsLoading, isPdvOnly, moduleConfig, memberModules } = useClient();
  const { isProcessing, progress, purchaseName, status } = useReceivingTask();
  const { isDark, toggleTheme } = useClientTheme();

  const { t } = useLanguage();
  const navigate = useNavigate();
  const location = useLocation();
  const isNotasFiscais = location.pathname === "/cliente/financeiro/notas-fiscais";
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [quickRequestOpen, setQuickRequestOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [financeiroDialogOpen, setFinanceiroDialogOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(true);
  const [clientesOpen, setClientesOpen] = useState<boolean>(() => isClientesPath(location.pathname));
  const [financeiroOpen, setFinanceiroOpen] = useState<boolean>(() => isClienteFinanceiroPath(location.pathname));
  const [rhOpen, setRhOpen] = useState<boolean>(() => isRhPath(location.pathname));
  const financeiroSubmenu = useMemo(
    () => filterClienteFinanceiroSubmenu(memberModules, moduleConfig.financeiroEnabled),
    [memberModules, moduleConfig.financeiroEnabled],
  );
  const [appDialOpen, setAppDialOpen] = useState(false);
  useEffect(() => {
    if (isClientesPath(location.pathname)) setClientesOpen(true);
  }, [location.pathname]);
  useEffect(() => {
    if (isClienteFinanceiroPath(location.pathname)) setFinanceiroOpen(true);
  }, [location.pathname]);
  useEffect(() => {
    if (isRhPath(location.pathname)) setRhOpen(true);
  }, [location.pathname]);
  const { data: lavaJatoSettings } = useLavaJatoSettings(selectedCompany?.id);
  const lavaJatoAppUrl = useMemo(() => {
    if (!lavaJatoSettings?.slug || typeof window === "undefined") return "";
    const host = window.location.hostname;
    const isPreview = host.includes("lovable") || host === "localhost";
    const origin = isPreview ? "https://gestorroutiner.com" : window.location.origin;
    return `${origin}/lj/${lavaJatoSettings.slug}`;
  }, [lavaJatoSettings?.slug]);
  useEffect(() => { setAppDialOpen(false); }, [location.pathname]);
  const shouldRedirectToInternalArea = !!user && isMasterAccountingUser({
    email: user.email,
    profile,
    roles,
  });

  // Check for unread messages
  const { data: unreadCount = 0 } = useUnreadClientMessages();
  const { data: unreadSolicitacoes = 0 } = useUnreadSolicitacoes();

  // Pending counts for all modules
  const { data: pendingCounts } = useModulePendingCounts(selectedCompany?.id, user?.id);

  // Map path → pending count for badge display
  const pathPendingMap = useMemo<Record<string, number>>(() => {
    if (!pendingCounts) return {};
    return {
      "/cliente/impostos": pendingCounts.impostos,
      "/cliente/logistica": pendingCounts.logistica,
      "/cliente/pedidos": pendingCounts.gestao_pedidos + pendingCounts.retirada_pendente,
      "/cliente/armazem": pendingCounts.gestao_armazem,
      "/cliente/demandas": pendingCounts.demandas,
      "/cliente/solicitacoes": pendingCounts.solicitacoes,
      "/cliente/financeiro": pendingCounts.financeiro,
    };
  }, [pendingCounts]);

  // Log client access
  useAccessLogger();

  // Verificar se a empresa tem processos vinculados
  const { data: hasProcesses } = useQuery({
    queryKey: ["client-has-processes", selectedCompany?.id],
    queryFn: async () => {
      if (!selectedCompany?.id) return false;
      
      const { count, error } = await supabase
        .from("company_processes")
        .select("*", { count: "exact", head: true })
        .eq("company_id", selectedCompany.id)
        .neq("status", "cancelado");

      if (error) return false;
      return (count || 0) > 0;
    },
    enabled: !!selectedCompany?.id && !isPdvOnly,
  });

  // Check if company has branches (filiais) using RPC to bypass RLS
  const { data: hasFiliais } = useQuery({
    queryKey: ["client-has-filiais", selectedCompany?.id],
    queryFn: async () => {
      if (!selectedCompany?.id) return false;
      const { data, error } = await supabase
        .rpc("get_company_branches", { p_company_id: selectedCompany.id });
      if (error) return false;
      return (data || []).length > 0;
    },
    enabled: !!selectedCompany?.id,
  });

  const { data: pendingDeliveries = 0 } = useQuery({
    queryKey: ["layout-pending-deliveries", selectedCompany?.id],
    queryFn: async () => {
      if (!selectedCompany?.id) return 0;
      const { count, error } = await supabase
        .from("pdv_deliveries")
        .select("*", { count: "exact", head: true })
        .eq("company_id", selectedCompany.id)
        .eq("status", "pendente");
      if (error) return 0;
      return count || 0;
    },
    enabled: !!selectedCompany?.id,
    refetchInterval: 30000,
  });
  // Check if user can access employee data (RH or Financeiro)
  const { data: isRH = false } = useQuery({
    queryKey: ["is-rh-layout", user?.id, selectedCompany?.id],
    queryFn: async () => {
      if (!user?.id || !selectedCompany?.id) return false;
      if (roles.includes("cliente_rh")) return true;
      const { data } = await supabase
        .from("company_members")
        .select("funcao, role_cliente")
        .eq("user_id", user.id)
        .eq("company_id", selectedCompany.id)
        .eq("status", "ativo")
        .maybeSingle();
      return data?.funcao === "rh" || data?.funcao === "financeiro" || data?.role_cliente === "cliente_rh";
    },
    enabled: !!user?.id && !!selectedCompany?.id,
  });

  const rhSubmenu = useMemo(
    () => filterRhSubmenu(memberModules, isRH),
    [memberModules, isRH],
  );

  // Menu items baseados na role, módulos habilitados e se tem processos
  const menuItems = useMemo(() => {
    const canAccess = (mod: string) =>
      memberModules === null || memberModules.includes(mod);
    const canAccessModuleGroup = (mod: string, prefix?: string) => {
      if (memberModules === null) return true;
      if (mod === "gestao_armazem") return memberModules.includes(mod);
      if (memberModules.includes(mod)) return true;
      return !!prefix && memberModules.some((m) => m.startsWith(prefix));
    };
    const hasExplicitFinanceiro = () =>
      memberModules !== null && memberModules.some((m) => m === "financeiro" || m.startsWith("financeiro_"));
    const canAccessFinanceiro = () =>
      canAccessModuleGroup("financeiro", "financeiro_") && (moduleConfig.financeiroEnabled || hasExplicitFinanceiro());


    // Menu reduzido só quando o usuário PDV não tem permissões explícitas.
    // Se houver módulos marcados no acesso (ex.: "cadastro"), o menu completo
    // é montado abaixo e cada item é liberado pelos módulos do próprio usuário.
    if (isPdvOnly && memberModules === null) {
      const pdvItems: Array<{ icon: typeof Home; title: string; path: string }> = [
        { icon: Home, title: t.home, path: "/cliente" },
      ];
      if (canAccessFinanceiro()) {
        pdvItems.push({ icon: DollarSign, title: t.financial, path: "/cliente/financeiro" });
      }
      if (canAccessModuleGroup("pdv", "pdv_")) {
        pdvItems.push({ icon: ShoppingCart, title: t.pdv, path: "/cliente/pdv" });
      }
      if (canAccess("gestao_pedidos")) {
        pdvItems.push({ icon: ClipboardList, title: "Gestão de Pedidos", path: "/cliente/pedidos" });
      }
      if ((canAccessModuleGroup("pdv", "pdv_") && canAccess("pdv_clientes")) || canAccess("clientes")) {
        pdvItems.push({ icon: Users, title: t.customers || "Clientes", path: "/cliente/clientes" });
      }
      if (canAccess("logistica")) {
        pdvItems.push({ icon: Truck, title: t.logistics, path: "/cliente/logistica" });
      }
      if (canAccessModuleGroup("gestao_armazem", "armazem_")) {
        pdvItems.push({ icon: Warehouse, title: "Gestão de Armazém", path: "/cliente/armazem" });
      }
      if (canAccess("relatorio_gerencial")) {
        pdvItems.push({ icon: BarChart3, title: "Relatório Gerencial", path: "/cliente/relatorio-gerencial" });
      }

      if (isRH || canAccess("rh") || canAccess("funcionarios")) {
        pdvItems.push({ icon: Users, title: t.employeesTitle, path: "/cliente/funcionarios" });
      }
      if (canAccess("vendedores_gestao")) {
        pdvItems.push({ icon: UserCheck, title: t.sellersTitle, path: "/cliente/vendedores" });
      }
      if (canAccess("demandas")) {
        pdvItems.push({ icon: MessageSquare, title: "Demandas", path: "/cliente/demandas" });
      }
      if (canAccess("contratos")) {
        pdvItems.push({ icon: FileSignature, title: "Contratos", path: "/cliente/contratos" });
      }
      pdvItems.push({ icon: User, title: t.profile, path: "/cliente/perfil" });
      
      // Add settings for PDV only users if they have access
      if (canAccessModuleGroup("pdv", "pdv_") || canAccess("configuracoes")) {
        pdvItems.push({ icon: Settings, title: t.pdvSettingsTab || "Configurações", path: "/cliente/configuracoes" });
      }
      
      return pdvItems;
    }


    const items: Array<{ icon: typeof Home; title: string; path: string }> = [
      { icon: Home, title: t.home, path: "/cliente" },
    ];

    if (canAccess("cadastro")) {
      items.push({ icon: Building2, title: t.registration, path: "/cliente/meu-cadastro" });
    }

    if (canAccessFinanceiro()) {
      items.push({ icon: DollarSign, title: t.financial, path: "/cliente/financeiro" });
    }

    if (canAccess("impostos")) {
      items.push({ icon: Receipt, title: t.taxes, path: "/cliente/impostos" });
    }

    if (canAccess("declaracoes")) {
      items.push({ icon: FileCheck, title: t.declarations, path: "/cliente/declaracoes" });
    }

    if (canAccess("documentos")) {
      items.push({ icon: FileText, title: t.documents, path: "/cliente/documentos" });
    }

    if (hasProcesses && canAccess("processos")) {
      items.push({ icon: ClipboardList, title: t.processes, path: "/cliente/processos" });
    }

    if (canAccessModuleGroup("pdv", "pdv_")) {
      items.push({ icon: ShoppingCart, title: t.pdv, path: "/cliente/pdv" });
    }

    if (canAccess("gestao_pedidos") && !canAccessFinanceiro()) {
      items.push({ icon: ClipboardList, title: "Gestão de Pedidos", path: "/cliente/pedidos" });
    }

    if ((canAccessModuleGroup("pdv", "pdv_") && canAccess("pdv_clientes")) || canAccess("clientes")) {
      items.push({ icon: Users, title: t.customers || "Clientes", path: "/cliente/clientes" });
    }

    if (canAccess("logistica")) {
      items.push({ icon: Truck, title: t.logistics, path: "/cliente/logistica" });
    }

    if (canAccessModuleGroup("gestao_armazem", "armazem_")) {
      items.push({ icon: Warehouse, title: "Gestão de Armazém", path: "/cliente/armazem" });
    }

    if (canAccess("relatorio_gerencial")) {
      items.push({ icon: BarChart3, title: "Relatório Gerencial", path: "/cliente/relatorio-gerencial" });
    }

    if (canAccess("servicos")) {
      items.push({ icon: Briefcase, title: "Serviços", path: "/cliente/servicos" });
    }

    if (canAccess("contratos")) {
      items.push({ icon: FileSignature, title: "Contratos", path: "/cliente/contratos" });
    }

    if (canAccess("site") || canAccess("site_lavajato") || canAccess("servicos")) {
      items.push({ icon: Droplets, title: "Lava-Jato", path: "/cliente/lavajato" });
    }


    if (canAccess("site")) {
      items.push({ icon: Globe, title: t.mySite, path: "/cliente/site" });
    }

    if (canAccess("solicitacoes")) {
      items.push({ icon: MessageSquare, title: t.requests, path: "/cliente/solicitacoes" });
    }

    // Notas Fiscais agora é submenu do Financeiro (ver CLIENTE_FINANCEIRO_SUBMENU).

    // RH / Funcionários access (submenus: Dashboard, Lista, Folha mensal, Diárias e comissões semanais, Metas, Adiantamentos, Contratos, Folha e Recibos)
    if (isRH || canAccess("rh") || canAccess("funcionarios")) {
      items.push({ icon: Users, title: t.employeesTitle, path: RH_PATH });

      if (canAccess("rh_rescisao")) {
        items.push({ icon: Calculator, title: "Cálculo de Rescisão", path: "/cliente/rescisao" });
      }
    }


    // Gestão de Vendedores (gerente de vendas)
    if (canAccess("vendedores_gestao")) {
      items.push({ icon: UserCheck, title: t.sellersTitle, path: "/cliente/vendedores" });
    }

    // Demandas
    if (canAccess("demandas")) {
      items.push({ icon: ClipboardList, title: t.demands, path: "/cliente/demandas" });
    }

    // Filiais - only show if company has branches and user has access
    if (hasFiliais && canAccess("filiais")) {
      items.push({ icon: GitBranch, title: "Filiais", path: "/cliente/filiais" });
    }

    // Show Settings menu if user has access to PDV or specifically to configurations
    if (canAccessModuleGroup("pdv", "pdv_") || canAccess("configuracoes")) {
      items.push({ icon: Settings, title: t.pdvSettingsTab || "Configurações", path: "/cliente/configuracoes" });
    }

    items.push({ icon: User, title: t.profile, path: "/cliente/perfil" });
    items.push({ icon: Book, title: "Manual", path: "/cliente/manual" });

    return items;
  }, [isPdvOnly, hasProcesses, hasFiliais, moduleConfig, memberModules, isRH, t]);

  const currentRouteAllowed = useMemo(() => {
    const canAccess = (mod: string) =>
      memberModules === null || memberModules.includes(mod);
    const canAccessModuleGroup = (mod: string, prefix?: string) => {
      if (memberModules === null) return true;
      if (mod === "gestao_armazem") return memberModules.includes(mod);
      if (memberModules.includes(mod)) return true;
      return !!prefix && memberModules.some((m) => m.startsWith(prefix));
    };
    const hasExplicitFinanceiro =
      memberModules !== null && memberModules.some((m) => m === "financeiro" || m.startsWith("financeiro_"));
    const canAccessFinanceiro =
      canAccessModuleGroup("financeiro", "financeiro_") && (moduleConfig.financeiroEnabled || hasExplicitFinanceiro);
    const path = location.pathname;

    if (path === "/cliente" || path.startsWith("/cliente/perfil")) return true;
    if (path.startsWith("/cliente/meu-cadastro")) return canAccess("cadastro");
    if (path.startsWith("/cliente/financeiro/notas-fiscais"))
      return canAccessFinanceiro || canAccess("notas_fiscais") || canAccess("solicitacoes");
    if (path.startsWith("/cliente/financeiro/pedidos"))
      return canAccessFinanceiro || canAccess("gestao_pedidos");
    if (path.startsWith("/cliente/financeiro")) return canAccessFinanceiro;
    if (path.startsWith("/cliente/impostos")) return canAccess("impostos");
    if (path.startsWith("/cliente/declaracoes")) return canAccess("declaracoes");
    if (path.startsWith("/cliente/documentos")) return canAccess("documentos");
    if (path.startsWith("/cliente/processos")) return !!hasProcesses && canAccess("processos");
    if (path.startsWith("/cliente/clientes")) return (canAccessModuleGroup("pdv", "pdv_") && canAccess("pdv_clientes")) || canAccess("clientes");
    if (path.startsWith("/cliente/pdv")) return canAccessModuleGroup("pdv", "pdv_");
    if (path.startsWith("/cliente/logistica")) return canAccess("logistica");
    if (path.startsWith("/cliente/armazem")) return canAccessModuleGroup("gestao_armazem", "armazem_");
    if (path.startsWith("/cliente/relatorio-gerencial")) return canAccess("relatorio_gerencial");
    if (path.startsWith("/cliente/servicos")) return canAccess("servicos");
    if (path.startsWith("/cliente/contratos")) return canAccess("contratos");
    if (path.startsWith("/cliente/lavajato")) return canAccess("site") || canAccess("site_lavajato") || canAccess("servicos");

    if (path.startsWith("/cliente/pedidos")) return canAccess("gestao_pedidos") || canAccessFinanceiro;
    if (path.startsWith("/cliente/site")) return canAccess("site");
    if (path.startsWith("/cliente/solicitacoes")) return canAccess("solicitacoes");
    if (path.startsWith("/cliente/funcionarios")) return isRH || canAccess("rh") || canAccess("funcionarios");
    if (path.startsWith("/cliente/rh"))
      return (
        isRH ||
        canAccess("rh") ||
        canAccess("funcionarios") ||
        canAccess("rh_dashboard") ||
        canAccess("rh_lista") ||
        canAccess("rh_salarios") ||
        canAccess("rh_metas") ||
        canAccess("rh_adiantamentos") ||
        canAccess("rh_contratos") ||
        canAccess("rh_folha_recibos")
      );
    if (path.startsWith("/cliente/salarios")) return isRH || canAccess("rh") || canAccess("rh_salarios") || canAccess("funcionarios");
    if (path.startsWith("/cliente/vendedores")) return canAccess("vendedores_gestao");
    if (path.startsWith("/cliente/demandas")) return canAccess("demandas");
    if (path.startsWith("/cliente/filiais")) return !!hasFiliais && canAccess("filiais");
    if (path.startsWith("/cliente/rescisao")) return isRH || canAccess("rh") || canAccess("rh_rescisao");
    if (path.startsWith("/cliente/configuracoes")) return canAccessModuleGroup("pdv", "pdv_") || canAccess("configuracoes");


    return true;
  }, [hasProcesses, isRH, location.pathname, memberModules, moduleConfig]);

  const fallbackPath = menuItems[0]?.path || "/cliente/perfil";

  useEffect(() => {
    if (!loading && !user) {
      // Save the current path to redirect back after login
      if (location.pathname !== "/auth") {
        sessionStorage.setItem("redirectPath", location.pathname + location.search);
      }
      navigate("/auth");
      return;
    }
    // Internal users (escritório/contabilidade) must not access the client area
    if (!loading && shouldRedirectToInternalArea) {
      if (location.pathname !== INTERNAL_HOME_PATH) {
        navigate(INTERNAL_HOME_PATH, { replace: true });
      }
    }
  }, [user, loading, navigate, location.pathname, shouldRedirectToInternalArea]);

  useEffect(() => {
    if (profile?.must_change_password) {
      setShowPasswordModal(true);
    }
  }, [profile]);

  useEffect(() => {
    if (!loading && !clientLoading && !permissionsLoading && user && selectedCompany && !currentRouteAllowed) {
      navigate(fallbackPath, { replace: true });
    }
  }, [clientLoading, currentRouteAllowed, fallbackPath, loading, navigate, permissionsLoading, selectedCompany, user]);

  // Listen for custom event to open mobile menu (from pages with custom headers)
  useEffect(() => {
    const handler = () => setMobileMenuOpen(true);
    window.addEventListener("open-client-mobile-menu", handler);
    return () => window.removeEventListener("open-client-mobile-menu", handler);
  }, []);

  // PDV-only users can now access /cliente (Início), so no forced redirect

  const handleSignOut = async () => {
    try {
      await signOut();
      navigate("/auth", { replace: true });
    } catch (error) {
      console.error("Error signing out:", error);
      // Fallback: navigate anyway to break the session in the UI
      navigate("/auth", { replace: true });
    }
  };

  if (loading || clientLoading || permissionsLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-pulse text-muted-foreground">{t.loading}</div>
      </div>
    );
  }

  if (!user || shouldRedirectToInternalArea) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-pulse text-muted-foreground">Carregando área interna...</div>
      </div>
    );
  }

  // Show branch selector when user has multiple companies and none selected
  if (companies.length > 1 && !selectedCompany) {
    return (
      <BranchSelector
        companies={companies}
        onSelect={setSelectedCompany}
        userName={profile?.full_name}
      />
    );
  }

  if (selectedCompany && !currentRouteAllowed) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-pulse text-muted-foreground">{t.loading}</div>
      </div>
    );
  }

  const isActive = (path: string) => {
    // Handle paths with query parameters
    if (path.includes("?")) {
      return location.pathname + location.search === path;
    }
    if (path === "/cliente") {
      return location.pathname === "/cliente";
    }
    // For paths without query params, check if current path starts with it
    // but exclude if we're on a specific tab (has search params)
    if (location.search && location.pathname === path.split("?")[0]) {
      return false;
    }
    return location.pathname.startsWith(path);
  };

  // Mirror internal sector (AppLayout) colors and theme tokens
  const mainBg = isDark 
    ? "bg-background"
    : "bg-[linear-gradient(135deg,hsl(var(--background))_0%,hsl(214_35%_90%)_100%)]";
  const headerBg = isDark 
    ? "bg-sidebar text-sidebar-foreground border-b border-sidebar-border shadow-sm"
    : "bg-sidebar text-sidebar-foreground border-b border-sidebar-border shadow-sm";
  const headerText = "text-sidebar-foreground";
  const subtleText = "text-sidebar-foreground/60";
  const bottomNavBg = isDark 
    ? "bg-card border-t border-border shadow-lg"
    : "bg-card border-t border-border shadow-lg";

  // Sidebar item classes identical to internal sector
  const sidebarItemInactive = "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground";
  const sidebarItemActive = "bg-sidebar-accent text-sidebar-primary font-medium";

  return (
    <div className={cn("min-h-screen", mainBg)}>
      {/* Desktop Layout - Sidebar + Content */}
      <TooltipProvider delayDuration={200}>
      <div className="hidden lg:flex min-h-screen">
        {/* Desktop Sidebar */}
        <aside className={cn(
          "fixed left-0 top-0 bottom-0 flex flex-col z-40 bg-sidebar text-sidebar-foreground transition-all duration-300 shadow-2xl shadow-slate-900/10 border-r border-sidebar-border",
          sidebarCollapsed ? "w-16" : "w-64"
        )}>
          {/* Botão seta para abrir/fechar o menu (centro da borda direita) */}
          <button
            type="button"
            onClick={() => setSidebarCollapsed((prev) => !prev)}
            aria-label={sidebarCollapsed ? t.expandMenu : t.collapseMenu}
            title={sidebarCollapsed ? t.expandMenu : t.collapseMenu}
            className="absolute -right-3 top-1/2 -translate-y-1/2 z-50 flex h-6 w-6 items-center justify-center rounded-full border border-sidebar-border bg-sidebar text-sidebar-foreground/70 shadow-md transition-all duration-200 hover:bg-sidebar-accent hover:text-sidebar-primary hover:scale-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-primary"
          >
            {sidebarCollapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronLeft className="h-3.5 w-3.5" />}
          </button>
          {/* Sidebar Header */}
          <div className={cn("p-4 border-b border-sidebar-border flex items-center", sidebarCollapsed ? "justify-center" : "gap-3")}>
            <div className="h-10 w-10 rounded-xl bg-sidebar-primary/10 border border-sidebar-primary/20 flex items-center justify-center shrink-0 overflow-hidden">
              <img src={startcLogo} alt="Gestor Routiner" className="h-8 w-8 object-contain" />
            </div>
            {!sidebarCollapsed && (
              <div className="min-w-0 flex-1">
                <p className="font-display font-bold text-sm leading-tight truncate text-sidebar-foreground">
                  Gestor <span className="text-sidebar-primary">Routiner</span>
                </p>
                <p className={cn("text-[10px] uppercase tracking-wider truncate mt-0.5", subtleText)}>
                  {selectedCompany?.nome_fantasia || selectedCompany?.razao_social || t.clientPortal}
                </p>
                {companies.length > 1 && (
                  <button
                    onClick={() => setSelectedCompany(null)}
                    className="text-[10px] mt-0.5 text-sidebar-primary hover:underline"
                  >
                    Trocar filial ({companies.length})
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Collapse toggle */}



          {/* Navigation */}
          <nav className="flex-1 overflow-y-auto py-3 px-2" style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
            <style>{`.client-sidebar-nav::-webkit-scrollbar { display: none; }`}</style>
            <div className="space-y-4">
              {groupClientMenu(menuItems).map((group) => (
                <div key={group.label} className="space-y-1">
                  {!sidebarCollapsed && (
                    <p className="px-4 pb-1 text-[10px] font-semibold uppercase tracking-wider text-sidebar-foreground/40">
                      {group.label}
                    </p>
                  )}
                  {sidebarCollapsed && (
                    <div className="mx-3 mb-1 border-t border-sidebar-border/60" />
                  )}
                  {group.items.map((item) => {
                    const pendingCount = pathPendingMap[item.path] || 0;
                    const showBadge = pendingCount > 0;
                    const active = isActive(item.path);

                    // Financeiro: item com submenu expansível (Visão Geral, Produção, Extrato, Contas a Receber/Pagar, Centros de Custo, Configurações)
                    if (item.path === CLIENTE_FINANCEIRO_PATH) {
                      const financeiroActive = isClienteFinanceiroPath(location.pathname);
                      if (sidebarCollapsed) {
                        return (
                          <Tooltip key={item.path}>
                            <TooltipTrigger asChild>
                              <button
                                type="button"
                                aria-label="Expandir Financeiro"
                                onClick={() => {
                                  setSidebarCollapsed(false);
                                  setFinanceiroOpen(true);
                                }}
                                className={cn(
                                  "flex items-center justify-center px-2 py-3 mx-1 rounded-xl text-sm transition-all relative group",
                                  financeiroActive
                                    ? "bg-sidebar-accent text-sidebar-primary font-medium shadow-sm"
                                    : "text-sidebar-foreground/70 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
                                )}
                              >
                                <item.icon className={cn("h-[18px] w-[18px] transition-transform group-hover:scale-105", financeiroActive && "text-sidebar-primary")} />
                              </button>
                            </TooltipTrigger>
                            <TooltipContent side="right"><p>{item.title}</p></TooltipContent>
                          </Tooltip>
                        );
                      }
                      return (
                        <div key={item.path} className="space-y-1">
                          <button
                            type="button"
                            onClick={() => setFinanceiroOpen((v) => !v)}
                            className={cn(
                              "w-full flex items-center gap-3 text-sm transition-all relative group px-3 py-2.5 mx-1 rounded-xl",
                              financeiroActive
                                ? "bg-sidebar-accent text-sidebar-primary font-medium shadow-sm"
                                : "text-sidebar-foreground/70 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
                            )}
                            style={{ width: "calc(100% - 0.5rem)" }}
                            aria-expanded={financeiroOpen}
                          >
                            {financeiroActive && (
                              <span className="absolute left-0 top-1/2 -translate-y-1/2 h-5 w-1 rounded-r-full bg-sidebar-primary" />
                            )}
                            <item.icon className={cn("h-[18px] w-[18px] shrink-0 transition-transform group-hover:scale-105", financeiroActive && "text-sidebar-primary")} />
                            <span className="truncate flex-1 text-left">{item.title}</span>
                            <ChevronDown className={cn("h-4 w-4 shrink-0 transition-transform", financeiroOpen && "rotate-180")} />
                          </button>
                          {financeiroOpen && (
                            <div className="ml-4 pl-3 border-l border-sidebar-border/70 space-y-0.5">
                              {financeiroSubmenu.map((sub) => {
                                const subIsActive = isClienteFinanceiroSubActive(location.pathname, sub.path);
                                return (
                                  <Link
                                    key={sub.path}
                                    to={sub.path}
                                    className={cn(
                                      "flex items-center gap-2.5 text-[13px] transition-all relative px-2.5 py-2 rounded-lg",
                                      subIsActive
                                        ? "bg-sidebar-accent text-sidebar-primary font-medium"
                                        : "text-sidebar-foreground/60 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground",
                                    )}
                                  >
                                    <sub.icon className={cn("h-4 w-4 shrink-0", subIsActive && "text-sidebar-primary")} />
                                    <span className="truncate">{sub.title}</span>
                                  </Link>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    }

                    // Clientes: item com submenu (Gestão, Ciclo de Vida, Templates WhatsApp, Disparo em Massa)
                    if (item.path === CLIENTES_PATH) {
                      const clientesActive = isClientesPath(location.pathname);
                      const subActive = (p: string) =>
                        p === CLIENTES_PATH
                          ? location.pathname === CLIENTES_PATH || location.pathname === "/cliente/pdv/clientes"
                          : location.pathname === p;
                      if (sidebarCollapsed) {
                        return (
                          <Tooltip key={item.path}>
                            <TooltipTrigger asChild>
                              <Link
                                to={CLIENTES_PATH}
                                className={cn(
                                  "flex items-center justify-center px-2 py-3 mx-1 rounded-xl text-sm transition-all relative group",
                                  clientesActive
                                    ? "bg-sidebar-accent text-sidebar-primary font-medium shadow-sm"
                                    : "text-sidebar-foreground/70 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
                                )}
                              >
                                <item.icon className={cn("h-[18px] w-[18px] transition-transform group-hover:scale-105", clientesActive && "text-sidebar-primary")} />
                              </Link>
                            </TooltipTrigger>
                            <TooltipContent side="right"><p>{item.title}</p></TooltipContent>
                          </Tooltip>
                        );
                      }
                      return (
                        <div key={item.path} className="space-y-1">
                          <button
                            type="button"
                            onClick={() => setClientesOpen((v) => !v)}
                            className={cn(
                              "w-full flex items-center gap-3 text-sm transition-all relative group px-3 py-2.5 mx-1 rounded-xl",
                              clientesActive
                                ? "bg-sidebar-accent text-sidebar-primary font-medium shadow-sm"
                                : "text-sidebar-foreground/70 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
                            )}
                            style={{ width: "calc(100% - 0.5rem)" }}
                            aria-expanded={clientesOpen}
                          >
                            {clientesActive && (
                              <span className="absolute left-0 top-1/2 -translate-y-1/2 h-5 w-1 rounded-r-full bg-sidebar-primary" />
                            )}
                            <item.icon className={cn("h-[18px] w-[18px] shrink-0 transition-transform group-hover:scale-105", clientesActive && "text-sidebar-primary")} />
                            <span className="truncate flex-1 text-left">{item.title}</span>
                            <ChevronDown className={cn("h-4 w-4 shrink-0 transition-transform", clientesOpen && "rotate-180")} />
                          </button>
                          {clientesOpen && (
                            <div className="ml-4 pl-3 border-l border-sidebar-border/70 space-y-0.5">
                              {CLIENTES_SUBMENU.map((sub) => {
                                const subIsActive = subActive(sub.path);
                                return (
                                  <Link
                                    key={sub.path}
                                    to={sub.path}
                                    className={cn(
                                      "flex items-center gap-2.5 text-[13px] transition-all relative px-2.5 py-2 rounded-lg",
                                      subIsActive
                                        ? "bg-sidebar-accent text-sidebar-primary font-medium"
                                        : "text-sidebar-foreground/60 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground",
                                    )}
                                  >
                                    <sub.icon className={cn("h-4 w-4 shrink-0", subIsActive && "text-sidebar-primary")} />
                                    <span className="truncate">{sub.title}</span>
                                  </Link>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    }

                    // RH: item com submenu expansível (Dashboard, Lista, Salários, Metas, Adiantamentos, Contratos, Folha e Recibos)
                    if (item.path === RH_PATH) {
                      const rhActive = isRhPath(location.pathname);
                      if (sidebarCollapsed) {
                        return (
                          <Tooltip key={item.path}>
                            <TooltipTrigger asChild>
                              <button
                                type="button"
                                aria-label="Expandir RH"
                                onClick={() => {
                                  setSidebarCollapsed(false);
                                  setRhOpen(true);
                                }}
                                className={cn(
                                  "flex items-center justify-center px-2 py-3 mx-1 rounded-xl text-sm transition-all relative group",
                                  rhActive
                                    ? "bg-sidebar-accent text-sidebar-primary font-medium shadow-sm"
                                    : "text-sidebar-foreground/70 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
                                )}
                              >
                                <item.icon className={cn("h-[18px] w-[18px] transition-transform group-hover:scale-105", rhActive && "text-sidebar-primary")} />
                              </button>
                            </TooltipTrigger>
                            <TooltipContent side="right"><p>{item.title}</p></TooltipContent>
                          </Tooltip>
                        );
                      }
                      return (
                        <div key={item.path} className="space-y-1">
                          <button
                            type="button"
                            onClick={() => setRhOpen((v) => !v)}
                            className={cn(
                              "w-full flex items-center gap-3 text-sm transition-all relative group px-3 py-2.5 mx-1 rounded-xl",
                              rhActive
                                ? "bg-sidebar-accent text-sidebar-primary font-medium shadow-sm"
                                : "text-sidebar-foreground/70 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
                            )}
                            style={{ width: "calc(100% - 0.5rem)" }}
                            aria-expanded={rhOpen}
                          >
                            {rhActive && (
                              <span className="absolute left-0 top-1/2 -translate-y-1/2 h-5 w-1 rounded-r-full bg-sidebar-primary" />
                            )}
                            <item.icon className={cn("h-[18px] w-[18px] shrink-0 transition-transform group-hover:scale-105", rhActive && "text-sidebar-primary")} />
                            <span className="truncate flex-1 text-left">{item.title}</span>
                            <ChevronDown className={cn("h-4 w-4 shrink-0 transition-transform", rhOpen && "rotate-180")} />
                          </button>
                          {rhOpen && (
                            <div className="ml-4 pl-3 border-l border-sidebar-border/70 space-y-0.5">
                              {rhSubmenu.map((sub) => {
                                const subIsActive = isRhSubActive(location.pathname, sub.path);
                                return (
                                  <Link
                                    key={sub.path}
                                    to={sub.path}
                                    className={cn(
                                      "flex items-center gap-2.5 text-[13px] transition-all relative px-2.5 py-2 rounded-lg",
                                      subIsActive
                                        ? "bg-sidebar-accent text-sidebar-primary font-medium"
                                        : "text-sidebar-foreground/60 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground",
                                    )}
                                  >
                                    <sub.icon className={cn("h-4 w-4 shrink-0", subIsActive && "text-sidebar-primary")} />
                                    <span className="truncate">{sub.title}</span>
                                  </Link>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    }

                    const link = (
                      <Link
                        key={item.path}
                        to={item.path}
                        className={cn(
                          "flex items-center gap-3 text-sm transition-all relative group",
                          sidebarCollapsed ? "justify-center px-2 py-3 mx-1 rounded-xl" : "px-3 py-2.5 mx-1 rounded-xl",
                          active
                            ? "bg-sidebar-accent text-sidebar-primary font-medium shadow-sm"
                            : "text-sidebar-foreground/70 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground"
                        )}
                      >
                        {active && !sidebarCollapsed && (
                          <span className="absolute left-0 top-1/2 -translate-y-1/2 h-5 w-1 rounded-r-full bg-sidebar-primary" />
                        )}
                        <div className="relative shrink-0">
                          <item.icon className={cn("h-[18px] w-[18px] transition-transform group-hover:scale-105", active && "text-sidebar-primary")} />
                          {showBadge && sidebarCollapsed && (
                            <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-red-500 border-2 border-sidebar" />
                          )}
                        </div>
                        {!sidebarCollapsed && (
                          <>
                            <span className="truncate">{item.title}</span>
                            {showBadge && (
                              <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1.5 text-[10px] font-bold text-white">
                                {pendingCount}
                              </span>
                            )}
                          </>
                        )}
                      </Link>
                    );

                    if (sidebarCollapsed) {
                      return (
                        <Tooltip key={item.path}>
                          <TooltipTrigger asChild>{link}</TooltipTrigger>
                          <TooltipContent side="right"><p>{item.title}</p></TooltipContent>
                        </Tooltip>
                      );
                    }
                    return link;
                  })}
                </div>
              ))}
            </div>
          </nav>

          {/* HR Employees Section removed - now a regular menu item */}

          {/* Sidebar Footer */}
          <div className="p-2 border-t border-sidebar-border">
            {sidebarCollapsed ? (
              <div className="flex flex-col items-center gap-1">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button variant="ghost" size="icon" onClick={toggleTheme} className="w-full text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent">
                      {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="right"><p>{isDark ? t.lightTheme : t.darkTheme}</p></TooltipContent>
                </Tooltip>
                {!isPdvOnly && <ClientNotifications />}
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button variant="ghost" size="icon" onClick={() => setSidebarCollapsed(false)} className="w-full text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent" aria-label={t.expandMenu}>
                      <PanelLeft className="h-4 w-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="right"><p>{t.expandMenu}</p></TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button variant="ghost" size="icon" onClick={handleSignOut} className="w-full text-destructive hover:text-destructive hover:bg-destructive/10">
                      <LogOut className="h-4 w-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="right"><p>{t.signOut}</p></TooltipContent>
                </Tooltip>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-2 mb-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={toggleTheme}
                    className="flex-1 justify-start text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent"
                  >
                    {isDark ? <Sun className="h-4 w-4 mr-2" /> : <Moon className="h-4 w-4 mr-2" />}
                    <span>{isDark ? t.lightTheme : t.darkTheme}</span>
                  </Button>
                  {!isPdvOnly && <ClientNotifications />}
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setSidebarCollapsed(true)}
                  className="w-full justify-start text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent mb-1"
                  aria-label={t.collapseMenu}
                >
                  <PanelLeftClose className="h-4 w-4 mr-2" />
                  <span>{t.collapseMenu}</span>
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleSignOut}
                  className="w-full justify-start text-destructive hover:text-destructive hover:bg-destructive/10"
                >
                  <LogOut className="h-4 w-4 mr-2" />
                  {t.signOut}
                </Button>
              </>
            )}
          </div>
        </aside>

        {/* Desktop Main Content */}
        <main className={cn("flex-1 transition-all duration-300", sidebarCollapsed ? "ml-16" : "ml-64")}>
          <div className={cn(
            location.pathname.startsWith("/cliente/relatorio-gerencial")
              ? "p-0"
              : location.pathname.startsWith("/cliente/pdv/estoque") || location.pathname.startsWith("/cliente/pdv/produtos")
              ? "p-3 lg:p-4"
              : "p-6 lg:p-8"
          )}>
            <RouteErrorBoundary>
              <ContractFormEnhancer />
              <Outlet />
            </RouteErrorBoundary>
          </div>
        </main>
      </div>
      </TooltipProvider>

      {/* Mobile Layout - Header + Bottom Nav */}
      <div className="client-mobile-theme lg:hidden flex flex-col min-h-screen">
        {/* Mobile Header - hidden on despesas page which has its own hero */}
        <header className={cn("sticky top-0 z-40 border-b border-border/60 bg-background/95 backdrop-blur-xl", (location.pathname === "/cliente/despesas" || location.pathname === "/cliente" || location.pathname === "/cliente/perfil" || location.pathname === "/cliente/impostos" || location.pathname === "/cliente/armazem" || isNotasFiscais) && "hidden")}>
          <div className="flex h-16 items-center justify-between px-4">
            <Button variant="ghost" size="icon" aria-label="Voltar ao início" onClick={() => navigate("/cliente")}><ChevronLeft className="h-6 w-6" /></Button>
            <h1 className="text-base font-semibold truncate">
              {CLIENTES_SUBMENU.find((s) => s.path === location.pathname)?.title
                || financeiroSubmenu.find((s) => s.path === location.pathname)?.title
                || menuItems.find(item => item.path === location.pathname)?.title
                || "Área do cliente"}
            </h1>
            <Button variant="ghost" size="icon" aria-label="Menu da área do cliente" onClick={() => setMobileMenuOpen(true)}><Menu className="h-5 w-5" /></Button>
          </div>
        </header>

        {/* Mobile Slide-in Sidebar */}
        <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
          <SheetContent
            side="left"
            className="w-72 p-0 flex flex-col h-full bg-sidebar text-sidebar-foreground border-r border-sidebar-border [&>button]:text-sidebar-foreground"
          >
            <SheetHeader className="p-5 border-b border-sidebar-border">
              <div className="flex items-center gap-3">
                <div className="h-11 w-11 rounded-xl bg-sidebar-primary/10 border border-sidebar-primary/20 flex items-center justify-center shrink-0 overflow-hidden">
                  <img src={startcLogo} alt="Gestor Routiner" className="h-9 w-9 object-contain" />
                </div>
                <div className="min-w-0 flex-1 text-left">
                  <p className="font-display font-bold text-sm leading-tight text-sidebar-foreground">
                    Gestor <span className="text-sidebar-primary">Routiner</span>
                  </p>
                  <p className={cn("text-[10px] uppercase tracking-wider truncate mt-0.5", subtleText)}>
                    {selectedCompany?.nome_fantasia || selectedCompany?.razao_social || t.clientPortal}
                  </p>
                  {companies.length > 1 && (
                    <button
                      onClick={() => { setSelectedCompany(null); setMobileMenuOpen(false); }}
                      className="text-[10px] mt-0.5 text-sidebar-primary hover:underline"
                    >
                      Trocar filial ({companies.length})
                    </button>
                  )}
                </div>
              </div>
            </SheetHeader>

            <nav className="flex-1 min-h-0 overflow-y-auto py-4 pb-6 px-3">
              <div className="space-y-4">
                {groupClientMenu(menuItems).map((group) => (
                  <div key={group.label} className="space-y-1">
                    <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-sidebar-foreground/40">
                      {group.label}
                    </p>
                    {group.items.map((item) => {
                      const pendingCount = pathPendingMap[item.path] || 0;
                      const showBadge = pendingCount > 0;
                      const active = isActive(item.path);

                      if (item.path === CLIENTE_FINANCEIRO_PATH) {
                        const financeiroActive = isClienteFinanceiroPath(location.pathname);
                        return (
                          <div key={item.path} className="space-y-1">
                            <button
                              type="button"
                              onClick={() => setFinanceiroOpen((v) => !v)}
                              aria-expanded={financeiroOpen}
                              className={cn(
                                "w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-all relative",
                                financeiroActive
                                  ? "bg-sidebar-accent text-sidebar-primary font-medium"
                                  : "text-sidebar-foreground/70 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
                              )}
                            >
                              {financeiroActive && (
                                <span className="absolute left-0 top-1/2 -translate-y-1/2 h-5 w-1 rounded-r-full bg-sidebar-primary" />
                              )}
                              <item.icon className={cn("h-[18px] w-[18px] shrink-0", financeiroActive && "text-sidebar-primary")} />
                              <span className="truncate flex-1 text-left">{item.title}</span>
                              <ChevronDown className={cn("h-4 w-4 shrink-0 transition-transform", financeiroOpen && "rotate-180")} />
                            </button>
                            {financeiroOpen && (
                              <div className="ml-4 pl-3 border-l border-sidebar-border/70 space-y-0.5">
                                {financeiroSubmenu.map((sub) => {
                                  const subIsActive = isClienteFinanceiroSubActive(location.pathname, sub.path);
                                  return (
                                    <Link
                                      key={sub.path}
                                      to={sub.path}
                                      onClick={() => setMobileMenuOpen(false)}
                                      className={cn(
                                        "flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] transition-all relative",
                                        subIsActive
                                          ? "bg-sidebar-accent text-sidebar-primary font-medium"
                                          : "text-sidebar-foreground/60 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground",
                                      )}
                                    >
                                      <sub.icon className={cn("h-4 w-4 shrink-0", subIsActive && "text-sidebar-primary")} />
                                      <span className="truncate">{sub.title}</span>
                                    </Link>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      }

                      if (item.path === CLIENTES_PATH) {
                        const clientesActive = isClientesPath(location.pathname);
                        const subActive = (p: string) =>
                          p === CLIENTES_PATH
                            ? location.pathname === CLIENTES_PATH || location.pathname === "/cliente/pdv/clientes"
                            : location.pathname === p;
                        return (
                          <div key={item.path} className="space-y-1">
                            <button
                              type="button"
                              onClick={() => setClientesOpen((v) => !v)}
                              aria-expanded={clientesOpen}
                              className={cn(
                                "w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-all relative",
                                clientesActive
                                  ? "bg-sidebar-accent text-sidebar-primary font-medium"
                                  : "text-sidebar-foreground/70 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
                              )}
                            >
                              {clientesActive && (
                                <span className="absolute left-0 top-1/2 -translate-y-1/2 h-5 w-1 rounded-r-full bg-sidebar-primary" />
                              )}
                              <item.icon className={cn("h-[18px] w-[18px] shrink-0", clientesActive && "text-sidebar-primary")} />
                              <span className="truncate flex-1 text-left">{item.title}</span>
                              <ChevronDown className={cn("h-4 w-4 shrink-0 transition-transform", clientesOpen && "rotate-180")} />
                            </button>
                            {clientesOpen && (
                              <div className="ml-4 pl-3 border-l border-sidebar-border/70 space-y-0.5">
                                {CLIENTES_SUBMENU.map((sub) => {
                                  const subIsActive = subActive(sub.path);
                                  return (
                                    <Link
                                      key={sub.path}
                                      to={sub.path}
                                      onClick={() => setMobileMenuOpen(false)}
                                      className={cn(
                                        "flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] transition-all relative",
                                        subIsActive
                                          ? "bg-sidebar-accent text-sidebar-primary font-medium"
                                          : "text-sidebar-foreground/60 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground",
                                      )}
                                    >
                                      <sub.icon className={cn("h-4 w-4 shrink-0", subIsActive && "text-sidebar-primary")} />
                                      <span className="truncate">{sub.title}</span>
                                    </Link>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      }

                      if (item.path === RH_PATH) {
                        const rhActive = isRhPath(location.pathname);
                        return (
                          <div key={item.path} className="space-y-1">
                            <button
                              type="button"
                              onClick={() => setRhOpen((v) => !v)}
                              aria-expanded={rhOpen}
                              className={cn(
                                "w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-all relative",
                                rhActive
                                  ? "bg-sidebar-accent text-sidebar-primary font-medium"
                                  : "text-sidebar-foreground/70 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
                              )}
                            >
                              {rhActive && (
                                <span className="absolute left-0 top-1/2 -translate-y-1/2 h-5 w-1 rounded-r-full bg-sidebar-primary" />
                              )}
                              <item.icon className={cn("h-[18px] w-[18px] shrink-0", rhActive && "text-sidebar-primary")} />
                              <span className="truncate flex-1 text-left">{item.title}</span>
                              <ChevronDown className={cn("h-4 w-4 shrink-0 transition-transform", rhOpen && "rotate-180")} />
                            </button>
                            {rhOpen && (
                              <div className="ml-4 pl-3 border-l border-sidebar-border/70 space-y-0.5">
                                {rhSubmenu.map((sub) => {
                                  const subIsActive = isRhSubActive(location.pathname, sub.path);
                                  return (
                                    <Link
                                      key={sub.path}
                                      to={sub.path}
                                      onClick={() => setMobileMenuOpen(false)}
                                      className={cn(
                                        "flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] transition-all relative",
                                        subIsActive
                                          ? "bg-sidebar-accent text-sidebar-primary font-medium"
                                          : "text-sidebar-foreground/60 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground",
                                      )}
                                    >
                                      <sub.icon className={cn("h-4 w-4 shrink-0", subIsActive && "text-sidebar-primary")} />
                                      <span className="truncate">{sub.title}</span>
                                    </Link>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      }

                      return (
                        <Link
                          key={item.path}
                          to={item.path}
                          onClick={() => setMobileMenuOpen(false)}
                          className={cn(
                            "flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-all relative",
                            active
                              ? "bg-sidebar-accent text-sidebar-primary font-medium"
                              : "text-sidebar-foreground/70 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground"
                          )}
                        >
                          {active && (
                            <span className="absolute left-0 top-1/2 -translate-y-1/2 h-5 w-1 rounded-r-full bg-sidebar-primary" />
                          )}
                          <item.icon className={cn("h-[18px] w-[18px] shrink-0", active && "text-sidebar-primary")} />
                          <span className="truncate">{item.title}</span>
                          {showBadge && (
                            <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1.5 text-[10px] font-bold text-white">
                              {pendingCount}
                            </span>
                          )}
                        </Link>
                      );
                    })}
                  </div>
                ))}
              </div>

            </nav>

            <div className="shrink-0 p-4 border-t border-sidebar-border bg-sidebar">
              <button
                onClick={toggleTheme}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-sm transition-colors mb-2 text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent"
              >
                {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                <span>{isDark ? t.lightTheme : t.darkTheme}</span>
              </button>
              <Button
                variant="ghost"
                onClick={() => { setMobileMenuOpen(false); handleSignOut(); }}
                className="w-full justify-start text-red-400 hover:text-red-300 hover:bg-red-500/10"
              >
                <LogOut className="h-4 w-4 mr-2" />
                {t.signOut}
              </Button>
            </div>
          </SheetContent>
        </Sheet>

        {/* Mobile Main Content */}
        <main className={cn(
          "flex-1 min-h-0 bg-background",
          location.pathname.startsWith("/cliente/relatorio-gerencial")
            ? "p-0"
            : location.pathname.startsWith("/cliente/pdv/estoque") || location.pathname.startsWith("/cliente/pdv/produtos")
            ? "p-2"
            : "p-4",
          isClientesPath(location.pathname) && "pb-28"
        )}>
          <RouteErrorBoundary>
            <ContractFormEnhancer />
            <Outlet />
          </RouteErrorBoundary>
        </main>
      </div>

      {/* Bottom Navigation - Mobile Only */}
      <nav aria-label="Navegação do aplicativo" className="client-mobile-theme lg:hidden fixed bottom-0 left-0 right-0 z-50 safe-bottom rounded-t-2xl border-t border-border bg-card/95 backdrop-blur-xl shadow-sm">
        <div className="grid grid-cols-5 items-center py-2 px-2 relative">
          {/* Left side items */}
          <Link
            to="/cliente"
            className={cn(
              "flex flex-col items-center gap-1 rounded-xl p-2 text-muted-foreground",
              isActive("/cliente") && location.pathname === "/cliente"
                ? "text-primary"
                : (isDark ? "text-slate-400" : "text-slate-500")
            )}
          >
            <Home className="h-5 w-5" />
            <span className="text-[10px]">Início</span>
          </Link>

          {menuItems.some(item => item.path === "/cliente/financeiro") ? <Link to="/cliente/financeiro" className={cn("flex flex-col items-center gap-1 rounded-xl p-2 text-muted-foreground", isClienteFinanceiroPath(location.pathname) && !isNotasFiscais && "bg-primary/5 text-primary")}><BarChart3 className="h-5 w-5" /><span className="text-[10px]">Financeiro</span></Link> : <button aria-label="Todos os módulos" onClick={() => setMobileMenuOpen(true)} className="flex flex-col items-center gap-1 p-2 text-muted-foreground"><Menu className="h-5 w-5" /><span className="text-[10px]">Menu</span></button>}

          {/* Center floating button - contextual action + fan with app access */}
          {isNotasFiscais ? <Link to="/cliente/financeiro/notas-fiscais" aria-current="page" className="flex flex-col items-center gap-1 rounded-xl bg-primary/5 p-2 text-primary"><FileText className="h-5 w-5" /><span className="whitespace-nowrap text-[10px] font-medium">Notas Fiscais</span></Link> : <div className="relative flex flex-col items-center -mt-4">
            {(() => {
              const path = location.pathname;
              let action: () => void;
              let label = "";
              
              if (path.startsWith("/cliente/despesas")) {
                action = () => window.dispatchEvent(new Event("open-new-expense"));
                label = "Despesa";
              } else if (path.startsWith("/cliente/financeiro")) {
                action = () => setFinanceiroDialogOpen(true);
                label = "Lançamento";
              } else if (path.startsWith("/cliente/solicitacoes")) {
                action = () => setQuickRequestOpen(true);
                label = "Solicitar";
              } else if (path.startsWith("/cliente/pdv")) {
                action = () => navigate("/cliente/pdv?tab=vendas&nova=true");
                label = "Venda";
              } else if (path.startsWith("/cliente/documentos")) {
                action = () => navigate("/cliente/documentos?novo=true");
                label = "Documento";
              } else if (path === "/cliente") {
                action = () => navigate("/cliente/despesas?nova=1");
                label = "Despesa";
              } else {
                action = () => setQuickRequestOpen(true);
                label = "Solicitar";
              }

              const showLavaJato = !!(lavaJatoSettings?.ativo && lavaJatoSettings?.slug && lavaJatoAppUrl);
              const hasFan = showLavaJato;
              const fanOptions = [
                ...(showLavaJato ? [{
                  key: "lavajato",
                  label: lavaJatoSettings?.app_nome?.trim() || "App Lava-Jato",
                  icon: Droplets,
                  run: () => window.open(lavaJatoAppUrl, "_blank", "noopener"),
                }] : []),
                { key: "action", label, icon: Plus, run: action },
              ];

              return (
                <>
                  {appDialOpen && hasFan && (
                    <>
                      <div
                        className="fixed inset-0 z-40"
                        onClick={() => setAppDialOpen(false)}
                      />
                      <div className="absolute bottom-[4.25rem] left-1/2 z-50 flex -translate-x-1/2 flex-col items-center gap-2">
                        {fanOptions.map((opt, i) => (
                          <button
                            key={opt.key}
                            onClick={() => { setAppDialOpen(false); opt.run(); }}
                            className={cn(
                              "flex items-center gap-2 whitespace-nowrap rounded-full border px-4 py-2.5 text-xs font-semibold shadow-lg transition-all animate-in fade-in slide-in-from-bottom-2",
                              isDark
                                ? "bg-[#161b22] border-white/10 text-white hover:bg-[#1f2733]"
                                : "bg-white border-slate-200 text-[#16283f] hover:bg-slate-50"
                            )}
                            style={{ animationDelay: `${i * 40}ms` }}
                          >
                            <opt.icon className="h-4 w-4 shrink-0 text-[#1e3a5f]" />
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                  <button
                    aria-label={`Novo: ${label}`}
                    onClick={() => (hasFan ? setAppDialOpen((v) => !v) : action())}
                    className={cn(
                      "client-mobile-plus relative z-50 transition-transform duration-200",
                      appDialOpen && hasFan && "rotate-45"
                    )}
                  >
                    <Plus className="h-7 w-7" />
                  </button>
                  <span className={cn("text-[10px] mt-1 font-medium", isDark ? "text-slate-400" : "text-slate-500")}>{label}</span>
                </>
              );
            })()}
          </div>}

          {isNotasFiscais && menuItems.some(item => item.path === "/cliente/impostos") ? <Link to="/cliente/impostos" className="flex flex-col items-center gap-1 rounded-xl p-2 text-muted-foreground"><Layers className="h-5 w-5" /><span className="text-[10px]">Impostos</span></Link> : location.pathname.startsWith("/cliente/impostos") ? <Link to="/cliente/impostos" aria-current="page" className="flex flex-col items-center gap-1 rounded-xl bg-primary/5 p-2 text-primary"><Layers className="h-5 w-5" /><span className="text-[10px]">Impostos</span></Link> : location.pathname.startsWith("/cliente/armazem") ? <Link to="/cliente/armazem" aria-current="page" className="flex flex-col items-center gap-1 rounded-xl bg-primary/5 p-2 text-primary"><Warehouse className="h-5 w-5" /><span className="text-[10px]">Armazém</span></Link> : location.pathname.startsWith("/cliente/despesas") ? <Link to="/cliente/despesas" className="flex flex-col items-center gap-1 rounded-xl bg-primary/5 p-2 text-primary"><Wallet className="h-5 w-5" /><span className="text-[10px]">Despesas</span></Link> : menuItems.some(item => item.path === "/cliente/solicitacoes") ? <Link to="/cliente/solicitacoes" className={cn("relative flex flex-col items-center gap-1 rounded-xl p-2 text-muted-foreground", location.pathname.startsWith("/cliente/solicitacoes") && "bg-primary/5 text-primary")}><ClipboardList className="h-5 w-5" /><span className="text-[10px]">Solicitações</span>{unreadSolicitacoes > 0 && <span className="absolute right-2 top-0 h-2 w-2 rounded-full bg-destructive" />}</Link> : <button onClick={() => setChatOpen(true)} className="flex flex-col items-center gap-1 p-2 text-muted-foreground"><MessageSquare className="h-5 w-5" /><span className="text-[10px]">Chat</span></button>}
          <Link to="/cliente/perfil" className={cn("flex flex-col items-center gap-1 rounded-xl p-2 text-muted-foreground", location.pathname.startsWith("/cliente/perfil") && "bg-primary/5 text-primary")}><User className="h-5 w-5" /><span className="text-[10px]">Perfil</span></Link>
        </div>
      </nav>

      {/* Spacer for bottom nav */}
      <div className="lg:hidden h-20" />

      {/* Change Password Modal */}
      <ChangePasswordModal
        open={showPasswordModal}
        onSuccess={() => setShowPasswordModal(false)}
      />

      {/* Quick Request Dialog */}
      <QuickRequestDialog
        open={quickRequestOpen}
        onOpenChange={setQuickRequestOpen}
        onNavigateToFull={() => navigate("/cliente/solicitacoes")}
      />

      {/* Financeiro - Create Transaction Dialog */}
      {selectedCompany?.id && (
        <TransactionCreateDialog
          open={financeiroDialogOpen}
          onOpenChange={setFinanceiroDialogOpen}
          companyId={selectedCompany.id}
        />
      )}


      {/* Floating Chat */}
      <FloatingChat
        open={chatOpen}
        onOpenChange={setChatOpen}
        onNavigateToFull={() => navigate("/cliente/solicitacoes")}
      />

      {/* Motorista esperando - pending deliveries (draggable) */}
      {pendingDeliveries > 0 && (
        <DraggableDeliveryIcon
          pendingDeliveries={pendingDeliveries}
          onClick={() => navigate("/cliente/pdv?tab=entregas")}
        />
      )}

      {/* Floating Progress Bar for Receiving */}
      {isProcessing && (
        <div className={cn(
          "fixed bottom-24 lg:bottom-8 right-4 lg:right-8 z-[60] w-72 p-4 rounded-xl border shadow-xl animate-in slide-in-from-right-full duration-300",
          isDark ? "bg-[#0f0f0f] border-white/10" : "bg-white border-slate-200"
        )}>
          <div className="flex items-center gap-3 mb-2 text-primary">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span className="text-xs font-semibold uppercase tracking-wider">
              Recebimento em progresso
            </span>
          </div>
          
          <div className="space-y-1.5">
            <div className="flex justify-between items-end">
              <span className={cn("text-sm font-medium truncate flex-1 pr-2", isDark ? "text-white" : "text-slate-900")}>
                {purchaseName}
              </span>
              <span className={cn("text-xs font-mono", isDark ? "text-slate-400" : "text-slate-500")}>
                {progress}%
              </span>
            </div>
            
            <Progress value={progress} className="h-2" />
            
            <p className={cn("text-[10px] italic", isDark ? "text-slate-500" : "text-slate-400")}>
              {status || "Processando itens..."}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};


export default ClientLayout;

