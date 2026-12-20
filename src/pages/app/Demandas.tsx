import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState, useMemo, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { uniqueChannelTopic } from "@/lib/realtime-channel";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  Plus,
  ClipboardList,
  Clock,
  PlayCircle,
  CheckCircle2,
  AlertTriangle,
  LayoutGrid,
  List,
  Building2,
  Users,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Checkbox } from "@/components/ui/checkbox";
import DemandCard from "@/components/cliente/demandas/DemandCard";
import DemandDetailSheet from "@/components/cliente/demandas/DemandDetailSheet";
import DemandListClickup from "@/components/cliente/demandas/DemandListClickup";
import { DemandSubtasksDraft, type DraftSubtask } from "@/components/app/demandas/DemandSubtasks";
import DemandasDashboard from "@/components/app/demandas/DemandasDashboard";
import { ReorderableTabsList } from "@/components/ui/reorderable-tabs-list";


const DEPARTMENTS = [
  { value: "contabil", label: "Contábil" },
  { value: "fiscal", label: "Fiscal" },
  { value: "dp", label: "DP" },
  { value: "financeiro", label: "Financeiro" },
  { value: "processual", label: "Processual" },
];

export default function Demandas() {
  const { user, profile, roles } = useAuth();
  const queryClient = useQueryClient();

  const isAdmin =
    roles.includes("socio_admin") ||
    roles.includes("super_admin") ||
    roles.includes("cliente_admin");

  const [departamento, setDepartamento] = useState<string>(
    (profile as any)?.departamento || "contabil"
  );
  const [companyId, setCompanyId] = useState<string>("all");
  const [search, setSearch] = usePersistentFilter("Demandas:search", "");
  
  const [activeTab, setActiveTab] = useState<"dashboard" | "demandas">("demandas");
  const [formOpen, setFormOpen] = useState(false);
  const [editingDemand, setEditingDemand] = useState<any>(null);
  const [selectedDemand, setSelectedDemand] = useState<any>(null);
  const [detailOpen, setDetailOpen] = useState(false);

  // Companies of the tenant for the selector
  const { data: companies = [] } = useQuery({
    queryKey: ["demandas-companies", profile?.tenant_id],
    queryFn: async () => {
      let q = supabase.from("companies").select("id, razao_social, nome_fantasia").order("razao_social");
      if (profile?.tenant_id) q = q.eq("tenant_id", profile.tenant_id);
      const { data, error } = await q;
      if (error) throw error;
      return data || [];
    },
  });

  // Internal users (office team) of the tenant - shown as available responsibles
  const { data: internalUsers = [] } = useQuery({
    queryKey: ["demandas-internal-users", profile?.tenant_id],
    queryFn: async () => {
      let q = supabase
        .from("profiles")
        .select("id, full_name, email, departamento")
        .eq("user_type", "internal");
      if (profile?.tenant_id) q = q.eq("tenant_id", profile.tenant_id);
      const { data, error } = await q;
      if (error) throw error;
      return (data || []).map((p: any) => ({
        id: p.id,
        nome: p.full_name || p.email,
        funcao: p.departamento || null,
        is_internal: true,
      }));
    },
  });

  // Company members for the selected company (so admins can also pick client members)
  const { data: clientMembers = [] } = useQuery({
    queryKey: ["demandas-client-members", companyId],
    queryFn: async () => {
      if (companyId === "all") return [];
      const { data, error } = await supabase
        .from("company_members")
        .select("id, nome, funcao")
        .eq("company_id", companyId)
        .eq("status", "ativo");
      if (error) throw error;
      return (data || []).map((m: any) => ({ ...m, is_internal: false }));
    },
    enabled: companyId !== "all",
  });

  // Demand IDs where the current (non-admin) user is a co-assignee
  const { data: myAssignedDemandIds = [] } = useQuery({
    queryKey: ["demand-my-assignments", user?.id],
    queryFn: async () => {
      if (!user?.id) return [] as string[];
      const { data, error } = await supabase
        .from("demand_internal_assignees")
        .select("demand_id")
        .eq("user_id", user.id);
      if (error) throw error;
      return (data || []).map((r: any) => r.demand_id as string);
    },
    enabled: !!user?.id && !isAdmin,
  });

  // Demands - filtered by department, optionally by company
  const { data: demands = [], isLoading } = useQuery({
    queryKey: ["company-demands", "internal", departamento, companyId, isAdmin ? "admin" : user?.id, myAssignedDemandIds.join(",")],
    queryFn: async () => {
      let q = supabase
        .from("company_demands")
        .select("*, company_members!company_demands_responsavel_id_fkey(id, nome, funcao)")
        .eq("departamento", departamento as any)
        .order("created_at", { ascending: false });
      if (companyId !== "all") q = q.eq("company_id", companyId);
      if (!isAdmin && user?.id) {
        const idsCsv = myAssignedDemandIds.join(",");
        q = q.or(
          `responsavel_internal_id.eq.${user.id}${idsCsv ? `,id.in.(${idsCsv})` : ""}`
        );
      }
      const { data, error } = await q;
      if (error) throw error;
      return data || [];
    },
    enabled: !!user,
  });


  const demandIds = useMemo(() => demands.map((d: any) => d.id), [demands]);

  const internalUserMap = useMemo(() => {
    const m: Record<string, any> = {};
    internalUsers.forEach((u: any) => (m[u.id] = u));
    return m;
  }, [internalUsers]);

  const companyMap = useMemo(() => {
    const m: Record<string, any> = {};
    companies.forEach((c: any) => (m[c.id] = c));
    return m;
  }, [companies]);


  // Last comment per demand (for notification dots)
  const { data: lastComments = {} } = useQuery({
    queryKey: ["demand-last-comments", demandIds],
    queryFn: async () => {
      if (demandIds.length === 0) return {};
      const { data, error } = await supabase
        .from("demand_comments")
        .select("demand_id, user_id, created_at")
        .in("demand_id", demandIds)
        .order("created_at", { ascending: false });
      if (error) throw error;
      const map: Record<string, { user_id: string; created_at: string }> = {};
      for (const c of data || []) {
        if (!map[c.demand_id]) map[c.demand_id] = { user_id: c.user_id, created_at: c.created_at };
      }
      return map;
    },
    enabled: demandIds.length > 0,
  });

  // User reads
  const { data: reads = {} } = useQuery({
    queryKey: ["demand-reads", user?.id, demandIds],
    queryFn: async () => {
      if (!user?.id || demandIds.length === 0) return {};
      const { data, error } = await supabase
        .from("demand_reads")
        .select("demand_id, last_read_at")
        .eq("user_id", user.id)
        .in("demand_id", demandIds);
      if (error) throw error;
      const map: Record<string, string> = {};
      for (const r of data || []) map[r.demand_id] = r.last_read_at;
      return map;
    },
    enabled: !!user?.id && demandIds.length > 0,
  });

  // Realtime subscriptions for demand_comments + company_demands
  useEffect(() => {
    if (!user?.id) return;
    const channel = supabase
      .channel(uniqueChannelTopic(`demandas-internal-${user.id}`))
      .on("postgres_changes", { event: "*", schema: "public", table: "demand_comments" }, () => {
        queryClient.invalidateQueries({ queryKey: ["demand-last-comments"] });
        queryClient.invalidateQueries({ queryKey: ["demand-comments"] });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "company_demands" }, () => {
        queryClient.invalidateQueries({ queryKey: ["company-demands"] });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "demand_internal_assignees" }, () => {
        queryClient.invalidateQueries({ queryKey: ["demand-my-assignments"] });
        queryClient.invalidateQueries({ queryKey: ["company-demands"] });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "demand_reads", filter: `user_id=eq.${user.id}` }, () => {

        queryClient.invalidateQueries({ queryKey: ["demand-reads"] });
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [user?.id, queryClient]);

  const getNotification = (d: any): { color: "yellow" | "green" | "red"; title: string } | null => {
    const readAt = reads[d.id] ? new Date(reads[d.id]).getTime() : 0;
    // Red: overdue or due within 24h (and not concluded/cancelled)
    if (d.prazo && d.status !== "concluido" && d.status !== "cancelado") {
      const prazoMs = new Date(d.prazo).getTime();
      const now = Date.now();
      if (prazoMs - now <= 24 * 60 * 60 * 1000) {
        return { color: "red", title: prazoMs < now ? "Prazo vencido" : "Prazo próximo do vencimento" };
      }
    }
    // Green: concluded after last read
    if (d.status === "concluido" && d.concluido_em) {
      const concMs = new Date(d.concluido_em).getTime();
      if (concMs > readAt) return { color: "green", title: "Demanda concluída — confirme ciência" };
    }
    // Yellow: new message from someone else after last read
    const last = lastComments[d.id];
    if (last && last.user_id !== user?.id) {
      const lastMs = new Date(last.created_at).getTime();
      if (lastMs > readAt) return { color: "yellow", title: "Nova mensagem no chat" };
    }
    return null;
  };

  const enrichedDemands = useMemo(
    () =>
      demands.map((d: any) => {
        const base =
          d.responsavel_internal_id && internalUserMap[d.responsavel_internal_id]
            ? {
                ...d,
                company_members: {
                  id: internalUserMap[d.responsavel_internal_id].id,
                  nome: internalUserMap[d.responsavel_internal_id].nome,
                  funcao: internalUserMap[d.responsavel_internal_id].funcao,
                },
              }
            : { ...d };
        return {
          ...base,
          _companyName:
            companyMap[d.company_id]?.razao_social || companyMap[d.company_id]?.nome_fantasia,
          _notification: getNotification(d),
        };
      }),
    [demands, internalUserMap, companyMap, lastComments, reads, user?.id]
  );

  const filteredDemands = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return enrichedDemands;
    return (enrichedDemands as any[]).filter((d) => {
      return (
        d.titulo?.toLowerCase().includes(q) ||
        d.descricao?.toLowerCase().includes(q) ||
        d.categoria?.toLowerCase().includes(q) ||
        d._companyName?.toLowerCase().includes(q) ||
        d.company_members?.nome?.toLowerCase().includes(q)
      );
    });
  }, [enrichedDemands, search]);


  const updateStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const updateData: any = { status };
      updateData.concluido_em = status === "concluido" ? new Date().toISOString() : null;
      const { error } = await supabase.from("company_demands").update(updateData).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["company-demands"] });
      toast.success("Status atualizado");
    },
    onError: (e: any) => toast.error(e.message || "Erro ao atualizar"),
  });

  const deleteDemand = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("company_demands").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["company-demands"] });
      toast.success("Demanda excluída");
    },
  });
  const notifSummary = useMemo(() => {
    let red = 0, yellow = 0, green = 0;
    for (const d of enrichedDemands as any[]) {
      const n = d._notification;
      if (!n) continue;
      if (n.color === "red") red++;
      else if (n.color === "yellow") yellow++;
      else if (n.color === "green") green++;
    }
    return { red, yellow, green, total: red + yellow + green };
  }, [enrichedDemands]);

  // Welcome toast about pending deadlines (once per session)
  const warnedRef = useRef(false);
  useEffect(() => {
    if (warnedRef.current || isAdmin || !user?.id) return;
    if (enrichedDemands.length === 0) return;
    const myPending = (enrichedDemands as any[]).filter(
      (d) =>
        d.responsavel_internal_id === user.id &&
        d.prazo &&
        d.status !== "concluido" &&
        d.status !== "cancelado"
    );
    const dueSoon = myPending.filter(
      (d) => new Date(d.prazo).getTime() - Date.now() <= 3 * 24 * 60 * 60 * 1000
    );
    if (dueSoon.length > 0) {
      toast.warning(
        `Você tem ${dueSoon.length} demanda(s) com prazo próximo ou vencido.`,
        { duration: 6000 }
      );
      warnedRef.current = true;
    }
  }, [enrichedDemands, isAdmin, user?.id]);




  const counts = useMemo(
    () => ({
      all: enrichedDemands.length,
      pendente: enrichedDemands.filter((d: any) => d.status === "pendente").length,
      em_andamento: enrichedDemands.filter((d: any) => d.status === "em_andamento").length,
      concluido: enrichedDemands.filter((d: any) => d.status === "concluido").length,
      overdue: enrichedDemands.filter(
        (d: any) =>
          d.prazo &&
          new Date(d.prazo) < new Date() &&
          d.status !== "concluido" &&
          d.status !== "cancelado"
      ).length,
      highPriority: enrichedDemands.filter(
        (d: any) =>
          d.prioridade === "alta" && d.status !== "concluido" && d.status !== "cancelado"
      ).length,
    }),
    [enrichedDemands]
  );

  const completionRate =
    counts.all > 0 ? Math.round((counts.concluido / counts.all) * 100) : 0;

  const kanbanColumns = [
    { key: "pendente", label: "A FAZER", icon: Clock, color: "text-amber-400", bgAccent: "border-amber-500/30" },
    { key: "em_andamento", label: "FAZENDO", icon: PlayCircle, color: "text-blue-400", bgAccent: "border-blue-500/30" },
    { key: "concluido", label: "FINALIZADO", icon: CheckCircle2, color: "text-green-400", bgAccent: "border-green-500/30" },
  ];

  const kpiCards = [
    { icon: ClipboardList, label: "Total", value: counts.all, color: "text-slate-300", bg: "bg-white/5" },
    { icon: Clock, label: "Pendente", value: counts.pendente, color: "text-amber-400", bg: "bg-amber-500/10" },
    { icon: PlayCircle, label: "Em andamento", value: counts.em_andamento, color: "text-blue-400", bg: "bg-blue-500/10" },
    { icon: CheckCircle2, label: "Concluído", value: counts.concluido, color: "text-green-400", bg: "bg-green-500/10" },
  ];

  // Members list passed to DetailSheet so participant picker has internal users available
  const sheetMembers = useMemo(
    () => [...internalUsers, ...clientMembers],
    [internalUsers, clientMembers]
  );

  return (
    <div className="space-y-6 -m-4 sm:-m-6 p-4 sm:p-6 min-h-screen bg-[#050505]">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-white/5">
            <ClipboardList className="h-6 w-6 text-slate-300" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white">Demandas</h1>
            <p className="text-sm text-slate-400">
              Distribuição de tarefas para a equipe interna
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={departamento} onValueChange={setDepartamento}>
            <SelectTrigger className="w-[160px] bg-white/5 border-white/10 text-white">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {DEPARTMENTS.map((d) => (
                <SelectItem key={d.value} value={d.value}>
                  {d.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={companyId} onValueChange={setCompanyId}>
            <SelectTrigger className="w-[220px] bg-white/5 border-white/10 text-white">
              <Building2 className="h-4 w-4 mr-2 text-slate-400" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas as empresas</SelectItem>
              {companies.map((c: any) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.razao_social || c.nome_fantasia}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Pesquisar demandas..."
              className="w-[220px] pl-8 bg-white/5 border-white/10 rounded-none text-white placeholder:text-slate-500 focus-visible:ring-0 focus-visible:ring-offset-0"
            />
          </div>
          {isAdmin && (
            <Button
              onClick={() => {
                setEditingDemand(null);
                setFormOpen(true);
              }}
              className="gap-2 rounded-none bg-white/10 hover:bg-white/15 text-white border border-white/10"
            >
              <Plus className="h-4 w-4" />
              Nova Demanda
            </Button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as any)}>
        <ReorderableTabsList groupKey="Demandas" className="rounded-none border-b w-full justify-start h-auto p-0 bg-transparent gap-0 border-white/10">
          <TabsTrigger
            value="dashboard"
            className="rounded-none border-b-2 border-transparent px-4 py-2.5 data-[state=active]:shadow-none bg-transparent text-slate-400 data-[state=active]:text-white data-[state=active]:border-white data-[state=active]:bg-transparent"
          >
            Dashboard
          </TabsTrigger>
          <TabsTrigger
            value="demandas"
            className="relative rounded-none border-b-2 border-transparent px-4 py-2.5 data-[state=active]:shadow-none bg-transparent text-slate-400 data-[state=active]:text-white data-[state=active]:border-white data-[state=active]:bg-transparent"
          >
            Demandas ({counts.all})
            {notifSummary.total > 0 && (
              <span
                title={`${notifSummary.total} atualização(ões) pendente(s)`}
                className={cn(
                  "ml-2 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[10px] font-bold rounded-full",
                  notifSummary.red > 0
                    ? "bg-red-500 text-white"
                    : notifSummary.yellow > 0
                    ? "bg-amber-400 text-black"
                    : "bg-emerald-500 text-white"
                )}
              >
                {notifSummary.total}
              </span>
            )}
          </TabsTrigger>

        </ReorderableTabsList>

        {/* DASHBOARD */}
        <TabsContent value="dashboard" className="mt-6">
          <DemandasDashboard
            demands={filteredDemands}
            companyMap={companyMap}
            internalUserMap={internalUserMap}
            departamento={departamento}
            tenantId={profile?.tenant_id}
            companyId={companyId}
          />
        </TabsContent>

        {/* DEMANDAS */}
        <TabsContent value="demandas" className="mt-6 space-y-4">
          {isLoading ? (
            <div className="text-center py-16 text-slate-400 animate-pulse">Carregando...</div>
          ) : filteredDemands.length === 0 ? (
            <div className="text-center py-20 border-2 border-dashed border-white/10">
              <ClipboardList className="h-12 w-12 mx-auto mb-4 text-slate-600" />
              <p className="font-semibold text-lg text-white">
                {search ? "Nenhuma demanda encontrada" : "Nenhuma demanda"}
              </p>
              <p className="text-sm mt-1 mb-4 text-slate-400">
                {search
                  ? `Nenhum resultado para "${search}"`
                  : "As demandas distribuídas para esta área aparecerão aqui"}
              </p>
              {isAdmin && !search && (
                <Button
                  onClick={() => {
                    setEditingDemand(null);
                    setFormOpen(true);
                  }}
                  className="rounded-none bg-white/10 hover:bg-white/15 text-white"
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Nova Demanda
                </Button>
              )}
            </div>
          ) : (
            <DemandListClickup
              demands={filteredDemands}
              isAdmin={isAdmin}
              onView={(d) => {
                setSelectedDemand(d);
                setDetailOpen(true);
              }}
              onEdit={(d) => {
                setEditingDemand(d);
                setFormOpen(true);
              }}
              onStatusChange={(id, status) => updateStatus.mutate({ id, status })}
              onDelete={(id) => deleteDemand.mutate(id)}
              onNew={() => {
                setEditingDemand(null);
                setFormOpen(true);
              }}
            />
          )}
        </TabsContent>
      </Tabs>

      {isAdmin && (
        <InternalDemandFormDialog
          open={formOpen}
          onOpenChange={setFormOpen}
          companyId={companyId}
          departamento={departamento}
          internalUsers={internalUsers}
          clientMembers={clientMembers}
          demand={editingDemand}
        />
      )}

      {selectedDemand && (
        <DemandDetailSheet
          open={detailOpen}
          onOpenChange={setDetailOpen}
          demand={selectedDemand}
          isAdmin={isAdmin}
          members={sheetMembers}
          onStatusChange={(status) =>
            updateStatus.mutate({ id: selectedDemand.id, status })
          }
        />
      )}
    </div>
  );
}

function InternalDemandFormDialog({
  open,
  onOpenChange,
  companyId,
  departamento,
  internalUsers,
  clientMembers,
  demand,
}: {
  open: boolean;
  onOpenChange: (b: boolean) => void;
  companyId: string;
  departamento: string;
  internalUsers: any[];
  clientMembers: any[];
  demand?: any;
}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isEditing = !!demand;

  const [titulo, setTitulo] = useState("");
  const [descricao, setDescricao] = useState("");
  const [prioridade, setPrioridade] = useState("media");
  const [categoria, setCategoria] = useState("");
  const [prazo, setPrazo] = useState("");
  // Multi-select internal user IDs (first one becomes the primary responsavel_internal_id)
  const [internalIds, setInternalIds] = useState<string[]>([]);
  // Optional single client member responsible
  const [memberId, setMemberId] = useState<string>("none");
  // Draft subtasks (persisted on save)
  const [subtasks, setSubtasks] = useState<DraftSubtask[]>([]);

  // Load existing co-assignees when editing
  const { data: existingAssignees = [] } = useQuery({
    queryKey: ["demand-assignees", demand?.id],
    queryFn: async () => {
      if (!demand?.id) return [] as string[];
      const { data, error } = await supabase
        .from("demand_internal_assignees")
        .select("user_id")
        .eq("demand_id", demand.id);
      if (error) throw error;
      return (data || []).map((r: any) => r.user_id as string);
    },
    enabled: !!demand?.id && open,
  });

  // Load existing subtasks when editing
  const { data: existingSubtasks = [] } = useQuery({
    queryKey: ["demand-subtasks-edit", demand?.id],
    queryFn: async () => {
      if (!demand?.id) return [] as any[];
      const { data, error } = await supabase
        .from("demand_subtasks" as any)
        .select("id, titulo, concluida")
        .eq("demand_id", demand.id)
        .order("ordem", { ascending: true });
      if (error) throw error;
      return (data as any[]) || [];
    },
    enabled: !!demand?.id && open,
  });

  useEffect(() => {
    if (open) {
      setTitulo(demand?.titulo || "");
      setDescricao(demand?.descricao || "");
      setPrioridade(demand?.prioridade || "media");
      setCategoria(demand?.categoria || "");
      setPrazo(demand?.prazo ? demand.prazo.split("T")[0] : "");
      setMemberId(demand?.responsavel_id || "none");
      const ids = new Set<string>();
      if (demand?.responsavel_internal_id) ids.add(demand.responsavel_internal_id);
      existingAssignees.forEach((id) => ids.add(id));
      setInternalIds(Array.from(ids));
      setSubtasks(
        (existingSubtasks || []).map((s: any) => ({
          id: s.id,
          titulo: s.titulo,
          concluida: !!s.concluida,
        }))
      );
    }
  }, [open, demand, existingAssignees.join(","), existingSubtasks.length]);

  const toggleInternal = (id: string) => {
    setInternalIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const mutation = useMutation({
    mutationFn: async () => {
      const responsavel_internal_id = internalIds[0] || null;
      const responsavel_id = memberId !== "none" ? memberId : null;
      const prazoIso = prazo ? new Date(prazo + "T23:59:59").toISOString() : null;

      const payload: any = {
        company_id: companyId !== "all" ? companyId : null,
        departamento,
        titulo,
        descricao: descricao || null,
        prioridade,
        categoria: categoria || null,
        prazo: prazoIso,
        responsavel_id,
        responsavel_internal_id,
      };

      let demandId = demand?.id as string | undefined;

      if (isEditing) {
        const { company_id, ...updatePayload } = payload;
        const { error } = await supabase
          .from("company_demands")
          .update(updatePayload)
          .eq("id", demand.id);
        if (error) throw error;
      } else {
        payload.criado_por = user!.id;
        const { data: inserted, error } = await supabase
          .from("company_demands")
          .insert(payload)
          .select("id")
          .single();
        if (error) throw error;
        demandId = inserted?.id;
      }

      if (!demandId) return;

      // Sync co-assignees table: replace all
      await supabase.from("demand_internal_assignees").delete().eq("demand_id", demandId);
      if (internalIds.length > 0) {
        const rows = internalIds.map((uid) => ({
          demand_id: demandId!,
          user_id: uid,
          added_by: user!.id,
        }));
        const { error: insErr } = await supabase
          .from("demand_internal_assignees")
          .insert(rows);
        if (insErr) throw insErr;
      }

      // Sync subtasks: simplest reliable strategy — replace all
      await supabase.from("demand_subtasks" as any).delete().eq("demand_id", demandId);
      if (subtasks.length > 0) {
        const rows = subtasks.map((s, idx) => ({
          demand_id: demandId!,
          titulo: s.titulo,
          concluida: s.concluida,
          ordem: idx,
          criado_por: user!.id,
          concluida_em: s.concluida ? new Date().toISOString() : null,
          concluida_por: s.concluida ? user!.id : null,
        }));
        const { error: subErr } = await supabase.from("demand_subtasks" as any).insert(rows);
        if (subErr) throw subErr;
      }

      // Sync calendar events for each internal assignee when prazo is set
      // Remove any prior auto-generated events for this demand to avoid duplicates
      await supabase
        .from("calendar_events")
        .delete()
        .eq("subject", "demanda")
        .like("description", `%[demand:${demandId}]%`);

      if (prazoIso && internalIds.length > 0) {
        const events = internalIds.map((uid) => ({
          title: `[Demanda] ${titulo}`,
          description: `${descricao || ""}\n\n[demand:${demandId}]`.trim(),
          event_type: "prazo",
          subject: "demanda",
          start_date: prazoIso,
          end_date: prazoIso,
          all_day: true,
          company_id: companyId !== "all" ? companyId : null,
          assigned_to: uid,
          created_by: user!.id,
          priority: prioridade,
          color:
            prioridade === "alta"
              ? "#ef4444"
              : prioridade === "baixa"
              ? "#10b981"
              : "#f59e0b",
          departamento: departamento as any,
        }));
        await supabase.from("calendar_events").insert(events);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["company-demands"] });
      queryClient.invalidateQueries({ queryKey: ["demand-assignees"] });
      queryClient.invalidateQueries({ queryKey: ["demand-my-assignments"] });
      queryClient.invalidateQueries({ queryKey: ["demand-subtasks"] });
      queryClient.invalidateQueries({ queryKey: ["demand-subtasks-edit"] });
      toast.success(isEditing ? "Demanda atualizada" : "Demanda criada");
      onOpenChange(false);
    },
    onError: (e: any) => toast.error(e.message || "Erro ao salvar"),
  });

  const inputCls = "bg-white/5 border-white/10 rounded-none text-white placeholder:text-slate-500 focus-visible:ring-0 focus-visible:ring-offset-0 focus-visible:border-white/30";
  const labelCls = "text-xs font-medium text-slate-300 uppercase tracking-wider";

  const internalSummary =
    internalIds.length === 0
      ? "Selecione responsáveis"
      : internalIds.length === 1
      ? internalUsers.find((u: any) => u.id === internalIds[0])?.nome || "1 responsável"
      : `${internalIds.length} responsáveis`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg bg-[#050505] border border-white/10 rounded-none text-white">
        <DialogHeader className="border-b border-white/10 pb-3 -mx-6 px-6 -mt-6 pt-6">
          <DialogTitle className="text-white font-semibold tracking-tight">
            {isEditing ? "Editar Demanda" : "Nova Demanda"}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label className={labelCls}>Título *</Label>
            <Input
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              placeholder="Ex: Conciliar extrato do mês"
              className={inputCls}
            />
          </div>
          <div className="space-y-1.5">
            <Label className={labelCls}>Descrição</Label>
            <Textarea
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              rows={3}
              className={inputCls}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className={labelCls}>Prioridade</Label>
              <Select value={prioridade} onValueChange={setPrioridade}>
                <SelectTrigger className={inputCls}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-[#050505] border-white/10 rounded-none text-white">
                  <SelectItem value="alta">Alta</SelectItem>
                  <SelectItem value="media">Média</SelectItem>
                  <SelectItem value="baixa">Baixa</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className={labelCls}>Setor / Categoria</Label>
              <Input
                value={categoria}
                onChange={(e) => setCategoria(e.target.value)}
                placeholder="Opcional"
                className={inputCls}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className={labelCls}>Responsáveis (equipe interna)</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    className={cn(
                      inputCls,
                      "flex h-10 w-full items-center justify-between px-3 text-left text-sm"
                    )}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <Users className="h-4 w-4 text-slate-400 shrink-0" />
                      <span className="truncate">{internalSummary}</span>
                    </span>
                  </button>
                </PopoverTrigger>
                <PopoverContent
                  align="start"
                  className="w-72 p-0 bg-[#050505] border-white/10 rounded-none text-white"
                >
                  <div className="flex items-center justify-between px-3 py-2 border-b border-white/10">
                    <span className="text-[10px] uppercase tracking-wider text-slate-400">
                      Equipe interna
                    </span>
                    {internalIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setInternalIds([])}
                        className="text-[10px] text-slate-400 hover:text-white"
                      >
                        Limpar
                      </button>
                    )}
                  </div>
                  <div className="max-h-64 overflow-auto">
                    <button
                      type="button"
                      onClick={() => setInternalIds(internalUsers.map((u: any) => u.id))}
                      className="w-full flex items-center gap-2 px-3 py-2 text-sm hover:bg-white/5 border-b border-white/10"
                    >
                      <Checkbox
                        checked={
                          internalUsers.length > 0 &&
                          internalIds.length === internalUsers.length
                        }
                        className="pointer-events-none"
                      />
                      <span>Todos os usuários</span>
                    </button>
                    {internalUsers.map((u: any) => (
                      <label
                        key={u.id}
                        className="flex items-center gap-2 px-3 py-2 text-sm hover:bg-white/5 cursor-pointer"
                      >
                        <Checkbox
                          checked={internalIds.includes(u.id)}
                          onCheckedChange={() => toggleInternal(u.id)}
                        />
                        <span className="truncate">
                          {u.nome}
                          {u.funcao ? (
                            <span className="text-slate-500"> ({u.funcao})</span>
                          ) : null}
                        </span>
                      </label>
                    ))}
                  </div>
                </PopoverContent>
              </Popover>
            </div>
            <div className="space-y-1.5">
              <Label className={labelCls}>Prazo</Label>
              <Input
                type="date"
                value={prazo}
                onChange={(e) => setPrazo(e.target.value)}
                className={cn(inputCls, "[color-scheme:dark]")}
              />
            </div>
          </div>
          {clientMembers.length > 0 && (
            <div className="space-y-1.5">
              <Label className={labelCls}>Membro do cliente (opcional)</Label>
              <Select value={memberId} onValueChange={setMemberId}>
                <SelectTrigger className={inputCls}>
                  <SelectValue placeholder="Selecione" />
                </SelectTrigger>
                <SelectContent className="bg-[#050505] border-white/10 rounded-none text-white">
                  <SelectItem value="none">Nenhum</SelectItem>
                  {clientMembers.map((m: any) => (
                    <SelectItem key={`mem-${m.id}`} value={m.id}>
                      {m.nome}
                      {m.funcao ? ` (${m.funcao})` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <div className="space-y-1.5">
            <Label className={labelCls}>Subtarefas</Label>
            <DemandSubtasksDraft value={subtasks} onChange={setSubtasks} />
            <p className="text-[10px] text-slate-500">
              Marque todas as subtarefas para liberar a conclusão da demanda.
            </p>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-white/10 -mx-6 px-6 -mb-6 pb-6">
            <Button
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="rounded-none bg-transparent border-white/10 text-slate-300 hover:bg-white/5 hover:text-white"
            >
              Cancelar
            </Button>
            <Button
              onClick={() => mutation.mutate()}
              disabled={!titulo.trim() || mutation.isPending}
              className="rounded-none bg-white/10 hover:bg-white/15 text-white border border-white/10"
            >
              {mutation.isPending ? "Salvando..." : isEditing ? "Salvar" : "Criar"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

