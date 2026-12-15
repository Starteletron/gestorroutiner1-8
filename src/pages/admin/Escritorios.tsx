import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Tenant } from "@/contexts/TenantContext";
import EscritorioFormDialog from "@/components/admin/EscritorioFormDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Building2,
  Plus,
  Search,
  MoreHorizontal,
  Eye,
  Pencil,
  Users,
  Building,
  DollarSign,
  Trash2,
} from "lucide-react";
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
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

const Escritorios = () => {
  const { isSuperAdmin, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [search, setSearch] = usePersistentFilter("Escritorios:search", "");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedEscritorio, setSelectedEscritorio] = useState<Tenant | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Tenant | null>(null);
  const [deleting, setDeleting] = useState(false);
  const queryClient = useQueryClient();

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const { error } = await (supabase.from("tenants" as any).delete().eq("id", deleteTarget.id) as any);
    setDeleting(false);
    setDeleteTarget(null);
    if (error) {
      toast.error("Erro ao excluir escritório: " + error.message);
    } else {
      toast.success("Escritório excluído com sucesso");
      queryClient.invalidateQueries({ queryKey: ["tenants"] });
    }
  };

  const { data: escritorios = [], isLoading } = useQuery({
    queryKey: ["tenants"],
    queryFn: async () => {
      const { data, error } = await (supabase
        .from("tenants" as any)
        .select("*")
        .order("nome") as any);
      if (error) throw error;
      return data as Tenant[];
    },
    enabled: isSuperAdmin,
  });

  // Fetch usage stats
  const { data: stats = {} } = useQuery({
    queryKey: ["tenants-stats", escritorios.map(e => e.id).join(",")],
    queryFn: async () => {
      const statsMap: Record<string, { empresas: number; usuarios: number }> = {};
      
      for (const tenant of escritorios) {
        const companiesQuery = supabase.from("companies").select("id", { count: "exact", head: true }) as any;
        const profilesQuery = supabase.from("profiles").select("id", { count: "exact", head: true }) as any;
        
        const [empresasRes, usuariosRes] = await Promise.all([
          companiesQuery.eq("tenant_id", tenant.id),
          profilesQuery.eq("tenant_id", tenant.id).eq("user_type", "internal"),
        ]);
        
        statsMap[tenant.id] = {
          empresas: empresasRes.count || 0,
          usuarios: usuariosRes.count || 0,
        };
      }
      
      return statsMap;
    },
    enabled: escritorios.length > 0,
  });

  const filteredEscritorios = escritorios.filter((e) =>
    e.nome.toLowerCase().includes(search.toLowerCase()) ||
    e.cnpj?.includes(search) ||
    e.email?.toLowerCase().includes(search.toLowerCase())
  );

  const handleEdit = (escritorio: Tenant) => {
    setSelectedEscritorio(escritorio);
    setDialogOpen(true);
  };

  const handleNew = () => {
    setSelectedEscritorio(null);
    setDialogOpen(true);
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "ativo":
        return <Badge className="bg-green-500/10 text-green-600 border-green-200">Ativo</Badge>;
      case "suspenso":
        return <Badge className="bg-yellow-500/10 text-yellow-600 border-yellow-200">Suspenso</Badge>;
      case "cancelado":
        return <Badge className="bg-red-500/10 text-red-600 border-red-200">Cancelado</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  // Summary cards
  const totalAtivos = escritorios.filter(e => e.status === "ativo").length;
  const totalSuspensos = escritorios.filter(e => e.status === "suspenso").length;
  const receitaMensal = escritorios
    .filter(e => e.status === "ativo")
    .reduce((sum, e) => sum + (e.valor_mensal || 0), 0);

  // Redirect if not super admin
  if (!authLoading && !isSuperAdmin) {
    navigate("/app");
    return null;
  }

  if (authLoading || isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-pulse text-muted-foreground">Carregando...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold flex items-center gap-2">
            <Building2 className="h-6 w-6 text-primary" />
            Escritórios
          </h1>
          <p className="text-muted-foreground">
            Gerencie os escritórios de contabilidade
          </p>
        </div>
        <Button onClick={handleNew}>
          <Plus className="h-4 w-4 mr-2" />
          Novo Escritório
        </Button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total de Escritórios
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <Building className="h-5 w-5 text-primary" />
              <span className="text-2xl font-bold">{escritorios.length}</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Escritórios Ativos
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <Building2 className="h-5 w-5 text-green-500" />
              <span className="text-2xl font-bold text-green-600">{totalAtivos}</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Suspensos
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <Building2 className="h-5 w-5 text-yellow-500" />
              <span className="text-2xl font-bold text-yellow-600">{totalSuspensos}</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Receita Mensal
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <DollarSign className="h-5 w-5 text-primary" />
              <span className="text-2xl font-bold">
                {receitaMensal.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Buscar por nome, CNPJ ou email..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9"
        />
      </div>

      {/* Table */}
      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Escritório</TableHead>
              <TableHead>Plano</TableHead>
              <TableHead>Valor</TableHead>
              <TableHead>Empresas</TableHead>
              <TableHead>Usuários</TableHead>
              <TableHead>Módulos</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="w-[50px]"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredEscritorios.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                  {search ? "Nenhum escritório encontrado" : "Nenhum escritório cadastrado"}
                </TableCell>
              </TableRow>
            ) : (
              filteredEscritorios.map((escritorio) => (
                <TableRow key={escritorio.id}>
                  <TableCell>
                    <div>
                      <p className="font-medium">{escritorio.nome}</p>
                      {escritorio.cnpj && (
                        <p className="text-xs text-muted-foreground">{escritorio.cnpj}</p>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className="capitalize">
                      {escritorio.plano}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {escritorio.valor_mensal.toLocaleString("pt-BR", {
                      style: "currency",
                      currency: "BRL",
                    })}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1">
                      <Building className="h-3.5 w-3.5 text-muted-foreground" />
                      <span>
                        {stats[escritorio.id]?.empresas || 0}/{escritorio.limite_empresas}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1">
                      <Users className="h-3.5 w-3.5 text-muted-foreground" />
                      <span>
                        {stats[escritorio.id]?.usuarios || 0}/{escritorio.limite_usuarios}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary">
                      {escritorio.modulos_habilitados?.length || 0} módulos
                    </Badge>
                  </TableCell>
                  <TableCell>{getStatusBadge(escritorio.status)}</TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon">
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => navigate(`/admin/escritorios/${escritorio.id}`)}>
                          <Eye className="h-4 w-4 mr-2" />
                          Ver Detalhes
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => handleEdit(escritorio)}>
                          <Pencil className="h-4 w-4 mr-2" />
                          Editar
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          className="text-destructive focus:text-destructive"
                          onClick={() => setDeleteTarget(escritorio)}
                        >
                          <Trash2 className="h-4 w-4 mr-2" />
                          Excluir
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>

      {/* Dialog */}
      <EscritorioFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        escritorio={selectedEscritorio}
      />

      {/* Delete Confirmation */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir escritório</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja excluir o escritório <strong>{deleteTarget?.nome}</strong>?
              Todos os dados vinculados (empresas, usuários, certificados, financeiro, etc.) serão excluídos permanentemente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? "Excluindo..." : "Excluir"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default Escritorios;
