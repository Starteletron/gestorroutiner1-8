import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  ChevronDown,
  ChevronRight,
  Plus,
  MessageSquare,
  Calendar as CalendarIcon,
  Flag,
  User,
  MoreHorizontal,
  Eye,
  Edit,
  Trash2,
  PlayCircle,
  CheckCircle2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";

function DateChangeCell({ demand, isOverdue }: { demand: any; isOverdue: boolean }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [dateDraft, setDateDraft] = useState<Date | undefined>(
    demand.prazo ? new Date(demand.prazo) : undefined
  );
  const [reason, setReason] = useState("");

  const save = useMutation({
    mutationFn: async () => {
      if (!user?.id) throw new Error("Usuário não autenticado");
      if (!reason.trim()) throw new Error("Informe o motivo da alteração");
      const newPrazo = dateDraft
        ? new Date(new Date(dateDraft).setHours(23, 59, 59, 0)).toISOString()
        : null;
      const oldLabel = demand.prazo
        ? format(new Date(demand.prazo), "dd MMM yyyy", { locale: ptBR })
        : "sem data";
      const newLabel = dateDraft ? format(dateDraft, "dd MMM yyyy", { locale: ptBR }) : "sem data";
      const { error: upErr } = await supabase
        .from("company_demands")
        .update({ prazo: newPrazo })
        .eq("id", demand.id);
      if (upErr) throw upErr;
      const { error: cErr } = await supabase.from("demand_comments").insert({
        demand_id: demand.id,
        user_id: user.id,
        mensagem: `📅 Data final alterada de ${oldLabel} para ${newLabel}.\nMotivo: ${reason.trim()}`,
      });
      if (cErr) throw cErr;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["company-demands"] });
      queryClient.invalidateQueries({ queryKey: ["demand-comments", demand.id] });
      setOpen(false);
      setReason("");
      toast.success("Data atualizada");
    },
    onError: (e: any) => toast.error(e.message || "Erro ao atualizar data"),
  });

  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) {
          setDateDraft(demand.prazo ? new Date(demand.prazo) : undefined);
          setReason("");
        }
      }}
    >
      <PopoverTrigger asChild onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className={cn(
            "w-full text-center text-[11px] px-1 py-0.5 rounded hover:bg-white/10 transition-colors",
            isOverdue ? "text-red-400 font-medium" : "text-gray-400"
          )}
          title="Clique para alterar a data"
        >
          {demand.prazo ? (
            format(new Date(demand.prazo), "dd MMM", { locale: ptBR })
          ) : (
            <CalendarIcon className="h-3 w-3 mx-auto text-gray-600" />
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent
        className="w-auto bg-[#1a1f2e] border-white/10 text-white p-3 space-y-3"
        align="start"
        onClick={(e) => e.stopPropagation()}
      >
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-wider text-gray-500 mb-1 px-1">
            Nova data
          </div>
          <Calendar
            mode="single"
            selected={dateDraft}
            onSelect={setDateDraft}
            initialFocus
            locale={ptBR}
            className={cn("p-0 pointer-events-auto")}
          />
        </div>
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-wider text-gray-500 mb-1 px-1">
            Motivo da alteração <span className="text-red-400">*</span>
          </div>
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={3}
            placeholder="Explique o motivo da mudança de data..."
            className="bg-[#13182a] border-white/10 text-sm text-gray-200 placeholder:text-gray-600 focus-visible:ring-1 focus-visible:ring-indigo-500"
          />
          <p className="text-[10px] text-gray-500 mt-1">
            O motivo será registrado no chat da demanda.
          </p>
        </div>
        <div className="flex items-center justify-end gap-2 pt-1">
          <Button
            variant="ghost"
            size="sm"
            className="h-7 text-xs hover:bg-white/10 text-gray-400"
            onClick={() => setOpen(false)}
          >
            Cancelar
          </Button>
          <Button
            size="sm"
            className="h-7 text-xs bg-indigo-600 hover:bg-indigo-700"
            disabled={save.isPending || !reason.trim()}
            onClick={() => save.mutate()}
          >
            Salvar
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

interface Props {
  demands: any[];
  isAdmin: boolean;
  onView: (d: any) => void;
  onEdit: (d: any) => void;
  onStatusChange: (id: string, status: string) => void;
  onDelete: (id: string) => void;
  onNew: () => void;
}

const STATUS_GROUPS = [
  { key: "pendente", label: "A FAZER", color: "#6b7280", dot: "bg-gray-400" },
  { key: "em_andamento", label: "FAZENDO", color: "#f59e0b", dot: "bg-amber-500" },
  { key: "concluido", label: "FINALIZADO", color: "#10b981", dot: "bg-emerald-500" },
  { key: "cancelado", label: "CANCELADO", color: "#ef4444", dot: "bg-red-500" },
];

const PRIORITY_COLORS: Record<string, string> = {
  alta: "text-red-400 fill-red-400",
  media: "text-amber-400 fill-amber-400",
  baixa: "text-blue-400 fill-blue-400",
};

function Avatar({ name, size = 22 }: { name?: string | null; size?: number }) {
  if (!name) {
    return (
      <div
        className="rounded-full border border-dashed border-white/20 flex items-center justify-center text-white/30"
        style={{ width: size, height: size }}
      >
        <User className="h-3 w-3" />
      </div>
    );
  }
  const initials = name.split(" ").map((n) => n[0]).slice(0, 2).join("").toUpperCase();
  const colors = ["bg-indigo-500", "bg-emerald-500", "bg-pink-500", "bg-amber-500", "bg-cyan-500", "bg-purple-500"];
  const color = colors[name.charCodeAt(0) % colors.length];
  return (
    <div
      className={cn("rounded-full flex items-center justify-center text-[9px] font-bold text-white", color)}
      style={{ width: size, height: size }}
      title={name}
    >
      {initials}
    </div>
  );
}

export default function DemandListClickup({
  demands,
  isAdmin,
  onView,
  onEdit,
  onStatusChange,
  onDelete,
  onNew,
}: Props) {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  // Fetch comment counts
  const demandIds = useMemo(() => demands.map((d) => d.id), [demands]);
  const { data: commentCounts = {} } = useQuery({
    queryKey: ["demand-comment-counts", demandIds],
    queryFn: async () => {
      if (demandIds.length === 0) return {};
      const { data } = await supabase
        .from("demand_comments")
        .select("demand_id")
        .in("demand_id", demandIds);
      const counts: Record<string, number> = {};
      (data || []).forEach((r: any) => {
        counts[r.demand_id] = (counts[r.demand_id] || 0) + 1;
      });
      return counts;
    },
    enabled: demandIds.length > 0,
  });

  // Fetch creator profiles
  const creatorIds = useMemo(
    () => Array.from(new Set(demands.map((d) => d.criado_por).filter(Boolean))),
    [demands]
  );
  const { data: creators = {} } = useQuery({
    queryKey: ["demand-creators", creatorIds],
    queryFn: async () => {
      if (creatorIds.length === 0) return {};
      const { data } = await supabase
        .from("profiles")
        .select("id, nome, email")
        .in("id", creatorIds);
      const map: Record<string, any> = {};
      (data || []).forEach((p: any) => {
        map[p.id] = p;
      });
      return map;
    },
    enabled: creatorIds.length > 0,
  });

  const grouped = useMemo(() => {
    const g: Record<string, any[]> = {};
    STATUS_GROUPS.forEach((s) => (g[s.key] = []));
    demands.forEach((d) => {
      if (g[d.status]) g[d.status].push(d);
    });
    return g;
  }, [demands]);

  const progressForStatus = (status: string) =>
    status === "concluido" ? 100 : status === "em_andamento" ? 50 : status === "cancelado" ? 0 : 0;

  return (
    <div className="bg-[#050505] border border-white/5 overflow-hidden">
      {/* Column headers */}
      <div className="grid grid-cols-[minmax(280px,2fr)_120px_110px_70px_100px_90px_90px_90px_110px_90px_40px] gap-2 px-4 py-2.5 text-[10px] font-semibold uppercase tracking-wider text-gray-500 border-b border-white/5 bg-[#050505] sticky top-0 z-10">
        <div>Nome</div>
        <div className="text-center">Responsável</div>
        <div className="text-center">Setor</div>
        <div className="text-center">
          <MessageSquare className="h-3 w-3 inline" />
        </div>
        <div className="text-center">Data Final</div>
        <div className="text-center">Prioridade</div>
        <div className="text-center">Criado em</div>
        <div className="text-center">Atualizado</div>
        <div className="text-center">Progresso</div>
        <div className="text-center">Criado por</div>
        <div></div>
      </div>

      {STATUS_GROUPS.map((group) => {
        const items = grouped[group.key] || [];
        if (items.length === 0 && group.key === "cancelado") return null;
        const isCollapsed = collapsed[group.key];

        return (
          <div key={group.key} className="border-b border-white/5 last:border-b-0">
            {/* Group header */}
            <div
              className="flex items-center gap-2 px-3 py-2 hover:bg-white/[0.02] cursor-pointer select-none"
              onClick={() => setCollapsed((c) => ({ ...c, [group.key]: !c[group.key] }))}
            >
              {isCollapsed ? (
                <ChevronRight className="h-3.5 w-3.5 text-gray-500" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5 text-gray-500" />
              )}
              <span className="text-[11px] font-semibold uppercase tracking-wider text-gray-300">
                {group.label}
              </span>
              <span className="text-xs text-gray-500">
                {items.length} {items.length === 1 ? "tarefa" : "tarefas"}
              </span>
              {isAdmin && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onNew();
                  }}
                  className="ml-2 text-[10px] uppercase text-gray-500 hover:text-white flex items-center gap-1 font-semibold tracking-wider"
                >
                  <Plus className="h-3 w-3" /> Nova Tarefa
                </button>
              )}
            </div>

            {/* Rows */}
            {!isCollapsed && (
              <div>
                {items.length === 0 ? (
                  <div className="px-10 py-3 text-xs text-gray-600 italic">Nenhuma tarefa</div>
                ) : (
                  items.map((d) => {
                    const memberName = d.company_members?.nome;
                    const creator = creators[d.criado_por];
                    const creatorName = creator?.nome || creator?.email || "—";
                    const isOverdue =
                      d.prazo &&
                      new Date(d.prazo) < new Date() &&
                      d.status !== "concluido" &&
                      d.status !== "cancelado";
                    const commentCount = commentCounts[d.id] || 0;
                    const progress = progressForStatus(d.status);

                    return (
                      <div
                        key={d.id}
                        className="grid grid-cols-[minmax(280px,2fr)_120px_110px_70px_100px_90px_90px_90px_110px_90px_40px] gap-2 px-4 py-2 items-center text-xs border-b border-white/[0.03] hover:bg-white/[0.03] cursor-pointer group"
                        onClick={() => onView(d)}
                      >
                        {/* Title */}
                        <div className="flex items-center gap-2 min-w-0">
                          <Popover>
                            <PopoverTrigger asChild onClick={(e) => e.stopPropagation()}>
                              <button
                                className="h-3 w-3 rounded-full shrink-0 ring-1 ring-white/10 hover:ring-white/40 hover:scale-125 transition-all"
                                style={{ backgroundColor: group.color }}
                                title="Alterar status"
                              />
                            </PopoverTrigger>
                            <PopoverContent
                              side="right"
                              align="start"
                              className="w-44 p-1 bg-[#0a0a0a] border-white/10"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {STATUS_GROUPS.map((s) => (
                                <button
                                  key={s.key}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (s.key !== d.status) onStatusChange(d.id, s.key);
                                  }}
                                  className={cn(
                                    "w-full flex items-center gap-2 px-2 py-1.5 rounded text-xs text-left hover:bg-white/5",
                                    s.key === d.status && "bg-white/[0.04]"
                                  )}
                                >
                                  <span
                                    className="h-2.5 w-2.5 rounded-full shrink-0"
                                    style={{ backgroundColor: s.color }}
                                  />
                                  <span className="text-gray-200 flex-1">{s.label}</span>
                                  {s.key === d.status && (
                                    <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                                  )}
                                </button>
                              ))}
                            </PopoverContent>
                          </Popover>
                          <span className="text-gray-200 truncate">{d.titulo}</span>
                          {commentCount > 0 && (
                            <span className="text-[10px] text-gray-500 bg-white/5 rounded px-1.5 py-0.5">
                              {commentCount}
                            </span>
                          )}
                        </div>

                        {/* Responsavel */}
                        <div className="flex justify-center">
                          <Avatar name={memberName} />
                        </div>

                        {/* Setor / Categoria */}
                        <div className="flex justify-center">
                          {d.categoria ? (
                            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-yellow-400 text-black truncate max-w-full">
                              {d.categoria}
                            </span>
                          ) : (
                            <span className="text-gray-600">-</span>
                          )}
                        </div>

                        {/* Comments */}
                        <div className="flex justify-center items-center gap-1 text-gray-500">
                          <MessageSquare className="h-3 w-3" />
                          {commentCount > 0 && <span className="text-[10px]">{commentCount}</span>}
                        </div>

                        {/* Data Final */}
                        <div onClick={(e) => e.stopPropagation()}>
                          <DateChangeCell demand={d} isOverdue={!!isOverdue} />
                        </div>


                        {/* Prioridade */}
                        <div className="flex justify-center">
                          <Flag className={cn("h-3.5 w-3.5", PRIORITY_COLORS[d.prioridade] || "text-gray-600")} />
                        </div>

                        {/* Criado em */}
                        <div className="text-center text-[11px] text-gray-500">
                          {format(new Date(d.created_at), "dd MMM", { locale: ptBR })}
                        </div>

                        {/* Atualizado */}
                        <div className="text-center text-[11px] text-gray-500">
                          {format(new Date(d.updated_at), "dd MMM", { locale: ptBR })}
                        </div>

                        {/* Progresso */}
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-emerald-500 transition-all"
                              style={{ width: `${progress}%` }}
                            />
                          </div>
                          <span className="text-[10px] text-gray-500 w-7 text-right">{progress}%</span>
                        </div>

                        {/* Criado por */}
                        <div className="flex justify-center">
                          <Avatar name={creatorName} />
                        </div>

                        {/* Actions */}
                        <div onClick={(e) => e.stopPropagation()} className="opacity-0 group-hover:opacity-100 transition-opacity">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" className="h-6 w-6 hover:bg-white/10">
                                <MoreHorizontal className="h-3.5 w-3.5 text-gray-400" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="bg-[#1a2030] border-white/10">
                              <DropdownMenuItem onClick={() => onView(d)}>
                                <Eye className="h-3.5 w-3.5 mr-2" /> Visualizar
                              </DropdownMenuItem>
                              {isAdmin && (
                                <DropdownMenuItem onClick={() => onEdit(d)}>
                                  <Edit className="h-3.5 w-3.5 mr-2" /> Editar
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuSeparator />
                              {d.status === "pendente" && (
                                <DropdownMenuItem onClick={() => onStatusChange(d.id, "em_andamento")}>
                                  <PlayCircle className="h-3.5 w-3.5 mr-2" /> Iniciar
                                </DropdownMenuItem>
                              )}
                              {d.status === "em_andamento" && (
                                <DropdownMenuItem onClick={() => onStatusChange(d.id, "concluido")}>
                                  <CheckCircle2 className="h-3.5 w-3.5 mr-2" /> Finalizar
                                </DropdownMenuItem>
                              )}
                              {isAdmin && (
                                <>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem
                                    onClick={() => onDelete(d.id)}
                                    className="text-red-400"
                                  >
                                    <Trash2 className="h-3.5 w-3.5 mr-2" /> Excluir
                                  </DropdownMenuItem>
                                </>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
