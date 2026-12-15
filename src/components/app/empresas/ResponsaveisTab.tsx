import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Loader2, Users, UserPlus, X, Shield, Percent } from "lucide-react";
import { Input } from "@/components/ui/input";

const DEPARTMENT_LABELS: Record<string, string> = {
  processual: "Processual",
  fiscal: "Fiscal",
  contabil: "Contábil",
  dp: "DP",
  financeiro: "Financeiro",
};

const DEPARTMENTS = ["processual", "fiscal", "contabil", "dp", "financeiro"] as const;

interface ResponsaveisTabProps {
  companyId: string;
}

interface InternalUser {
  id: string;
  email: string;
  full_name: string | null;
  departments: string[];
}

interface CompanyResponsible {
  id: string;
  company_id: string;
  departamento: string;
  user_id: string;
  is_backup: boolean;
  percentual_ganho: number | null;
  user?: InternalUser;
}

export function ResponsaveisTab({ companyId }: ResponsaveisTabProps) {
  const [selectedDepartment, setSelectedDepartment] = useState<string>("");
  const [selectedUserId, setSelectedUserId] = useState<string>("");
  const [isBackup, setIsBackup] = useState(false);
  const [percentualGanho, setPercentualGanho] = useState<string>("");
  const queryClient = useQueryClient();

  // Fetch internal users with their departments (from user_departments table)
  const { data: internalUsers, isLoading: loadingUsers } = useQuery({
    queryKey: ["internal-users-with-departments"],
    queryFn: async () => {
      // Fetch profiles and their department assignments
      const { data: { user } } = await supabase.auth.getUser();
      const { data: currentProfile } = await supabase
        .from("profiles")
        .select("tenant_id")
        .eq("id", user?.id)
        .maybeSingle();

      let query = supabase
        .from("profiles")
        .select("id, email, full_name")
        .eq("user_type", "internal");

      if (currentProfile?.tenant_id) {
        query = query.or(`tenant_id.eq.${currentProfile.tenant_id},tenant_id.is.null`);
      }

      const { data: profiles, error: profilesError } = await query.order("full_name");

      if (profilesError) throw profilesError;

      // Fetch user_departments for all internal users
      const { data: userDepts, error: deptsError } = await supabase
        .from("user_departments")
        .select("user_id, departamento");

      if (deptsError) throw deptsError;

      // Combine the data - each user may have multiple departments
      const usersWithDepts = (profiles || []).map((profile) => ({
        ...profile,
        departments: userDepts
          ?.filter((ud) => ud.user_id === profile.id)
          .map((ud) => ud.departamento) || [],
      }));

      return usersWithDepts;
    },
  });

  // Fetch current responsibles for this company
  const { data: responsibles, isLoading: loadingResponsibles } = useQuery({
    queryKey: ["company-responsibles", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_responsibles")
        .select("*")
        .eq("company_id", companyId)
        .order("departamento");

      if (error) throw error;

      // Enrich with user data
      const enriched: CompanyResponsible[] = [];
      for (const resp of data || []) {
        const user = internalUsers?.find(u => u.id === resp.user_id);
        enriched.push({ ...resp, user });
      }

      return enriched;
    },
    enabled: !!companyId && !!internalUsers,
  });

  // Add responsible mutation
  const addResponsibleMutation = useMutation({
    mutationFn: async ({ departamento, userId, isBackup, percentual }: { departamento: string; userId: string; isBackup: boolean; percentual: number | null }) => {
      const { error } = await (supabase
        .from("company_responsibles") as any)
        .insert({
          company_id: companyId,
          departamento: departamento as "processual" | "fiscal" | "contabil" | "dp" | "financeiro",
          user_id: userId,
          is_backup: isBackup,
          percentual_ganho: percentual,
        });

      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Responsável adicionado com sucesso!");
      queryClient.invalidateQueries({ queryKey: ["company-responsibles", companyId] });
      setSelectedDepartment("");
      setSelectedUserId("");
      setIsBackup(false);
      setPercentualGanho("");
    },
    onError: (error: any) => {
      if (error.message?.includes("duplicate")) {
        toast.error("Este usuário já é responsável por este departamento nesta empresa.");
      } else {
        toast.error(error.message || "Erro ao adicionar responsável");
      }
    },
  });

  // Update percentage mutation
  const updatePercentualMutation = useMutation({
    mutationFn: async ({ id, percentual }: { id: string; percentual: number | null }) => {
      const { error } = await (supabase
        .from("company_responsibles") as any)
        .update({ percentual_ganho: percentual })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Percentual atualizado!");
      queryClient.invalidateQueries({ queryKey: ["company-responsibles", companyId] });
    },
    onError: (error: any) => {
      toast.error(error.message || "Erro ao atualizar percentual");
    },
  });

  // Remove responsible mutation
  const removeResponsibleMutation = useMutation({
    mutationFn: async (responsibleId: string) => {
      const { error } = await supabase
        .from("company_responsibles")
        .delete()
        .eq("id", responsibleId);

      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Responsável removido com sucesso!");
      queryClient.invalidateQueries({ queryKey: ["company-responsibles", companyId] });
    },
    onError: (error: any) => {
      toast.error(error.message || "Erro ao remover responsável");
    },
  });

  // Get users partitioned by department
  const getPartitionedUsers = (dept: string) => {
    if (!internalUsers) return { doDepartamento: [], outros: [] };
    
    const doDepartamento: InternalUser[] = [];
    const outros: InternalUser[] = [];

    internalUsers.forEach(user => {
      if ((user.departments as string[]).includes(dept)) {
        doDepartamento.push(user);
      } else {
        outros.push(user);
      }
    });

    return { doDepartamento, outros };
  };

  // Group responsibles by department
  const responsiblesByDept = DEPARTMENTS.reduce((acc, dept) => {
    acc[dept] = responsibles?.filter(r => (r.departamento as string) === (dept as string)) || [];
    return acc;
  }, {} as Record<string, CompanyResponsible[]>);

  const handleAddResponsible = () => {
    if (!selectedDepartment || !selectedUserId) {
      toast.error("Selecione o departamento e o usuário");
      return;
    }
    let percentual: number | null = null;
    if (percentualGanho.trim() !== "") {
      const n = Number(percentualGanho.replace(",", "."));
      if (Number.isNaN(n) || n < 0 || n > 100) {
        toast.error("Percentual deve estar entre 0 e 100");
        return;
      }
      percentual = n;
    }
    addResponsibleMutation.mutate({
      departamento: selectedDepartment,
      userId: selectedUserId,
      isBackup,
      percentual,
    });
  };

  if (loadingUsers || loadingResponsibles) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Add Responsible Card */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <UserPlus className="h-5 w-5" />
            Adicionar Responsável
          </CardTitle>
          <CardDescription>
            Defina os responsáveis internos por departamento para esta empresa
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="flex-1">
              <Select value={selectedDepartment} onValueChange={setSelectedDepartment}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione o departamento" />
                </SelectTrigger>
                <SelectContent>
                  {DEPARTMENTS.map((dept) => (
                    <SelectItem key={dept} value={dept}>
                      {DEPARTMENT_LABELS[dept]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex-1">
              <Select 
                value={selectedUserId} 
                onValueChange={setSelectedUserId}
                disabled={!selectedDepartment || loadingUsers}
              >
                <SelectTrigger>
                  <SelectValue placeholder={loadingUsers ? "Carregando..." : "Selecione o usuário"} />
                </SelectTrigger>
                <SelectContent>
                  {(() => {
                    const { doDepartamento, outros } = getPartitionedUsers(selectedDepartment);
                    
                    if (doDepartamento.length === 0 && outros.length === 0) {
                      return (
                        <div className="px-2 py-4 text-sm text-muted-foreground text-center">
                          Nenhum usuário interno encontrado
                        </div>
                      );
                    }

                    return (
                      <>
                        {doDepartamento.length > 0 && (
                          <SelectGroup>
                            <SelectLabel>Do departamento</SelectLabel>
                            {doDepartamento.map((user) => (
                              <SelectItem key={user.id} value={user.id}>
                                {user.full_name || user.email}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        )}
                        {outros.length > 0 && (
                          <SelectGroup>
                            <SelectLabel>Outros usuários internos</SelectLabel>
                            {outros.map((user) => (
                              <SelectItem key={user.id} value={user.id}>
                                {user.full_name || user.email}
                                <span className="ml-2 text-[10px] opacity-50">(Sem este depto)</span>
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        )}
                      </>
                    );
                  })()}
                </SelectContent>
              </Select>
            </div>

            <div className="w-full sm:w-40">
              <div className="relative">
                <Input
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  placeholder="% ganho (opcional)"
                  value={percentualGanho}
                  onChange={(e) => setPercentualGanho(e.target.value)}
                  className="pr-8"
                />
                <Percent className="h-4 w-4 absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground" />
              </div>
            </div>

            <Button
              className="btn-gold"
              onClick={handleAddResponsible}
              disabled={addResponsibleMutation.isPending || !selectedDepartment || !selectedUserId}
            >
              {addResponsibleMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  <UserPlus className="h-4 w-4 mr-2" />
                  Adicionar
                </>
              )}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Responsibles by Department */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {DEPARTMENTS.map((dept) => {
          const deptResponsibles = responsiblesByDept[dept];
          const hasResponsible = deptResponsibles.length > 0;

          return (
            <Card key={dept} className={!hasResponsible ? "border-dashed" : undefined}>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-medium flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <Users className="h-4 w-4" />
                    {DEPARTMENT_LABELS[dept]}
                  </span>
                  {!hasResponsible && (
                    <Badge variant="outline" className="text-xs text-muted-foreground">
                      Sem responsável
                    </Badge>
                  )}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {deptResponsibles.map((resp) => (
                  <div
                    key={resp.id}
                    className="flex items-center justify-between p-2 rounded-md bg-muted/50"
                  >
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
                        <span className="text-xs font-medium text-primary">
                          {(resp.user?.full_name || resp.user?.email || "?")[0].toUpperCase()}
                        </span>
                      </div>
                      <div>
                        <p className="text-sm font-medium">
                          {resp.user?.full_name || resp.user?.email || "Usuário"}
                        </p>
                        <div className="flex items-center gap-1 mt-0.5">
                          {resp.is_backup && (
                            <Badge variant="secondary" className="text-xs">
                              <Shield className="h-3 w-3 mr-1" />
                              Backup
                            </Badge>
                          )}
                          {resp.percentual_ganho != null && (
                            <Badge variant="outline" className="text-xs">
                              <Percent className="h-3 w-3 mr-1" />
                              {Number(resp.percentual_ganho).toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}%
                            </Badge>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <Input
                        type="number"
                        min="0"
                        max="100"
                        step="0.01"
                        placeholder="%"
                        defaultValue={resp.percentual_ganho ?? ""}
                        className="h-8 w-20 text-xs"
                        onBlur={(e) => {
                          const raw = e.target.value.trim();
                          const newVal = raw === "" ? null : Number(raw.replace(",", "."));
                          if (newVal !== null && (Number.isNaN(newVal) || newVal < 0 || newVal > 100)) {
                            toast.error("Percentual deve estar entre 0 e 100");
                            e.target.value = resp.percentual_ganho?.toString() ?? "";
                            return;
                          }
                          if (newVal !== resp.percentual_ganho) {
                            updatePercentualMutation.mutate({ id: resp.id, percentual: newVal });
                          }
                        }}
                      />
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-muted-foreground hover:text-destructive"
                        onClick={() => removeResponsibleMutation.mutate(resp.id)}
                        disabled={removeResponsibleMutation.isPending}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
                {!hasResponsible && (
                  <p className="text-sm text-muted-foreground text-center py-4">
                    Nenhum responsável definido
                  </p>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
