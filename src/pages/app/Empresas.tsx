import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Plus, Search, Building2, Eye, Pencil, MoreHorizontal, Upload, CalendarDays, User, Users, Trash2 } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { useNavigate } from "react-router-dom";
import { EmpresaFormDialog } from "@/components/app/empresas/EmpresaFormDialog";
import { ImportDialog } from "@/components/app/empresas/ImportDialog";
import { CompetenciaManager } from "@/components/app/empresas/CompetenciaManager";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { ReorderableTabsList } from "@/components/ui/reorderable-tabs-list";

const Empresas = () => {
  const { user, profile, roles, isAdmin, isSuperAdmin } = useAuth();
  const [searchTerm, setSearchTerm] = usePersistentFilter("Empresas:searchTerm", "");
  const [tipoPessoaFilter, setTipoPessoaFilter] = usePersistentFilter<string>("Empresas:tipoPessoaFilter", "todos");
  const [statusFilter, setStatusFilter] = usePersistentFilter<string>("Empresas:statusFilter", "todos");
  const [currentPage, setCurrentPage] = useState(1);
  const PAGE_SIZE = 20;
  const [showForm, setShowForm] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [initialTipoPessoa, setInitialTipoPessoa] = useState<"PF" | "PJ">("PJ");
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; nome: string } | null>(null);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const hasFullAccess = isAdmin || isSuperAdmin || roles.includes("super_admin") || roles.includes("socio_admin");

  const { data: empresas, isLoading, refetch } = useQuery({
    queryKey: ["companies", profile?.tenant_id, hasFullAccess, user?.id],
    queryFn: async () => {
      let query = (supabase
        .from("companies")
        .select("*")
        .order("razao_social") as any);

      if (!hasFullAccess) {
        // Colaborador interno: apenas empresas sob sua responsabilidade
        if (!user?.id) return [];

        const { data: responsibles, error: respError } = await supabase
          .from("company_responsibles")
          .select("company_id")
          .eq("user_id", user.id);

        if (respError) throw respError;

        const companyIds = [...new Set((responsibles || []).map((r) => r.company_id))];
        if (companyIds.length === 0) return [];

        query = query.in("id", companyIds);

        if (profile?.tenant_id) {
          query = query.eq("tenant_id", profile.tenant_id);
        }
      }

      const { data, error } = await query;
      if (error) throw error;
      return data;
    },
  });


  const deleteMutation = useMutation({
    mutationFn: async (companyId: string) => {
      const { error } = await supabase
        .from("companies")
        .delete()
        .eq("id", companyId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Empresa excluída com sucesso!");
      queryClient.invalidateQueries({ queryKey: ["companies"] });
      setDeleteTarget(null);
    },
    onError: (error: Error) => {
      toast.error("Erro ao excluir empresa: " + error.message);
    },
  });

  const toggleStatusMutation = useMutation({
    mutationFn: async ({ id, novoStatus }: { id: string; novoStatus: "ativo" | "inativo" }) => {
      const { error } = await supabase
        .from("companies")
        .update({ status: novoStatus })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: (_, vars) => {
      toast.success(vars.novoStatus === "inativo" ? "Empresa inativada com sucesso!" : "Empresa ativada com sucesso!");
      queryClient.invalidateQueries({ queryKey: ["companies"] });
    },
    onError: (error: Error) => {
      toast.error("Erro ao atualizar status: " + error.message);
    },
  });


  const filteredEmpresas = empresas?.filter((empresa) => {
    const matchesSearch = 
      empresa.razao_social?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      empresa.cnpj?.includes(searchTerm) ||
      empresa.cpf?.includes(searchTerm) ||
      empresa.nome_fantasia?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      empresa.nome_completo?.toLowerCase().includes(searchTerm.toLowerCase());
    
    const matchesTipo = tipoPessoaFilter === "todos" || empresa.tipo_pessoa === tipoPessoaFilter;
    const matchesStatus = statusFilter === "todos" || empresa.status === statusFilter;
    
    return matchesSearch && matchesTipo && matchesStatus;
  });

  const totalPages = Math.max(1, Math.ceil((filteredEmpresas?.length || 0) / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedEmpresas = filteredEmpresas?.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  // Reset to page 1 when filters change
  if (currentPage !== 1 && (searchTerm || tipoPessoaFilter !== "todos") && safePage > totalPages) {
    setCurrentPage(1);
  }

  const handleNewCliente = (tipo: "PF" | "PJ") => {
    setInitialTipoPessoa(tipo);
    setShowForm(true);
  };

  // Contadores baseados no filtro de status
  const statusFilteredEmpresas = empresas?.filter(e => statusFilter === "todos" || e.status === statusFilter);
  const countPF = statusFilteredEmpresas?.filter(e => e.tipo_pessoa === "PF").length || 0;
  const countPJ = statusFilteredEmpresas?.filter(e => e.tipo_pessoa === "PJ").length || 0;
  const countTotal = statusFilteredEmpresas?.length || 0;

  return (
    <div className="space-y-6">
      {!isSuperAdmin && !profile?.tenant_id && (
        <Card className="border-destructive/40 bg-destructive/5">
          <CardContent className="pt-6">
            <p className="font-medium">Seu perfil não está vinculado a um escritório</p>
            <p className="text-sm text-muted-foreground">
              Por isso nenhuma empresa é exibida. Peça ao administrador para vincular seu usuário
              ao escritório.
            </p>
          </CardContent>
        </Card>
      )}
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground">Clientes</h1>
          <p className="text-muted-foreground">
            {hasFullAccess
              ? "Cadastro e gestão de clientes (PF e PJ)"
              : "Clientes sob sua responsabilidade"}
          </p>
        </div>
        <div className="flex gap-2">
          <Button 
            variant="outline" 
            onClick={() => setShowImport(true)}
            className="border-border text-foreground hover:bg-accent"
          >
            <Upload className="h-4 w-4 mr-2" />
            Importar
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button className="btn-gold">
                <Plus className="h-4 w-4 mr-2" />
                Novo Cliente
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => handleNewCliente("PJ")}>
                <Building2 className="h-4 w-4 mr-2" />
                Pessoa Jurídica (PJ)
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleNewCliente("PF")}>
                <User className="h-4 w-4 mr-2" />
                Pessoa Física (PF)
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <Tabs defaultValue="empresas" className="space-y-4">
        <ReorderableTabsList groupKey="Empresas">
          <TabsTrigger value="empresas" className="gap-2">
            <Building2 className="h-4 w-4" />
            Empresas
          </TabsTrigger>
          <TabsTrigger value="competencias" className="gap-2">
            <CalendarDays className="h-4 w-4" />
            Competências
          </TabsTrigger>
        </ReorderableTabsList>

        <TabsContent value="empresas" className="space-y-4">
          {/* Stats Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Card className="cursor-pointer hover:border-primary/50 transition-colors" onClick={() => setTipoPessoaFilter("todos")}>
              <CardContent className="py-4 flex items-center gap-4">
                <div className="p-2 bg-primary/10 rounded-lg">
                  <Users className="h-6 w-6 text-primary" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{countTotal}</p>
                  <p className="text-sm text-muted-foreground">Total de Clientes</p>
                </div>
              </CardContent>
            </Card>
            <Card className="cursor-pointer hover:border-primary/50 transition-colors" onClick={() => setTipoPessoaFilter("PJ")}>
              <CardContent className="py-4 flex items-center gap-4">
                <div className="p-2 bg-blue-500/10 rounded-lg">
                  <Building2 className="h-6 w-6 text-blue-500" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{countPJ}</p>
                  <p className="text-sm text-muted-foreground">Pessoa Jurídica</p>
                </div>
              </CardContent>
            </Card>
            <Card className="cursor-pointer hover:border-primary/50 transition-colors" onClick={() => setTipoPessoaFilter("PF")}>
              <CardContent className="py-4 flex items-center gap-4">
                <div className="p-2 bg-green-500/10 rounded-lg">
                  <User className="h-6 w-6 text-green-500" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{countPF}</p>
                  <p className="text-sm text-muted-foreground">Pessoa Física</p>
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
                    placeholder="Buscar por nome, CPF, CNPJ..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-9"
                  />
                </div>
                <Select value={tipoPessoaFilter} onValueChange={setTipoPessoaFilter}>
                  <SelectTrigger className="w-[180px]">
                    <SelectValue placeholder="Tipo de Pessoa" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todos">Todos os Tipos</SelectItem>
                    <SelectItem value="PJ">Pessoa Jurídica</SelectItem>
                    <SelectItem value="PF">Pessoa Física</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="w-[150px]">
                    <SelectValue placeholder="Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todos">Todos</SelectItem>
                    <SelectItem value="ativo">Ativos</SelectItem>
                    <SelectItem value="inativo">Inativos</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>

          {/* Table */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <Users className="h-5 w-5" />
                Lista de Clientes
                {filteredEmpresas && <Badge variant="outline">{filteredEmpresas.length}</Badge>}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="text-center py-8 text-muted-foreground">Carregando...</div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Tipo</TableHead>
                      <TableHead>Nome / Razão Social</TableHead>
                      <TableHead>CPF / CNPJ</TableHead>
                      <TableHead className="hidden md:table-cell">Regime</TableHead>
                      <TableHead className="hidden lg:table-cell">Cidade/UF</TableHead>
                       <TableHead>Status</TableHead>
                       <TableHead className="hidden md:table-cell">Fiscal</TableHead>
                       <TableHead className="text-right">Ações</TableHead>
                     </TableRow>
                   </TableHeader>
                  <TableBody>
                    {paginatedEmpresas && paginatedEmpresas.length > 0 ? (
                      paginatedEmpresas.map((empresa) => (
                        <TableRow 
                          key={empresa.id} 
                          className="cursor-pointer hover:bg-muted/50"
                          onClick={() => navigate(`/app/empresas/${empresa.id}`)}
                        >
                          <TableCell>
                            <Badge variant={empresa.tipo_pessoa === "PF" ? "outline" : "secondary"}>
                              {empresa.tipo_pessoa === "PF" ? (
                                <><User className="h-3 w-3 mr-1" /> PF</>
                              ) : (
                                <><Building2 className="h-3 w-3 mr-1" /> PJ</>
                              )}
                            </Badge>
                          </TableCell>
                          <TableCell className="font-medium">
                            <div>
                              <p>{empresa.tipo_pessoa === "PF" ? empresa.nome_completo || empresa.razao_social : empresa.razao_social}</p>
                              {empresa.tipo_pessoa === "PJ" && empresa.nome_fantasia && (
                                <p className="text-sm text-muted-foreground">{empresa.nome_fantasia}</p>
                              )}
                              {empresa.tipo_pessoa === "PF" && empresa.profissao && (
                                <p className="text-sm text-muted-foreground">{empresa.profissao}</p>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="font-mono text-sm">
                            {empresa.tipo_pessoa === "PF" ? empresa.cpf || "-" : empresa.cnpj}
                          </TableCell>
                          <TableCell className="hidden md:table-cell">
                            {empresa.regime_tributario || "-"}
                          </TableCell>
                          <TableCell className="hidden lg:table-cell">
                            {empresa.endereco_cidade && empresa.endereco_uf
                              ? `${empresa.endereco_cidade}/${empresa.endereco_uf}`
                              : "-"}
                          </TableCell>
                           <TableCell>
                             <Badge variant={empresa.status === "ativo" ? "default" : "secondary"}>
                               {empresa.status === "ativo" ? "Ativo" : "Inativo"}
                             </Badge>
                           </TableCell>
                           <TableCell className="hidden md:table-cell">
                             {(() => {
                               const validUntil = empresa.certificate_valid_until ? new Date(empresa.certificate_valid_until) : null;
                               const expired = validUntil ? validUntil < new Date() : false;
                               if (empresa.fiscal_ready_to_issue) return <Badge className="bg-emerald-600 hover:bg-emerald-600">🟢 Pronta</Badge>;
                               if (expired) return <Badge variant="destructive">🔴 Cert. vencido</Badge>;
                               if (!empresa.spedy_company_id) return <Badge variant="secondary">🟡 Não sincronizada</Badge>;
                               if (empresa.spedy_connected === false) return <Badge variant="destructive">🔴 Desconectada</Badge>;
                               return <Badge variant="secondary">🟡 Pendente</Badge>;
                             })()}
                           </TableCell>
                          <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon">
                                  <MoreHorizontal className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem onClick={() => navigate(`/app/empresas/${empresa.id}`)}>
                                  <Eye className="h-4 w-4 mr-2" />
                                  Visualizar
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => navigate(`/app/empresas/${empresa.id}`)}>
                                  <Pencil className="h-4 w-4 mr-2" />
                                  Editar
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  onClick={() => toggleStatusMutation.mutate({
                                    id: empresa.id,
                                    novoStatus: empresa.status === "ativo" ? "inativo" : "ativo",
                                  })}
                                >
                                  {empresa.status === "ativo" ? "Inativar" : "Ativar"}
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem 
                                  className="text-destructive focus:text-destructive"
                                  onClick={() => setDeleteTarget({ 
                                    id: empresa.id, 
                                    nome: empresa.tipo_pessoa === "PF" 
                                      ? empresa.nome_completo || empresa.razao_social 
                                      : empresa.razao_social 
                                  })}
                                >
                                  <Trash2 className="h-4 w-4 mr-2" />
                                  Excluir
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </TableCell>
                        </TableRow>
                      ))
                    ) : (
                      <TableRow>
                        <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                          {searchTerm || tipoPessoaFilter !== "todos"
                            ? "Nenhum cliente encontrado com os filtros aplicados."
                            : hasFullAccess
                              ? "Nenhum cliente cadastrado ainda. Clique em 'Novo Cliente' para começar."
                              : "Você ainda não é responsável por nenhuma empresa. Peça ao administrador para atribuir empresas a você."}
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              )}
              {totalPages > 1 && (
                <div className="flex items-center justify-between mt-4 flex-wrap gap-2">
                  <p className="text-sm text-muted-foreground">
                    Mostrando {(safePage - 1) * PAGE_SIZE + 1}-{Math.min(safePage * PAGE_SIZE, filteredEmpresas?.length || 0)} de {filteredEmpresas?.length || 0}
                  </p>
                  <div className="flex flex-wrap items-center gap-1">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      disabled={safePage === 1}
                    >
                      Anterior
                    </Button>
                    {Array.from({ length: totalPages }, (_, i) => i + 1)
                      .filter((p) => p === 1 || p === totalPages || Math.abs(p - safePage) <= 2)
                      .map((p, idx, arr) => (
                        <div key={p} className="flex items-center gap-1">
                          {idx > 0 && arr[idx - 1] !== p - 1 && (
                            <span className="text-muted-foreground px-1">...</span>
                          )}
                          <Button
                            variant={p === safePage ? "default" : "outline"}
                            size="sm"
                            className="min-w-[36px]"
                            onClick={() => setCurrentPage(p)}
                          >
                            {p}
                          </Button>
                        </div>
                      ))}
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      disabled={safePage === totalPages}
                    >
                      Próxima
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="competencias">
          <CompetenciaManager />
        </TabsContent>
      </Tabs>

      {/* Form Dialog */}
      <EmpresaFormDialog
        open={showForm}
        onOpenChange={setShowForm}
        onSuccess={() => {
          setShowForm(false);
          refetch();
        }}
        initialTipoPessoa={initialTipoPessoa}
      />

      {/* Import Dialog */}
      <ImportDialog
        open={showImport}
        onOpenChange={setShowImport}
        onSuccess={refetch}
      />

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir Empresa</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja excluir <strong>{deleteTarget?.nome}</strong>? 
              Esta ação não pode ser desfeita e todos os dados relacionados serão perdidos.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction 
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
            >
              {deleteMutation.isPending ? "Excluindo..." : "Excluir"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default Empresas;
