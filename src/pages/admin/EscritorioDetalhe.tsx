import { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Tenant, ALL_MODULES } from "@/contexts/TenantContext";
import EscritorioFormDialog from "@/components/admin/EscritorioFormDialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  ArrowLeft,
  Building2,
  Pencil,
  Users,
  Building,
  Mail,
  Phone,
  Calendar,
  CreditCard,
  CheckCircle2,
  XCircle,
} from "lucide-react";

const EscritorioDetalhe = () => {
  const { id } = useParams<{ id: string }>();
  const { isSuperAdmin, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [editDialogOpen, setEditDialogOpen] = useState(false);

  if (!authLoading && !isSuperAdmin) {
    navigate("/app");
    return null;
  }

  const { data: escritorio, isLoading, refetch } = useQuery({
    queryKey: ["tenant", id],
    queryFn: async () => {
      const { data, error } = await (supabase
        .from("tenants" as any)
        .select("*")
        .eq("id", id)
        .single() as any);
      if (error) throw error;
      return data as Tenant;
    },
    enabled: !!id && isSuperAdmin,
  });

  const { data: empresas = [] } = useQuery({
    queryKey: ["tenant-companies", id],
    queryFn: async () => {
      const query = supabase.from("companies").select("id, razao_social, cnpj, cpf, tipo_pessoa, status") as any;
      const { data, error } = await query.eq("tenant_id", id).order("razao_social");
      if (error) throw error;
      return data || [];
    },
    enabled: !!id && isSuperAdmin,
  });

  const { data: usuarios = [] } = useQuery({
    queryKey: ["tenant-users", id],
    queryFn: async () => {
      const query = supabase.from("profiles").select("id, full_name, email, user_type") as any;
      const { data, error } = await query.or(`tenant_id.eq.${id},tenant_id.is.null`).eq("user_type", "internal").order("full_name");
      if (error) throw error;
      return data || [];
    },
    enabled: !!id && isSuperAdmin,
  });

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

  if (authLoading || isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-pulse text-muted-foreground">Carregando...</div>
      </div>
    );
  }

  if (!escritorio) {
    return (
      <div className="text-center py-12">
        <p className="text-muted-foreground">Escritório não encontrado</p>
        <Button variant="link" onClick={() => navigate("/admin/escritorios")}>
          Voltar para lista
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => navigate("/admin/escritorios")}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-display font-bold">{escritorio.nome}</h1>
              {getStatusBadge(escritorio.status)}
            </div>
            {escritorio.cnpj && (
              <p className="text-muted-foreground">{escritorio.cnpj}</p>
            )}
          </div>
        </div>
        <Button onClick={() => setEditDialogOpen(true)}>
          <Pencil className="h-4 w-4 mr-2" />
          Editar
        </Button>
      </div>

      {/* Info Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <CreditCard className="h-4 w-4" />
              Plano
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xl font-semibold capitalize">{escritorio.plano}</p>
            <p className="text-sm text-muted-foreground">
              {escritorio.valor_mensal.toLocaleString("pt-BR", {
                style: "currency",
                currency: "BRL",
              })}/mês
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <Building className="h-4 w-4" />
              Empresas
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xl font-semibold">
              {empresas.length} / {escritorio.limite_empresas}
            </p>
            <p className="text-sm text-muted-foreground">
              {Math.round((empresas.length / escritorio.limite_empresas) * 100)}% utilizado
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <Users className="h-4 w-4" />
              Usuários
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xl font-semibold">
              {usuarios.length} / {escritorio.limite_usuarios}
            </p>
            <p className="text-sm text-muted-foreground">
              {Math.round((usuarios.length / escritorio.limite_usuarios) * 100)}% utilizado
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <Calendar className="h-4 w-4" />
              Vencimento
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xl font-semibold">Dia {escritorio.dia_vencimento}</p>
            <p className="text-sm text-muted-foreground">de cada mês</p>
          </CardContent>
        </Card>
      </div>

      {/* Contact Info & Modules */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Informações de Contato</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {escritorio.email && (
              <div className="flex items-center gap-3">
                <Mail className="h-4 w-4 text-muted-foreground" />
                <span>{escritorio.email}</span>
              </div>
            )}
            {escritorio.telefone && (
              <div className="flex items-center gap-3">
                <Phone className="h-4 w-4 text-muted-foreground" />
                <span>{escritorio.telefone}</span>
              </div>
            )}
            {!escritorio.email && !escritorio.telefone && (
              <p className="text-muted-foreground text-sm">Nenhum contato cadastrado</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Módulos Habilitados</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-2">
              {ALL_MODULES.map((modulo) => {
                const isEnabled = escritorio.modulos_habilitados?.includes(modulo.id);
                return (
                  <div
                    key={modulo.id}
                    className={`flex items-center gap-2 p-2 rounded-lg text-sm ${
                      isEnabled ? "bg-green-50 text-green-700" : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {isEnabled ? (
                      <CheckCircle2 className="h-4 w-4" />
                    ) : (
                      <XCircle className="h-4 w-4" />
                    )}
                    {modulo.label}
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </div>

      <Separator />

      {/* Empresas List */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Building className="h-5 w-5" />
            Empresas ({empresas.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {empresas.length === 0 ? (
            <p className="text-center py-4 text-muted-foreground">Nenhuma empresa cadastrada</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Razão Social</TableHead>
                  <TableHead>CNPJ/CPF</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {empresas.slice(0, 10).map((empresa) => (
                  <TableRow key={empresa.id}>
                    <TableCell className="font-medium">{empresa.razao_social}</TableCell>
                    <TableCell>{empresa.cnpj || empresa.cpf || "-"}</TableCell>
                    <TableCell>
                      <Badge variant="outline">{empresa.tipo_pessoa}</Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant={empresa.status === "ativo" ? "default" : "secondary"}>
                        {empresa.status}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          {empresas.length > 10 && (
            <p className="text-center text-sm text-muted-foreground mt-4">
              Mostrando 10 de {empresas.length} empresas
            </p>
          )}
        </CardContent>
      </Card>

      {/* Usuarios List */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Users className="h-5 w-5" />
            Usuários Internos ({usuarios.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {usuarios.length === 0 ? (
            <p className="text-center py-4 text-muted-foreground">Nenhum usuário cadastrado</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nome</TableHead>
                  <TableHead>Email</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {usuarios.map((usuario) => (
                  <TableRow key={usuario.id}>
                    <TableCell className="font-medium">{usuario.full_name || "-"}</TableCell>
                    <TableCell>{usuario.email}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Edit Dialog */}
      <EscritorioFormDialog
        open={editDialogOpen}
        onOpenChange={setEditDialogOpen}
        escritorio={escritorio}
        onSuccess={() => refetch()}
      />
    </div>
  );
};

export default EscritorioDetalhe;
