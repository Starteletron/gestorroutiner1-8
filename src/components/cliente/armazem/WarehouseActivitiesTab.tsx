import { useState, useMemo, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useAuth } from "@/contexts/AuthContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useBranchModules } from "@/hooks/useBranchModules";
import { useLanguage } from "@/contexts/LanguageContext";
import { cn } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  TrendingUp,
  TrendingDown,
  Pencil,
  Plus,
  Trash2,
  Activity,
  BarChart3,
  Users,
  List,
} from "lucide-react";
import StockActivityFeed from "@/components/cliente/StockActivityFeed";

interface StockMovement {
  id: string;
  product_id: string;
  type: string;
  quantity: number;
  notes: string | null;
  created_at: string;
  created_by: string | null;
  company_id?: string;
  products: { name: string } | null;
}

const EMPTY_USERS_DATA: Record<string, { name: string; avatar_url: string | null }> = {};

const WarehouseActivitiesTab = () => {
  const { selectedCompany, companies } = useClient();
  const { user } = useAuth();
  const { theme, isDark } = useClientThemeClasses();
  const { t } = useLanguage();
  const { branches: moduleBranches } = useBranchModules(["produtos", "movimentacoes"]);
  const [filteredActivities, setFilteredActivities] = useState<StockMovement[]>([]);

  const [activeSubTab, setActiveSubTab] = useState("resumo");

  const companyId = selectedCompany?.id;
  const branchIds = moduleBranches.map((b) => b.branchId);
  const allCompanyIds = useMemo(() => {
    const ids: string[] = [];
    if (companyId) ids.push(companyId);
    branchIds.forEach((id) => { if (!ids.includes(id)) ids.push(id); });
    return ids;
  }, [companyId, branchIds]);

  // Fetch movements from ALL companies (matrix + branches)
  const { data: movements = [], isLoading: isLoadingMovements } = useQuery({
    queryKey: ["warehouse-all-activities", allCompanyIds],
    queryFn: async () => {
      if (allCompanyIds.length === 0) return [];
      let allMovs: StockMovement[] = [];
      for (const cid of allCompanyIds) {
        let from = 0;
        const pageSize = 1000;
        while (true) {
          const { data, error } = await supabase
            .from("stock_movements")
            .select("*, products(name)")
            .eq("company_id", cid)
            .order("created_at", { ascending: false })
            .range(from, from + pageSize - 1);
          if (error) throw error;
          if (!data || data.length === 0) break;
          allMovs = allMovs.concat(data.map((d: any) => ({ ...d, company_id: cid })) as StockMovement[]);
          if (data.length < pageSize) break;
          from += pageSize;
        }
      }
      // Sort all by created_at desc
      allMovs.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      return allMovs;
    },
    enabled: allCompanyIds.length > 0,
  });


  const stableMovements = useMemo(() => movements, [movements]);

  // Collect unique user IDs
  const movementUserIds = useMemo(() => {
    const ids = new Set<string>();
    stableMovements.forEach((m) => { if (m.created_by) ids.add(m.created_by); });
    return Array.from(ids);
  }, [stableMovements]);

  // Fetch user profiles
  const { data: usersData } = useQuery({
    queryKey: ["warehouse-activity-users", companyId, movementUserIds, user?.id],
    queryFn: async () => {
      if (movementUserIds.length === 0 || !companyId) return {};
      const map: Record<string, { name: string; avatar_url: string | null }> = {};
      const { data } = await supabase.functions.invoke("activity-user-profiles", {
        body: { company_id: companyId, user_ids: movementUserIds },
      });
      (Array.isArray(data?.members) ? data.members : []).forEach((m: any) => {
        if (m?.user_id) map[m.user_id] = { name: m.nome?.trim() || "Desconhecido", avatar_url: m.avatar_url || null };
      });
      (Array.isArray(data?.profiles) ? data.profiles : []).forEach((p: any) => {
        if (!p?.id) return;
        map[p.id] = { name: p.full_name?.trim() || "Desconhecido", avatar_url: p.avatar_url || null };
      });
      movementUserIds.forEach((uid) => {
        if (!map[uid]) map[uid] = { name: "Desconhecido", avatar_url: null };
      });
      return map;
    },
    enabled: movementUserIds.length > 0 && !!companyId && !!user?.id,
  });

  const safeUsersData = usersData ?? EMPTY_USERS_DATA;

  const movementUsersMap = useMemo(() => {
    const map: Record<string, string> = {};
    Object.entries(safeUsersData).forEach(([id, info]) => { map[id] = info.name; });
    
    // Add company names to the same map for the feed to use
    if (selectedCompany) {
      map[selectedCompany.id] = selectedCompany.nome_fantasia || selectedCompany.razao_social || "Empresa";
    }
    (companies || []).forEach((c: any) => {
      map[c.id] = c.nome_fantasia || c.razao_social || "Filial";
    });

    return map;
  }, [safeUsersData, selectedCompany, companies]);

  const movementAvatarsMap = useMemo(() => {
    const map: Record<string, string | null> = {};
    Object.entries(safeUsersData).forEach(([id, info]) => { map[id] = info.avatar_url; });
    return map;
  }, [safeUsersData]);

  const handleFilteredChange = useCallback((next: StockMovement[]) => {
    setFilteredActivities((prev) => {
      if (prev.length === next.length && prev.every((a, i) => a?.id === next[i]?.id)) return prev;
      return next;
    });
  }, []);

  const getMovementIcon = (type: string) => {
    if (type === "entrada" || type === "compra" || type === "devolucao_emprestimo" || type === "importacao") return <TrendingUp className="h-4 w-4 text-green-600" />;
    if (type === "emprestimo") return <TrendingDown className="h-4 w-4 text-orange-500" />;
    if (type === "edicao") return <Pencil className="h-4 w-4 text-blue-500" />;
    if (type === "criacao") return <Plus className="h-4 w-4 text-emerald-500" />;
    if (type === "exclusao") return <Trash2 className="h-4 w-4 text-red-500" />;
    return <TrendingDown className="h-4 w-4 text-red-600" />;
  };

  const getMovementLabel = (type: string) => {
    const labels: Record<string, string> = {
      entrada: t.movTypeEntrada || "Entrada",
      saida: t.movTypeSaida || "Saída",
      ajuste: t.movTypeAjuste || "Ajuste",
      venda: t.movTypeVenda || "Venda",
      compra: t.movTypeCompra || "Compra",
      importacao: t.movTypeImportacao || "Importação",
      emprestimo: t.movTypeEmprestimo || "Empréstimo",
      devolucao_emprestimo: t.movTypeDevEmprestimo || "Devolução",
      edicao: "Edição de Produto",
      criacao: "Criação de Produto",
      exclusao: "Exclusão de Produto",
    };
    return labels[type] || type;
  };

  // Stats
  const totalCriacoes = filteredActivities.filter((m) => m.type === "criacao").length;
  const totalEdicoes = filteredActivities.filter((m) => m.type === "edicao").length;
  const totalExclusoes = filteredActivities.filter((m) => m.type === "exclusao").length;

  // Per-user stats
  const userStats = useMemo(() => {
    const stats: Record<string, { criacoes: number; edicoes: number; exclusoes: number }> = {};
    filteredActivities.forEach((m) => {
      const uid = m.created_by || "__unknown__";
      if (!stats[uid]) stats[uid] = { criacoes: 0, edicoes: 0, exclusoes: 0 };
      if (m.type === "criacao") stats[uid].criacoes++;
      else if (m.type === "edicao") stats[uid].edicoes++;
      else if (m.type === "exclusao") stats[uid].exclusoes++;
    });
    return Object.entries(stats)
      .filter(([uid]) => uid !== "__unknown__" && movementUsersMap[uid] && movementUsersMap[uid] !== "Desconhecido")
      .sort((a, b) => {
        const tA = a[1].criacoes + a[1].edicoes + a[1].exclusoes;
        const tB = b[1].criacoes + b[1].edicoes + b[1].exclusoes;
        return tB - tA;
      });
  }, [filteredActivities, movementUsersMap]);

  const getInitials = (name: string) => name.split(" ").map((w) => w[0]).filter(Boolean).slice(0, 2).join("").toUpperCase();

  return (
    <div className="space-y-4 mt-6">
      <div className="flex items-center gap-2 mb-2">
        <Activity className={cn("h-5 w-5", isDark ? "text-[#5b9bd5]" : "text-[#1e3a5f]")} />
        <h3 className={cn("text-sm font-semibold", theme.textPrimary)}>Análise de Atividades</h3>
      </div>

      <Tabs value={activeSubTab} onValueChange={setActiveSubTab}>
        <TabsList className={cn("bg-transparent h-auto p-0 gap-1")}>
          <TabsTrigger
            value="resumo"
            title="Resumo"
            className={cn(
              "relative flex items-center gap-1.5 rounded-none px-3 py-2 text-xs font-medium",
              "data-[state=active]:shadow-none data-[state=active]:bg-transparent",
              isDark ? "text-slate-400 data-[state=active]:text-white" : "text-slate-500 data-[state=active]:text-[#1e3a5f]"
            )}
          >
            <BarChart3 className="h-3.5 w-3.5" /> Resumo
            {activeSubTab === "resumo" && <span className={cn("absolute bottom-0 left-1/2 -translate-x-1/2 h-0.5 w-3/4 rounded-full", isDark ? "bg-[#5b9bd5]" : "bg-[#1e3a5f]")} />}
          </TabsTrigger>
          <TabsTrigger
            value="colaboradores"
            title="Colaboradores"
            className={cn(
              "relative flex items-center gap-1.5 rounded-none px-3 py-2 text-xs font-medium",
              "data-[state=active]:shadow-none data-[state=active]:bg-transparent",
              isDark ? "text-slate-400 data-[state=active]:text-white" : "text-slate-500 data-[state=active]:text-[#1e3a5f]"
            )}
          >
            <Users className="h-3.5 w-3.5" /> Colaboradores
            {activeSubTab === "colaboradores" && <span className={cn("absolute bottom-0 left-1/2 -translate-x-1/2 h-0.5 w-3/4 rounded-full", isDark ? "bg-[#5b9bd5]" : "bg-[#1e3a5f]")} />}
          </TabsTrigger>
          <TabsTrigger
            value="historico"
            title="Histórico"
            className={cn(
              "relative flex items-center gap-1.5 rounded-none px-3 py-2 text-xs font-medium",
              "data-[state=active]:shadow-none data-[state=active]:bg-transparent",
              isDark ? "text-slate-400 data-[state=active]:text-white" : "text-slate-500 data-[state=active]:text-[#1e3a5f]"
            )}
          >
            <List className="h-3.5 w-3.5" /> Histórico
            {activeSubTab === "historico" && <span className={cn("absolute bottom-0 left-1/2 -translate-x-1/2 h-0.5 w-3/4 rounded-full", isDark ? "bg-[#5b9bd5]" : "bg-[#1e3a5f]")} />}
          </TabsTrigger>
        </TabsList>

        {/* Resumo Tab */}
        <TabsContent value="resumo" className="mt-3 space-y-4">
          <div className="flex flex-wrap gap-x-6 gap-y-2 items-start">
            <div className="space-y-0.5">
              <p className={cn("text-[10px] sm:text-[11px] uppercase tracking-wider font-medium", theme.textSecondary)}>Total de Atividades</p>
              <p className={cn("text-lg sm:text-2xl font-bold tracking-tight", theme.textPrimary)}>{filteredActivities.length}</p>
            </div>
            <div className="space-y-0.5">
              <p className={cn("text-[10px] sm:text-[11px] uppercase tracking-wider font-medium", theme.textSecondary)}>Resumo</p>
              <div className="flex gap-3 flex-wrap">
                <span className={cn("text-xs font-medium", isDark ? "text-emerald-400" : "text-emerald-600")}>{totalCriacoes} criações</span>
                <span className={cn("text-xs font-medium", isDark ? "text-blue-400" : "text-blue-600")}>{totalEdicoes} edições</span>
                <span className={cn("text-xs font-medium", isDark ? "text-red-400" : "text-red-600")}>{totalExclusoes} exclusões</span>
              </div>
            </div>
            {allCompanyIds.length > 1 && (
              <div className="space-y-0.5">
                <p className={cn("text-[10px] sm:text-[11px] uppercase tracking-wider font-medium", theme.textSecondary)}>Estoques Analisados</p>
                <p className={cn("text-lg sm:text-2xl font-bold tracking-tight", theme.textPrimary)}>{allCompanyIds.length}</p>
              </div>
            )}
          </div>
        </TabsContent>

        {/* Colaboradores Tab */}
        <TabsContent value="colaboradores" className="mt-3 space-y-4">
          {userStats.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {userStats.map(([uid, stats]) => {
                const userName = movementUsersMap[uid] || "Colaborador";
                const avatarUrl = movementAvatarsMap[uid] || null;
                return (
                  <Card key={uid} className={cn("overflow-hidden", isDark ? "bg-[#0f1729] border-white/10" : "bg-card border")}>
                    <CardContent className="p-5">
                      <div className="flex items-center gap-4 mb-4">
                        <Avatar className="h-12 w-12 ring-2 ring-offset-2 ring-offset-background ring-primary/30">
                          <AvatarImage src={avatarUrl || undefined} />
                          <AvatarFallback className={cn("text-sm font-bold", isDark ? "bg-[#1e3a5f] text-blue-200" : "bg-primary/10 text-primary")}>
                            {getInitials(userName)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="flex-1 min-w-0">
                          <p className={cn("text-base font-bold truncate", theme.textPrimary)}>{userName}</p>
                        </div>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <div className={cn("rounded-lg p-3 text-center", isDark ? "bg-emerald-500/10 border border-emerald-500/20" : "bg-emerald-50 border border-emerald-200")}>
                          <p className={cn("text-xl font-extrabold", isDark ? "text-emerald-300" : "text-emerald-700")}>{stats.criacoes}</p>
                          <p className={cn("text-[11px] font-medium mt-0.5", isDark ? "text-emerald-400/80" : "text-emerald-600")}>Criações</p>
                        </div>
                        <div className={cn("rounded-lg p-3 text-center", isDark ? "bg-sky-500/10 border border-sky-500/20" : "bg-sky-50 border border-sky-200")}>
                          <p className={cn("text-xl font-extrabold", isDark ? "text-sky-300" : "text-sky-700")}>{stats.edicoes}</p>
                          <p className={cn("text-[11px] font-medium mt-0.5", isDark ? "text-sky-400/80" : "text-sky-600")}>Edições</p>
                        </div>
                        <div className={cn("rounded-lg p-3 text-center", isDark ? "bg-rose-500/10 border border-rose-500/20" : "bg-rose-50 border border-rose-200")}>
                          <p className={cn("text-xl font-extrabold", isDark ? "text-rose-300" : "text-rose-700")}>{stats.exclusoes}</p>
                          <p className={cn("text-[11px] font-medium mt-0.5", isDark ? "text-rose-400/80" : "text-rose-600")}>Exclusões</p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          ) : (
            <p className={cn("text-center py-10 text-sm", theme.textSecondary)}>
              Nenhuma atividade de colaborador registrada
            </p>
          )}
        </TabsContent>

        {/* Histórico Tab */}
        <TabsContent value="historico" className="mt-3">
          {isLoadingMovements ? (
            <div className="flex flex-col items-center justify-center py-20 gap-3">
              <Activity className={cn("h-8 w-8 animate-pulse", isDark ? "text-[#5b9bd5]" : "text-[#1e3a5f]")} />
              <p className={cn("text-sm font-medium animate-pulse", theme.textSecondary)}>Carregando histórico...</p>
            </div>
          ) : (
            <StockActivityFeed
              movements={stableMovements}
              movementUsersMap={movementUsersMap}
              movementAvatarsMap={movementAvatarsMap}
              companyNameMap={movementUsersMap} // We reuse the name map logic
              getMovementIcon={getMovementIcon}
              getMovementLabel={getMovementLabel}
              isDark={isDark}
              theme={theme}
              onFilteredChange={handleFilteredChange}
            />
          )}
        </TabsContent>

      </Tabs>
    </div>
  );
};

export default WarehouseActivitiesTab;