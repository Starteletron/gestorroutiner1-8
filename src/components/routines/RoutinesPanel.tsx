import { useState, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Plus, ChevronDown, Trash2, X } from "lucide-react";
import {
  RoutineArea,
  useCompanyRoutines,
  useRoutineTemplates,
  useApplyTemplate,
  useBatchDeleteCompanyRoutines,
} from "@/hooks/useRoutines";
import { RoutineCard } from "./RoutineCard";
import { RoutineFormDialog } from "./RoutineFormDialog";

interface Props {
  companyId: string;
  area?: RoutineArea;
}

export const RoutinesPanel = ({ companyId, area }: Props) => {
  const { data: routines = [], isLoading } = useCompanyRoutines(companyId, area);
  const { data: templates = [] } = useRoutineTemplates(area);
  const [creating, setCreating] = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirmDelete, setConfirmDelete] = useState(false);
  const applyTemplate = useApplyTemplate();
  const batchDelete = useBatchDeleteCompanyRoutines();

  const allSelected = useMemo(
    () => routines.length > 0 && selected.size === routines.length,
    [routines, selected]
  );

  const toggle = (id: string, v: boolean) => {
    setSelected(prev => {
      const n = new Set(prev);
      if (v) n.add(id); else n.delete(id);
      return n;
    });
  };

  const toggleAll = () => {
    if (allSelected) setSelected(new Set());
    else setSelected(new Set(routines.map((r: any) => r.id)));
  };

  const exitSelectMode = () => {
    setSelectMode(false);
    setSelected(new Set());
  };

  const handleBatchDelete = async () => {
    await batchDelete.mutateAsync(Array.from(selected));
    exitSelectMode();
    setConfirmDelete(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div>
          <h3 className="text-lg font-semibold">Rotinas{area ? ` — ${area}` : ""}</h3>
          <p className="text-sm text-muted-foreground">
            Configure rotinas com subtarefas e prioridade.
          </p>
        </div>
        <div className="flex gap-2 flex-wrap">
          {selectMode ? (
            <>
              <Button variant="outline" size="sm" onClick={toggleAll}>
                <Checkbox checked={allSelected} className="mr-2 pointer-events-none" />
                {allSelected ? "Desmarcar todos" : "Selecionar todos"}
              </Button>
              <Button
                variant="destructive"
                size="sm"
                disabled={selected.size === 0}
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 className="mr-1 h-4 w-4" />
                Excluir ({selected.size})
              </Button>
              <Button variant="ghost" size="sm" onClick={exitSelectMode}>
                <X className="mr-1 h-4 w-4" /> Cancelar
              </Button>
            </>
          ) : (
            <>
              {routines.length > 0 && (
                <Button variant="outline" onClick={() => setSelectMode(true)}>
                  Selecionar
                </Button>
              )}
              {templates.length > 0 && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline">
                      Adicionar do catálogo <ChevronDown className="ml-1 h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="max-h-80 overflow-y-auto">
                    {templates.map(t => (
                      <DropdownMenuItem
                        key={t.id}
                        onClick={() => applyTemplate.mutate({ templateId: t.id, companyId })}
                      >
                        {t.nome} <span className="ml-2 text-xs text-muted-foreground">({t.area})</span>
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
              <Button onClick={() => setCreating(true)}>
                <Plus className="mr-1 h-4 w-4" /> Nova rotina
              </Button>
            </>
          )}
        </div>
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando…</p>
      ) : routines.length === 0 ? (
        <div className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">
          Nenhuma rotina cadastrada ainda.
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {routines.map((r: any) => (
            <RoutineCard
              key={r.id}
              routine={r}
              selectable={selectMode}
              selected={selected.has(r.id)}
              onSelectedChange={v => toggle(r.id, v)}
            />
          ))}
        </div>
      )}

      <RoutineFormDialog
        open={creating}
        onOpenChange={setCreating}
        mode="company"
        companyId={companyId}
        fixedArea={area}
      />

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir {selected.size} rotina(s)?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação não pode ser desfeita. As rotinas selecionadas serão removidas desta empresa.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleBatchDelete}>Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};
