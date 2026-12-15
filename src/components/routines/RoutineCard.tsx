import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Pencil, Trash2 } from "lucide-react";
import { useToggleSubtask, useDeleteCompanyRoutine } from "@/hooks/useRoutines";
import { RoutineFormDialog } from "./RoutineFormDialog";

const PRIORITY_STYLES: Record<string, string> = {
  baixa: "bg-slate-500/10 text-slate-500",
  media: "bg-blue-500/10 text-blue-500",
  alta: "bg-amber-500/10 text-amber-600",
  urgente: "bg-red-500/10 text-red-500",
};

export const RoutineCard = ({
  routine,
  selectable,
  selected,
  onSelectedChange,
}: {
  routine: any;
  selectable?: boolean;
  selected?: boolean;
  onSelectedChange?: (v: boolean) => void;
}) => {
  const [editing, setEditing] = useState(false);
  const toggle = useToggleSubtask();
  const del = useDeleteCompanyRoutine();
  const subs = (routine.company_routine_subtasks ?? []).sort((a: any, b: any) => a.ordem - b.ordem);
  const done = subs.filter((s: any) => s.status === "concluida").length;

  return (
    <>
      <Card>
        <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-3">
          <div className="min-w-0 flex items-start gap-2">
            {selectable && (
              <Checkbox
                checked={!!selected}
                onCheckedChange={c => onSelectedChange?.(!!c)}
                className="mt-1"
              />
            )}
            <div className="min-w-0">
            <CardTitle className="text-base truncate">{routine.nome}</CardTitle>
            <div className="flex items-center gap-2 mt-1 flex-wrap">
              <Badge variant="outline">{routine.area}</Badge>
              {routine.categoria && <Badge variant="secondary">{routine.categoria}</Badge>}
              <Badge className={PRIORITY_STYLES[routine.prioridade] ?? ""}>{routine.prioridade}</Badge>
              {subs.length > 0 && (
                <span className="text-xs text-muted-foreground">{done}/{subs.length} concluídas</span>
              )}
            </div>
            </div>
          </div>

          <div className="flex gap-1 shrink-0">
            <Button size="icon" variant="ghost" onClick={() => setEditing(true)}>
              <Pencil className="h-4 w-4" />
            </Button>
            <Button size="icon" variant="ghost" onClick={() => del.mutate(routine.id)}>
              <Trash2 className="h-4 w-4 text-destructive" />
            </Button>
          </div>
        </CardHeader>
        <CardContent className="pt-0 space-y-2">
          {routine.descricao && (
            <p className="text-sm text-muted-foreground">{routine.descricao}</p>
          )}
          {subs.map((s: any) => (
            <label key={s.id} className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={s.status === "concluida"}
                onCheckedChange={c =>
                  toggle.mutate({ subtaskId: s.id, status: c ? "concluida" : "pendente" })
                }
              />
              <span className={s.status === "concluida" ? "line-through text-muted-foreground" : ""}>
                {s.titulo}
              </span>
              {s.obrigatoria && <Badge variant="outline" className="text-[10px]">obrig.</Badge>}
            </label>
          ))}
        </CardContent>
      </Card>
      <RoutineFormDialog
        open={editing}
        onOpenChange={setEditing}
        mode="company"
        companyId={routine.company_id}
        initial={routine}
      />
    </>
  );
};
