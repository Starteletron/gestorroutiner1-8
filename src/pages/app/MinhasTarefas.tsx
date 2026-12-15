import { isClienteAtivoNaCompetencia } from "@/lib/cliente-desde";
import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { 
  Search, 
  ListTodo, 
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  MoreHorizontal,
  Calendar,
  Send
} from "lucide-react";
import { format, isToday, isTomorrow, isPast, addDays, startOfDay } from "date-fns";
import { ptBR } from "date-fns/locale";
import { ReorderableTabsList } from "@/components/ui/reorderable-tabs-list";

const STATUS_OPTIONS = [
  { value: "novo", label: "Novo", color: "bg-blue-500" },
  { value: "em_andamento", label: "Em andamento", color: "bg-yellow-500" },
  { value: "aguardando_cliente", label: "Aguardando cliente", color: "bg-purple-500" },
  { value: "concluido", label: "Concluído", color: "bg-green-500" },
];

const MinhasTarefas = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, profile } = useAuth();
  const [searchTerm, setSearchTerm] = usePersistentFilter("MinhasTarefas:searchTerm", "");
  const [competenceFilter, setCompetenceFilter] = usePersistentFilter<string>("MinhasTarefas:competenceFilter", "current");

  // Get current competence
  const currentAnoMes = format(new Date(), "yyyy-MM");

  // Fetch competences for filter
  const { data: competences } = useQuery({
    queryKey: ["competences"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("competences")
        .select("id, ano_mes, status")
        .order("ano_mes", { ascending: false });

      if (error) throw error;
      return data;
    },
  });

  // Get selected competence ID
  const selectedCompetenceId = competenceFilter === "current" 
    ? competences?.find(c => c.ano_mes === currentAnoMes)?.id
    : competenceFilter;

  // Fetch tasks
  const { data: tasks, isLoading } = useQuery({
    queryKey: ["my-tasks", user?.id, selectedCompetenceId],
    queryFn: async () => {
      if (!user?.id) return [];

      // Get company IDs where user is responsible
      const { data: responsibles, error: respError } = await supabase
        .from("company_responsibles")
        .select("company_id, departamento")
        .eq("user_id", user.id);

      if (respError) throw respError;
      if (!responsibles?.length) return [];

      const companyIds = [...new Set(responsibles.map(r => r.company_id))];
      const userDepts = [...new Set(responsibles.map(r => r.departamento))];

      // Get tasks for these companies and departments
      let query = supabase
        .from("competence_tasks")
        .select(`
          *,
          companies:company_id (
            id,
            razao_social,
            nome_fantasia,
            configuracoes,
            cliente_desde
          ),
          competences:competence_id (
            ano_mes,
            status
          )
        `)
        .in("company_id", companyIds)
        .in("departamento", userDepts)
        .order("prazo", { ascending: true, nullsFirst: false });

      if (selectedCompetenceId) {
        query = query.eq("competence_id", selectedCompetenceId);
      }

      const { data, error } = await query;
      if (error) throw error;

      return (data || []).filter((task) => {
        const company = task.companies as {
          configuracoes?: Record<string, boolean> | null;
        } | null;
        const anoMes = (task as any).competences?.ano_mes;
        if (anoMes && !isClienteAtivoNaCompetencia((company as any)?.cliente_desde, anoMes)) return false;
        return company?.configuracoes?.[`${task.departamento}_habilitado`] !== false;
      });
    },
    enabled: !!user?.id,
  });

  // Envios de documentos por e-mail (etapa de envio ao cliente)
  const taskCompanyIds = [...new Set((tasks || []).map((t: any) => t.company_id))].sort();
  const taskCompetenceIds = [...new Set((tasks || []).map((t: any) => t.competence_id))].sort();
  const { data: sendLogs = [] } = useQuery({
    queryKey: ["client-document-emails", "tasks", taskCompanyIds.join(","), taskCompetenceIds.join(",")],
    enabled: taskCompanyIds.length > 0 && taskCompetenceIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("client_document_emails")
        .select("company_id, competence_id, escopo, enviado_em")
        .in("company_id", taskCompanyIds)
        .in("competence_id", taskCompetenceIds);
      if (error) throw error;
      return data || [];
    },
  });
  const getSendInfo = (task: any) => {
    const scopes = task.departamento === "dp" ? ["dp"] : task.departamento === "fiscal" ? ["fiscal", "parcelamento"] : [];
    if (!scopes.length) return null;
    const logs = sendLogs.filter(
      (l: any) => l.company_id === task.company_id && l.competence_id === task.competence_id && scopes.includes(l.escopo),
    );
    return { count: logs.length };
  };

  // Update task status mutation
  const updateStatusMutation = useMutation({
    mutationFn: async ({ taskId, status }: { taskId: string; status: string }) => {
      const updates: any = { status };
      if (status === "concluido") {
        updates.concluido_em = new Date().toISOString();
        updates.concluido_por = user?.id;
      } else {
        updates.concluido_em = null;
        updates.concluido_por = null;
      }

      const { error } = await supabase
        .from("competence_tasks")
        .update(updates)
        .eq("id", taskId);

      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Status atualizado!");
      queryClient.invalidateQueries({ queryKey: ["my-tasks"] });
    },
    onError: (error: any) => {
      toast.error(error.message || "Erro ao atualizar status");
    },
  });

  // Filter and categorize tasks
  const filteredTasks = tasks?.filter(
    (task) =>
      task.titulo.toLowerCase().includes(searchTerm.toLowerCase()) ||
      task.companies?.razao_social?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const today = startOfDay(new Date());
  const in7Days = addDays(today, 7);

  const categorizedTasks = {
    overdue: filteredTasks?.filter(t => 
      t.status !== "concluido" && t.prazo && isPast(new Date(t.prazo)) && !isToday(new Date(t.prazo))
    ) || [],
    today: filteredTasks?.filter(t => 
      t.status !== "concluido" && t.prazo && isToday(new Date(t.prazo))
    ) || [],
    upcoming: filteredTasks?.filter(t => {
      if (t.status === "concluido") return false;
      if (!t.prazo) return false;
      const prazoDate = new Date(t.prazo);
      return prazoDate > today && prazoDate <= in7Days && !isToday(prazoDate);
    }) || [],
    completed: filteredTasks?.filter(t => t.status === "concluido") || [],
    all: filteredTasks?.filter(t => t.status !== "concluido") || [],
  };

  const formatCompetence = (anoMes: string) => {
    const [year, month] = anoMes.split("-");
    return format(new Date(parseInt(year), parseInt(month) - 1), "MMMM 'de' yyyy", { locale: ptBR });
  };

  const getStatusBadge = (status: string) => {
    const option = STATUS_OPTIONS.find(o => o.value === status);
    return (
      <Badge variant="outline" className="gap-1">
        <span className={`w-2 h-2 rounded-full ${option?.color || "bg-gray-500"}`} />
        {option?.label || status}
      </Badge>
    );
  };

  const TasksTable = ({ tasks, showCompetence = false }: { tasks: any[]; showCompetence?: boolean }) => (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="min-w-[150px]">Empresa</TableHead>
            <TableHead className="min-w-[150px]">Tarefa</TableHead>
            <TableHead className="min-w-[100px]">Depto</TableHead>
            <TableHead className="min-w-[100px]">Prazo</TableHead>
            <TableHead className="min-w-[120px]">Status</TableHead>
            <TableHead className="min-w-[120px]">Envio e-mail</TableHead>
            <TableHead className="text-right min-w-[60px]">Ações</TableHead>
          </TableRow>
        </TableHeader>
      <TableBody>
        {tasks.length > 0 ? (
          tasks.map((task) => {
            const isOverdue = task.prazo && isPast(new Date(task.prazo)) && task.status !== "concluido";
            return (
              <TableRow key={task.id}>
                <TableCell>
                  <p className="font-medium">
                    {task.companies?.razao_social || "-"}
                  </p>
                </TableCell>
                <TableCell>
                  <p className="font-medium">{task.titulo}</p>
                  {task.descricao && (
                    <p className="text-sm text-muted-foreground line-clamp-1">{task.descricao}</p>
                  )}
                </TableCell>
                <TableCell>
                  <Badge variant="outline" className="text-xs">
                    {task.departamento.toUpperCase()}
                  </Badge>
                </TableCell>
                <TableCell>
                  {task.prazo ? (
                    <div className={`flex items-center gap-1 ${isOverdue ? "text-destructive" : ""}`}>
                      <Calendar className="h-3 w-3" />
                      <span className="text-sm">
                        {format(new Date(task.prazo), "dd/MM/yyyy")}
                      </span>
                      {isOverdue && <AlertTriangle className="h-3 w-3" />}
                    </div>
                  ) : (
                    <span className="text-muted-foreground">-</span>
                  )}
                </TableCell>
                <TableCell>
                  {getStatusBadge(task.status)}
                </TableCell>
                <TableCell>
                  {(() => {
                    const info = getSendInfo(task);
                    if (!info) return <span className="text-muted-foreground">-</span>;
                    return info.count > 0 ? (
                      <Badge variant="outline" className="gap-1 border-green-600 bg-green-500/10 text-green-700 dark:text-green-400">
                        <Send className="h-3 w-3" /> Enviado {info.count}x
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="gap-1 text-muted-foreground">
                        <Send className="h-3 w-3" /> Não enviado
                      </Badge>
                    );
                  })()}
                </TableCell>
                <TableCell className="text-right">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon">
                        <MoreHorizontal className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      {STATUS_OPTIONS.map((option) => (
                        <DropdownMenuItem
                          key={option.value}
                          onClick={() => updateStatusMutation.mutate({ taskId: task.id, status: option.value })}
                          disabled={task.status === option.value}
                        >
                          <span className={`w-2 h-2 rounded-full mr-2 ${option.color}`} />
                          {option.label}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </TableCell>
              </TableRow>
            );
          })
        ) : (
          <TableRow>
            <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
              Nenhuma tarefa encontrada.
            </TableCell>
          </TableRow>
        )}
      </TableBody>
    </Table>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground">Minhas Tarefas</h1>
          <p className="text-muted-foreground">
            Tarefas das empresas sob sua responsabilidade
          </p>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-4">
              <div className="p-3 rounded-full bg-destructive/10">
                <AlertTriangle className="h-6 w-6 text-destructive" />
              </div>
              <div>
                <p className="text-2xl font-bold">{categorizedTasks.overdue.length}</p>
                <p className="text-sm text-muted-foreground">Atrasadas</p>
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
                <p className="text-2xl font-bold">{categorizedTasks.today.length}</p>
                <p className="text-sm text-muted-foreground">Para hoje</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-4">
              <div className="p-3 rounded-full bg-blue-500/10">
                <Calendar className="h-6 w-6 text-blue-500" />
              </div>
              <div>
                <p className="text-2xl font-bold">{categorizedTasks.upcoming.length}</p>
                <p className="text-sm text-muted-foreground">Próximos 7 dias</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-4">
              <div className="p-3 rounded-full bg-green-500/10">
                <CheckCircle2 className="h-6 w-6 text-green-500" />
              </div>
              <div>
                <p className="text-2xl font-bold">{categorizedTasks.completed.length}</p>
                <p className="text-sm text-muted-foreground">Concluídas</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="py-4">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Buscar tarefa ou empresa..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9"
              />
            </div>
            <Select value={competenceFilter} onValueChange={setCompetenceFilter}>
              <SelectTrigger className="w-[200px]">
                <SelectValue placeholder="Competência" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="current">Competência atual</SelectItem>
                {competences?.map((comp) => (
                  <SelectItem key={comp.id} value={comp.id}>
                    {formatCompetence(comp.ano_mes)}
                    {comp.status === "fechada" && " (Fechada)"}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Tasks Tabs */}
      <Tabs defaultValue="all" className="space-y-4">
        <div className="overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0">
          <ReorderableTabsList groupKey="MinhasTarefas" className="w-max sm:w-auto">
            <TabsTrigger value="all" className="gap-2 text-xs sm:text-sm">
              <ListTodo className="h-4 w-4 hidden sm:block" />
              Todas ({categorizedTasks.all.length})
            </TabsTrigger>
            <TabsTrigger value="overdue" className="gap-2 text-xs sm:text-sm">
              <AlertTriangle className="h-4 w-4 hidden sm:block" />
              Atrasadas ({categorizedTasks.overdue.length})
            </TabsTrigger>
            <TabsTrigger value="today" className="gap-2 text-xs sm:text-sm">
              <Clock className="h-4 w-4 hidden sm:block" />
              Hoje ({categorizedTasks.today.length})
            </TabsTrigger>
            <TabsTrigger value="upcoming" className="gap-2 text-xs sm:text-sm">
              <Calendar className="h-4 w-4 hidden sm:block" />
              7 dias ({categorizedTasks.upcoming.length})
            </TabsTrigger>
            <TabsTrigger value="completed" className="gap-2 text-xs sm:text-sm">
              <CheckCircle2 className="h-4 w-4 hidden sm:block" />
              Concluídas ({categorizedTasks.completed.length})
            </TabsTrigger>
          </ReorderableTabsList>
        </div>

        <Card>
          {isLoading ? (
            <CardContent className="py-12">
              <div className="flex items-center justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            </CardContent>
          ) : (
            <>
              <TabsContent value="all" className="m-0">
                <CardContent className="p-0">
                  <TasksTable tasks={categorizedTasks.all} />
                </CardContent>
              </TabsContent>

              <TabsContent value="overdue" className="m-0">
                <CardContent className="p-0">
                  <TasksTable tasks={categorizedTasks.overdue} />
                </CardContent>
              </TabsContent>

              <TabsContent value="today" className="m-0">
                <CardContent className="p-0">
                  <TasksTable tasks={categorizedTasks.today} />
                </CardContent>
              </TabsContent>

              <TabsContent value="upcoming" className="m-0">
                <CardContent className="p-0">
                  <TasksTable tasks={categorizedTasks.upcoming} />
                </CardContent>
              </TabsContent>

              <TabsContent value="completed" className="m-0">
                <CardContent className="p-0">
                  <TasksTable tasks={categorizedTasks.completed} />
                </CardContent>
              </TabsContent>
            </>
          )}
        </Card>
      </Tabs>
    </div>
  );
};

export default MinhasTarefas;
