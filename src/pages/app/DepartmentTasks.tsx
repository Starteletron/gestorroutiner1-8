import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { 
  Plus, 
  Search, 
  CheckCircle2, 
  Clock, 
  AlertCircle,
  FileText,
  Loader2,
  History,
  Pencil
} from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ReorderableTabsList } from "@/components/ui/reorderable-tabs-list";

interface DepartmentTasksProps {
  department: "fiscal" | "contabil" | "dp" | "financeiro" | "processual";
  title: string;
  icon: React.ReactNode;
}

const STATUS_OPTIONS = [
  { value: "novo", label: "Novo", color: "secondary" },
  { value: "em_andamento", label: "Em Andamento", color: "default" },
  { value: "aguardando_cliente", label: "Aguardando Cliente", color: "outline" },
  { value: "concluido", label: "Concluído", color: "default" },
];

const DepartmentTasks = ({ department, title, icon }: DepartmentTasksProps) => {
  const queryClient = useQueryClient();
  const { user, isAdmin } = useAuth();
  const currentMonth = format(new Date(), "yyyy-MM");
  const [selectedCompany, setSelectedCompany] = useState<string>("all");
  const [selectedCompetence, setSelectedCompetence] = useState<string>(currentMonth);
  const [searchTerm, setSearchTerm] = usePersistentFilter("DepartmentTasks:searchTerm", "");
  const [showNewTaskDialog, setShowNewTaskDialog] = useState(false);
  const [editingTask, setEditingTask] = useState<any>(null);
  
  // Form state for new/edit task
  const [taskForm, setTaskForm] = useState({
    titulo: "",
    descricao: "",
    prazo: "",
    company_id: "",
    observacao: "",
  });

  // Fetch companies where user is responsible (or all if admin)
  const { data: companies } = useQuery({
    queryKey: ["companies-for-department", department, user?.id, isAdmin],
    queryFn: async () => {
      if (!user?.id) return [];

      // If admin, get all active companies
      if (isAdmin) {
        const { data, error } = await supabase
          .from("companies")
          .select("id, razao_social, nome_fantasia, configuracoes")
          .eq("status", "ativo")
          .order("razao_social");
        if (error) throw error;
        
        // Filter by module enabled
        return (data || []).filter((company) => {
          const config = company.configuracoes as Record<string, boolean> | null;
          const moduleKey = `${department}_habilitado`;
          // Default to true for backwards compatibility
          return config?.[moduleKey] !== false;
        });
      }

      // Otherwise, get only companies where user is responsible for this department
      const { data: responsibles, error: respError } = await supabase
        .from("company_responsibles")
        .select("company_id")
        .eq("user_id", user.id)
        .eq("departamento", department);

      if (respError) throw respError;
      if (!responsibles?.length) return [];

      const companyIds = responsibles.map(r => r.company_id);

      const { data, error } = await supabase
        .from("companies")
        .select("id, razao_social, nome_fantasia, configuracoes")
        .eq("status", "ativo")
        .in("id", companyIds)
        .order("razao_social");
      if (error) throw error;
      
      // Filter by module enabled
      return (data || []).filter((company) => {
        const config = company.configuracoes as Record<string, boolean> | null;
        const moduleKey = `${department}_habilitado`;
        // Default to true for backwards compatibility
        return config?.[moduleKey] !== false;
      });
    },
    enabled: !!user?.id,
  });

  // Fetch competences
  const { data: competences } = useQuery({
    queryKey: ["competences"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("competences")
        .select("*")
        .order("ano_mes", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  // Fetch tasks for selected competence and department (filtered by user's companies)
  const { data: tasks, isLoading: loadingTasks } = useQuery({
    queryKey: ["department-tasks", department, selectedCompetence, selectedCompany, user?.id, isAdmin, companies?.map(c => c.id).join(",")],
    queryFn: async () => {
      // Get company IDs the user has access to
      const companyIds = companies?.map(c => c.id) || [];
      
      if (companyIds.length === 0) {
        return [];
      }

      let query = supabase
        .from("competence_tasks")
        .select(`
          *,
          company:companies(id, razao_social, nome_fantasia),
          competence:competences(ano_mes, status)
        `)
        .eq("departamento", department);

      // Also filters admins so companies with this module disabled stay hidden.
      query = query.in("company_id", companyIds);

      // Filter by competence
      const competence = competences?.find(c => c.ano_mes === selectedCompetence);
      if (competence) {
        query = query.eq("competence_id", competence.id);
      }

      // Filter by selected company
      if (selectedCompany !== "all") {
        query = query.eq("company_id", selectedCompany);
      }

      const { data, error } = await query.order("prazo", { ascending: true });
      if (error) throw error;
      return data;
    },
    enabled: !!competences && !!user?.id && companies !== undefined,
  });

  // Create/Update task mutation
  const taskMutation = useMutation({
    mutationFn: async (taskData: any) => {
      if (editingTask) {
        const { error } = await supabase
          .from("competence_tasks")
          .update({
            titulo: taskData.titulo,
            descricao: taskData.descricao,
            prazo: taskData.prazo || null,
            observacao: taskData.observacao || null,
          })
          .eq("id", editingTask.id);
        if (error) throw error;
      } else {
        const competence = competences?.find(c => c.ano_mes === selectedCompetence);
        if (!competence) throw new Error("Competência não encontrada");

        const { error } = await supabase
          .from("competence_tasks")
          .insert({
            titulo: taskData.titulo,
            descricao: taskData.descricao,
            prazo: taskData.prazo || null,
            company_id: taskData.company_id,
            competence_id: competence.id,
            departamento: department,
            observacao: taskData.observacao || null,
          });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["department-tasks"] });
      toast.success(editingTask ? "Tarefa atualizada!" : "Tarefa criada!");
      setShowNewTaskDialog(false);
      setEditingTask(null);
      resetForm();
    },
    onError: (error: any) => {
      toast.error(error.message || "Erro ao salvar tarefa");
    },
  });

  // Update task status mutation
  const updateStatusMutation = useMutation({
    mutationFn: async ({ taskId, status }: { taskId: string; status: string }) => {
      const updates: any = { status };
      if (status === "concluido") {
        updates.concluido_em = new Date().toISOString();
      } else {
        updates.concluido_em = null;
      }
      
      const { error } = await supabase
        .from("competence_tasks")
        .update(updates)
        .eq("id", taskId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["department-tasks"] });
      toast.success("Status atualizado!");
    },
    onError: (error: any) => {
      toast.error(error.message);
    },
  });

  const resetForm = () => {
    setTaskForm({
      titulo: "",
      descricao: "",
      prazo: "",
      company_id: "",
      observacao: "",
    });
  };

  const openEditDialog = (task: any) => {
    setEditingTask(task);
    setTaskForm({
      titulo: task.titulo,
      descricao: task.descricao || "",
      prazo: task.prazo || "",
      company_id: task.company_id,
      observacao: task.observacao || "",
    });
    setShowNewTaskDialog(true);
  };

  const handleSubmitTask = () => {
    if (!taskForm.titulo) {
      toast.error("Título é obrigatório");
      return;
    }
    if (!editingTask && !taskForm.company_id) {
      toast.error("Selecione uma empresa");
      return;
    }
    taskMutation.mutate(taskForm);
  };

  const getStatusBadge = (status: string) => {
    const statusConfig = STATUS_OPTIONS.find(s => s.value === status);
    return (
      <Badge variant={statusConfig?.color as any || "secondary"}>
        {statusConfig?.label || status}
      </Badge>
    );
  };

  const filteredTasks = tasks?.filter(task => {
    if (!searchTerm) return true;
    const search = searchTerm.toLowerCase();
    return (
      task.titulo?.toLowerCase().includes(search) ||
      task.company?.razao_social?.toLowerCase().includes(search) ||
      task.company?.nome_fantasia?.toLowerCase().includes(search)
    );
  });

  // Separate current and historical tasks
  const currentCompetence = competences?.find(c => c.ano_mes === selectedCompetence);
  const isHistorical = currentCompetence?.status === "fechada";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          {icon}
          <div>
            <h1 className="font-display text-2xl font-bold text-foreground">{title}</h1>
            <p className="text-muted-foreground">Gestão de tarefas e obrigações</p>
          </div>
        </div>
        {!isHistorical && (
          <Button className="btn-gold" onClick={() => {
            resetForm();
            setEditingTask(null);
            setShowNewTaskDialog(true);
          }}>
            <Plus className="h-4 w-4 mr-2" />
            Nova Tarefa Variável
          </Button>
        )}
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="py-4">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Buscar tarefa..."
                className="pl-9"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            <Select value={selectedCompetence} onValueChange={setSelectedCompetence}>
              <SelectTrigger>
                <SelectValue placeholder="Competência" />
              </SelectTrigger>
              <SelectContent>
                {competences?.map((comp) => (
                  <SelectItem key={comp.id} value={comp.ano_mes}>
                    {comp.ano_mes} {comp.status === "fechada" && "(Fechada)"}
                  </SelectItem>
                ))}
                {!competences?.find(c => c.ano_mes === currentMonth) && (
                  <SelectItem value={currentMonth}>{currentMonth}</SelectItem>
                )}
              </SelectContent>
            </Select>
            <Select value={selectedCompany} onValueChange={setSelectedCompany}>
              <SelectTrigger>
                <SelectValue placeholder="Todas as empresas" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas as empresas</SelectItem>
                {companies?.map((company) => (
                  <SelectItem key={company.id} value={company.id}>
                    {company.razao_social}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {isHistorical && (
              <div className="flex items-center gap-2 text-muted-foreground">
                <History className="h-4 w-4" />
                <span className="text-sm">Visualização histórica (somente leitura)</span>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Tasks Tabs */}
      <Tabs defaultValue="todas" className="space-y-4">
        <ReorderableTabsList groupKey="DepartmentTasks">
          <TabsTrigger value="todas" className="gap-2">
            <FileText className="h-4 w-4" />
            Todas ({filteredTasks?.length || 0})
          </TabsTrigger>
          <TabsTrigger value="pendentes" className="gap-2">
            <Clock className="h-4 w-4" />
            Pendentes ({filteredTasks?.filter(t => t.status !== "concluido").length || 0})
          </TabsTrigger>
          <TabsTrigger value="concluidas" className="gap-2">
            <CheckCircle2 className="h-4 w-4" />
            Concluídas ({filteredTasks?.filter(t => t.status === "concluido").length || 0})
          </TabsTrigger>
        </ReorderableTabsList>

        <TabsContent value="todas">
          <TasksTable 
            tasks={filteredTasks || []} 
            loading={loadingTasks}
            onStatusChange={(taskId, status) => updateStatusMutation.mutate({ taskId, status })}
            onEdit={openEditDialog}
            isHistorical={isHistorical}
            getStatusBadge={getStatusBadge}
          />
        </TabsContent>
        <TabsContent value="pendentes">
          <TasksTable 
            tasks={filteredTasks?.filter(t => t.status !== "concluido") || []} 
            loading={loadingTasks}
            onStatusChange={(taskId, status) => updateStatusMutation.mutate({ taskId, status })}
            onEdit={openEditDialog}
            isHistorical={isHistorical}
            getStatusBadge={getStatusBadge}
          />
        </TabsContent>
        <TabsContent value="concluidas">
          <TasksTable 
            tasks={filteredTasks?.filter(t => t.status === "concluido") || []} 
            loading={loadingTasks}
            onStatusChange={(taskId, status) => updateStatusMutation.mutate({ taskId, status })}
            onEdit={openEditDialog}
            isHistorical={isHistorical}
            getStatusBadge={getStatusBadge}
          />
        </TabsContent>
      </Tabs>

      {/* New/Edit Task Dialog */}
      <Dialog open={showNewTaskDialog} onOpenChange={setShowNewTaskDialog}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingTask ? "Editar Tarefa" : "Nova Tarefa Variável"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            {!editingTask && (
              <div className="space-y-2">
                <Label>Empresa *</Label>
                <Select value={taskForm.company_id} onValueChange={(v) => setTaskForm({ ...taskForm, company_id: v })}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione a empresa" />
                  </SelectTrigger>
                  <SelectContent>
                    {companies?.map((company) => (
                      <SelectItem key={company.id} value={company.id}>
                        {company.razao_social}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="space-y-2">
              <Label>Título *</Label>
              <Input
                placeholder="Ex: Conferência de NFe"
                value={taskForm.titulo}
                onChange={(e) => setTaskForm({ ...taskForm, titulo: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>Descrição</Label>
              <Textarea
                placeholder="Detalhes da tarefa..."
                value={taskForm.descricao}
                onChange={(e) => setTaskForm({ ...taskForm, descricao: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>Prazo</Label>
              <Input
                type="date"
                value={taskForm.prazo}
                onChange={(e) => setTaskForm({ ...taskForm, prazo: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>Observação</Label>
              <Textarea
                placeholder="Observações adicionais..."
                value={taskForm.observacao}
                onChange={(e) => setTaskForm({ ...taskForm, observacao: e.target.value })}
              />
            </div>
            <div className="flex justify-end gap-3 pt-4">
              <Button variant="outline" onClick={() => {
                setShowNewTaskDialog(false);
                setEditingTask(null);
                resetForm();
              }}>
                Cancelar
              </Button>
              <Button className="btn-gold" onClick={handleSubmitTask} disabled={taskMutation.isPending}>
                {taskMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                {editingTask ? "Salvar Alterações" : "Criar Tarefa"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

// Tasks Table Component
interface TasksTableProps {
  tasks: any[];
  loading: boolean;
  onStatusChange: (taskId: string, status: string) => void;
  onEdit: (task: any) => void;
  isHistorical: boolean;
  getStatusBadge: (status: string) => React.ReactNode;
}

const TasksTable = ({ tasks, loading, onStatusChange, onEdit, isHistorical, getStatusBadge }: TasksTableProps) => {
  if (loading) {
    return (
      <Card>
        <CardContent className="py-8 text-center">
          <Loader2 className="h-8 w-8 animate-spin mx-auto text-muted-foreground" />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Empresa</TableHead>
              <TableHead>Tarefa</TableHead>
              <TableHead>Prazo</TableHead>
              <TableHead>Status</TableHead>
              {!isHistorical && <TableHead className="text-right">Ações</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {tasks.length > 0 ? (
              tasks.map((task) => (
                <TableRow key={task.id}>
                  <TableCell className="font-medium">
                    {task.company?.razao_social || "-"}
                  </TableCell>
                  <TableCell>
                    <div>
                      <p className="font-medium">{task.titulo}</p>
                      {task.descricao && (
                        <p className="text-sm text-muted-foreground line-clamp-1">{task.descricao}</p>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    {task.prazo ? (
                      <span className={new Date(task.prazo) < new Date() && task.status !== "concluido" ? "text-destructive" : ""}>
                        {format(new Date(task.prazo), "dd/MM/yyyy")}
                      </span>
                    ) : "-"}
                  </TableCell>
                  <TableCell>{getStatusBadge(task.status)}</TableCell>
                  {!isHistorical && (
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Select
                          value={task.status}
                          onValueChange={(value) => onStatusChange(task.id, value)}
                        >
                          <SelectTrigger className="w-[150px]">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {STATUS_OPTIONS.map((status) => (
                              <SelectItem key={status.value} value={status.value}>
                                {status.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <Button variant="ghost" size="icon" onClick={() => onEdit(task)}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={isHistorical ? 4 : 5} className="text-center text-muted-foreground py-8">
                  <AlertCircle className="h-8 w-8 mx-auto mb-2 opacity-50" />
                  Nenhuma tarefa encontrada para esta competência.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
};

export default DepartmentTasks;
