import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Plus, Pencil, Trash2 } from "lucide-react";
import {
  RoutineArea,
  useRoutineTemplates,
  useDeleteRoutineTemplate,
} from "@/hooks/useRoutines";
import { RoutineFormDialog } from "@/components/routines/RoutineFormDialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export const RoutineTemplatesManager = () => {
  const [areaFilter, setAreaFilter] = usePersistentFilter<"all" | RoutineArea>("RoutineTemplatesManager:areaFilter", "all");
  const { data: templates = [], isLoading } = useRoutineTemplates(
    areaFilter === "all" ? undefined : areaFilter
  );
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<any | null>(null);
  const del = useDeleteRoutineTemplate();

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold">Templates de Rotinas</h2>
          <p className="text-sm text-muted-foreground">
            Rotinas globais do escritório que podem ser aplicadas a qualquer empresa.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Select value={areaFilter} onValueChange={v => setAreaFilter(v as any)}>
            <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas as áreas</SelectItem>
              <SelectItem value="geral">Geral</SelectItem>
              <SelectItem value="fiscal">Fiscal</SelectItem>
              <SelectItem value="financeiro">Financeiro</SelectItem>
              <SelectItem value="dp">DP</SelectItem>
              <SelectItem value="contabil">Contábil</SelectItem>
            </SelectContent>
          </Select>
          <Button onClick={() => setCreating(true)}>
            <Plus className="mr-1 h-4 w-4" /> Novo template
          </Button>
        </div>
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando…</p>
      ) : templates.length === 0 ? (
        <div className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">
          Nenhum template cadastrado.
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {templates.map((t: any) => (
            <Card key={t.id}>
              <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
                <div>
                  <CardTitle className="text-base">{t.nome}</CardTitle>
                  <div className="flex gap-2 mt-1 flex-wrap">
                    <Badge variant="outline">{t.area}</Badge>
                    {t.categoria && <Badge variant="secondary">{t.categoria}</Badge>}
                    <Badge>{t.prioridade}</Badge>
                  </div>
                </div>
                <div className="flex gap-1">
                  <Button size="icon" variant="ghost" onClick={() => setEditing(t)}>
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button size="icon" variant="ghost" onClick={() => del.mutate(t.id)}>
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="pt-0 text-sm text-muted-foreground">
                {t.descricao && <p className="mb-1">{t.descricao}</p>}
                <p className="text-xs">
                  {(t.routine_template_subtasks?.length ?? 0)} subtarefas
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <RoutineFormDialog
        open={creating}
        onOpenChange={setCreating}
        mode="template"
      />
      <RoutineFormDialog
        open={!!editing}
        onOpenChange={o => !o && setEditing(null)}
        mode="template"
        initial={editing}
      />
    </div>
  );
};
