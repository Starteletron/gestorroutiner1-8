import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  Key,
  Copy,
  Eye,
  EyeOff,
  RefreshCw,
  Search,
  Shield,
  Mail,
  User,
  Settings,
  ChevronDown,
  ChevronUp,
  UserRound,
  Warehouse,
  Building2,
} from "lucide-react";
import { getTrustLevelDisplay, TrustLevelConfig } from "@/lib/trust-levels";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";

interface StoreAccessManagerProps {
  companyId: string;
  isDark: boolean;
  theme: any;
  trustConfig?: TrustLevelConfig | null;
}

const generatePassword = () => {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  let pw = "";
  for (let i = 0; i < 8; i++) pw += chars[Math.floor(Math.random() * chars.length)];
  return pw;
};

const StoreAccessManager = ({ companyId, isDark, theme, trustConfig }: StoreAccessManagerProps) => {
  const queryClient = useQueryClient();
  const [search, setSearch] = usePersistentFilter("StoreAccessManager:search", "");
  const [visiblePasswords, setVisiblePasswords] = useState<Set<string>>(new Set());
  const [generatingFor, setGeneratingFor] = useState<string | null>(null);
  const [expandedSettings, setExpandedSettings] = useState<string | null>(null);

  const { data: categories = [] } = useQuery({
    queryKey: ["product-categories", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("product_categories" as any)
        .select("id, name")
        .eq("company_id", companyId)
        .order("name");
      if (error) throw error;
      return data || [];
    },
    enabled: !!companyId,
  });

  const { data: companyBranches = [], isLoading: isLoadingBranches } = useQuery({
    queryKey: ["company-branches", companyId],
    queryFn: async () => {
      // Get the current company and its group info
      const { data: currentCompany } = await supabase
        .from("companies")
        .select("id, matriz_id")
        .eq("id", companyId)
        .single();

      if (!currentCompany) return [];

      // The root of the hierarchy is either the matriz_id or the company itself if it has no matriz_id
      const rootMatrizId = currentCompany.matriz_id || currentCompany.id;

      // Broaden search to find group companies
      const { data: allGroupCompanies, error } = await supabase
        .from("companies")
        .select("id, nome_fantasia, razao_social, matriz_id")
        .or(`id.eq.${rootMatrizId},matriz_id.eq.${rootMatrizId},id.eq.${companyId},matriz_id.eq.${companyId}`);

      if (error) {
        console.error("StoreAccessManager: Error fetching group companies:", error);
        throw error;
      }

      // Filter and map companies
      const branches = (allGroupCompanies || [])
        .filter(c => c.id !== companyId)
        .map(c => ({
          ...c,
          displayName: c.nome_fantasia || c.razao_social || "Sem nome"
        }));
      
      // Remove duplicates
      const uniqueBranches = branches.filter((v, i, a) => a.findIndex(t => t.id === v.id) === i);
        
      console.log("StoreAccessManager: Group companies found:", uniqueBranches);
      return uniqueBranches;
    },
    enabled: !!companyId,
  });

  const { data: stockLocations = [] } = useQuery({
    queryKey: ["stock-locations", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("stock_location_options" as any)
        .select("id, valor")
        .eq("company_id", companyId)
        .eq("tipo", "zona")
        .order("valor");
      if (error) throw error;
      
      // Remove duplicates by "valor"
      const uniqueData = (data || []).reduce((acc: any[], current: any) => {
        const x = acc.find(item => item.valor === current.valor);
        if (!x) return acc.concat([current]);
        return acc;
      }, []);
      
      return uniqueData;
    },
    enabled: !!companyId,
  });

  const { data: accessUsers = [], isLoading, refetch } = useQuery({
    queryKey: ["store-access-users", companyId],
    queryFn: async () => {
      console.log("Fetching store access users for company:", companyId);
      const { data: customerData, error: customerError } = await supabase
        .from("pdv_customers")
        .select("id, nome, email, nivel_confianca, senha_loja, ativo, acesso_site_habilitado, categorias_produto_visiveis, produtos_pos_vendas, produtos_pre_vendas, observacoes_site, estoques_visiveis, unidades_visiveis")
        .eq("company_id", companyId)
        .eq("ativo", true)
        .not("email", "is", null);

      if (customerError) {
        console.error("Error fetching customers:", customerError);
        throw customerError;
      }

      const { data: memberData, error: memberError } = await supabase
        .from("company_members")
        .select("id, nome, email, status, role_cliente, estoques_visiveis, unidades_visiveis, senha_loja, acesso_site_habilitado, categorias_produto_visiveis, produtos_pos_vendas, produtos_pre_vendas, observacoes_site")
        .eq("company_id", companyId)
        .eq("status", "ativo")
        .not("email", "is", null);

      if (memberError) {
        console.error("Error fetching members:", memberError);
        throw memberError;
      }

      const formattedCustomers = (customerData || []).map(c => ({ ...c, type: 'customer' as const }));
      const formattedMembers = (memberData || []).map(m => ({ 
        id: m.id,
        nome: m.nome,
        email: m.email,
        senha_loja: m.senha_loja,
        type: 'member' as const,
        nivel_confianca: 'seller',
        categorias_produto_visiveis: m.categorias_produto_visiveis || [],
        produtos_pos_vendas: m.produtos_pos_vendas ?? true,
        produtos_pre_vendas: m.produtos_pre_vendas ?? true,
        observacoes_site: m.observacoes_site || "",
        estoques_visiveis: m.estoques_visiveis || [],
        unidades_visiveis: m.unidades_visiveis || [],
        acesso_site_habilitado: m.acesso_site_habilitado ?? false
      }));

      const allUsers = [...formattedMembers, ...formattedCustomers].sort((a: any, b: any) => (a.nome || "").localeCompare(b.nome || ""));
      console.log("Fetched users count:", allUsers.length);
      return allUsers;
    },
    enabled: !!companyId,
  });

  const filtered = accessUsers.filter((c: any) => {
    if (!search) return true;
    const s = search.toLowerCase();
    return c.nome?.toLowerCase().includes(s) || c.email?.toLowerCase().includes(s);
  });

  const handleGeneratePassword = async (user: any) => {
    setGeneratingFor(user.id);
    const newPw = generatePassword();
    try {
      const table = user.type === 'member' ? 'company_members' : 'pdv_customers';
      const { error } = await supabase
        .from(table as any)
        .update({ senha_loja: newPw } as any)
        .eq("id", user.id);

      if (error) throw error;
      queryClient.invalidateQueries({ queryKey: ["store-access-users", companyId] });
      setVisiblePasswords((prev) => new Set(prev).add(user.id));
      toast.success("Senha gerada com sucesso!");
    } catch (err: any) {
      toast.error(err.message || "Erro ao gerar senha.");
    } finally {
      setGeneratingFor(null);
    }
  };

  const updateSettingsMutation = useMutation({
    mutationFn: async ({ id, type, data }: { id: string; type: 'member' | 'customer'; data: any }) => {
      console.log("Updating settings for:", id, "Type:", type, "Data:", data);
      const table = type === 'member' ? 'company_members' : 'pdv_customers';
      const { error } = await supabase
        .from(table as any)
        .update(data)
        .eq("id", id);
      if (error) {
        console.error("Update error:", error);
        throw error;
      }
      return { id, type, data };
    },
    onSuccess: (variables) => {
      console.log("Update success, invalidating queries");
      queryClient.invalidateQueries({ queryKey: ["store-access-users", companyId] });
      
      // Manually update cache for immediate feedback
      queryClient.setQueryData(["store-access-users", companyId], (old: any[]) => {
        if (!old) return [];
        return old.map(u => u.id === variables.id ? { ...u, ...variables.data } : u);
      });
      
      if (variables.data.acesso_site_habilitado !== undefined) {
        toast.success(variables.data.acesso_site_habilitado ? "Acesso habilitado!" : "Acesso desabilitado!");
      } else {
        toast.success("Configurações atualizadas!");
      }
    },
    onError: (err: any) => {
      console.error("Mutation error callback:", err);
      toast.error(err.message || "Erro ao atualizar configurações.");
    },
  });

  const handleUpdatePassword = async (user: any, newPassword: string) => {
    updateSettingsMutation.mutate({
      id: user.id,
      type: user.type,
      data: { senha_loja: newPassword },
    });
  };

  const handleToggleCategory = (user: any, categoryId: string, current: string[]) => {
    const next = current.includes(categoryId)
      ? current.filter((id) => id !== categoryId)
      : [...current, categoryId];
    
    updateSettingsMutation.mutate({
      id: user.id,
      type: user.type,
      data: { categorias_produto_visiveis: next },
    });
  };

  const handleToggleStock = (user: any, stockId: string, current: string[]) => {
    const next = current.includes(stockId)
      ? current.filter((id) => id !== stockId)
      : [...current, stockId];
    
    updateSettingsMutation.mutate({
      id: user.id,
      type: user.type,
      data: { estoques_visiveis: next },
    });
  };

  const handleToggleUnit = (user: any, unitId: string, current: string[]) => {
    const next = current.includes(unitId)
      ? current.filter((id) => id !== unitId)
      : [...current, unitId];
    
    updateSettingsMutation.mutate({
      id: user.id,
      type: user.type,
      data: { unidades_visiveis: next },
    });
  };

  const handleCopyCredentials = (email: string, senha: string) => {
    navigator.clipboard.writeText(`Email: ${email}\nSenha: ${senha}`);
    toast.success("Credenciais copiadas!");
  };

  const togglePasswordVisibility = (id: string) => {
    setVisiblePasswords((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <Card className={cn(isDark && "bg-white/[0.04] border-white/10")}>
      <CardHeader className="pb-3">
        <CardTitle className={cn("text-base flex items-center gap-2", isDark && "text-white")}>
          <Shield className="h-4 w-4" />
          Acessos da Loja
        </CardTitle>
        <p className={cn("text-xs mt-1", theme.textSecondary)}>
          Gerencie o acesso de clientes e vendedores ao site. Apenas pessoas com e-mail cadastrado aparecem aqui.
          O nível de confiança define qual tabela de preço é visualizada.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nome ou e-mail..."
            className={cn("pl-9", isDark ? "bg-[#161b22] border-white/10 text-white" : "bg-white border-slate-200")}
          />
        </div>

        {/* Info */}
        <div className={cn("text-xs p-3 rounded-lg border", isDark ? "bg-sky-500/10 border-sky-500/20 text-sky-300" : "bg-sky-50 border-sky-200 text-sky-700")}>
          <strong>Habilitação de Acesso:</strong> Ative o acesso de cada usuário manualmente. 
          Vendedores e funcionários utilizam a mesma senha do sistema gestor se configurada aqui.
        </div>

        {/* List */}
        {isLoading ? (
          <p className={cn("text-sm text-center py-8", theme.textSecondary)}>Carregando...</p>
        ) : filtered.length === 0 ? (
          <div className={cn("text-center py-8", theme.textSecondary)}>
            <User className="h-8 w-8 mx-auto mb-2 opacity-40" />
            <p className="text-sm">Nenhum cliente com e-mail encontrado.</p>
            <p className="text-xs mt-1">Cadastre clientes com e-mail no módulo de Clientes.</p>
          </div>
        ) : (
          <div className="space-y-2 max-h-[500px] overflow-y-auto">
            {filtered.map((user: any) => {
              const hasNivel = !!user.nivel_confianca;
              const nivel = hasNivel && user.type === 'customer' 
                ? getTrustLevelDisplay(user.nivel_confianca!, trustConfig) 
                : user.type === 'member' 
                  ? { emoji: "👤", label: "Vendedor", badgeClass: "bg-amber-500/10 text-amber-500 border-amber-500/30" }
                  : null;
              const isVisible = visiblePasswords.has(user.id);

              return (
                <div
                  key={user.id}
                  className={cn(
                    "flex flex-col gap-0 rounded-lg border transition-colors overflow-hidden group",
                    isDark ? "bg-[#161b22] border-white/10" : "bg-white border-slate-200"
                  )}
                >
                  <div className={cn(
                    "flex items-center gap-3 p-3 transition-colors",
                    isDark ? "group-hover:bg-white/[0.05]" : "group-hover:bg-slate-50"
                  )}>
                    {/* Info */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className={cn("text-sm font-medium truncate", isDark ? "text-white" : "text-slate-800")}>
                          {user.nome}
                        </p>
                        <div className="flex items-center gap-1 shrink-0">
                          {user.type === 'member' && <UserRound className="h-3 w-3 text-amber-500" />}
                          {nivel ? (
                            <Badge variant="outline" className={cn("text-[10px]", nivel.badgeClass)}>
                              {nivel.emoji} {nivel.label}
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-[10px] text-muted-foreground">
                              Sem nível
                            </Badge>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <Mail className="h-3 w-3 text-blue-500 shrink-0" />
                        <span className={cn("text-xs truncate", theme.textSecondary)}>{user.email}</span>
                      </div>
                      <div className="flex items-center gap-1.5 mt-1">
                        <Key className="h-3 w-3 text-emerald-500 shrink-0" />
                        <div className="flex-1 max-w-[120px]">
                          <Input
                            type={isVisible ? "text" : "password"}
                            value={user.senha_loja || ""}
                            onChange={(e) => handleUpdatePassword(user, e.target.value)}
                            placeholder={user.type === 'member' ? "Senha do Gestor" : "Definir senha"}
                            className={cn(
                              "h-6 py-0 px-1 text-[10px] font-mono",
                              isDark ? "bg-white/5 border-white/10 text-white" : "bg-white border-slate-200"
                            )}
                          />
                        </div>
                        <button onClick={() => togglePasswordVisibility(user.id)} className="text-muted-foreground hover:text-foreground">
                          {isVisible ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="flex flex-col items-end gap-1">
                        <span className={cn("text-[10px] font-medium", user.acesso_site_habilitado ? "text-emerald-500" : isDark ? "text-slate-500" : "text-slate-400")}>
                          {user.acesso_site_habilitado ? "Acesso Ativo" : "Acesso Inativo"}
                        </span>
                        <Switch
                          checked={user.acesso_site_habilitado}
                          onCheckedChange={(checked) => {
                            updateSettingsMutation.mutate({
                              id: user.id,
                              type: user.type,
                              data: { acesso_site_habilitado: checked }
                            });
                          }}
                          className="data-[state=checked]:bg-emerald-500"
                        />
                      </div>
                      
                      <div className="flex items-center gap-1">
                        {user.senha_loja && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleCopyCredentials(user.email!, user.senha_loja!)}
                            className="h-8 px-2"
                          >
                            <Copy className="h-3.5 w-3.5 text-blue-500" />
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setExpandedSettings(expandedSettings === user.id ? null : user.id)}
                          className={cn("h-8 px-2", expandedSettings === user.id && "bg-slate-100 dark:bg-white/10")}
                        >
                          <Settings className={cn("h-3.5 w-3.5", expandedSettings === user.id ? "text-blue-500" : "text-slate-500")} />
                          {expandedSettings === user.id ? <ChevronUp className="h-3 w-3 ml-1" /> : <ChevronDown className="h-3 w-3 ml-1" />}
                        </Button>
                      </div>
                    </div>
                  </div>

                  {/* Expanded Settings */}
                  {expandedSettings === user.id && (
                    <div className={cn(
                      "p-4 space-y-4 border-t",
                      isDark ? "bg-white/[0.01] border-white/5" : "bg-slate-50/50 border-slate-100"
                    )}>
                      <div>
                        <Label className={cn("text-xs font-semibold mb-2 block", isDark ? "text-white opacity-100" : "text-slate-700")}>
                          Categorias de Produtos Visíveis no Site
                        </Label>
                        <p className={cn("text-[10px] mb-3", isDark ? "text-white/70" : "text-slate-500")}>
                          Selecione quais categorias este cliente pode visualizar. Se nenhuma for selecionada, o cliente verá todos os produtos.
                        </p>
                        
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {categories.map((cat: any) => (
                            <div key={cat.id} className="flex items-center gap-2">
                              <Checkbox
                                id={`cat-${user.id}-${cat.id}`}
                                checked={(user.categorias_produto_visiveis || []).includes(cat.id)}
                                onCheckedChange={() => handleToggleCategory(user, cat.id, user.categorias_produto_visiveis || [])}
                                className={cn(isDark && "border-white/20")}
                              />
                              <Label
                                htmlFor={`cat-${user.id}-${cat.id}`}
                                className={cn("text-xs cursor-pointer font-medium", isDark ? "text-white opacity-100" : "text-slate-900")}
                              >
                                {cat.name}
                              </Label>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border-t pt-4">
                        <div>
                          <Label className={cn("text-xs font-semibold mb-2 flex items-center gap-1.5", isDark ? "text-white opacity-100" : "text-slate-700")}>
                            <Warehouse className="h-3.5 w-3.5 text-blue-500" />
                            Estoques Visíveis
                          </Label>
                          <div className="space-y-1.5 max-h-32 overflow-y-auto pr-1">
                            {stockLocations.length === 0 ? (
                              <p className="text-[10px] text-muted-foreground italic">Nenhum estoque cadastrado</p>
                            ) : stockLocations.map((stock: any) => (
                              <div key={stock.id} className="flex items-center gap-2">
                                <Checkbox
                                  id={`stock-${user.id}-${stock.id}`}
                                  checked={(user.estoques_visiveis || []).includes(stock.id)}
                                  onCheckedChange={() => handleToggleStock(user, stock.id, user.estoques_visiveis || [])}
                                />
                                <Label htmlFor={`stock-${user.id}-${stock.id}`} className={cn("text-xs cursor-pointer truncate", isDark ? "text-white opacity-100" : "text-slate-900")}>
                                  {stock.valor}
                                </Label>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div>
                          <Label className={cn("text-xs font-semibold mb-2 flex items-center gap-1.5", isDark ? "text-white opacity-100" : "text-slate-700")}>
                            <Building2 className="h-3.5 w-3.5 text-blue-500" />
                            Unidades/Filiais Visíveis
                          </Label>
                          <div className="space-y-1.5 max-h-32 overflow-y-auto pr-1">
                            {/* Matriz Option */}
                            <div className="flex items-center gap-2 mb-1 pb-1 border-b border-white/5">
                              <Checkbox
                                id={`unit-${user.id}-${companyId}`}
                                checked={(user.unidades_visiveis || []).includes(companyId)}
                                onCheckedChange={() => handleToggleUnit(user, companyId, user.unidades_visiveis || [])}
                              />
                                <Label htmlFor={`unit-${user.id}-${companyId}`} className={cn("text-xs font-bold cursor-pointer truncate", isDark ? "text-white opacity-100" : "text-slate-900")}>
                                  Matriz (Atual)
                                </Label>
                              </div>

                            {/* Branches Options */}
                            {isLoadingBranches ? (
                              <p className="text-[10px] text-muted-foreground italic">Carregando unidades...</p>
                            ) : companyBranches.length === 0 ? (
                              <p className="text-[10px] text-muted-foreground italic">Nenhuma filial cadastrada</p>
                            ) : companyBranches.map((branch: any) => (
                              <div key={`unit-${branch.id}`} className="flex items-center gap-2">
                                <Checkbox
                                  id={`unit-${user.id}-${branch.id}`}
                                  checked={(user.unidades_visiveis || []).includes(branch.id)}
                                  onCheckedChange={() => handleToggleUnit(user, branch.id, user.unidades_visiveis || [])}
                                />
                                <Label htmlFor={`unit-${user.id}-${branch.id}`} className={cn("text-xs font-medium cursor-pointer truncate", isDark ? "text-white opacity-100" : "text-slate-900")}>
                                  {branch.displayName}
                                </Label>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-4 pt-2 border-t">
                        <div className="flex items-center justify-between p-2 rounded-lg border border-white/5 bg-white/[0.02]">
                          <div className="space-y-0.5">
                            <Label className={cn("text-xs cursor-pointer", isDark ? "text-white opacity-100" : "text-slate-900")}>Produtos Pós-Vendas</Label>
                            <p className="text-[10px] text-muted-foreground">Exibir produtos pós-venda</p>
                          </div>
                          <Switch
                            checked={user.produtos_pos_vendas ?? true}
                            onCheckedChange={(checked) => {
                              updateSettingsMutation.mutate({
                                id: user.id,
                                type: user.type,
                                data: { produtos_pos_vendas: checked }
                              });
                            }}
                          />
                        </div>
                        <div className="flex items-center justify-between p-2 rounded-lg border border-white/5 bg-white/[0.02]">
                          <div className="space-y-0.5">
                            <Label className={cn("text-xs cursor-pointer", isDark ? "text-white opacity-100" : "text-slate-900")}>Produtos Pré-Vendas</Label>
                            <p className="text-[10px] text-muted-foreground">Exibir produtos pré-venda</p>
                          </div>
                          <Switch
                            checked={user.produtos_pre_vendas ?? true}
                            onCheckedChange={(checked) => {
                              updateSettingsMutation.mutate({
                                id: user.id,
                                type: user.type,
                                data: { produtos_pre_vendas: checked }
                              });
                            }}
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5 pt-2 border-t">
                        <Label className={cn("text-xs", isDark ? "text-white opacity-100" : "text-slate-700")}>Observações do Site</Label>
                        <Textarea
                          placeholder="Ex: Observações específicas para este cliente no site..."
                          defaultValue={user.observacoes_site || ""}
                          onBlur={(e) => {
                            if (e.target.value !== (user.observacoes_site || "")) {
                              updateSettingsMutation.mutate({
                                id: user.id,
                                type: user.type,
                                data: { observacoes_site: e.target.value }
                              });
                            }
                          }}
                          className={cn("text-xs min-h-[60px]", isDark && "bg-white/5 border-white/20 text-white")}
                        />
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <p className={cn("text-[10px] text-center", theme.textSecondary)}>
          Total: {filtered.length} acesso(s) • {accessUsers.filter((c: any) => c.senha_loja).length} com acesso ativo
        </p>
      </CardContent>
    </Card>
  );
};

export default StoreAccessManager;
