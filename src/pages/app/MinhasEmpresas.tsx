import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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
  Search, 
  Building2, 
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  LayoutGrid,
  FileText,
  Calculator,
  Users,
  Wallet,
  Calendar,
  MessageSquare,
  ShieldCheck,
  LayoutDashboard
} from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { INTERNAL_MODULES } from "@/lib/internal-modules";

const MODULE_ICONS: Record<string, React.ReactNode> = {
  dashboard: <LayoutDashboard className="h-4 w-4" />,
  agenda: <Calendar className="h-4 w-4" />,
  empresas: <Building2 className="h-4 w-4" />,
  clientes: <Building2 className="h-4 w-4" />,
  fiscal: <Calculator className="h-4 w-4" />,
  contabil: <FileText className="h-4 w-4" />,
  dp: <Users className="h-4 w-4" />,
  financeiro: <Wallet className="h-4 w-4" />,
  processual: <ShieldCheck className="h-4 w-4" />,
  conversas: <MessageSquare className="h-4 w-4" />,
  certificados: <ShieldCheck className="h-4 w-4" />,
  gestao_financeira: <Wallet className="h-4 w-4" />,
  gestao_armazem: <LayoutGrid className="h-4 w-4" />,
  gestao_pedidos: <FileText className="h-4 w-4" />,
};

const MODULE_LABELS: Record<string, string> = {
  dashboard: "Início",
  agenda: "Agenda",
  empresas: "Empresas",
  clientes: "Gestão de Clientes",
  fiscal: "Fiscal",
  contabil: "Contábil",
  dp: "DP",
  financeiro: "Financeiro",
  processual: "Processual",
  conversas: "Conversas",
  certificados: "Certificados",
  gestao_financeira: "Gestão Financeira",
  gestao_armazem: "Gestão de Armazém",
  gestao_pedidos: "Gestão de Pedidos",
};

const ALL_DEPARTMENTS = ["processual", "fiscal", "contabil", "dp", "financeiro"];

const MinhasEmpresas = () => {
  const { user, profile, isAdmin, isSuperAdmin } = useAuth();
  const [searchTerm, setSearchTerm] = usePersistentFilter("MinhasEmpresas:searchTerm", "");
  const hasFullAccess = isAdmin || isSuperAdmin;

  // Get current competence
  const currentAnoMes = format(new Date(), "yyyy-MM");

  // Fetch user's enabled modules
  const { data: userModules = [] } = useQuery({
    queryKey: ["user-modules", user?.id, hasFullAccess],
    queryFn: async () => {
      if (!user?.id) return [];
      if (hasFullAccess) return Object.keys(MODULE_LABELS);
      
      const { data, error } = await supabase
        .from("profiles")
        .select("modulos_habilitados")
        .eq("id", user.id)
        .maybeSingle();
      
      if (error) throw error;
      
      // If no modules configured, return all modules
      const modules = data?.modulos_habilitados as string[] | null;
      if (!modules || modules.length === 0) {
        return Object.keys(MODULE_LABELS);
      }
      return modules;
    },
    enabled: !!user?.id,
  });

  const canSeeAllCompanies =
    hasFullAccess ||
    userModules.some((m) => m === "empresas" || m === "clientes");



  // Fetch companies where user is responsible
  const { data: myCompanies, isLoading } = useQuery({
    queryKey: ["my-companies", user?.id, profile?.tenant_id, isSuperAdmin],
    queryFn: async () => {
      if (!user?.id) return [];

      let responsibles: Array<{ company_id: string; departamento: string | null }> = [];
      let companiesQuery = supabase.from("companies").select("*").order("razao_social");

      if (isSuperAdmin) {
        if (profile?.tenant_id) {
          companiesQuery = companiesQuery.eq("tenant_id", profile.tenant_id);
        }
      } else {
        // Get company IDs where user is responsible
        const { data, error: respError } = await supabase
          .from("company_responsibles")
          .select("company_id, departamento")
          .eq("user_id", user.id);

        if (respError) throw respError;
        responsibles = data || [];
        if (!responsibles.length) return [];

        const companyIds = [...new Set(responsibles.map(r => r.company_id))];
        companiesQuery = companiesQuery.in("id", companyIds);
      }

      const { data: companies, error: compError } = await companiesQuery;

      if (compError) throw compError;

      // Get current competence
      const { data: competence } = await supabase
        .from("competences")
        .select("id, status")
        .eq("ano_mes", currentAnoMes)
        .maybeSingle();

      // Get task stats for each company
      const enrichedCompanies = await Promise.all(
        (companies || []).map(async (company) => {
          // Get user's departments for this company
          const userDepts = isSuperAdmin
            ? ALL_DEPARTMENTS
            : responsibles
                .filter(r => r.company_id === company.id)
                .map(r => r.departamento)
                .filter(Boolean) as string[];

          // Get tasks for this company in current competence
          let pendingTasks = 0;
          let completedTasks = 0;
          let overdueTasks = 0;

          if (competence?.id) {
            let tasksQuery = supabase
              .from("competence_tasks")
              .select("status, prazo, departamento")
              .eq("company_id", company.id)
              .eq("competence_id", competence.id);

            if (!isSuperAdmin && userDepts.length > 0) {
              tasksQuery = tasksQuery.in("departamento", userDepts as any);
            }

            const { data: tasks } = await tasksQuery;

            const companyConfig = company.configuracoes as Record<string, boolean> | null;
            const visibleTasks = (tasks || []).filter(
              (task) => companyConfig?.[`${task.departamento}_habilitado`] !== false,
            );

            for (const task of visibleTasks) {
              if (task.status === "concluido") {
                completedTasks++;
              } else {
                pendingTasks++;
                if (task.prazo && new Date(task.prazo) < new Date()) {
                  overdueTasks++;
                }
              }
            }
          }

          return {
            ...company,
            userDepartments: userDepts,
            pendingTasks,
            completedTasks,
            overdueTasks,
            totalTasks: pendingTasks + completedTasks,
          };
        })
      );

      return enrichedCompanies;
    },
    enabled: !!user?.id,
    refetchInterval: 30000, // Auto-refresh every 30 seconds
  });

  const filteredCompanies = myCompanies?.filter(
    (company) =>
      company.razao_social.toLowerCase().includes(searchTerm.toLowerCase()) ||
      company.nome_fantasia?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      company.cnpj?.includes(searchTerm)
  );

  // Stats
  const totalCompanies = myCompanies?.length || 0;
  const companiesWithPending = myCompanies?.filter(c => c.pendingTasks > 0).length || 0;
  const companiesWithOverdue = myCompanies?.filter(c => c.overdueTasks > 0).length || 0;

  const formatCompetence = (anoMes: string) => {
    const [year, month] = anoMes.split("-");
    return format(new Date(parseInt(year), parseInt(month) - 1), "MMMM 'de' yyyy", { locale: ptBR });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground">Minhas Empresas</h1>
          <p className="text-muted-foreground">
            {isSuperAdmin ? "Todas as empresas do escritório" : "Empresas onde você é responsável"} • Competência: {formatCompetence(currentAnoMes)}
          </p>
        </div>
        {canSeeAllCompanies && (
          <Button asChild variant="outline">
            <Link to="/app/empresas">
              <Building2 className="h-4 w-4 mr-2" />
              Ver todas as empresas
            </Link>
          </Button>
        )}
      </div>

      {!profile?.tenant_id && (
        <Card className="border-destructive/40 bg-destructive/5">
          <CardContent className="pt-6 flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-destructive mt-0.5" />
            <div>
              <p className="font-medium">Seu perfil não está vinculado a um escritório</p>
              <p className="text-sm text-muted-foreground">
                Sem esse vínculo o sistema não consegue exibir as empresas. Peça ao administrador
                para vincular seu usuário ao escritório.
              </p>
            </div>
          </CardContent>
        </Card>
      )}



      {/* User Modules Card */}
      <Card className="border-primary/20 bg-primary/5">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <LayoutGrid className="h-5 w-5 text-primary" />
            <CardTitle className="text-base">Seus Módulos Habilitados</CardTitle>
          </div>
          <CardDescription>
            {hasFullAccess 
              ? "Como usuário master, você tem acesso a todos os módulos." 
              : "Estes são os módulos que você pode acessar no sistema."
            }
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-2">
            {userModules.map((module) => {
              const catalogEntry = INTERNAL_MODULES.find(
                (m) => m.id === module || m.module === module
              );
              const Icon = catalogEntry?.icon;
              return (
                <Badge
                  key={module}
                  variant="secondary"
                  className="gap-1.5 py-1.5 px-3 bg-background"
                >
                  {MODULE_ICONS[module] ?? (Icon ? <Icon className="h-4 w-4" /> : null)}
                  {MODULE_LABELS[module] || catalogEntry?.label || module}
                </Badge>
              );
            })}
            {userModules.length === 0 && (
              <p className="text-sm text-muted-foreground">
                Nenhum módulo habilitado. Contate o administrador.
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Stats Cards */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-4">
              <div className="p-3 rounded-full bg-primary/10">
                <Building2 className="h-6 w-6 text-primary" />
              </div>
              <div>
                <p className="text-2xl font-bold">{totalCompanies}</p>
                <p className="text-sm text-muted-foreground">{isSuperAdmin ? "Empresas do escritório" : "Empresas sob sua responsabilidade"}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-4">
              <div className="p-3 rounded-full bg-yellow-500/10">
                <Clock className="h-6 w-6 text-yellow-500" />
              </div>
              <div>
                <p className="text-2xl font-bold">{companiesWithPending}</p>
                <p className="text-sm text-muted-foreground">Com tarefas pendentes</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-4">
              <div className="p-3 rounded-full bg-destructive/10">
                <AlertTriangle className="h-6 w-6 text-destructive" />
              </div>
              <div>
                <p className="text-2xl font-bold">{companiesWithOverdue}</p>
                <p className="text-sm text-muted-foreground">Com tarefas atrasadas</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Search */}
      <Card>
        <CardContent className="py-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Buscar por nome ou CNPJ..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9"
            />
          </div>
        </CardContent>
      </Card>

      {/* Companies Table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Empresas</CardTitle>
          <CardDescription>
            Clique em uma empresa para ver as tarefas pendentes
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : filteredCompanies && filteredCompanies.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Empresa</TableHead>
                  <TableHead>Departamentos</TableHead>
                  <TableHead>Status do Plano</TableHead>
                  <TableHead>Tarefas</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredCompanies.map((company) => (
                  <TableRow key={company.id}>
                    <TableCell>
                      <div>
                        <p className="font-medium">{company.razao_social}</p>
                        <p className="text-sm text-muted-foreground font-mono">{company.cnpj}</p>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {company.userDepartments.map((dept: string) => (
                          <Badge key={dept} variant="outline" className="text-xs">
                            {dept.toUpperCase()}
                          </Badge>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={company.status === "ativo" ? "default" : "secondary"}>
                        {company.status === "ativo" ? "Ativo" : "Inativo"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        {company.overdueTasks > 0 ? (
                          <Badge variant="destructive" className="gap-1">
                            <AlertTriangle className="h-3 w-3" />
                            {company.overdueTasks} atrasadas
                          </Badge>
                        ) : company.pendingTasks > 0 ? (
                          <Badge variant="secondary" className="gap-1">
                            <Clock className="h-3 w-3" />
                            {company.pendingTasks} pendentes
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="gap-1 text-green-600">
                            <CheckCircle2 className="h-3 w-3" />
                            Em dia
                          </Badge>
                        )}
                        <span className="text-xs text-muted-foreground">
                          ({company.completedTasks}/{company.totalTasks})
                        </span>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <div className="text-center py-12">
              <Building2 className="h-12 w-12 mx-auto text-muted-foreground/50 mb-4" />
              <p className="text-muted-foreground">
                {searchTerm
                  ? "Nenhuma empresa encontrada com esse termo."
                  : isSuperAdmin
                    ? "Nenhuma empresa cadastrada ainda."
                    : "Você ainda não é responsável por nenhuma empresa."}
              </p>
              {!searchTerm && !isSuperAdmin && (
                <>
                  <p className="text-sm text-muted-foreground mt-2">
                    Peça ao administrador para atribuir empresas a você.
                  </p>
                  {canSeeAllCompanies && (
                    <Button asChild variant="outline" className="mt-4">
                      <Link to="/app/empresas">Ver todas as empresas do escritório</Link>
                    </Button>
                  )}
                </>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default MinhasEmpresas;
