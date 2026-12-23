import { LayoutDashboard, Calendar, MessageCircle, ClipboardList, Building2, BookOpen, FileText, Users, Calculator, TrendingUp, Wallet, Shield, Wrench, Globe, Settings, Briefcase, type LucideIcon, Search, Database, ArrowLeftRight, Percent, FilePlus, Rocket, Scale, Landmark, MessagesSquare, Plug } from "lucide-react";
import { TenantModule } from "@/contexts/TenantContext";

export type InternalModuleGroup = "Geral" | "Departamentos" | "Gestão" | "Ferramentas" | "Administração";

export interface InternalModule {
  id: string;
  label: string;
  icon: LucideIcon;
  path: string;
  group: InternalModuleGroup;
  /** Quando definido, o item não aparece no menu lateral: fica dentro do módulo pai. */
  parent?: string;
  module?: TenantModule; // Matches context-level tenant module if applicable
  isSensitive?: boolean;
  relatedRoutes?: string[]; // Wildcards for route guarding
}

export const INTERNAL_MODULES: InternalModule[] = [
  // Geral
  { id: "dashboard", label: "Início", icon: LayoutDashboard, path: "/app/dashboard", group: "Geral", module: "dashboard" },
  { id: "agenda", label: "Agenda", icon: Calendar, path: "/app/agenda", group: "Geral", module: "agenda" },
  { id: "conversas", label: "Conversas", icon: MessageCircle, path: "/app/conversas", group: "Geral", module: "conversas" },
  { id: "demandas", label: "Demandas", icon: ClipboardList, path: "/app/demandas", group: "Geral" },
  { id: "minhas-empresas", label: "Minhas Empresas", icon: Briefcase, path: "/app/minhas-empresas", group: "Geral", module: "clientes" },
  { id: "manual", label: "Manual", icon: BookOpen, path: "/app/manual", group: "Geral" },

  // Departamentos
  { id: "processual", label: "Processual", icon: FileText, path: "/app/processual", group: "Departamentos", module: "processual" },
  { id: "fiscal", label: "Fiscal", icon: Calculator, path: "/app/fiscal", group: "Departamentos", module: "fiscal" },
  { id: "central-sefaz", label: "Central SEFAZ", icon: Landmark, path: "/app/central-sefaz", group: "Departamentos", module: "fiscal" },
  { id: "contabil", label: "Contábil", icon: BookOpen, path: "/app/contabil", group: "Departamentos", module: "contabil" },
  { id: "dp", label: "DP", icon: Users, path: "/app/dp", group: "Departamentos", module: "dp" },
  { id: "financeiro", label: "Financeiro", icon: TrendingUp, path: "/app/financeiro", group: "Departamentos", module: "financeiro" },

  // Gestão
  { id: "empresas", label: "Empresas/Clientes", icon: Building2, path: "/app/empresas", group: "Gestão", module: "clientes" },
  { id: "certificados", label: "Certificados", icon: Shield, path: "/app/certificados", group: "Gestão", module: "certificados" },
  { id: "gestao-financeira", label: "Gestão Financeira Interna", icon: Wallet, path: "/app/gestao-financeira-interna", group: "Gestão", module: "gestao_financeira" },
  { id: "central-mensagens", label: "Central de Mensagens", icon: MessagesSquare, path: "/app/mensagens", group: "Gestão" },

  // Ferramentas
  { id: "ferramentas", label: "Ferramentas", icon: Wrench, path: "/app/ferramentas", group: "Ferramentas" },
  { id: "consulta-ncm", label: "Consulta NCM", icon: Search, path: "/app/ferramentas/consulta-ncm", group: "Ferramentas", parent: "ferramentas" },
  { id: "base-ncm", label: "Base de dados NCM", icon: Database, path: "/app/ferramentas/consulta-ncm/base", group: "Ferramentas", parent: "ferramentas" },
  { id: "aliquotas", label: "Alíquotas Interestaduais", icon: Globe, path: "/app/ferramentas/aliquotas-interestaduais", group: "Ferramentas", parent: "ferramentas" },
  { id: "reducao-base", label: "Redução de Base", icon: Percent, path: "/app/ferramentas/reducao-base", group: "Ferramentas", parent: "ferramentas" },
  { id: "proposta-servico", label: "Proposta de Serviço", icon: FilePlus, path: "/app/ferramentas/proposta-servico", group: "Ferramentas", parent: "ferramentas" },
  { id: "viabilidade", label: "Viabilidade", icon: Rocket, path: "/app/viabilidade", group: "Ferramentas", parent: "ferramentas" },
  { id: "rescisao", label: "Cálculo de Rescisão", icon: Scale, path: "/app/ferramentas/rescisao", group: "Ferramentas", parent: "ferramentas" },

  // Administração
  { id: "usuarios", label: "Usuários", icon: Users, path: "/app/usuarios", group: "Administração", isSensitive: true },
  { id: "configuracoes", label: "Configurações", icon: Settings, path: "/app/configuracoes", group: "Administração", isSensitive: true },
  { id: "integracao-spedy", label: "Integração Spedy", icon: Plug, path: "/app/integracao-spedy", group: "Administração", parent: "configuracoes" },
  { id: "escritorios", label: "Escritórios", icon: Building2, path: "/admin/escritorios", group: "Administração", isSensitive: true },
];

export const MODULE_GROUPS: InternalModuleGroup[] = ["Geral", "Departamentos", "Gestão", "Ferramentas", "Administração"];
