import React from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { INTERNAL_MODULES } from "@/lib/internal-modules";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";

interface ModulosInternosSelectorProps {
  selectedModules: string[];
  onChange: (modules: string[]) => void;
}

const ModulosInternosSelector = ({ selectedModules, onChange }: ModulosInternosSelectorProps) => {
  const toggleModule = (moduleId: string) => {
    if (selectedModules.includes(moduleId)) {
      onChange(selectedModules.filter((id) => id !== moduleId));
    } else {
      onChange([...selectedModules, moduleId]);
    }
  };

  const handleSelectAll = () => {
    const allModuleIds = INTERNAL_MODULES.map((m) => m.id);
    onChange(allModuleIds);
  };

  const handleDeselectAll = () => {
    onChange([]);
  };

  // Group modules by their group property
  const groupedModules = INTERNAL_MODULES.reduce((acc, mod) => {
    const group = mod.group || "Geral";
    if (!acc[group]) acc[group] = [];
    acc[group].push(mod);
    return acc;
  }, {} as Record<string, typeof INTERNAL_MODULES>);

  const groupsOrder = ["Geral", "Departamentos", "Gestão", "Ferramentas", "Administração"];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Label className="text-base font-semibold">Módulos Habilitados</Label>
        <div className="flex gap-2">
          <Button 
            variant="ghost" 
            size="sm" 
            className="h-8 px-2 text-xs" 
            onClick={handleSelectAll}
            type="button"
          >
            Selecionar todos
          </Button>
          <Button 
            variant="ghost" 
            size="sm" 
            className="h-8 px-2 text-xs text-destructive hover:text-destructive" 
            onClick={handleDeselectAll}
            type="button"
          >
            Remover todos
          </Button>
        </div>
      </div>
      
      <p className="text-xs text-muted-foreground">
        Selecione quais módulos este usuário poderá acessar no menu lateral e via URL direta.
      </p>

      <ScrollArea className="h-[400px] pr-4 border rounded-md p-4">
        <div className="space-y-6">
          {groupsOrder.map((groupName) => {
            const modules = groupedModules[groupName];
            if (!modules) return null;

            return (
              <div key={groupName} className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground/70 border-b pb-1">
                  {groupName}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
                  {modules.map((mod) => (
                    <div key={mod.id} className="flex items-start space-x-2 group">
                      <Checkbox
                        id={`mod-internal-${mod.id}`}
                        checked={selectedModules.includes(mod.id)}
                        onCheckedChange={() => toggleModule(mod.id)}
                        className="mt-0.5"
                      />
                      <div className="grid gap-1.5 leading-none">
                        <label
                          htmlFor={`mod-internal-${mod.id}`}
                          className="text-sm font-medium leading-none cursor-pointer group-hover:text-primary transition-colors"
                        >
                          <div className="flex items-center gap-2">
                            <mod.icon className="h-3 w-3" />
                            {mod.label}
                          </div>
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </ScrollArea>
    </div>
  );
};

export default ModulosInternosSelector;
