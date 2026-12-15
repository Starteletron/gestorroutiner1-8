import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Plus, Trash2, ListChecks, GripVertical } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export interface DraftSubtask {
  id: string; // local uuid
  titulo: string;
  concluida: boolean;
}

/**
 * Editable draft list (used inside the create form, before the demand exists).
 * Caller persists the array on submit.
 */
export function DemandSubtasksDraft({
  value,
  onChange,
  compact = false,
}: {
  value: DraftSubtask[];
  onChange: (v: DraftSubtask[]) => void;
  compact?: boolean;
}) {
  const [draft, setDraft] = useState("");

  const add = () => {
    const t = draft.trim();
    if (!t) return;
    onChange([...value, { id: crypto.randomUUID(), titulo: t, concluida: false }]);
    setDraft("");
  };

  const remove = (id: string) => onChange(value.filter((s) => s.id !== id));
  const toggle = (id: string) =>
    onChange(value.map((s) => (s.id === id ? { ...s, concluida: !s.concluida } : s)));
  const rename = (id: string, titulo: string) =>
    onChange(value.map((s) => (s.id === id ? { ...s, titulo } : s)));

  const inputCls =
    "bg-white/5 border-white/10 rounded-none text-white placeholder:text-slate-500 focus-visible:ring-0 focus-visible:ring-offset-0 focus-visible:border-white/30";

  return (
    <div className="space-y-2">
      {value.length > 0 && (
        <div className="space-y-1.5 max-h-48 overflow-auto pr-1">
          {value.map((s) => (
            <div
              key={s.id}
              className="group flex items-center gap-2 bg-white/[0.03] border border-white/10 px-2 py-1.5 rounded"
            >
              <Checkbox
                checked={s.concluida}
                onCheckedChange={() => toggle(s.id)}
                className="border-white/30"
              />
              <Input
                value={s.titulo}
                onChange={(e) => rename(s.id, e.target.value)}
                className={cn(inputCls, "h-7 text-xs flex-1 border-0 bg-transparent px-1")}
              />
              <button
                type="button"
                onClick={() => remove(s.id)}
                className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-red-400 transition"
                title="Remover"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
      <div className="flex gap-2">
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
          placeholder={compact ? "Adicionar subtarefa..." : "Ex: Coletar documentos do cliente"}
          className={cn(inputCls, "h-8 text-xs")}
        />
        <Button
          type="button"
          size="sm"
          onClick={add}
          disabled={!draft.trim()}
          className="h-8 px-2 rounded-none bg-white/10 hover:bg-white/15 text-white border border-white/10"
        >
          <Plus className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}

/**
 * Persistent list bound to an existing demand. Reads + writes demand_subtasks.
 * Used inside the Demand detail sheet.
 */
export function DemandSubtasksList({
  demandId,
  onAllCompletedChange,
}: {
  demandId: string;
  onAllCompletedChange?: (allDone: boolean, hasAny: boolean) => void;
}) {
  const qc = useQueryClient();
  const { user } = useAuth();
  const [newTitle, setNewTitle] = useState("");

  const { data: subtasks = [] } = useQuery({
    queryKey: ["demand-subtasks", demandId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("demand_subtasks" as any)
        .select("*")
        .eq("demand_id", demandId)
        .order("ordem", { ascending: true })
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data as any[]) || [];
    },
  });

  useEffect(() => {
    if (!onAllCompletedChange) return;
    const hasAny = subtasks.length > 0;
    const allDone = hasAny && subtasks.every((s: any) => s.concluida);
    onAllCompletedChange(allDone, hasAny);
  }, [subtasks, onAllCompletedChange]);

  const add = useMutation({
    mutationFn: async (titulo: string) => {
      const { error } = await supabase.from("demand_subtasks" as any).insert({
        demand_id: demandId,
        titulo,
        ordem: subtasks.length,
        criado_por: user?.id || null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setNewTitle("");
      qc.invalidateQueries({ queryKey: ["demand-subtasks", demandId] });
    },
    onError: (e: any) => toast.error(e.message || "Erro ao adicionar"),
  });

  const toggle = useMutation({
    mutationFn: async (s: any) => {
      const concluida = !s.concluida;
      const { error } = await supabase
        .from("demand_subtasks" as any)
        .update({
          concluida,
          concluida_em: concluida ? new Date().toISOString() : null,
          concluida_por: concluida ? user?.id || null : null,
        })
        .eq("id", s.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["demand-subtasks", demandId] }),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("demand_subtasks" as any).delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["demand-subtasks", demandId] }),
  });

  const done = subtasks.filter((s: any) => s.concluida).length;
  const total = subtasks.length;
  const pct = total === 0 ? 0 : Math.round((done / total) * 100);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wider text-gray-500">
          <ListChecks className="h-3.5 w-3.5" />
          Subtarefas
          {total > 0 && (
            <span className="text-gray-400 normal-case tracking-normal">
              ({done}/{total} · {pct}%)
            </span>
          )}
        </div>
      </div>

      {total > 0 && (
        <div className="h-1 bg-white/10 rounded-full overflow-hidden">
          <div
            className="h-full bg-emerald-500 transition-all"
            style={{ width: `${pct}%` }}
          />
        </div>
      )}

      <div className="space-y-1">
        {subtasks.map((s: any) => (
          <div
            key={s.id}
            className="group flex items-center gap-2 bg-white/[0.03] hover:bg-white/[0.05] border border-white/5 px-2 py-1.5 rounded transition"
          >
            <Checkbox
              checked={s.concluida}
              onCheckedChange={() => toggle.mutate(s)}
              className="border-white/30"
            />
            <span
              className={cn(
                "flex-1 text-xs text-gray-200",
                s.concluida && "line-through text-gray-500"
              )}
            >
              {s.titulo}
            </span>
            <button
              type="button"
              onClick={() => remove.mutate(s.id)}
              className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-red-400 transition"
              title="Remover"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>

      <div className="flex gap-2">
        <Input
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && newTitle.trim()) {
              e.preventDefault();
              add.mutate(newTitle.trim());
            }
          }}
          placeholder="Adicionar subtarefa..."
          className="h-8 text-xs bg-[#13182a] border-white/10 text-gray-200 placeholder:text-gray-600 focus-visible:ring-1 focus-visible:ring-indigo-500"
        />
        <Button
          type="button"
          size="sm"
          onClick={() => newTitle.trim() && add.mutate(newTitle.trim())}
          disabled={!newTitle.trim() || add.isPending}
          className="h-8 px-2 bg-indigo-600 hover:bg-indigo-700"
        >
          <Plus className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}
