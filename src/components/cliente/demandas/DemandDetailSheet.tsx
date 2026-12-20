import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { uniqueChannelTopic } from "@/lib/realtime-channel";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Calendar } from "@/components/ui/calendar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  X,
  Send,
  User,
  Calendar as CalendarIcon,
  Flag,
  Share2,
  MoreHorizontal,
  Check,
  Clock,
  Paperclip,
  Tag,
  MessageSquare,
  Pencil,
  UserPlus,
  Users,
} from "lucide-react";
import { DemandSubtasksList } from "@/components/app/demandas/DemandSubtasks";

interface DemandDetailSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  demand: any;
  isAdmin: boolean;
  members: Array<{ id: string; nome: string; funcao: string | null }>;
  onStatusChange: (status: string) => void;
}

const STATUS_OPTIONS = [
  { key: "pendente", label: "A FAZER", color: "#6b7280" },
  { key: "em_andamento", label: "FAZENDO", color: "#f59e0b" },
  { key: "concluido", label: "FINALIZADO", color: "#10b981" },
  { key: "cancelado", label: "CANCELADO", color: "#ef4444" },
];

const PRIORITY_OPTIONS: Record<string, { label: string; color: string }> = {
  alta: { label: "Alta", color: "text-red-400" },
  media: { label: "Média", color: "text-amber-400" },
  baixa: { label: "Baixa", color: "text-blue-400" },
};

function Avatar({ name, size = 24 }: { name?: string | null; size?: number }) {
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
      className={cn("rounded-full flex items-center justify-center text-[10px] font-bold text-white", color)}
      style={{ width: size, height: size }}
      title={name}
    >
      {initials}
    </div>
  );
}

export default function DemandDetailSheet({
  open,
  onOpenChange,
  demand,
  isAdmin,
  members,
  onStatusChange,
}: DemandDetailSheetProps) {
  const { user } = useAuth();
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const [newComment, setNewComment] = useState("");
  const [editingDescription, setEditingDescription] = useState(false);
  const [descriptionDraft, setDescriptionDraft] = useState<string>(demand.descricao || "");
  const [dateOpen, setDateOpen] = useState(false);
  const [dateDraft, setDateDraft] = useState<Date | undefined>(demand.prazo ? new Date(demand.prazo) : undefined);
  const [dateReason, setDateReason] = useState("");
  const [subtasksAllDone, setSubtasksAllDone] = useState(true);
  const [hasSubtasks, setHasSubtasks] = useState(false);

  useEffect(() => {
    setDescriptionDraft(demand.descricao || "");
    setEditingDescription(false);
    setDateDraft(demand.prazo ? new Date(demand.prazo) : undefined);
    setDateReason("");
  }, [demand.id, demand.descricao, demand.prazo]);

  // Mark demand as read (acknowledged) when opened
  useEffect(() => {
    if (!open || !demand.id || !user?.id) return;
    supabase
      .from("demand_reads")
      .upsert(
        { user_id: user.id, demand_id: demand.id, last_read_at: new Date().toISOString() },
        { onConflict: "user_id,demand_id" }
      )
      .then(() => {
        queryClient.invalidateQueries({ queryKey: ["demand-reads"] });
      });
  }, [open, demand.id, user?.id, queryClient]);

  // Realtime: live updates for comments on this demand
  useEffect(() => {
    if (!open || !demand.id) return;
    const channel = supabase
      .channel(uniqueChannelTopic(`demand-chat-${demand.id}`))
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "demand_comments", filter: `demand_id=eq.${demand.id}` },
        () => {
          queryClient.invalidateQueries({ queryKey: ["demand-comments", demand.id] });
          // Refresh read marker while user is viewing
          if (user?.id) {
            supabase
              .from("demand_reads")
              .upsert(
                { user_id: user.id, demand_id: demand.id, last_read_at: new Date().toISOString() },
                { onConflict: "user_id,demand_id" }
              )
              .then(() => queryClient.invalidateQueries({ queryKey: ["demand-reads"] }));
          }
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [open, demand.id, user?.id, queryClient]);


  const { data: comments = [] } = useQuery({
    queryKey: ["demand-comments", demand.id],
    queryFn: async () => {
      const { data: commentRows, error } = await supabase
        .from("demand_comments")
        .select("*")
        .eq("demand_id", demand.id)
        .order("created_at", { ascending: true });
      if (error) throw error;

      const userIds = Array.from(new Set((commentRows || []).map((c: any) => c.user_id).filter(Boolean)));
      if (userIds.length === 0) return commentRows || [];

      const { data: profileRows } = await supabase
        .from("profiles")
        .select("id, full_name, email, avatar_url")
        .in("id", userIds);

      const profilesById = new Map((profileRows || []).map((p: any) => [p.id, p]));
      return (commentRows || []).map((comment: any) => ({
        ...comment,
        profiles: profilesById.get(comment.user_id) || null,
      }));
    },
    enabled: open && !!demand.id,
  });

  const { data: creator } = useQuery({
    queryKey: ["demand-creator", demand.criado_por],
    queryFn: async () => {
      const { data } = await supabase
        .from("profiles")
        .select("full_name, email")
        .eq("id", demand.criado_por)
        .maybeSingle();
      return data;
    },
    enabled: open && !!demand.criado_por,
  });

  const { data: participants = [] } = useQuery({
    queryKey: ["demand-participants", demand.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("demand_participants")
        .select("id, member_id, company_members:member_id(id, nome, funcao)")
        .eq("demand_id", demand.id);
      if (error) throw error;
      return data || [];
    },
    enabled: open && !!demand.id,
  });

  const addComment = useMutation({
    mutationFn: async () => {
      if (!user?.id) throw new Error("Usuário não autenticado");
      const { error } = await supabase.from("demand_comments").insert({
        demand_id: demand.id,
        user_id: user.id,
        mensagem: newComment.trim(),
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["demand-comments", demand.id] });
      queryClient.invalidateQueries({ queryKey: ["demand-comment-counts"] });
      setNewComment("");
    },
    onError: (e: any) => {
      toast.error(e.message || "Erro ao enviar comentário");
    },
  });

  const saveDescription = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("company_demands")
        .update({ descricao: descriptionDraft })
        .eq("id", demand.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["company-demands"] });
      setEditingDescription(false);
      toast.success("Descrição atualizada");
    },
    onError: (e: any) => toast.error(e.message || "Erro ao salvar"),
  });

  const saveDateChange = useMutation({
    mutationFn: async () => {
      if (!user?.id) throw new Error("Usuário não autenticado");
      if (!dateReason.trim()) throw new Error("Informe o motivo da alteração");
      const newPrazo = dateDraft ? new Date(new Date(dateDraft).setHours(23, 59, 59, 0)).toISOString() : null;
      const oldLabel = demand.prazo
        ? format(new Date(demand.prazo), "dd MMM yyyy", { locale: ptBR })
        : "sem data";
      const newLabel = dateDraft
        ? format(dateDraft, "dd MMM yyyy", { locale: ptBR })
        : "sem data";
      const { error: upErr } = await supabase
        .from("company_demands")
        .update({ prazo: newPrazo })
        .eq("id", demand.id);
      if (upErr) throw upErr;
      const { error: cErr } = await supabase.from("demand_comments").insert({
        demand_id: demand.id,
        user_id: user.id,
        mensagem: `📅 Data final alterada de ${oldLabel} para ${newLabel}.\nMotivo: ${dateReason.trim()}`,
      });
      if (cErr) throw cErr;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["company-demands"] });
      queryClient.invalidateQueries({ queryKey: ["demand-comments", demand.id] });
      setDateOpen(false);
      setDateReason("");
      toast.success("Data atualizada");
    },
    onError: (e: any) => toast.error(e.message || "Erro ao atualizar data"),
  });

  const addParticipant = useMutation({
    mutationFn: async (memberId: string) => {
      const { error } = await supabase.from("demand_participants").insert({
        demand_id: demand.id,
        member_id: memberId,
        added_by: user!.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["demand-participants", demand.id] });
      toast.success("Participante adicionado");
    },
    onError: (e: any) => toast.error(e.message || "Erro ao adicionar"),
  });

  const removeParticipant = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("demand_participants").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["demand-participants", demand.id] });
    },
  });

  const currentStatus = STATUS_OPTIONS.find((s) => s.key === demand.status) || STATUS_OPTIONS[0];
  const memberName = demand.company_members?.nome;
  const creatorName = creator?.full_name || creator?.email || "—";
  const priority = PRIORITY_OPTIONS[demand.prioridade] || PRIORITY_OPTIONS.media;
  const progress = demand.status === "concluido" ? 100 : demand.status === "em_andamento" ? 50 : 0;

  const participantMemberIds = new Set(participants.map((p: any) => p.member_id));
  const availableToAdd = members.filter(
    (m) => !participantMemberIds.has(m.id) && m.id !== demand.responsavel_id
  );

  const handleSubmitComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim()) return;
    addComment.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-w-[1100px] w-[95vw] h-[85vh] p-0 gap-0 bg-[#1a1f2e] border-white/10 text-white rounded-lg overflow-hidden [&>button]:text-gray-400 [&>button]:hover:opacity-100 [&>button]:opacity-70"
      >
        {/* Top bar */}
        <div className="flex items-center justify-between px-4 py-2 border-b border-white/10 bg-[#13182a] shrink-0">
          <div className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-gray-400">
            <span>OPERAÇÃO</span>
            <span className="text-gray-600">›</span>
            <span className="text-gray-300">DEMANDAS</span>
          </div>
          <div className="flex items-center gap-1 pr-8">
            <Button variant="ghost" size="icon" className="h-7 w-7 hover:bg-white/10 text-gray-400">
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-[1fr_360px] flex-1 min-h-0">
          {/* LEFT COLUMN */}
          <div className="flex flex-col min-h-0 border-r border-white/10">
            {/* Action bar */}
            <div className="flex items-center gap-2 px-6 py-3 border-b border-white/10 bg-[#161b2d]">
              <Select
                value={demand.status}
                onValueChange={(v) => {
                  if (v === "concluido" && hasSubtasks && !subtasksAllDone) {
                    toast.error("Marque todas as subtarefas antes de concluir");
                    return;
                  }
                  onStatusChange(v);
                }}
              >
                <SelectTrigger className="w-auto gap-2 h-8 bg-transparent border-white/10 hover:bg-white/5 text-[11px] font-bold uppercase tracking-wider px-2 [&>svg]:opacity-50">
                  <span
                    className="px-2 py-0.5 rounded text-white"
                    style={{ backgroundColor: currentStatus.color }}
                  >
                    {currentStatus.label}
                  </span>
                </SelectTrigger>
                <SelectContent className="bg-[#1a1f2e] border-white/10">
                  {STATUS_OPTIONS.map((s) => (
                    <SelectItem key={s.key} value={s.key} className="text-white focus:bg-white/10">
                      <span
                        className="inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase mr-2"
                        style={{ backgroundColor: s.color }}
                      >
                        {s.label}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 rounded-full border border-white/10 hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed"
                onClick={() => {
                  if (hasSubtasks && !subtasksAllDone) {
                    toast.error("Marque todas as subtarefas antes de concluir a demanda");
                    return;
                  }
                  if (demand.status !== "concluido") onStatusChange("concluido");
                }}
                title={
                  hasSubtasks && !subtasksAllDone
                    ? "Conclua todas as subtarefas primeiro"
                    : "Marcar como concluído"
                }
              >
                <Check className="h-4 w-4 text-gray-400" />
              </Button>

              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 rounded-full border border-dashed border-white/10 hover:bg-white/10"
                title="Responsável"
              >
                <Avatar name={memberName} size={20} />
              </Button>

              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 rounded-full border border-dashed border-white/10 hover:bg-white/10"
                title="Prioridade"
              >
                <Flag className={cn("h-4 w-4", priority.color)} />
              </Button>

              {/* Participants quick view + add */}
              <div className="flex items-center gap-1 ml-1">
                {participants.slice(0, 3).map((p: any) => (
                  <div key={p.id} title={p.company_members?.nome}>
                    <Avatar name={p.company_members?.nome} size={22} />
                  </div>
                ))}
                {participants.length > 3 && (
                  <span className="text-[10px] text-gray-400">+{participants.length - 3}</span>
                )}
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 rounded-full border border-dashed border-white/10 hover:bg-white/10"
                      title="Adicionar participantes"
                    >
                      <UserPlus className="h-4 w-4 text-gray-400" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent
                    className="w-72 bg-[#1a1f2e] border-white/10 text-white p-2"
                    align="start"
                  >
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-gray-500 px-2 py-1 flex items-center gap-1">
                      <Users className="h-3 w-3" /> Participantes
                    </div>
                    {participants.length > 0 && (
                      <div className="border-b border-white/10 pb-2 mb-2 space-y-1">
                        {participants.map((p: any) => (
                          <div
                            key={p.id}
                            className="flex items-center justify-between px-2 py-1 rounded hover:bg-white/5"
                          >
                            <div className="flex items-center gap-2">
                              <Avatar name={p.company_members?.nome} size={20} />
                              <span className="text-xs text-gray-200">
                                {p.company_members?.nome}
                              </span>
                            </div>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-6 w-6 hover:bg-white/10 text-gray-400"
                              onClick={() => removeParticipant.mutate(p.id)}
                            >
                              <X className="h-3 w-3" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-gray-500 px-2 py-1">
                      Adicionar
                    </div>
                    <div className="max-h-60 overflow-y-auto space-y-0.5">
                      {availableToAdd.length === 0 && (
                        <div className="text-xs text-gray-500 px-2 py-2">
                          Todos os membros já foram adicionados.
                        </div>
                      )}
                      {availableToAdd.map((m) => (
                        <button
                          key={m.id}
                          onClick={() => addParticipant.mutate(m.id)}
                          className="w-full flex items-center gap-2 px-2 py-1.5 rounded hover:bg-white/10 text-left"
                        >
                          <Avatar name={m.nome} size={20} />
                          <div className="flex-1 min-w-0">
                            <div className="text-xs text-gray-200 truncate">{m.nome}</div>
                            {m.funcao && (
                              <div className="text-[10px] text-gray-500 truncate">{m.funcao}</div>
                            )}
                          </div>
                        </button>
                      ))}
                    </div>
                  </PopoverContent>
                </Popover>
              </div>

              <div className="flex-1" />

              <Button variant="ghost" size="sm" className="h-8 gap-2 hover:bg-white/10 text-gray-400 text-xs">
                <Share2 className="h-3.5 w-3.5" />
                Compartilhar
              </Button>
              <Button variant="ghost" size="icon" className="h-8 w-8 hover:bg-white/10 text-gray-400">
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </div>

            {/* Scrollable content */}
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
              {/* Title */}
              <h1 className="text-2xl font-semibold text-white">{demand.titulo}</h1>

              {/* Progress */}
              <div className="flex items-center gap-3 py-2 px-3 bg-white/[0.03] rounded">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-gray-500 w-24">
                  Progresso
                </span>
                <div className="flex-1 h-1.5 bg-white/10 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all"
                    style={{ width: `${progress}%` }}
                  />
                </div>
                <span className="text-xs text-gray-400 w-10 text-right">{progress}%</span>
              </div>

              {/* Fields grid */}
              <div className="space-y-1 text-sm">
                <FieldRow
                  icon={<User className="h-3.5 w-3.5" />}
                  label="Responsável"
                  value={
                    <div className="flex items-center gap-2">
                      <Avatar name={memberName} size={20} />
                      <span className="text-gray-200">{memberName || "Não atribuído"}</span>
                    </div>
                  }
                />
                <FieldRow
                  icon={<Tag className="h-3.5 w-3.5" />}
                  label="Setor"
                  value={
                    demand.categoria ? (
                      <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-yellow-400 text-black">
                        {demand.categoria}
                      </span>
                    ) : (
                      <span className="text-gray-500">—</span>
                    )
                  }
                />
                <FieldRow
                  icon={<CalendarIcon className="h-3.5 w-3.5" />}
                  label="Data Final"
                  value={
                    <Popover open={dateOpen} onOpenChange={(o) => {
                      setDateOpen(o);
                      if (o) {
                        setDateDraft(demand.prazo ? new Date(demand.prazo) : undefined);
                        setDateReason("");
                      }
                    }}>
                      <PopoverTrigger asChild>
                        <button
                          type="button"
                          className="inline-flex items-center gap-2 px-2 py-0.5 -mx-2 rounded hover:bg-white/10 transition-colors text-left"
                          title="Clique para alterar a data"
                        >
                          {demand.prazo ? (
                            <span className="text-gray-200">
                              {format(new Date(demand.prazo), "dd MMM yyyy", { locale: ptBR })}
                            </span>
                          ) : (
                            <span className="text-gray-500">Definir data</span>
                          )}
                          <Pencil className="h-3 w-3 text-gray-500" />
                        </button>
                      </PopoverTrigger>
                      <PopoverContent
                        className="w-auto bg-[#1a1f2e] border-white/10 text-white p-3 space-y-3"
                        align="start"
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
                            value={dateReason}
                            onChange={(e) => setDateReason(e.target.value)}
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
                            onClick={() => setDateOpen(false)}
                          >
                            Cancelar
                          </Button>
                          <Button
                            size="sm"
                            className="h-7 text-xs bg-indigo-600 hover:bg-indigo-700"
                            disabled={saveDateChange.isPending || !dateReason.trim()}
                            onClick={() => saveDateChange.mutate()}
                          >
                            Salvar
                          </Button>
                        </div>
                      </PopoverContent>
                    </Popover>
                  }
                />
                <FieldRow
                  icon={<Flag className={cn("h-3.5 w-3.5", priority.color)} />}
                  label="Prioridade"
                  value={<span className={priority.color}>{priority.label}</span>}
                />
                <FieldRow
                  icon={<Clock className="h-3.5 w-3.5" />}
                  label="Criado em"
                  value={
                    <span className="text-gray-200">
                      {format(new Date(demand.created_at), "dd MMM yyyy, HH:mm", { locale: ptBR })}
                    </span>
                  }
                />
                <FieldRow
                  icon={<Users className="h-3.5 w-3.5" />}
                  label="Participantes"
                  value={
                    participants.length === 0 ? (
                      <span className="text-gray-500">Nenhum</span>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {participants.map((p: any) => (
                          <span
                            key={p.id}
                            className="inline-flex items-center gap-1.5 bg-white/5 px-2 py-0.5 rounded-full"
                          >
                            <Avatar name={p.company_members?.nome} size={16} />
                            <span className="text-xs text-gray-200">
                              {p.company_members?.nome}
                            </span>
                          </span>
                        ))}
                      </div>
                    )
                  }
                />
              </div>

              {/* Description */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-gray-500">
                    Descrição
                  </div>
                  {!editingDescription && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 px-2 text-[10px] gap-1 hover:bg-white/10 text-gray-400"
                      onClick={() => setEditingDescription(true)}
                    >
                      <Pencil className="h-3 w-3" />
                      Editar
                    </Button>
                  )}
                </div>
                {editingDescription ? (
                  <div className="space-y-2">
                    <Textarea
                      value={descriptionDraft}
                      onChange={(e) => setDescriptionDraft(e.target.value)}
                      rows={5}
                      placeholder="Adicione uma descrição..."
                      className="bg-[#13182a] border-white/10 text-sm text-gray-200 placeholder:text-gray-600 focus-visible:ring-1 focus-visible:ring-indigo-500"
                    />
                    <div className="flex items-center gap-2 justify-end">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 text-xs hover:bg-white/10 text-gray-400"
                        onClick={() => {
                          setDescriptionDraft(demand.descricao || "");
                          setEditingDescription(false);
                        }}
                      >
                        Cancelar
                      </Button>
                      <Button
                        size="sm"
                        className="h-7 text-xs bg-indigo-600 hover:bg-indigo-700"
                        disabled={saveDescription.isPending}
                        onClick={() => saveDescription.mutate()}
                      >
                        Salvar
                      </Button>
                    </div>
                  </div>
                ) : demand.descricao ? (
                  <p
                    className="text-sm text-gray-300 whitespace-pre-wrap leading-relaxed cursor-text hover:bg-white/[0.02] rounded p-2 -m-2"
                    onClick={() => setEditingDescription(true)}
                  >
                    {demand.descricao}
                  </p>
                ) : (
                  <button
                    onClick={() => setEditingDescription(true)}
                    className="text-sm text-gray-600 italic hover:text-gray-400 transition-colors"
                  >
                    Adicione uma descrição...
                  </button>
                )}
              </div>

              {/* Subtasks */}
              <div>
                <DemandSubtasksList
                  demandId={demand.id}
                  onAllCompletedChange={(allDone, hasAny) => {
                    setSubtasksAllDone(allDone);
                    setHasSubtasks(hasAny);
                  }}
                />
              </div>



              {/* Attachments placeholder */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                    <Paperclip className="h-4 w-4 text-gray-400" />
                    Anexos
                  </h3>
                </div>
                <div className="border border-dashed border-white/10 rounded p-6 text-center text-xs text-gray-500">
                  Nenhum anexo
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN — Activity */}
          <div className="flex flex-col min-h-0 bg-[#13182a]">
            {/* Header */}
            <div className="px-5 py-3 border-b border-white/10 flex items-center gap-6">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-gray-500">
                  Criado
                </div>
                <div className="text-xs text-gray-300 mt-0.5">
                  {format(new Date(demand.created_at), "dd MMM, HH:mm", { locale: ptBR })}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-gray-500">
                  Comentários
                </div>
                <div className="text-xs text-gray-300 mt-0.5 flex items-center gap-1">
                  <MessageSquare className="h-3 w-3" /> {comments.length}
                </div>
              </div>
            </div>

            {/* Activity feed */}
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
              {/* Creation entry */}
              <div className="flex items-start gap-2 text-xs">
                <Avatar name={creatorName} size={20} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-baseline gap-2">
                    <span className="text-indigo-300 font-medium">{creatorName}</span>
                    <span className="text-gray-500">criou esta tarefa</span>
                  </div>
                  <div className="text-[10px] text-gray-600 mt-0.5">
                    {format(new Date(demand.created_at), "dd MMM yyyy, HH:mm", { locale: ptBR })}
                  </div>
                </div>
              </div>

              {/* Comments */}
              {comments.map((c: any) => {
                const name = c.profiles?.full_name || c.profiles?.email || "—";
                return (
                  <div key={c.id} className="flex items-start gap-2 text-xs">
                    <Avatar name={name} size={20} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-baseline gap-2">
                        <span className="text-white font-medium">{name}</span>
                        <span className="text-[10px] text-gray-600">
                          {format(new Date(c.created_at), "dd MMM, HH:mm", { locale: ptBR })}
                        </span>
                      </div>
                      <p className="text-gray-300 mt-1 leading-relaxed whitespace-pre-wrap">
                        {c.mensagem}
                      </p>
                    </div>
                  </div>
                );
              })}

              {comments.length === 0 && (
                <div className="text-center text-xs text-gray-600 py-8">
                  Seja o primeiro a comentar
                </div>
              )}
            </div>

            {/* Comment input */}
            <form
              onSubmit={handleSubmitComment}
              className="border-t border-white/10 p-3 bg-[#161b2d] shrink-0"
            >
              <div className="relative">
                <Textarea
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  placeholder='Comente ou digite "/" para comandos'
                  rows={2}
                  className="bg-[#1a1f2e] border-white/10 text-sm text-gray-200 placeholder:text-gray-600 resize-none pr-10 focus-visible:ring-1 focus-visible:ring-indigo-500"
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                      handleSubmitComment(e);
                    }
                  }}
                />
                <Button
                  type="submit"
                  size="icon"
                  disabled={!newComment.trim() || addComment.isPending}
                  className="absolute bottom-2 right-2 h-7 w-7 bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-40"
                >
                  <Send className="h-3.5 w-3.5" />
                </Button>
              </div>
            </form>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function FieldRow({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-3 py-1.5 px-2 hover:bg-white/[0.03] rounded">
      <div className="flex items-center gap-2 w-32 shrink-0 text-gray-500">
        {icon}
        <span className="text-[11px] uppercase tracking-wider font-medium">{label}</span>
      </div>
      <div className="flex-1 text-sm">{value}</div>
    </div>
  );
}
