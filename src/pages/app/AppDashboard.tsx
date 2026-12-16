import { normalizeTaskTitle } from "@/lib/competenceTasks";
import { isClienteAtivoNaCompetencia } from "@/lib/cliente-desde";
import { useState, useMemo } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useDepartment } from "@/contexts/DepartmentContext";
import { useTenant, TenantModule } from "@/contexts/TenantContext";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { 
  Users, 
  Building2, 
  FileText, 
  TrendingUp,
  Settings,
  ArrowRight,
  Gavel,
  Receipt,
  BookOpen,
  UserCheck,
  Calendar,
  MessageSquare,
  Key,
  Briefcase,
  Factory,
  Layers,
  CheckCircle2,
  AlertTriangle,
  Clock,
  LucideIcon,
  LayoutDashboard,
  Wrench,
  BarChart3,
  Activity
} from "lucide-react";
import { Database } from "@/integrations/supabase/types";
import { OfficeDashboard, type DashboardObligation } from "@/components/app/dashboard/OfficeDashboard";
import { dueDate } from "@/lib/office-dashboard-rules";
import { MonthYearPicker } from "@/components/cliente/MonthYearPicker";

type DepartmentType = Database["public"]["Enums"]["department_type"];

interface ModuleItem {
  icon: LucideIcon;
  title: string;
  description: string;
  path: string;
  color: string;
  bgColor: string;
  module?: TenantModule;
  superAdminOnly?: boolean;
}

const isCompanyDepartmentEnabled = (
  company: { configuracoes?: Record<string, boolean> | null } | null | undefined,
  department: string | null | undefined,
) => {
  if (!department) return true;
  return company?.configuracoes?.[`${department}_habilitado`] !== false;
};

const adminModules: ModuleItem[] = [
  
  { icon: Building2, title: "Escritórios", description: "Gestão de escritórios e licenciamento", path: "/admin/escritorios", color: "text-indigo-600", bgColor: "bg-indigo-600/10", superAdminOnly: true },
  { icon: Users, title: "Usuários", description: "Gerenciar usuários internos e clientes", path: "/app/usuarios", color: "text-blue-500", bgColor: "bg-blue-500/10" },
  { icon: Building2, title: "Empresas", description: "Cadastro e gestão de empresas clientes", path: "/app/empresas", color: "text-emerald-500", bgColor: "bg-emerald-500/10", module: "clientes" },
  { icon: Calendar, title: "Agenda", description: "Eventos e compromissos do escritório", path: "/app/agenda", color: "text-cyan-500", bgColor: "bg-cyan-500/10", module: "agenda" },
  { icon: MessageSquare, title: "Conversas", description: "Chat e solicitações de clientes", path: "/app/conversas", color: "text-pink-500", bgColor: "bg-pink-500/10", module: "conversas" },
  { icon: FileText, title: "Processual", description: "Ciclo de vida legal e documentos", path: "/app/processual", color: "text-purple-500", bgColor: "bg-purple-500/10", module: "processual" },
  { icon: UserCheck, title: "DP", description: "Departamento Pessoal e folha", path: "/app/dp", color: "text-teal-500", bgColor: "bg-teal-500/10", module: "dp" },
  { icon: Receipt, title: "Fiscal", description: "Rotinas fiscais e tributárias", path: "/app/fiscal", color: "text-orange-500", bgColor: "bg-orange-500/10", module: "fiscal" },
  { icon: BookOpen, title: "Contábil", description: "Fechamento contábil e DRE", path: "/app/contabil", color: "text-indigo-500", bgColor: "bg-indigo-500/10", module: "contabil" },
  { icon: TrendingUp, title: "Financeiro", description: "Conciliação e relatórios financeiros", path: "/app/financeiro", color: "text-green-500", bgColor: "bg-green-500/10", module: "financeiro" },
  
  { icon: Wrench, title: "Ferramentas", description: "Calculadoras e estudos tributários", path: "/app/ferramentas", color: "text-rose-500", bgColor: "bg-rose-500/10" },
  { icon: Settings, title: "Configurações", description: "Ajustes gerais do sistema", path: "/app/configuracoes", color: "text-gray-500", bgColor: "bg-gray-500/10" },
];

const departmentModules: Record<DepartmentType, ModuleItem> = {
  processual: { icon: Gavel, title: "Processual", description: "Ciclo de vida legal e documentos", path: "/app/processual", color: "text-purple-500", bgColor: "bg-purple-500/10", module: "processual" },
  fiscal: { icon: Receipt, title: "Fiscal", description: "Rotinas fiscais e tributárias", path: "/app/fiscal", color: "text-orange-500", bgColor: "bg-orange-500/10", module: "fiscal" },
  contabil: { icon: BookOpen, title: "Contábil", description: "Fechamento contábil e DRE", path: "/app/contabil", color: "text-indigo-500", bgColor: "bg-indigo-500/10", module: "contabil" },
  dp: { icon: UserCheck, title: "DP", description: "Departamento Pessoal e folha", path: "/app/dp", color: "text-teal-500", bgColor: "bg-teal-500/10", module: "dp" },
  financeiro: { icon: TrendingUp, title: "Financeiro", description: "Conciliação e relatórios financeiros", path: "/app/financeiro", color: "text-green-500", bgColor: "bg-green-500/10", module: "financeiro" },
};

const ProgressRow = ({ 
  nome, 
  concluido, 
  total, 
  missingCompanies = [] 
}: { 
  nome: string; 
  concluido: number; 
  total: number;
  missingCompanies?: string[];
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const pct = total > 0 ? Math.round((concluido / total) * 100) : 0;
  const isComplete = concluido === total && total > 0;
  const hasProgress = concluido > 0;

  return (
    <div 
      className="py-3 px-2 cursor-pointer hover:bg-primary/5 rounded-lg transition-all border border-transparent hover:border-primary/20 group"
      onClick={() => setIsOpen(!isOpen)}
    >
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-sm font-medium text-foreground truncate">{nome}</span>
          <div className={`transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}>
            <ArrowRight className="h-3 w-3 text-muted-foreground rotate-90" />
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {isComplete ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          ) : hasProgress ? (
            <Clock className="h-4 w-4 text-amber-500" />
          ) : (
            <AlertTriangle className="h-4 w-4 text-muted-foreground/50" />
          )}
          <span className={`text-sm font-bold tabular-nums ${isComplete ? 'text-emerald-600' : 'text-foreground'}`}>
            {concluido}
          </span>
          <span className="text-xs text-muted-foreground">/ {total}</span>
        </div>
      </div>
      <Progress value={pct} className="h-2" />
      
      {isOpen && (
        <div className="mt-3 pt-3 border-t border-border/50 space-y-2 animate-in fade-in slide-in-from-top-1 duration-200">
          {missingCompanies.length > 0 ? (
            <>
              <p className="text-[10px] font-bold text-destructive uppercase tracking-wider">Empresas Pendentes:</p>
              <div className="grid grid-cols-1 gap-1.5">
                {missingCompanies.map((company, idx) => (
                  <div key={idx} className="flex items-center gap-2 text-[11px] text-muted-foreground">
                    <span className="w-1 h-1 rounded-full bg-destructive/50" />
                    <span className="truncate">{company}</span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="flex items-center gap-2 text-[11px] text-emerald-600 font-medium">
              <CheckCircle2 className="h-3 w-3" />
              <span>Todas as empresas entregaram esta obrigação!</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

const AppDashboard = () => {
  const { profile, roles, isAdmin, isSuperAdmin } = useAuth();
  const { userDepartments } = useDepartment();
  const { tenant, hasModule } = useTenant();
  const [isPendingModalOpen, setIsPendingModalOpen] = useState(false);
  const [selectedCompetence, setSelectedCompetence] = useState<string>(() => new Date().toISOString().slice(0, 7));
  const [pickerOpen, setPickerOpen] = useState(false);

  const { data: activityCounts } = useQuery({
    queryKey: ["company-activity-counts", isSuperAdmin, profile?.tenant_id],
    queryFn: async () => {
      let query = (supabase
        .from("companies")
        .select("tipo_atividade")
        .eq("status", "ativo") as any);
      
      const isSuper = roles.includes("super_admin");
      
      // Se NÃO for super admin, filtra pelo tenant_id do usuário
      if (!isSuper && profile?.tenant_id) {
        query = query.eq("tenant_id", profile.tenant_id);
      }

      const { data, error } = await query;
      if (error) throw error;
      const counts = { comercio: 0, servico: 0, industria: 0, mista: 0, total: 0 };
      (data || []).forEach((c) => {
        const tipo = (c.tipo_atividade || "").toLowerCase();
        counts.total++;
        if (tipo.includes("comerc") || tipo === "comercio") counts.comercio++;
        else if (tipo.includes("servic") || tipo === "servico") counts.servico++;
        else if (tipo.includes("indust") || tipo === "industria") counts.industria++;
        else if (tipo.includes("mista") || tipo === "mista") counts.mista++;
        else counts.mista++;
      });
      return counts;
    },
  });

  const { data: obligationData } = useQuery({
    queryKey: ["obligation-completion-counts", isSuperAdmin, profile?.tenant_id, selectedCompetence],
    queryFn: async () => {
      const currentMonth = selectedCompetence;
      const { data: compData } = await supabase
        .from("competences")
        .select("id")
        .eq("ano_mes", currentMonth)
        .limit(1);
      
      const competenceId = compData?.[0]?.id;
      if (!competenceId) return { obligations: [], totalEnabled: 0, totalConcluido: 0, totalAtrasadas: 0 };

      let enabledObsQuery = (supabase
        .from("company_obligations")
        .select("company_id, obligation_id, obligation:obligation_catalog(id, nome, codigo, periodicidade, departamento, vencimento_padrao), company:companies!inner(id, razao_social, nome_fantasia, status, configuracoes, cliente_desde)")
        .eq("habilitada", true)
        .eq("company.status", "ativo") as any);
      
      const isSuper = roles.includes("super_admin");
      
      if (!isSuper && profile?.tenant_id) {
        enabledObsQuery = enabledObsQuery.eq("tenant_id", profile.tenant_id);
      }
      
      const { data: enabledObs } = await enabledObsQuery;

      let executionsQuery = (supabase
        .from("fiscal_workflow_executions")
        .select("company_id, obligation_id, status")
        .eq("competence_id", competenceId)
        .not("obligation_id", "is", null) as any);

      if (!isSuper && profile?.tenant_id) {
        executionsQuery = executionsQuery.eq("tenant_id", profile.tenant_id);
      }

      const { data: executions } = await executionsQuery;

      // DP obligations are completed via competence_tasks, not fiscal_workflow_executions
      // Note: competence_tasks has no tenant_id column; tenant scoping is done via company_id (already filtered by enabledObs)
      const { data: dpTasks } = await (supabase
        .from("competence_tasks")
        .select("company_id, titulo, status")
        .eq("competence_id", competenceId)
        .eq("departamento", "dp")
        .eq("status", "concluido") as any);


      const counts: Record<string, { nome: string; concluido: number; total: number; companies: Map<string, string>; departamento?: string; vencimentoDia?: number | null }> = {};
      let totalEnabled = 0;
      let totalConcluido = 0;

      (enabledObs || []).forEach((eo) => {
        const ob = eo.obligation as any;
        const comp = eo.company as any;
        if (ob?.periodicidade && ob.periodicidade !== "mensal") return;
        if (!isCompanyDepartmentEnabled(comp, ob?.departamento)) return;
        if (!isClienteAtivoNaCompetencia(comp?.cliente_desde, currentMonth)) return;
        const obId = eo.obligation_id as string;
        if (!counts[obId]) {
          counts[obId] = { 
            nome: ob?.nome || ob?.codigo || obId, 
            concluido: 0, 
            total: 0,
            companies: new Map(),
            departamento: ob?.departamento,
            vencimentoDia: ob?.vencimento_padrao ?? null,
          };
        }
        counts[obId].total++;
        counts[obId].companies.set(eo.company_id, comp?.nome_fantasia || comp?.razao_social || "Empresa");
        totalEnabled++;
      });

      (executions || []).forEach((exec) => {
        const obId = exec.obligation_id as string;
        if (exec.status === "concluido" && counts[obId]) {
          counts[obId].concluido++;
          counts[obId].companies.delete(exec.company_id);
          totalConcluido++;
        }
      });

      // Map DP completed tasks by company (title -> set)
      const completedDpByCompany = new Map<string, Set<string>>();
      (dpTasks || []).forEach((t: any) => {
        const key = t.company_id as string;
        if (!completedDpByCompany.has(key)) completedDpByCompany.set(key, new Set());
        completedDpByCompany.get(key)!.add(normalizeTaskTitle(t.titulo));
      });

      Object.values(counts).forEach((c) => {
        if (c.departamento !== "dp") return;
        const obNameLc = normalizeTaskTitle(c.nome);
        Array.from(c.companies.keys()).forEach((companyId) => {
          const titles = completedDpByCompany.get(companyId);
          if (hasCompletedTitle(titles, obNameLc)) {
            c.concluido++;
            c.companies.delete(companyId);
            totalConcluido++;
          }
        });
      });

      const obligations = Object.values(counts)
        .filter((c) => c.total > 0)
        .map(o => ({
          ...o,
          missingCompanies: Array.from(o.companies.values())
        }))
        .sort((a, b) => b.concluido - a.concluido);

      const totalAtrasadas = obligations.filter(o => o.concluido < o.total).reduce((sum, o) => sum + (o.total - o.concluido), 0);

      return { obligations, totalEnabled, totalConcluido, totalAtrasadas };
    },
  });

  const { data: taxData } = useQuery({
    queryKey: ["tax-completion-counts", isSuperAdmin, profile?.tenant_id, selectedCompetence],
    queryFn: async () => {
      const currentMonth = selectedCompetence;

      const { data: compData } = await supabase
        .from("competences")
        .select("id")
        .eq("ano_mes", currentMonth)
        .limit(1);

      const competenceId = compData?.[0]?.id;
      if (!competenceId) return [];

      let companyTaxesQuery = (supabase
        .from("company_taxes")
        .select("company_id, tax_id, habilitado, tax_catalog(id, nome, codigo, tipo, periodicidade, is_declaracao, vencimento_padrao), company:companies!inner(id, razao_social, nome_fantasia, status, configuracoes, cliente_desde)")
        .eq("habilitado", true)
        .eq("company.status", "ativo") as any);
      
      let taxDocsQuery = (supabase
        .from("company_tax_documents")
        .select("company_id, tax_id, pago, sem_imposto")
        .eq("competence_id", competenceId) as any);

      const isSuper = roles.includes("super_admin");

      if (!isSuper && profile?.tenant_id) {
        taxDocsQuery = taxDocsQuery.eq("tenant_id", profile.tenant_id);
      }

      const [ { data: companyTaxes }, { data: taxDocs } ] = await Promise.all([
        companyTaxesQuery,
        taxDocsQuery
      ]);

      // DP folha taxes (FGTS, INSS Patronal, IRRF Folha) are completed via competence_tasks
      const { data: dpTasks } = await (supabase
        .from("competence_tasks")
        .select("company_id, titulo, status")
        .eq("competence_id", competenceId)
        .eq("departamento", "dp")
        .eq("status", "concluido") as any);

      const completedDpByCompany = new Map<string, Set<string>>();
      (dpTasks || []).forEach((t: any) => {
        const key = t.company_id as string;
        if (!completedDpByCompany.has(key)) completedDpByCompany.set(key, new Set());
        completedDpByCompany.get(key)!.add(normalizeTaskTitle(t.titulo));
      });

      const counts: Record<string, { nome: string; concluido: number; total: number; companies: Map<string, string>; vencimentoDia?: number | null }> = {};

      (companyTaxes || []).forEach((ct) => {
        const catalog = ct.tax_catalog as any;
        const comp = ct.company as any;
        if (!catalog || catalog.periodicidade !== "mensal" || catalog.is_declaracao) return;
        const department = catalog.tipo === "folha" ? "dp" : "fiscal";
        if (!isCompanyDepartmentEnabled(comp, department)) return;
        if (!isClienteAtivoNaCompetencia(comp?.cliente_desde, currentMonth)) return;
        const taxId = ct.tax_id as string;
        if (!counts[taxId]) {
          counts[taxId] = { 
            nome: catalog.nome || catalog.codigo || taxId, 
            concluido: 0, 
            total: 0,
            companies: new Map(),
            vencimentoDia: catalog.vencimento_padrao ?? null,
          };
        }
        counts[taxId].total++;
        counts[taxId].companies.set(ct.company_id, comp?.nome_fantasia || comp?.razao_social || "Empresa");

        const doc = (taxDocs || []).find(
          (d) => d.company_id === ct.company_id && d.tax_id === taxId
        );
        let done = !!(doc && (doc.pago || doc.sem_imposto));

        if (done) {
          counts[taxId].concluido++;
          counts[taxId].companies.delete(ct.company_id);
        }
      });

      return Object.values(counts)
        .filter((c) => c.total > 0)
        .map(o => ({
          ...o,
          missingCompanies: Array.from(o.companies.values())
        }))
        .sort((a, b) => b.concluido - a.concluido);
    },
  });


  const pendingByCompany = useMemo(() => {
    const map = new Map<string, string[]>();
    
    obligationData?.obligations.forEach(o => {
      o.missingCompanies.forEach(companyName => {
        const existing = map.get(companyName) || [];
        if (!existing.includes(o.nome)) {
          map.set(companyName, [...existing, o.nome]);
        }
      });
    });
    
    taxData?.forEach(t => {
      t.missingCompanies.forEach(companyName => {
        const existing = map.get(companyName) || [];
        if (!existing.includes(t.nome)) {
          map.set(companyName, [...existing, t.nome]);
        }
      });
    });
    
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [obligationData, taxData]);

  const filterByTenantModules = (items: ModuleItem[]): ModuleItem[] => {
    return items.filter(item => {
      // Se for apenas para super admin, filtra se o usuário não for
      if (item.superAdminOnly && !isSuperAdmin) return false;
      
      // Se for super admin, vê tudo
      if (isSuperAdmin) return true;

      if (!item.module) return true;
      return hasModule(item.module);
    });
  };

  let modules: ModuleItem[] = [];
  if (isAdmin) {
    modules = filterByTenantModules(adminModules);
  } else {
    const deptItems = userDepartments.map(dept => departmentModules[dept]).filter(Boolean);
    const commonItems: ModuleItem[] = [
      { icon: Building2, title: "Minhas Empresas", description: "Empresas sob sua responsabilidade", path: "/app/minhas-empresas", color: "text-emerald-500", bgColor: "bg-emerald-500/10", module: "clientes" },
      { icon: Calendar, title: "Agenda", description: "Eventos e compromissos", path: "/app/agenda", color: "text-cyan-500", bgColor: "bg-cyan-500/10", module: "agenda" },
      { icon: Wrench, title: "Ferramentas", description: "Calculadoras e estudos tributários", path: "/app/ferramentas", color: "text-rose-500", bgColor: "bg-rose-500/10" },
    ];
    modules = filterByTenantModules([...commonItems, ...deptItems]);
  }

  const [selYear, selMonth] = selectedCompetence.split("-").map(Number);
  const currentMonthLabel = new Date(selYear, selMonth - 1, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  const totalObrigacoes = obligationData?.totalEnabled ?? 0;
  const totalConcluidas = obligationData?.totalConcluido ?? 0;
  const totalAtrasadas = obligationData?.totalAtrasadas ?? 0;
  const monthPicker = (
    <MonthYearPicker
      selectedMonth={selectedCompetence}
      onSelect={(v) => { setSelectedCompetence(v); setPickerOpen(false); }}
      open={pickerOpen}
      onOpenChange={setPickerOpen}
      label={currentMonthLabel}
    />
  );
  // Obrigações e impostos do mês na mesma tabela do painel, com o prazo de cada um.
  const dashboardRows: DashboardObligation[] = [...(obligationData?.obligations ?? []), ...(taxData ?? [])].map((o) => ({
    nome: o.nome,
    concluido: o.concluido,
    total: o.total,
    vencimento: dueDate(selectedCompetence, o.vencimentoDia),
    missingCompanies: o.missingCompanies,
  }));

  return (
    <div className="space-y-8">
      {!isAdmin && (
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-2xl font-bold text-foreground">
              Olá, {profile?.full_name?.split(" ")[0] || "Usuário"}
            </h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              Competência selecionada: <span className="capitalize font-medium text-foreground">{currentMonthLabel}</span>
            </p>
          </div>
          {monthPicker}
        </div>
      )}

      {isAdmin && (
        <>
          <OfficeDashboard
            userName={profile?.full_name?.split(" ")[0] || "Usuário"}
            month={selectedCompetence}
            monthLabel={currentMonthLabel}
            picker={monthPicker}
            rows={dashboardRows}
            totalObrigacoes={totalObrigacoes}
            totalConcluidas={totalConcluidas}
            totalPendentes={totalAtrasadas}
            onOpenPending={() => setIsPendingModalOpen(true)}
            shortcuts={modules.map((m) => ({ title: m.title, path: m.path }))}
          />

          {/* Modal de Empresas Pendentes */}
          <Dialog open={isPendingModalOpen} onOpenChange={setIsPendingModalOpen}>
            <DialogContent className="max-w-2xl max-h-[80vh] flex flex-col p-0">
              <DialogHeader className="p-6 pb-2">
                <DialogTitle className="flex items-center gap-2 text-destructive">
                  <AlertTriangle className="h-5 w-5" />
                  Empresas com Pendências
                </DialogTitle>
              </DialogHeader>

              <ScrollArea className="flex-1 px-6 pb-6">
                <div className="space-y-4 py-2">
                  {pendingByCompany.length > 0 ? (
                    pendingByCompany.map(([companyName, pendingItems]) => (
                      <div key={companyName} className="p-3 rounded-lg border border-border bg-card/50">
                        <h3 className="font-semibold text-sm mb-2">{companyName}</h3>
                        <div className="flex flex-wrap gap-1.5">
                          {pendingItems.map((item, idx) => (
                            <Badge key={idx} variant="outline" className="text-[10px] py-0 h-5 border-destructive/20 text-destructive/80">
                              {item}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="text-center py-8 text-muted-foreground">
                      <CheckCircle2 className="h-8 w-8 mx-auto mb-2 text-emerald-500 opacity-50" />
                      <p>Nenhuma empresa com pendências no momento!</p>
                    </div>
                  )}
                </div>
              </ScrollArea>
            </DialogContent>
          </Dialog>
        </>
      )}

      {!isAdmin && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {modules.map((module) => (
            <Link key={module.path} to={module.path}>
              <Card className="hover:border-primary/50 transition-colors group">
                <CardContent className="p-4 flex flex-col items-center text-center gap-3">
                  <div className={`w-12 h-12 rounded-xl ${module.bgColor} flex items-center justify-center group-hover:scale-110 transition-transform`}>
                    <module.icon className={`h-6 w-6 ${module.color}`} />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">{module.title}</h3>
                    <p className="text-xs text-muted-foreground line-clamp-1">{module.description}</p>
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
};

// Tarefas geradas automaticamente usam "Título - Razão Social"; aceita ambos os formatos.
function hasCompletedTitle(titles: Set<string> | undefined, name: string) {
  if (!titles || !name) return false;
  if (titles.has(name)) return true;
  for (const t of titles) if (t.startsWith(`${name} - `)) return true;
  return false;
}

export default AppDashboard;