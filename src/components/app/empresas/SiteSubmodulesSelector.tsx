import { SITE_SUBMODULES, SiteSubmoduleKey } from "@/lib/client-modules";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";

interface SiteSubmodulesSelectorProps {
  selected: string[];
  onChange: (submodulos: string[]) => void;
  disabled?: boolean;
}

/**
 * Reusable selector for Site submódulos.
 * Displays all available Site submodules (implemented and future) as toggleable cards.
 * Selection is persisted as an array of submodule keys.
 */
export function SiteSubmodulesSelector({ selected, onChange, disabled }: SiteSubmodulesSelectorProps) {
  const toggle = (key: SiteSubmoduleKey) => {
    if (disabled) return;
    if (selected.includes(key)) {
      onChange(selected.filter((k) => k !== key));
    } else {
      onChange([...selected, key]);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-semibold text-foreground">Habilitar Tipos de Sites</p>
          <p className="text-xs text-muted-foreground">
            Selecione quais tipos de site e plataformas o cliente pode ter.
          </p>
        </div>
        <span className="text-xs text-muted-foreground">
          {selected.length} de {SITE_SUBMODULES.length}
        </span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
        {SITE_SUBMODULES.map(({ key, label, icon, implemented }) => {
          const active = selected.includes(key);
          return (
            <div
              key={key}
              className={`rounded-sm border border-l-2 p-3 transition-colors cursor-pointer ${
                active
                  ? "bg-[#111111] border-[#2A2A2A] border-l-cyan-500"
                  : "bg-[#0A0A0A] border-[#1A1A1A] border-l-[#2A2A2A] hover:bg-[#111111]"
              }`}
              onClick={() => toggle(key)}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="text-xl leading-none">{icon}</div>
                <Switch
                   checked={active}
                   className="pointer-events-none"

                  disabled={disabled}
                  onCheckedChange={(checked) => {}} // toggle handled by parent div
                />
              </div>
              <div className="mt-2 flex items-center gap-1.5 flex-wrap">
                <p className="text-sm font-semibold text-foreground leading-tight">{label}</p>
                {!implemented && (
                  <Badge variant="outline" className="text-[9px] px-1 py-0 h-4 border-amber-500/40 text-amber-500">
                    em breve
                  </Badge>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
