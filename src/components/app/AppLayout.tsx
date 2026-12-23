import React, { useState, useEffect, useMemo } from "react";
import { Outlet, useNavigate, useLocation, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { DepartmentProvider, useDepartment } from "@/contexts/DepartmentContext";
import { ExtratoWorkspaceProvider, useExtratoWorkspace } from "@/contexts/ExtratoWorkspaceContext";
import { useTenant, TenantModule } from "@/contexts/TenantContext";
import { useInternalModules } from "@/hooks/useInternalModules";
import { usePendingConversations } from "@/hooks/usePendingConversations";
import { useNotificationSound } from "@/hooks/useNotificationSound";
import { supabase } from "@/integrations/supabase/client";
import DepartmentSelector from "@/components/app/DepartmentSelector";
import { ChangePasswordModal } from "@/components/ChangePasswordModal";
import { RouteErrorBoundary } from "@/components/RouteErrorBoundary";
import AgendaAlert from "@/components/app/AgendaAlert";
import { PendingRequestsFloating } from "@/components/app/PendingRequestsFloating";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import {
  LogOut,
  Users,
  Building2,
  FileText,
  Calculator,
  TrendingUp,
  Settings,
  Shield,
  Menu,
  X,
  LayoutDashboard,
  Briefcase,
  ClipboardList,
  BookOpen,
  
  
  MessageCircle,
  Calendar,
  PanelLeftClose,
  PanelLeft,
  ChevronLeft,
  ChevronRight,
  Moon,
  Sun,
  FileSpreadsheet,
  Minimize2,
  Maximize2,
  FilePlus,
  Wallet,
  Wrench,
  Warehouse,
  ShoppingCart,
  Globe,
  ChevronDown,
} from "lucide-react";
import FinanceiroSidebarMenu from "@/components/app/financeiro/FinanceiroSidebarMenu";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Database } from "@/integrations/supabase/types";
import { useClientTheme } from "@/contexts/ClientThemeContext";
import startcLogo from "@/assets/startc-logo.png";

const SIDEBAR_COLLAPSED_KEY = "sidebar-collapsed";

const INTERNAL_MENU_GROUPS: Array<{ label: string; match: (path: string) => boolean }> = [
  {
    label: "Principal",
    match: (p) => p === "/app/dashboard" || p === "/app/usuarios" || p === "/app/agenda" || p === "/app/conversas" || p === "/app/demandas",
  },
  {
    label: "Gestão",
    match: (p) =>
      p.startsWith("/app/empresas") ||
      p.startsWith("/app/minhas-empresas") ||
      p.startsWith("/app/processual") ||
      p.startsWith("/app/dp") ||
      p.startsWith("/app/fiscal") ||
      p.startsWith("/app/contabil") ||
      p.startsWith("/app/financeiro") ||
      p.startsWith("/app/gestao-financeira-interna"),
  },
  {
    label: "Ferramentas",
    match: (p) => p.startsWith("/app/ferramentas") || p.startsWith("/app/certificados"),
  },
  {
    label: "Sistema",
    match: (p) => p.startsWith("/app/configuracoes") || p.startsWith("/app/integracao-spedy") || p.startsWith("/app/manual") || p.startsWith("/admin"),
  },
];

const groupInternalMenu = <T extends { path: string }>(items: T[]) => {
  const groups: Array<{ label: string; items: T[] }> = [];
  const used = new Set<string>();
  for (const group of INTERNAL_MENU_GROUPS) {
    const matched = items.filter((item) => !used.has(item.path) && group.match(item.path));
    matched.forEach((item) => used.add(item.path));
    if (matched.length > 0) groups.push({ label: group.label, items: matched });
  }
  const rest = items.filter((item) => !used.has(item.path));
  if (rest.length > 0) groups.push({ label: "Outros", items: rest });
  return groups;
};

type DepartmentType = Database["public"]["Enums"]["department_type"];

type MenuItem = {
  icon: typeof Users;
  title: string;
  path: string;
  showBadge?: boolean;
  module?: TenantModule; // Module required for this menu item
};

// Menu items base - visíveis para admin (com módulos associados)
const adminMenuItems: MenuItem[] = [
  { icon: LayoutDashboard, title: "Início", path: "/app/dashboard", module: "dashboard" },
  { icon: Users, title: "Usuários", path: "/app/usuarios" },
  { icon: Building2, title: "Empresas", path: "/app/empresas", module: "clientes" },
  { icon: Calendar, title: "Agenda", path: "/app/agenda", module: "agenda" },
  { icon: MessageCircle, title: "Conversas", path: "/app/conversas", showBadge: true, module: "conversas" },
  { icon: FileText, title: "Processual", path: "/app/processual", module: "processual" },
  { icon: Users, title: "DP", path: "/app/dp", module: "dp" },
  { icon: Calculator, title: "Fiscal", path: "/app/fiscal", module: "fiscal" },
  { icon: BookOpen, title: "Contábil", path: "/app/contabil", module: "contabil" },
  { icon: ClipboardList, title: "Demandas", path: "/app/demandas" },
  { icon: TrendingUp, title: "Financeiro", path: "/app/financeiro", module: "financeiro" },
  { icon: Wallet, title: "Gestão Financeira Interna", path: "/app/gestao-financeira-interna", module: "gestao_financeira" },
  { icon: Shield, title: "Certificados", path: "/app/certificados", module: "certificados" },
  { icon: Wrench, title: "Ferramentas", path: "/app/ferramentas" },
  { icon: Globe, title: "Ferramentas Tributárias", path: "/app/ferramentas/aliquotas-interestaduais" },
  { icon: Settings, title: "Configurações", path: "/app/configuracoes" },
  { icon: BookOpen, title: "Ajuda / Suporte", path: "/app/manual" },
];

// Menu item para super admin
const superAdminMenuItem: MenuItem = { icon: Building2, title: "Escritórios", path: "/admin/escritorios", showBadge: false };

// Menu items fixos para colaboradores (não-admin)
const collaboratorFixedMenuItems: MenuItem[] = [
  { icon: LayoutDashboard, title: "Início", path: "/app/dashboard", module: "dashboard" },
  { icon: Briefcase, title: "Minhas Empresas", path: "/app/minhas-empresas", module: "clientes" },
  { icon: ClipboardList, title: "Demandas", path: "/app/demandas" },
  { icon: Calendar, title: "Agenda", path: "/app/agenda", module: "agenda" },
  { icon: MessageCircle, title: "Conversas", path: "/app/conversas", showBadge: true, module: "conversas" },
  { icon: Wrench, title: "Ferramentas", path: "/app/ferramentas" },
  { icon: Globe, title: "Ferramentas Tributárias", path: "/app/ferramentas/aliquotas-interestaduais" },
];

// Menu items de departamentos - mapeados por tipo (cada depto pode ter múltiplos itens)
const departmentMenuItems: Record<DepartmentType, MenuItem[]> = {
  dp: [{ icon: Users, title: "DP", path: "/app/dp", module: "dp" }],
  fiscal: [{ icon: Calculator, title: "Fiscal", path: "/app/fiscal", module: "fiscal" }],
  contabil: [
    { icon: BookOpen, title: "Contábil", path: "/app/contabil", module: "contabil" },
  ],
  financeiro: [
    { icon: TrendingUp, title: "Financeiro", path: "/app/financeiro", module: "financeiro" },
    { icon: Wallet, title: "Gestão Financeira Interna", path: "/app/gestao-financeira-interna", module: "gestao_financeira" },
  ],
  processual: [{ icon: FileText, title: "Processual", path: "/app/processual", module: "processual" }],
};

const AppLayoutContent = () => {
  const { user, profile, roles, loading, signOut, isAdmin, isSuperAdmin } = useAuth();
  const { userDepartments, loading: deptLoading } = useDepartment();
  const { tenant, loading: tenantLoading } = useTenant();
  const { modules: userEnabledModules, loading: modulesLoading } = useInternalModules();
  const { data: pendingConversations = 0 } = usePendingConversations();
  useNotificationSound(pendingConversations);
  const navigate = useNavigate();
  const location = useLocation();
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [financeiroOpen, setFinanceiroOpen] = useState(() => location.pathname.startsWith("/app/financeiro"));

  useEffect(() => {
    if (location.pathname.startsWith("/app/financeiro")) setFinanceiroOpen(true);
  }, [location.pathname]);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    const saved = localStorage.getItem(SIDEBAR_COLLAPSED_KEY);
    return saved === null ? true : saved === "true";
  });
  const { isDark, toggleTheme: toggleDarkMode } = useClientTheme();

  const toggleSidebarCollapsed = () => {
    setSidebarCollapsed(prev => {
      const newValue = !prev;
      localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(newValue));
      return newValue;
    });
  };

  // Fetch office logo
  const { data: officeLogo } = useQuery({
    queryKey: ["office-logo", profile?.tenant_id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("office_settings")
        .select("value")
        .eq("key", "office_logo_url")
        .single();
      if (error) return null;
      return data?.value || null;
    },
  });

  // User-level enabled modules (configured in Usuários → módulos habilitados)
  const userModules = ((profile as any)?.modulos_habilitados as string[] | null) || null;

  // The menu is now built primarily from the enabled modules catalogue
  const menuItems = useMemo(() => {
    if (modulesLoading) return [];
    
    // We map the enabled internal modules to MenuItem format.
    // Submódulos (ex.: ferramentas) não aparecem no menu lateral.
    return userEnabledModules.filter(mod => !mod.parent || mod.id === "integracao-spedy").map(mod => ({
      icon: mod.icon,
      title: mod.label,
      path: mod.path,
      showBadge: mod.id === 'conversas'
    }));
  }, [userEnabledModules, modulesLoading]);

  useEffect(() => {
    if (!loading && !user) {
      // Save the current path to redirect back after login
      if (location.pathname !== "/auth") {
        sessionStorage.setItem("redirectPath", location.pathname + location.search);
      }
      navigate("/auth");
    }
  }, [user, loading, navigate, location]);

  useEffect(() => {
    if (profile?.must_change_password) {
      setShowPasswordModal(true);
    }
  }, [profile]);

  const handleSignOut = async () => {
    try {
      await signOut();
      navigate("/auth", { replace: true });
    } catch (error) {
      console.error("Error signing out:", error);
      // Even if signOut fails, try to navigate to auth
      navigate("/auth", { replace: true });
    }
  };

  if (loading || deptLoading || tenantLoading || modulesLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-background gap-4">
        <div className="animate-pulse text-muted-foreground">Carregando...</div>
        {(loading || deptLoading || tenantLoading || modulesLoading) && (
          <Button 
            variant="ghost" 
            size="sm" 
            onClick={handleSignOut}
            className="text-muted-foreground/50 hover:text-muted-foreground"
          >
            <LogOut className="h-4 w-4 mr-2" />
            Sair e tentar novamente
          </Button>
        )}
      </div>
    );
  }

  if (!user) return null;

  return (
    <TooltipProvider delayDuration={0}>
      <div className="min-h-screen bg-[linear-gradient(135deg,hsl(var(--background))_0%,hsl(214_35%_90%)_100%)] flex">
        {/* Sidebar - Desktop */}
        <aside className={cn(
          "hidden lg:flex flex-col relative bg-sidebar text-sidebar-foreground transition-all duration-300 shadow-2xl shadow-slate-900/10",
          sidebarCollapsed ? "w-16" : "w-64"
        )}>
          {/* Botão seta para abrir/fechar o menu (centro da borda direita) */}
          <button
            type="button"
            onClick={toggleSidebarCollapsed}
            aria-label={sidebarCollapsed ? "Abrir menu lateral" : "Fechar menu lateral"}
            title={sidebarCollapsed ? "Abrir menu" : "Fechar menu"}
            className="absolute -right-3 top-1/2 -translate-y-1/2 z-50 flex h-6 w-6 items-center justify-center rounded-full border border-sidebar-border bg-sidebar text-sidebar-foreground/70 shadow-md transition-all duration-200 hover:bg-sidebar-accent hover:text-sidebar-primary hover:scale-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-primary"
          >
            {sidebarCollapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronLeft className="h-3.5 w-3.5" />}
          </button>
          {/* Logo */}
          <div className={cn("p-4 border-b border-sidebar-border flex items-center", sidebarCollapsed ? "justify-center" : "gap-3")}>
            <Link to="/app" className="flex items-center gap-3 min-w-0">
              <div className="h-10 w-10 rounded-xl bg-sidebar-primary/10 border border-sidebar-primary/20 flex items-center justify-center shrink-0 overflow-hidden">
                <img
                  src={officeLogo || startcLogo}
                  alt="Gestor Routiner"
                  className="h-8 w-8 object-contain"
                />
              </div>
              {!sidebarCollapsed && (
                <div className="min-w-0">
                  <h1 className="font-display text-base font-bold leading-tight truncate">
                    Gestor <span className="text-sidebar-primary">Routiner</span>
                  </h1>
                  <p className="text-[10px] uppercase tracking-wider text-sidebar-foreground/50">Gestão Contábil</p>
                </div>
              )}
            </Link>
          </div>

          {/* Navigation */}
          <nav className="flex-1 overflow-y-auto p-2 space-y-4" style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}>
            {groupInternalMenu(menuItems).map((group) => (
              <div key={group.label} className="space-y-1">
                {!sidebarCollapsed ? (
                  <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-sidebar-foreground/40">
                    {group.label}
                  </p>
                ) : (
                  <div className="mx-2 mb-1 border-t border-sidebar-border/60" />
                )}
                {group.items.map((item) => {
                  const isActive = location.pathname === item.path ||
                    (item.path !== "/app" && location.pathname.startsWith(item.path));
                  const showBadge = item.showBadge && pendingConversations > 0;
                  const isFinanceiro = item.path === "/app/financeiro";

                  // Financeiro: item com submenu expansível (mesmo comportamento de Clientes)
                  if (isFinanceiro) {
                    if (sidebarCollapsed) {
                      return (
                        <Tooltip key={item.path}>
                          <TooltipTrigger asChild>
                            <button
                              type="button"
                              aria-label="Expandir Financeiro"
                              onClick={() => {
                                setSidebarCollapsed(false);
                                localStorage.setItem(SIDEBAR_COLLAPSED_KEY, "false");
                                setFinanceiroOpen(true);
                              }}
                              className={cn(
                                "flex items-center justify-center px-2 py-3 mx-1 rounded-xl transition-all relative group",
                                isActive
                                  ? "bg-sidebar-accent text-sidebar-primary font-medium shadow-sm"
                                  : "text-sidebar-foreground/70 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground"
                              )}
                              style={{ width: "calc(100% - 0.5rem)" }}
                            >
                              <item.icon className={cn("h-[18px] w-[18px] transition-transform group-hover:scale-105", isActive && "text-sidebar-primary")} />
                            </button>
                          </TooltipTrigger>
                          <TooltipContent side="right">Financeiro</TooltipContent>
                        </Tooltip>
                      );
                    }
                    return (
                      <div key={item.path} className="space-y-1">
                        <button
                          type="button"
                          onClick={() => setFinanceiroOpen((v) => !v)}
                          aria-expanded={financeiroOpen}
                          className={cn(
                            "w-full flex items-center gap-3 text-sm transition-all relative group px-3 py-2.5 mx-1 rounded-xl",
                            isActive
                              ? "bg-sidebar-accent text-sidebar-primary font-medium shadow-sm"
                              : "text-sidebar-foreground/70 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground"
                          )}
                          style={{ width: "calc(100% - 0.5rem)" }}
                        >
                          {isActive && (
                            <span className="absolute left-0 top-1/2 -translate-y-1/2 h-5 w-1 rounded-r-full bg-sidebar-primary" />
                          )}
                          <item.icon className={cn("h-[18px] w-[18px] shrink-0 transition-transform group-hover:scale-105", isActive && "text-sidebar-primary")} />
                          <span className="flex-1 truncate text-left">{item.title}</span>
                          <ChevronDown className={cn("h-4 w-4 shrink-0 transition-transform", financeiroOpen && "rotate-180")} />
                        </button>
                        {financeiroOpen && <FinanceiroSidebarMenu />}
                      </div>
                    );
                  }

                  const linkContent = (
                    <Link
                      key={item.path}
                      to={item.path}
                      className={cn(
                        "flex items-center gap-3 rounded-xl transition-all relative group",
                        sidebarCollapsed ? "justify-center px-2 py-3 mx-1" : "px-3 py-2.5 mx-1",
                        isActive
                          ? "bg-sidebar-accent text-sidebar-primary font-medium shadow-sm"
                          : "text-sidebar-foreground/70 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground"
                      )}
                    >
                      {isActive && !sidebarCollapsed && (
                        <span className="absolute left-0 top-1/2 -translate-y-1/2 h-5 w-1 rounded-r-full bg-sidebar-primary" />
                      )}
                      <div className="relative shrink-0">
                        <item.icon className={cn("h-[18px] w-[18px] transition-transform group-hover:scale-105", isActive && "text-sidebar-primary")} />
                        {showBadge && sidebarCollapsed && (
                          <span className="absolute -top-1 -right-1 h-2.5 w-2.5 bg-destructive rounded-full border-2 border-sidebar" />
                        )}
                      </div>
                      {!sidebarCollapsed && (
                        <>
                          <span className="flex-1 truncate text-sm">{item.title}</span>
                          {showBadge && (
                            <Badge variant="destructive" className="h-5 min-w-5 flex items-center justify-center text-[10px] px-1.5">
                              {pendingConversations > 99 ? "99+" : pendingConversations}
                            </Badge>
                          )}
                        </>
                      )}
                    </Link>
                  );

                  if (sidebarCollapsed) {
                    return (
                      <Tooltip key={item.path}>
                        <TooltipTrigger asChild>
                          {linkContent}
                        </TooltipTrigger>
                        <TooltipContent side="right" className="flex items-center gap-2">
                          {item.title}
                          {showBadge && (
                            <Badge variant="destructive" className="h-5 min-w-5 flex items-center justify-center text-xs px-1.5">
                              {pendingConversations > 99 ? "99+" : pendingConversations}
                            </Badge>
                          )}
                        </TooltipContent>
                      </Tooltip>
                    );
                  }

                  return linkContent;
                })}
              </div>
            ))}
          </nav>

          {/* Dark Mode Toggle */}
          <div className="p-2">
            {sidebarCollapsed ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={toggleDarkMode}
                    className="w-full text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent"
                  >
                    {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="right">{isDark ? "Modo claro" : "Modo escuro"}</TooltipContent>
              </Tooltip>
            ) : (
              <Button
                variant="ghost"
                size="sm"
                onClick={toggleDarkMode}
                className="w-full justify-start text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent"
              >
                {isDark ? <Sun className="h-4 w-4 mr-2" /> : <Moon className="h-4 w-4 mr-2" />}
                {isDark ? "Modo claro" : "Modo escuro"}
              </Button>
            )}
          </div>

          {/* Toggle Button */}
          <div className="p-2 border-t border-sidebar-border">
            <Button
              variant="ghost"
              size="sm"
              onClick={toggleSidebarCollapsed}
              className={cn(
                "w-full text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent",
                sidebarCollapsed ? "justify-center px-2" : "justify-start"
              )}
            >
              {sidebarCollapsed ? (
                <PanelLeft className="h-4 w-4" />
              ) : (
                <>
                  <PanelLeftClose className="h-4 w-4 mr-2" />
                  Recolher menu
                </>
              )}
            </Button>
          </div>

          {/* User Info */}
          <div className="p-4 border-t border-sidebar-border">
            {sidebarCollapsed ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="flex justify-center">
                    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-sidebar-accent text-sidebar-primary font-semibold cursor-default">
                      {profile?.full_name?.[0] || profile?.email?.[0] || "U"}
                    </div>
                  </div>
                </TooltipTrigger>
                <TooltipContent side="right">
                  <p>{profile?.full_name || profile?.email}</p>
                  {isAdmin && <p className="text-xs text-muted-foreground">Admin</p>}
                </TooltipContent>
              </Tooltip>
            ) : (
              <div className="flex items-center gap-3 mb-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-sidebar-accent text-sidebar-primary font-semibold flex-shrink-0">
                  {profile?.full_name?.[0] || profile?.email?.[0] || "U"}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{profile?.full_name || profile?.email}</p>
                  <div className="flex items-center gap-1">
                    {isAdmin && (
                      <span className="inline-flex items-center gap-1 text-xs text-sidebar-primary">
                        <Shield className="h-3 w-3" />
                        Admin
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}
            {sidebarCollapsed ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button 
                    variant="ghost" 
                    size="icon"
                    onClick={handleSignOut}
                    className="w-full mt-2 text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent"
                  >
                    <LogOut className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="right">Sair</TooltipContent>
              </Tooltip>
            ) : (
              <Button 
                variant="ghost" 
                size="sm" 
                onClick={handleSignOut}
                className="w-full justify-start text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent"
              >
                <LogOut className="h-4 w-4 mr-2" />
                Sair
              </Button>
            )}
          </div>
        </aside>

      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div 
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Mobile Sidebar */}
      <aside className={cn(
        "fixed inset-y-0 left-0 z-50 w-64 bg-sidebar text-sidebar-foreground transform transition-transform duration-200 lg:hidden",
        sidebarOpen ? "translate-x-0" : "-translate-x-full"
      )}>
        <div className="p-4 border-b border-sidebar-border flex items-center justify-between">
          <Link to="/app" className="flex items-center gap-3" onClick={() => setSidebarOpen(false)}>
            <div className="h-10 w-10 rounded-xl bg-sidebar-primary/10 border border-sidebar-primary/20 flex items-center justify-center shrink-0 overflow-hidden">
              <img
                src={officeLogo || startcLogo}
                alt="Gestor Routiner"
                className="h-8 w-8 object-contain"
              />
            </div>
            <div>
              <h1 className="font-display text-base font-bold leading-tight">
                Gestor <span className="text-sidebar-primary">Routiner</span>
              </h1>
              <p className="text-[10px] uppercase tracking-wider text-sidebar-foreground/50">Gestão Contábil</p>
            </div>
          </Link>
          <Button variant="ghost" size="icon" onClick={() => setSidebarOpen(false)} className="text-sidebar-foreground">
            <X className="h-5 w-5" />
          </Button>
        </div>

        <nav className="flex-1 overflow-y-auto p-4 space-y-4">
          {groupInternalMenu(menuItems).map((group) => (
            <div key={group.label} className="space-y-1">
              <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-sidebar-foreground/40">
                {group.label}
              </p>
              {group.items.map((item) => {
                const isActive = location.pathname === item.path ||
                  (item.path !== "/app" && location.pathname.startsWith(item.path));
                const showBadge = item.showBadge && pendingConversations > 0;
                const isFinanceiroMobile = item.path === "/app/financeiro";
                return (
                  <div key={item.path}>
                    <Link
                      to={item.path}
                      onClick={(e) => {
                        if (isFinanceiroMobile) {
                          e.preventDefault();
                          setFinanceiroOpen((v) => !v);
                          return;
                        }
                        setSidebarOpen(false);
                      }}
                      className={cn(
                        "flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all relative",
                        isActive
                          ? "bg-sidebar-accent text-sidebar-primary font-medium"
                          : "text-sidebar-foreground/70 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground"
                      )}
                    >
                      {isActive && (
                        <span className="absolute left-0 top-1/2 -translate-y-1/2 h-5 w-1 rounded-r-full bg-sidebar-primary" />
                      )}
                      <item.icon className={cn("h-[18px] w-[18px] shrink-0", isActive && "text-sidebar-primary")} />
                      <span className="flex-1 truncate text-sm">{item.title}</span>
                      {showBadge && (
                        <Badge variant="destructive" className="h-5 min-w-5 flex items-center justify-center text-[10px] px-1.5">
                          {pendingConversations > 99 ? "99+" : pendingConversations}
                        </Badge>
                      )}
                      {isFinanceiroMobile && (
                        <ChevronDown
                          className={cn("h-4 w-4 shrink-0 transition-transform", financeiroOpen && "rotate-180")}
                        />
                      )}
                    </Link>
                    {isFinanceiroMobile && financeiroOpen && (
                      <FinanceiroSidebarMenu onNavigate={() => setSidebarOpen(false)} />
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </nav>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header - Mobile */}
        <header className="lg:hidden sticky top-0 z-30 bg-sidebar text-sidebar-foreground border-b border-sidebar-border">
          <div className="flex items-center justify-between px-4 py-3">
            <Button variant="ghost" size="icon" onClick={() => setSidebarOpen(true)} className="text-sidebar-foreground">
              <Menu className="h-5 w-5" />
            </Button>
            <Link to="/app" className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-lg bg-sidebar-primary/10 border border-sidebar-primary/20 flex items-center justify-center shrink-0 overflow-hidden">
                <img
                  src={officeLogo || startcLogo}
                  alt="Gestor Routiner"
                  className="h-6 w-6 object-contain"
                />
              </div>
              <span className="font-display font-bold">Gestor <span className="text-sidebar-primary">Routiner</span></span>
            </Link>
            <Button variant="ghost" size="icon" onClick={handleSignOut} className="text-sidebar-foreground">
              <LogOut className="h-5 w-5" />
            </Button>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 lg:p-6">
          <RouteErrorBoundary>
            <Outlet />
          </RouteErrorBoundary>
        </main>
      </div>

      {/* Change Password Modal */}
      <ChangePasswordModal 
        open={showPasswordModal} 
        onSuccess={() => setShowPasswordModal(false)} 
      />

      {/* Solicitações pendentes (flutuante) */}
      <PendingRequestsFloating />

      {/* Agenda Alert */}
      <AgendaAlert />

      {/* Floating Extrato Workspace */}
      <FloatingExtratoWorkspace />
    </div>
    </TooltipProvider>
  );
};

const LazyExtratoWorkspace = React.lazy(() => import("@/components/app/financeiro/ExtratoWorkspace"));

function FloatingExtratoWorkspace() {
  const { workspaces, activeWorkspaceId, closeWorkspace, setActiveWorkspace, minimizeWorkspace, updateCompetenceId, resetWorkspaceData } = useExtratoWorkspace();
  const [workspaceKeys, setWorkspaceKeys] = useState<Record<string, number>>({});

  const handleNewAnalysis = (id: string) => {
    resetWorkspaceData(id);
    setWorkspaceKeys(prev => ({ ...prev, [id]: (prev[id] || 0) + 1 }));
  };

  if (workspaces.length === 0) return null;

  return (
    <>
      {/* Minimized pills - show all workspaces as small buttons at bottom */}
      {workspaces.length > 0 && (
        <div className="fixed bottom-4 right-4 z-50 flex flex-col-reverse gap-2 items-end">
          {workspaces
            .filter(ws => ws.id !== activeWorkspaceId)
            .map(ws => (
              <Button
                key={ws.id}
                onClick={() => setActiveWorkspace(ws.id)}
                className="shadow-2xl gap-2 bg-primary text-primary-foreground hover:bg-primary/90 rounded-full px-4 py-2.5 h-auto text-xs"
              >
                <FileSpreadsheet className="h-4 w-4" />
                <span className="font-medium max-w-[160px] truncate">{ws.companyName}</span>
                <Maximize2 className="h-3.5 w-3.5 ml-1" />
                <button
                  onClick={(e) => { e.stopPropagation(); closeWorkspace(ws.id); }}
                  className="ml-1 rounded-full hover:bg-white/20 p-0.5"
                >
                  <X className="h-3 w-3" />
                </button>
              </Button>
            ))}
        </div>
      )}

      {/* Active maximized workspace */}
      {activeWorkspaceId && workspaces.find(ws => ws.id === activeWorkspaceId) && (() => {
        const ws = workspaces.find(w => w.id === activeWorkspaceId)!;
        const wKey = workspaceKeys[ws.id] || 0;
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
            <div className="relative flex h-full max-h-[92vh] w-full max-w-[95vw] min-h-0 flex-col overflow-hidden rounded-xl border bg-background shadow-2xl">
              <div className="flex items-center justify-between border-b bg-muted/50 px-4 py-2 shrink-0">
                <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                  <FileSpreadsheet className="h-4 w-4 text-primary" />
                  Análise de Extrato — {ws.companyName}
                </div>
                <div className="flex items-center gap-1">
                  <Button variant="ghost" size="sm" className="h-7 text-xs gap-1" onClick={() => handleNewAnalysis(ws.id)} title="Analisar outro extrato">
                    <FilePlus className="h-3.5 w-3.5" />
                    Nova Análise
                  </Button>
                  <Button variant="ghost" size="icon" className="h-7 w-7" onClick={minimizeWorkspace} title="Minimizar">
                    <Minimize2 className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive" onClick={() => closeWorkspace(ws.id)} title="Fechar">
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              </div>
              <div className="flex min-h-0 flex-1 overflow-hidden">
                <React.Suspense fallback={<div className="flex h-full items-center justify-center"><span className="animate-spin">⏳</span></div>}>
                  <LazyExtratoWorkspace
                    key={`${ws.id}-${wKey}`}
                    companyId={ws.companyId}
                    companyName={ws.companyName}
                    competencia={ws.competencia}
                    competences={ws.competences}
                    selectedCompetenceId={ws.selectedCompetenceId}
                    onCompetenceChange={(cId) => updateCompetenceId(ws.id, cId)}
                    onBack={() => closeWorkspace(ws.id)}
                  />
                </React.Suspense>
              </div>
            </div>
          </div>
        );
      })()}
    </>
  );
}

// Wrapper component para fornecer o DepartmentProvider
const AppLayout = () => {
  return (
    <DepartmentProvider>
      <ExtratoWorkspaceProvider>
        <AppLayoutContent />
      </ExtratoWorkspaceProvider>
    </DepartmentProvider>
  );
};

export default AppLayout;
