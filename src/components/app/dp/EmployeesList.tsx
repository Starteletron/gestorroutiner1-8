import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useClient } from "@/contexts/ClientContext";
import { toast } from "sonner";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Plus, Search, MoreVertical, Pencil, Trash2, User, Users, Building2, Briefcase, Clock, Upload, Download } from "lucide-react";
import { EmployeeFormDialog } from "./EmployeeFormDialog";
import { EmployeeImportDialog } from "./EmployeeImportDialog";
import { EmployeeExportDialog } from "./EmployeeExportDialog";

interface EmployeesListProps {
  companyId: string;
  companyName?: string;
}

const RH_ACCESS_MODULES = [
  "rh",
  "rh_lista",
  "rh_dashboard",
  "rh_salarios",
  "rh_folha_recibos",
  "rh_metas",
  "rh_adiantamentos",
  "rh_contratos",
  "rh_rescisao",
  "funcionarios",
];

export function EmployeesList({ companyId, companyName }: EmployeesListProps) {
  const { profile, isInternalUser, isAdmin, roles } = useAuth();
  const { memberModules, permissionsLoading } = useClient();
  const queryClient = useQueryClient();
  const [search, setSearch] = usePersistentFilter("EmployeesList:search", "");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [importDialogOpen, setImportDialogOpen] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState<any>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [exportDialogOpen, setExportDialogOpen] = useState(false);
  const [employeeToDelete, setEmployeeToDelete] = useState<any>(null);

  // Check if client user has permission
  const { data: canAccessPII = false, isLoading: checkingAccess } = useQuery({
    queryKey: ["can-access-employees-pii", profile?.id, companyId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("can_access_employee_pii", {
        _user_id: profile?.id,
        _company_id: companyId
      });
      if (error) {
        console.error("Error checking employee PII access:", error);
        return false;
      }
      return !!data;
    },
    enabled: !!profile?.id && !!companyId,
  });

  // Fallback: usuários com permissão de RH concedida por módulos (rh, rh_lista, funcionarios...)
  // ou com papel cliente_rh/cliente_admin também podem ver a lista, mesmo que a função do banco
  // ainda não reconheça essa configuração.
  const hasRhRole = roles.includes("cliente_rh") || roles.includes("cliente_admin");
  const hasRhModuleAccess =
    memberModules === null
      ? isAdmin || isInternalUser || hasRhRole
      : memberModules.some((m) => RH_ACCESS_MODULES.includes(m));
  const canViewEmployees = canAccessPII === true || hasRhModuleAccess || hasRhRole;

  const { data: employees = [], isLoading } = useQuery({
    queryKey: ["employees", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("employees")
        .select("*")
        .eq("company_id", companyId)
        .order("nome");
      if (error) throw error;
      return data;
    },
    enabled: !!companyId,
  });

  const filteredEmployees = employees.filter((emp) =>
    emp.nome.toLowerCase().includes(search.toLowerCase()) ||
    emp.cpf?.toLowerCase().includes(search.toLowerCase()) ||
    emp.cargo?.toLowerCase().includes(search.toLowerCase()) ||
    (emp as any).cnpj?.includes(search) ||
    (emp as any).razao_social?.toLowerCase().includes(search.toLowerCase())
  );

  const cltCount = employees.filter((e) => (e as any).tipo_colaborador !== "prestador").length;
  const prestadorCount = employees.filter((e) => (e as any).tipo_colaborador === "prestador").length;

  const handleEdit = (employee: any) => {
    setSelectedEmployee(employee);
    setDialogOpen(true);
  };

  const handleDelete = async () => {
    if (!employeeToDelete) return;
    
    try {
      const { error } = await supabase
        .from("employees")
        .delete()
        .eq("id", employeeToDelete.id);
      
      if (error) throw error;
      
      toast.success("Colaborador excluído com sucesso");
      queryClient.invalidateQueries({ queryKey: ["employees", companyId] });
    } catch (error: any) {
      toast.error(error.message || "Erro ao excluir colaborador");
    } finally {
      setDeleteDialogOpen(false);
      setEmployeeToDelete(null);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "ativo":
        return <Badge className="bg-green-500/10 text-green-600 border-green-500/20">Ativo</Badge>;
      case "afastado":
        return <Badge className="bg-yellow-500/10 text-yellow-600 border-yellow-500/20">Afastado</Badge>;
      case "ferias":
        return <Badge className="bg-blue-500/10 text-blue-600 border-blue-500/20">Férias</Badge>;
      case "demitido":
        return <Badge className="bg-red-500/10 text-red-600 border-red-500/20">Demitido</Badge>;
      case "pendente":
        return <Badge className="bg-amber-500/10 text-amber-600 border-amber-500/20"><Clock className="h-3 w-3 mr-1" />Pendente</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const formatCurrency = (value: number | null) => {
    if (!value) return "-";
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(value);
  };

  const getTipoColaboradorBadge = (employee: any) => {
    if (employee.tipo_colaborador === "prestador") {
      if (employee.prestador_tipo === "mei") {
        return <Badge variant="outline" className="bg-orange-500/10 text-orange-600 border-orange-500/20">MEI</Badge>;
      }
      return <Badge variant="outline" className="bg-purple-500/10 text-purple-600 border-purple-500/20">PJ</Badge>;
    }
    return <Badge variant="outline" className="bg-blue-500/10 text-blue-600 border-blue-500/20">CLT</Badge>;
  };

  const activeCount = employees.filter((e) => e.status === "ativo").length;
  const onLeaveCount = employees.filter((e) => e.status === "afastado" || e.status === "ferias").length;

  if (checkingAccess || permissionsLoading) {
    return <div className="p-8 text-center text-muted-foreground">Verificando permissões...</div>;
  }

  if (!canViewEmployees) {
    return (
      <Card className="border-destructive/20 bg-destructive/5">
        <CardContent className="py-12 flex flex-col items-center text-center space-y-4">
          <div className="bg-destructive/10 p-4 rounded-full">
            <Users className="h-8 w-8 text-destructive" />
          </div>
          <div className="space-y-2 max-w-md">
            <CardTitle className="text-xl">Acesso Restrito</CardTitle>
            <p className="text-muted-foreground">
              Você não possui permissão para visualizar os dados de RH e colaboradores desta empresa. 
              Solicite acesso ao administrador se necessário.
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-primary" />
              <span className="text-2xl font-bold">{employees.length}</span>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">CLT</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <Briefcase className="h-5 w-5 text-blue-500" />
              <span className="text-2xl font-bold text-blue-600">{cltCount}</span>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Prestadores (PJ/MEI)</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <Building2 className="h-5 w-5 text-purple-500" />
              <span className="text-2xl font-bold text-purple-600">{prestadorCount}</span>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Ativos</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <User className="h-5 w-5 text-green-500" />
              <span className="text-2xl font-bold text-green-600">{activeCount}</span>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar por nome, CPF ou cargo..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <div className="flex gap-2">
          <Button 
            variant="outline" 
            onClick={() => setExportDialogOpen(true)}
            className="border-border text-foreground hover:bg-accent"
          >
            <Download className="h-4 w-4 mr-2" />
            Exportar
          </Button>
          <Button 
            variant="outline" 
            onClick={() => setImportDialogOpen(true)}
            className="border-border text-foreground hover:bg-accent"
          >
            <Upload className="h-4 w-4 mr-2" />
            Importar
          </Button>
          <Button onClick={() => { setSelectedEmployee(null); setDialogOpen(true); }}>
            <Plus className="h-4 w-4 mr-2" />
            Novo Colaborador
          </Button>
        </div>
      </div>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-8 text-center text-muted-foreground">Carregando...</div>
          ) : filteredEmployees.length === 0 ? (
            <div className="p-8 text-center text-muted-foreground">
              {search ? "Nenhum colaborador encontrado" : "Nenhum colaborador cadastrado"}
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Nome / Razão Social</TableHead>
                  <TableHead>CPF / CNPJ</TableHead>
                  <TableHead>Cargo/Função</TableHead>
                  <TableHead>Início</TableHead>
                  <TableHead>Valor</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-[50px]"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredEmployees.map((employee: any) => (
                  <TableRow key={employee.id}>
                    <TableCell>{getTipoColaboradorBadge(employee)}</TableCell>
                    <TableCell className="font-medium">
                      <div>
                        <p>{employee.tipo_colaborador === "prestador" ? employee.razao_social || employee.nome : employee.nome}</p>
                        {employee.tipo_colaborador === "prestador" && employee.nome_fantasia && (
                          <p className="text-xs text-muted-foreground">{employee.nome_fantasia}</p>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-sm">
                      {employee.tipo_colaborador === "prestador" 
                        ? employee.cnpj || "-" 
                        : employee.cpf || "-"}
                    </TableCell>
                    <TableCell>{employee.cargo || "-"}</TableCell>
                    <TableCell>
                      {employee.tipo_colaborador === "prestador"
                        ? employee.data_inicio_contrato
                          ? format(new Date(employee.data_inicio_contrato), "dd/MM/yyyy", { locale: ptBR })
                          : "-"
                        : employee.data_admissao
                          ? format(new Date(employee.data_admissao), "dd/MM/yyyy", { locale: ptBR })
                          : "-"}
                    </TableCell>
                    <TableCell>
                      {employee.tipo_colaborador === "prestador" 
                        ? formatCurrency(employee.valor_contrato)
                        : formatCurrency(employee.salario_base)}
                    </TableCell>
                    <TableCell>{getStatusBadge(employee.status || "ativo")}</TableCell>
                    <TableCell>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon">
                            <MoreVertical className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => handleEdit(employee)}>
                            <Pencil className="h-4 w-4 mr-2" />
                            Editar
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            className="text-destructive"
                            onClick={() => {
                              setEmployeeToDelete(employee);
                              setDeleteDialogOpen(true);
                            }}
                          >
                            <Trash2 className="h-4 w-4 mr-2" />
                            Excluir
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <EmployeeExportDialog
        open={exportDialogOpen}
        onOpenChange={setExportDialogOpen}
        employees={filteredEmployees}
      />

      <EmployeeImportDialog
        open={importDialogOpen}
        onOpenChange={setImportDialogOpen}
        companyId={companyId}
        companyName={companyName}
      />

      <EmployeeFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        employee={selectedEmployee}
        companyId={companyId}
      />

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar Exclusão</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja excluir o colaborador "{employeeToDelete?.nome}"?
              Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground">
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
