import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useLanguage } from "@/contexts/LanguageContext";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import {
  Search,
  Users,
  Plus,
  Briefcase,
  Phone,
  Mail,
  Loader2,
  Target,
  Wallet,
  FileSignature,
  DollarSign,
  LayoutDashboard,
  Heart,
  TrendingUp,
  Banknote,
  Receipt
} from "lucide-react";
import { format, startOfMonth, endOfMonth } from "date-fns";
import EmployeeGoalsTab from "@/components/cliente/EmployeeGoalsTab";
import EmployeeAdvancesPanel from "@/components/cliente/EmployeeAdvancesPanel";
import { PayrollReceiptsTab } from "@/components/cliente/PayrollReceiptsTab";
import { ContractsTab } from "@/components/app/dp/ContractsTab";
import { PayrollTab } from "@/components/app/dp/PayrollTab";
import { ReorderableTabsList } from "@/components/ui/reorderable-tabs-list";

const ClienteFuncionarios = () => {
  const { selectedCompany } = useClient();
  const { isDark, theme } = useClientThemeClasses();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [search, setSearch] = usePersistentFilter("ClienteFuncionarios:search", "");
  const [statusFilter, setStatusFilter] = usePersistentFilter<"todos" | "ativo" | "inativo">("ClienteFuncionarios:statusFilter", "todos");

  const { data: employees = [], isLoading } = useQuery({
    queryKey: ["client-employees", selectedCompany?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("employees")
        .select("id, nome, cpf, cargo, departamento, status, email, telefone, data_admissao, data_demissao, salario_base, tipo_contrato, tipo_colaborador")
        .eq("company_id", selectedCompany!.id)
        .order("nome");
      if (error) throw error;
      return data || [];
    },
    enabled: !!selectedCompany?.id,
  });

  const { data: rhMetrics } = useQuery({
    queryKey: ["rh-metrics-client", selectedCompany?.id],
    queryFn: async () => {
      if (!selectedCompany?.id) return null;

      const { data, error } = await supabase
        .from("employees")
        .select("salario_base, food_allowance, transport_allowance")
        .eq("company_id", selectedCompany.id)
        .eq("status", "ativo");

      if (error) throw error;

      const totalEmployees = data.length;
      const totalSalaries = data.reduce((acc, emp) => acc + (Number(emp.salario_base) || 0), 0);
      const totalBenefits = data.reduce((acc, emp) => 
        acc + (Number(emp.food_allowance) || 0) + (Number(emp.transport_allowance) || 0), 0);
      
      const totalAdvances = totalSalaries * 0.4; 
      const avgAdvance = totalEmployees > 0 ? totalAdvances / totalEmployees : 0;

      return {
        totalEmployees,
        totalSalaries,
        totalBenefits,
        totalAdvances,
        avgAdvance
      };
    },
    enabled: !!selectedCompany?.id,
  });

  const filtered = employees.filter((e) => {
    const matchSearch =
      !search ||
      e.nome.toLowerCase().includes(search.toLowerCase()) ||
      e.cpf?.includes(search) ||
      e.cargo?.toLowerCase().includes(search.toLowerCase());
    const matchStatus =
      statusFilter === "todos" ||
      e.status === statusFilter;
    return matchSearch && matchStatus;
  });

  const activeCount = employees.filter((e) => e.status === "ativo").length;
  const inactiveCount = employees.filter((e) => e.status !== "ativo").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className={cn("text-2xl font-bold", isDark ? "text-white" : "text-foreground")}>
            {t.employeesTitle}
          </h1>
          <p className={cn("text-sm mt-1", theme.textSecondary)}>
            {employees.length} {employees.length !== 1 ? t.employeesRegistered : t.employeeRegistered}
            {" · "}
            <span className="text-emerald-500">{activeCount} {t.actives}</span>
            {inactiveCount > 0 && (
              <span className="text-red-400"> · {inactiveCount} {t.inactiveFilter.toLowerCase()}</span>
            )}
          </p>
        </div>
        <Button onClick={() => navigate("/cliente/funcionarios/novo")}>
          <Plus className="h-4 w-4 mr-2" />
          {t.newEmployee}
        </Button>
      </div>

      <Tabs defaultValue="dashboard" className="w-full">
        <ReorderableTabsList groupKey="ClienteFuncionarios" className={cn("flex-wrap h-auto gap-1 p-1 bg-transparent border-b rounded-none", isDark ? "border-white/10" : "border-slate-200")}>
          <TabsTrigger 
            value="dashboard" 
            className={cn(
              "gap-1.5 px-4 py-2 text-sm transition-all rounded-t-lg rounded-b-none data-[state=active]:border-b-2 data-[state=active]:bg-transparent data-[state=active]:shadow-none",
              isDark 
                ? "text-slate-400 data-[state=active]:text-blue-400 data-[state=active]:border-blue-400" 
                : "text-slate-500 data-[state=active]:text-[#1e3a5f] data-[state=active]:border-[#1e3a5f]"
            )}
          >
            <LayoutDashboard className="h-4 w-4" />
            Dashboard
          </TabsTrigger>
          <TabsTrigger 
            value="lista" 
            className={cn(
              "gap-1.5 px-4 py-2 text-sm transition-all rounded-t-lg rounded-b-none data-[state=active]:border-b-2 data-[state=active]:bg-transparent data-[state=active]:shadow-none",
              isDark 
                ? "text-slate-400 data-[state=active]:text-blue-400 data-[state=active]:border-blue-400" 
                : "text-slate-500 data-[state=active]:text-[#1e3a5f] data-[state=active]:border-[#1e3a5f]"
            )}
          >
            <Users className="h-4 w-4" />
            {t.metasListTab}
          </TabsTrigger>
          <TabsTrigger 
            value="metas" 
            className={cn(
              "gap-1.5 px-4 py-2 text-sm transition-all rounded-t-lg rounded-b-none data-[state=active]:border-b-2 data-[state=active]:bg-transparent data-[state=active]:shadow-none",
              isDark 
                ? "text-slate-400 data-[state=active]:text-blue-400 data-[state=active]:border-blue-400" 
                : "text-slate-500 data-[state=active]:text-[#1e3a5f] data-[state=active]:border-[#1e3a5f]"
            )}
          >
            <Target className="h-4 w-4" />
            {t.metasTab}
          </TabsTrigger>
          <TabsTrigger 
            value="adiantamentos" 
            className={cn(
              "gap-1.5 px-4 py-2 text-sm transition-all rounded-t-lg rounded-b-none data-[state=active]:border-b-2 data-[state=active]:bg-transparent data-[state=active]:shadow-none",
              isDark 
                ? "text-slate-400 data-[state=active]:text-blue-400 data-[state=active]:border-blue-400" 
                : "text-slate-500 data-[state=active]:text-[#1e3a5f] data-[state=active]:border-[#1e3a5f]"
            )}
          >
            <Wallet className="h-4 w-4" />
            {t.advances}
          </TabsTrigger>
          <TabsTrigger 
            value="contratos" 
            className={cn(
              "gap-1.5 px-4 py-2 text-sm transition-all rounded-t-lg rounded-b-none data-[state=active]:border-b-2 data-[state=active]:bg-transparent data-[state=active]:shadow-none",
              isDark 
                ? "text-slate-400 data-[state=active]:text-blue-400 data-[state=active]:border-blue-400" 
                : "text-slate-500 data-[state=active]:text-[#1e3a5f] data-[state=active]:border-[#1e3a5f]"
            )}
          >
            <FileSignature className="h-4 w-4" />
            Contratos
          </TabsTrigger>
          <TabsTrigger 
            value="salarios" 
            className={cn(
              "gap-1.5 px-4 py-2 text-sm transition-all rounded-t-lg rounded-b-none data-[state=active]:border-b-2 data-[state=active]:bg-transparent data-[state=active]:shadow-none",
              isDark 
                ? "text-slate-400 data-[state=active]:text-blue-400 data-[state=active]:border-blue-400" 
                : "text-slate-500 data-[state=active]:text-[#1e3a5f] data-[state=active]:border-[#1e3a5f]"
            )}
          >
            <DollarSign className="h-4 w-4" />
            Salários
          </TabsTrigger>
          <TabsTrigger 
            value="folha-recibos" 
            className={cn(
              "gap-1.5 px-4 py-2 text-sm transition-all rounded-t-lg rounded-b-none data-[state=active]:border-b-2 data-[state=active]:bg-transparent data-[state=active]:shadow-none",
              isDark 
                ? "text-slate-400 data-[state=active]:text-blue-400 data-[state=active]:border-blue-400" 
                : "text-slate-500 data-[state=active]:text-[#1e3a5f] data-[state=active]:border-[#1e3a5f]"
            )}
          >
            <Receipt className="h-4 w-4" />
            Folha e Recibos
          </TabsTrigger>
        </ReorderableTabsList>

        <TabsContent value="dashboard" className="mt-6">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
            <Card className={cn(isDark ? "bg-white/5 border-white/10" : "")}>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground italic">Qtd Funcionários</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-center gap-2">
                  <Users className="h-5 w-5 text-primary" />
                  <span className={cn("text-2xl font-bold", isDark ? "text-white" : "")}>{rhMetrics?.totalEmployees || 0}</span>
                </div>
              </CardContent>
            </Card>
            <Card className={cn(isDark ? "bg-white/5 border-white/10" : "")}>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground italic">Total Salários</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-center gap-2">
                  <DollarSign className="h-5 w-5 text-green-600" />
                  <span className={cn("text-2xl font-bold text-green-700", isDark && "text-green-500")}>
                    {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(rhMetrics?.totalSalaries || 0)}
                  </span>
                </div>
              </CardContent>
            </Card>
            <Card className={cn(isDark ? "bg-white/5 border-white/10" : "")}>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground italic">Total Benefícios</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-center gap-2">
                  <Heart className="h-5 w-5 text-red-500" />
                  <span className={cn("text-2xl font-bold text-red-600", isDark && "text-red-400")}>
                    {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(rhMetrics?.totalBenefits || 0)}
                  </span>
                </div>
              </CardContent>
            </Card>
            <Card className={cn(isDark ? "bg-white/5 border-white/10" : "")}>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground italic">Total Adiantamento</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-center gap-2">
                  <Banknote className="h-5 w-5 text-blue-500" />
                  <span className={cn("text-2xl font-bold text-blue-600", isDark && "text-blue-400")}>
                    {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(rhMetrics?.totalAdvances || 0)}
                  </span>
                </div>
              </CardContent>
            </Card>
            <Card className={cn(isDark ? "bg-white/5 border-white/10" : "")}>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground italic">Média Adiantamento</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-center gap-2">
                  <TrendingUp className="h-5 w-5 text-orange-500" />
                  <span className={cn("text-2xl font-bold text-orange-600", isDark && "text-orange-400")}>
                    {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(rhMetrics?.avgAdvance || 0)}
                  </span>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="lista" className="mt-4 space-y-4">
          {/* Search and filters */}
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder={t.searchByNameCpfPosition}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className={cn("pl-10", isDark && "bg-white/5 border-white/15 text-white")}
              />
            </div>
            <div className="flex gap-1.5">
              {(["todos", "ativo", "inativo"] as const).map((s) => (
                <Button
                  key={s}
                  size="sm"
                  variant={statusFilter === s ? "default" : "outline"}
                  onClick={() => setStatusFilter(s)}
                  className={cn(
                    statusFilter !== s && isDark && "bg-white/5 border-white/15 text-white hover:bg-white/10"
                  )}
                >
                  {s === "todos" ? t.allFilter : s === "ativo" ? t.activeFilter : t.inactiveFilter}
                </Button>
              ))}
            </div>
          </div>

          {isLoading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
              <Users className="h-10 w-10 mb-3 opacity-40" />
              <p className="text-sm">{search ? t.noEmployeeFound : t.noEmployeeRegistered}</p>
            </div>
          ) : (
            <div className="grid gap-3">
              {filtered.map((emp) => (
                <Card
                  key={emp.id}
                  className={cn(
                    "cursor-pointer transition-all hover:shadow-md",
                    isDark
                      ? "bg-white/[0.04] border-white/10 hover:bg-white/[0.07]"
                      : "hover:border-primary/30"
                  )}
                  onClick={() => navigate(`/cliente/funcionarios/${emp.id}`)}
                >
                  <CardContent className="p-4">
                    <div className="flex items-center gap-4">
                      <div
                        className={cn(
                          "h-11 w-11 rounded-full flex items-center justify-center shrink-0 text-sm font-bold",
                          emp.status === "ativo"
                            ? "bg-emerald-500/10 text-emerald-500"
                            : "bg-red-500/10 text-red-400"
                        )}
                      >
                        {emp.nome
                          .split(" ")
                          .slice(0, 2)
                          .map((n) => n.charAt(0))
                          .join("")
                          .toUpperCase()}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <h3
                            className={cn(
                              "font-semibold text-sm truncate",
                              isDark ? "text-white" : "text-foreground"
                            )}
                          >
                            {emp.nome}
                          </h3>
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[10px] px-1.5 py-0 h-4 shrink-0",
                              emp.status === "ativo"
                                ? "border-emerald-500/30 text-emerald-500 bg-emerald-500/10"
                                : "border-red-500/30 text-red-400 bg-red-500/10"
                            )}
                          >
                            {emp.status === "ativo" ? t.activeBadge : t.inactiveBadge}
                          </Badge>
                        </div>

                        <div className={cn("flex items-center gap-4 mt-1 text-xs flex-wrap", theme.textSecondary)}>
                          {emp.cargo && (
                            <span className="flex items-center gap-1">
                              <Briefcase className="h-3 w-3" />
                              {emp.cargo}
                            </span>
                          )}
                          {emp.departamento && (
                            <span className="flex items-center gap-1">
                              <Users className="h-3 w-3" />
                              {emp.departamento}
                            </span>
                          )}
                          {emp.email && (
                            <span className="flex items-center gap-1">
                              <Mail className="h-3 w-3" />
                              {emp.email}
                            </span>
                          )}
                          {emp.telefone && (
                            <span className="flex items-center gap-1">
                              <Phone className="h-3 w-3" />
                              {emp.telefone}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className={cn("text-right hidden sm:block shrink-0", theme.textSecondary)}>
                        <p className="text-[10px] uppercase tracking-wider">{t.admission}</p>
                        <p className={cn("text-xs font-medium", isDark ? "text-white" : "text-foreground")}>
                          {format(new Date(emp.data_admissao), "dd/MM/yyyy")}
                        </p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="metas" className="mt-4">
          <EmployeeGoalsTab />
        </TabsContent>

        <TabsContent value="adiantamentos" className="mt-4">
          {selectedCompany?.id && (
            <EmployeeAdvancesPanel
              companyId={selectedCompany.id}
              periodStart={startOfMonth(new Date())}
              periodEnd={endOfMonth(new Date())}
            />
          )}
        </TabsContent>

        <TabsContent value="contratos" className="mt-4">
          {selectedCompany?.id && <ContractsTab companyId={selectedCompany.id} />}
        </TabsContent>

        <TabsContent value="salarios" className="mt-4">
          {selectedCompany?.id && <PayrollTab companyId={selectedCompany.id} />}
        </TabsContent>

        <TabsContent value="folha-recibos" className="mt-4">
          {selectedCompany?.id && <PayrollReceiptsTab companyId={selectedCompany.id} />}
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default ClienteFuncionarios;
