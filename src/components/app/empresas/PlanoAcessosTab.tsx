import { useState, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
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
  Users, 
  Settings, 
  Save, 
  Loader2, 
  UserPlus,
  KeyRound,
  Ban,
  CheckCircle,
  AlertTriangle,
  Pencil,
  Trash2
} from "lucide-react";
import { SocioFormDialog } from "./SocioFormDialog";
import { CreateAccessDialog } from "./CreateAccessDialog";
import { CreatePFAccessDialog } from "./CreatePFAccessDialog";
import { getCargoById } from "@/lib/client-modules";

interface PlanoAcessosTabProps {
  companyId: string;
  empresa: any;
  isPF?: boolean;
}

const PLANO_DEFAULTS: Record<string, { limite: number; socios: number }> = {
  mei: { limite: 2, socios: 1 },
  essencial: { limite: 5, socios: 2 },
  profissional: { limite: 10, socios: 3 },
  personalizado: { limite: 10, socios: 2 },
};

export function PlanoAcessosTab({ companyId, empresa, isPF = false }: PlanoAcessosTabProps) {
  const queryClient = useQueryClient();
  const [isSaving, setIsSaving] = useState(false);
  const [showSocioForm, setShowSocioForm] = useState(false);
  const [showAccessDialog, setShowAccessDialog] = useState(false);
  const [selectedMember, setSelectedMember] = useState<any>(null);
  const [editingSocio, setEditingSocio] = useState<any>(null);
  const [showPFAccessDialog, setShowPFAccessDialog] = useState(false);

  const [planoNome, setPlanoNome] = useState(empresa?.plano_nome || "essencial");
  const [valorPlano, setValorPlano] = useState(empresa?.valor_plano?.toString() || "");
  const [sociosInclusos, setSociosInclusos] = useState(empresa?.socios_inclusos?.toString() || "1");
  const [funcionariosContratados, setFuncionariosContratados] = useState(empresa?.funcionarios_contratados?.toString() || "0");
  const [limiteUsuarios, setLimiteUsuarios] = useState(empresa?.limite_usuarios_cliente?.toString() || "2");

  const { data: members, refetch: refetchMembers } = useQuery({
    queryKey: ["company-members", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_members")
        .select("*")
        .eq("company_id", companyId)
        .order("created_at");
      
      if (error) throw error;
      return data;
    },
    enabled: !!companyId,
  });

  const activeMembers = members?.filter(m => m.status === "ativo") || [];
  const pendingMembers = members?.filter(m => m.status === "pendente") || [];
  const pfAccessMember = members?.find((member) => member.status === "ativo" && member.user_id)
    ?? members?.find((member) => member.user_id)
    ?? members?.[0];
  const usagePercent = (activeMembers.length / parseInt(limiteUsuarios || "1")) * 100;

  // Update limits when plan changes
  useEffect(() => {
    const defaults = PLANO_DEFAULTS[planoNome] || PLANO_DEFAULTS.essencial;
    if (planoNome !== "personalizado") {
      setLimiteUsuarios(defaults.limite.toString());
      setSociosInclusos(defaults.socios.toString());
    }
  }, [planoNome]);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const { error } = await supabase
        .from("companies")
        .update({
          plano_nome: planoNome,
          valor_plano: valorPlano ? parseFloat(valorPlano) : null,
          socios_inclusos: parseInt(sociosInclusos) || 1,
          funcionarios_contratados: parseInt(funcionariosContratados) || 0,
          limite_usuarios_cliente: parseInt(limiteUsuarios) || 2,
        })
        .eq("id", companyId);

      if (error) throw error;
      toast.success("Configurações salvas!");
      queryClient.invalidateQueries({ queryKey: ["company", companyId] });
    } catch (error: any) {
      toast.error(error.message || "Erro ao salvar");
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleMemberStatus = async (memberId: string, currentStatus: string) => {
    const newStatus = currentStatus === "ativo" ? "inativo" : "ativo";
    
    // Check limit when activating
    if (newStatus === "ativo" && activeMembers.length >= parseInt(limiteUsuarios)) {
      toast.error(`Limite de acessos atingido (${limiteUsuarios}). Desative outro usuário ou aumente o limite.`);
      return;
    }

    try {
      const { error } = await supabase
        .from("company_members")
        .update({ status: newStatus })
        .eq("id", memberId);

      if (error) throw error;
      toast.success(newStatus === "ativo" ? "Usuário ativado" : "Usuário desativado");
      refetchMembers();
    } catch (error: any) {
      toast.error(error.message || "Erro ao alterar status");
    }
  };

  const handleToggleTwoFactor = async (memberId: string, required: boolean) => {
    try {
      const { error } = await supabase
        .from("company_members")
        .update({ login_2fa_required: required })
        .eq("id", memberId)
        .eq("company_id", companyId)
        .select("id, login_2fa_required")
        .single();

      if (error) throw error;
      toast.success(required ? "Verificação em duas etapas ativada" : "Verificação em duas etapas desativada");
      await refetchMembers();
    } catch (error: any) {
      toast.error(error.message || "Erro ao alterar a verificação em duas etapas");
    }
  };

  const handleDeleteMember = async (memberId: string, memberName: string, userId?: string | null) => {
    if (!confirm(`Tem certeza que deseja excluir "${memberName}"? Esta ação não pode ser desfeita.`)) {
      return;
    }

    try {
      // If member has an auth user, delete via edge function (handles auth + related records)
      if (userId) {
        const { data: sessionData } = await supabase.auth.getSession();
        const { error: fnError } = await supabase.functions.invoke("delete-user", {
          body: { userId, userType: "client" },
        });
        if (fnError) throw fnError;
      } else {
        // No auth user, just delete the member record
        const { error } = await supabase
          .from("company_members")
          .delete()
          .eq("id", memberId);
        if (error) throw error;
      }

      toast.success("Usuário excluído com sucesso");
      refetchMembers();
    } catch (error: any) {
      toast.error(error.message || "Erro ao excluir usuário");
    }
  };

  const openCreateAccess = (member: any) => {
    if (activeMembers.length >= parseInt(limiteUsuarios)) {
      toast.error(`Limite de acessos do plano atingido. Limite: ${limiteUsuarios}. Ativos: ${activeMembers.length}.`);
      return;
    }
    setSelectedMember(member);
    setShowAccessDialog(true);
  };

  return (
    <div className="space-y-6">
      {/* Plan Configuration moved to its own tab to avoid duplication */}


      {/* Usage Alert */}
      {usagePercent >= 80 && (
        <Card className={usagePercent >= 100 ? "border-destructive/50 bg-destructive/5" : "border-yellow-500/50 bg-yellow-500/5"}>
          <CardContent className="pt-4">
            <div className="flex items-center gap-3">
              <AlertTriangle className={usagePercent >= 100 ? "h-5 w-5 text-destructive" : "h-5 w-5 text-yellow-500"} />
              <div>
                <p className={usagePercent >= 100 ? "font-medium text-destructive" : "font-medium text-yellow-700"}>
                  {usagePercent >= 100 ? "Limite de acessos atingido!" : "Próximo do limite de acessos"}
                </p>
                <p className="text-sm text-muted-foreground">
                  {usagePercent >= 100 
                    ? "Não é possível criar novos acessos. Desative usuários ou aumente o limite do plano."
                    : "Considere aumentar o limite ou desativar acessos não utilizados."
                  }
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Members Management */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-5 w-5" />
              {isPF ? "Acesso ao Portal" : "Usuários do Portal"}
            </CardTitle>
            <CardDescription>
              {isPF 
                ? "Gerencie o acesso do titular ao portal do cliente"
                : "Sócios e colaboradores com acesso ao portal do cliente"
              }
            </CardDescription>
          </div>
          {!isPF && (
            <Button className="btn-gold" onClick={() => {
              setEditingSocio(null);
              setShowSocioForm(true);
            }}>
              <UserPlus className="h-4 w-4 mr-2" />
              Adicionar Usuário
            </Button>
          )}
        </CardHeader>
        <CardContent>
          {isPF ? (
            // PF Mode: Show single access for the titular
            <div className="space-y-4">
              <div className="p-4 border rounded-lg bg-muted/30">
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                  <div className="space-y-1">
                    <p className="font-medium">{empresa?.nome_completo || empresa?.razao_social}</p>
                    <p className="text-sm text-muted-foreground">{empresa?.email || "Email não cadastrado"}</p>
                    {empresa?.telefone && (
                      <p className="text-xs text-muted-foreground">{empresa.telefone}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {pfAccessMember ? (
                      <>
                        {pfAccessMember.user_id && (
                          <div className="flex items-center gap-2 rounded-md border px-3 py-2">
                            <span className="text-xs text-muted-foreground">2 etapas</span>
                            <Switch
                              checked={pfAccessMember.login_2fa_required !== false}
                              onCheckedChange={(checked) => handleToggleTwoFactor(pfAccessMember.id, checked)}
                              aria-label="Exigir verificação em duas etapas"
                            />
                          </div>
                        )}
                        <Badge variant={pfAccessMember.status === "ativo" ? "default" : "secondary"}>
                          {pfAccessMember.status === "ativo" ? "Ativo" : pfAccessMember.status === "pendente" ? "Pendente" : "Inativo"}
                        </Badge>
                        {pfAccessMember.user_id && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleToggleMemberStatus(pfAccessMember.id, pfAccessMember.status)}
                          >
                            {pfAccessMember.status === "ativo" ? (
                              <>
                                <Ban className="h-4 w-4 mr-2 text-destructive" />
                                Desativar
                              </>
                            ) : (
                              <>
                                <CheckCircle className="h-4 w-4 mr-2 text-green-600" />
                                Ativar
                              </>
                            )}
                          </Button>
                        )}
                        {!pfAccessMember.user_id && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => openCreateAccess(pfAccessMember)}
                            className="gap-1"
                          >
                            <KeyRound className="h-3 w-3" />
                            Criar Acesso
                          </Button>
                        )}
                      </>
                    ) : empresa?.email ? (
                      <Button
                        className="btn-gold"
                        size="sm"
                        onClick={() => setShowPFAccessDialog(true)}
                      >
                        <KeyRound className="h-4 w-4 mr-2" />
                        Criar Acesso ao Portal
                      </Button>
                    ) : (
                      <p className="text-sm text-destructive">Cadastre um email para criar acesso</p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            // PJ Mode: Show table with all members
            <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nome</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Função</TableHead>
                <TableHead>Tipo de Acesso</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {members && members.length > 0 ? (
                members.map((member) => (
                  <TableRow key={member.id}>
                    <TableCell className="font-medium">{member.nome}</TableCell>
                    <TableCell>{member.email}</TableCell>
                    <TableCell className="capitalize">{member.funcao || "-"}</TableCell>
                    <TableCell>
                      <div className="space-y-1">
                        <Badge variant="outline" className="capitalize">
                          {member.funcao 
                            ? (getCargoById(member.funcao)?.label || member.funcao)
                            : member.role_cliente === "cliente_pdv" 
                              ? "Funcionário PDV" 
                              : member.role_cliente === "cliente_rh"
                                ? "RH"
                                : member.role_cliente === "cliente_colaborador"
                                  ? "Funcionário"
                                  : "Sócio / Administrador"
                          }
                        </Badge>
                        {member.modulos_cliente && member.modulos_cliente.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {member.modulos_cliente.map((mod: string) => (
                              <Badge key={mod} variant="secondary" className="text-[10px] py-0 capitalize">
                                {mod}
                              </Badge>
                            ))}
                          </div>
                        )}
                        {member.user_id && (
                          <Badge variant={member.login_2fa_required !== false ? "default" : "secondary"}>
                            {member.login_2fa_required !== false ? "2 etapas ativa" : "2 etapas desativada"}
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge 
                        variant={
                          member.status === "ativo" 
                            ? "default" 
                            : member.status === "pendente" 
                              ? "secondary" 
                              : "outline"
                        }
                      >
                        {member.status === "ativo" ? "Ativo" : member.status === "pendente" ? "Pendente" : "Inativo"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setEditingSocio(member);
                            setShowSocioForm(true);
                          }}
                          title="Editar"
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        {member.status === "pendente" && !member.user_id && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => openCreateAccess(member)}
                            className="gap-1"
                          >
                            <KeyRound className="h-3 w-3" />
                            Criar Acesso
                          </Button>
                        )}
                        {member.user_id && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleToggleMemberStatus(member.id, member.status)}
                            title={member.status === "ativo" ? "Desativar" : "Ativar"}
                          >
                            {member.status === "ativo" ? (
                              <Ban className="h-4 w-4 text-destructive" />
                            ) : (
                              <CheckCircle className="h-4 w-4 text-green-600" />
                            )}
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDeleteMember(member.id, member.nome, member.user_id)}
                          title="Excluir"
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground py-8">
                    Nenhum usuário cadastrado. Clique em "Adicionar Usuário" para criar.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
          )}
        </CardContent>
      </Card>

      {/* Dialogs */}
      <SocioFormDialog
        open={showSocioForm}
        onOpenChange={(open) => {
          setShowSocioForm(open);
          if (!open) setEditingSocio(null);
        }}
        companyId={companyId}
        onSuccess={() => {
          setShowSocioForm(false);
          setEditingSocio(null);
          refetchMembers();
        }}
        socio={editingSocio}
      />

      {selectedMember && (
        <CreateAccessDialog
          open={showAccessDialog}
          onOpenChange={(open) => {
            setShowAccessDialog(open);
            if (!open) setSelectedMember(null);
          }}
          member={selectedMember}
          companyId={companyId}
          onSuccess={() => {
            setShowAccessDialog(false);
            setSelectedMember(null);
            refetchMembers();
          }}
        />
      )}

      {/* PF Access Dialog */}
      {isPF && empresa?.email && (
        <CreatePFAccessDialog
          open={showPFAccessDialog}
          onOpenChange={setShowPFAccessDialog}
          empresa={empresa}
          onSuccess={() => {
            setShowPFAccessDialog(false);
            refetchMembers();
            queryClient.invalidateQueries({ queryKey: ["company", companyId] });
          }}
        />
      )}
    </div>
  );
}