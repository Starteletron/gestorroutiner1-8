import { RoutineSubtaskInput } from "@/hooks/useRoutines";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Plus, Trash2, ArrowUp, ArrowDown } from "lucide-react";

interface Props {
  value: RoutineSubtaskInput[];
  onChange: (v: RoutineSubtaskInput[]) => void;
}

export const RoutineSubtasksEditor = ({ value, onChange }: Props) => {
  const update = (idx: number, patch: Partial<RoutineSubtaskInput>) => {
    onChange(value.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  };
  const move = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= value.length) return;
    const copy = [...value];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    onChange(copy.map((s, i) => ({ ...s, ordem: i })));
  };
  return (
    <div className="space-y-2">
      {value.map((s, idx) => (
        <div key={idx} className="flex items-center gap-2 rounded-md border p-2">
          <div className="flex flex-col">
            <Button type="button" size="icon" variant="ghost" className="h-6 w-6" onClick={() => move(idx, -1)}>
              <ArrowUp className="h-3 w-3" />
            </Button>
            <Button type="button" size="icon" variant="ghost" className="h-6 w-6" onClick={() => move(idx, 1)}>
              <ArrowDown className="h-3 w-3" />
            </Button>
          </div>
          <Input
            className="flex-1"
            placeholder="Título da subtarefa"
            value={s.titulo}
            onChange={e => update(idx, { titulo: e.target.value })}
          />
          <label className="flex items-center gap-1 text-xs text-muted-foreground">
            <Checkbox checked={s.obrigatoria} onCheckedChange={c => update(idx, { obrigatoria: !!c })} />
            obrig.
          </label>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            onClick={() => onChange(value.filter((_, i) => i !== idx))}
          >
            <Trash2 className="h-4 w-4 text-destructive" />
          </Button>
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() =>
          onChange([...value, { titulo: "", ordem: value.length, obrigatoria: false }])
        }
      >
        <Plus className="mr-1 h-3 w-3" /> Adicionar subtarefa
      </Button>
    </div>
  );
};
