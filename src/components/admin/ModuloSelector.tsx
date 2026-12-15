import { ALL_MODULES, TenantModule } from "@/contexts/TenantContext";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";

interface ModuloSelectorProps {
  selected: TenantModule[];
  onChange: (modules: TenantModule[]) => void;
  disabled?: boolean;
}

const ModuloSelector = ({ selected, onChange, disabled }: ModuloSelectorProps) => {
  const handleToggle = (moduleId: TenantModule) => {
    if (selected.includes(moduleId)) {
      onChange(selected.filter(m => m !== moduleId));
    } else {
      onChange([...selected, moduleId]);
    }
  };

  const handleSelectAll = () => {
    if (selected.length === ALL_MODULES.length) {
      onChange([]);
    } else {
      onChange(ALL_MODULES.map(m => m.id));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Label className="text-sm font-medium">Módulos Habilitados</Label>
        <button
          type="button"
          onClick={handleSelectAll}
          disabled={disabled}
          className="text-xs text-primary hover:underline disabled:opacity-50"
        >
          {selected.length === ALL_MODULES.length ? "Desmarcar todos" : "Selecionar todos"}
        </button>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        {ALL_MODULES.map((module) => (
          <div
            key={module.id}
            className="flex items-center space-x-2 p-2 rounded-lg border bg-card hover:bg-accent/50 transition-colors"
          >
            <Checkbox
              id={`module-${module.id}`}
              checked={selected.includes(module.id)}
              onCheckedChange={() => handleToggle(module.id)}
              disabled={disabled}
            />
            <Label
              htmlFor={`module-${module.id}`}
              className="text-sm cursor-pointer flex-1"
            >
              {module.label}
            </Label>
          </div>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        {selected.length} de {ALL_MODULES.length} módulos selecionados
      </p>
    </div>
  );
};

export default ModuloSelector;
