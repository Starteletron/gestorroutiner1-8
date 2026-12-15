import { useState } from "react";
import { ChevronRight, X, Save, Paperclip, History } from "lucide-react";
import { cn } from "@/lib/utils";

import { CONFIG_CATEGORIES, renderItemContent } from "./config-catalog";

interface Props {
  empresa: any;
  companyId: string;
  refetch: () => void;
}

export function ConfiguracoesEmpresaShell({ empresa, companyId, refetch }: Props) {
  const [activeCat, setActiveCat] = useState(CONFIG_CATEGORIES[0].key);
  const [activeItem, setActiveItem] = useState<string | null>(null);

  const category = CONFIG_CATEGORIES.find((c) => c.key === activeCat) ?? CONFIG_CATEGORIES[0];
  const item = activeItem ? category.items.find((i) => i.id === activeItem) : null;

  return (
    <div className="rounded-md border border-border bg-card">
      {/* Header */}
      <div className="px-5 py-3 border-b border-border">
        <h2 className="text-base font-bold tracking-wide text-primary">{empresa?.razao_social || empresa?.nome_fantasia || "Empresa"}</h2>
      </div>


      {/* Horizontal categories */}
      <div className="flex flex-wrap gap-1 px-4 border-b border-border overflow-x-auto">
        {CONFIG_CATEGORIES.map((cat) => (
          <button
            key={cat.key}
            type="button"
            onClick={() => {
              setActiveCat(cat.key);
              setActiveItem(null);
            }}
            className={cn(
              "px-3 py-2.5 text-sm whitespace-nowrap border-b-2 -mb-px transition-colors",
              activeCat === cat.key
                ? "border-primary text-primary font-semibold"
                : "border-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Body */}
      <div className="p-6">
        {!item ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-2 max-w-4xl mx-auto">
            {category.items.map((it) => (
              <button
                key={it.id}
                type="button"
                onClick={() => setActiveItem(it.id)}
                className="group flex items-baseline gap-3 py-2 text-left hover:bg-muted/40 rounded px-2 transition-colors"
              >
                <span className="text-primary/50 text-lg font-light w-6 tabular-nums text-right">{it.n}.</span>
                <span className="text-primary text-base font-medium group-hover:underline underline-offset-4">{it.label}</span>
                <ChevronRight className="h-4 w-4 text-muted-foreground opacity-0 group-hover:opacity-100 ml-auto self-center" />
              </button>
            ))}
          </div>
        ) : (
          <div className="-m-6">
            {/* Header bar */}
            <div className="flex items-center justify-between px-5 py-3 border-b border-border bg-muted/40">
              <h3 className="text-base font-bold text-primary">{item.label}</h3>
              <button
                type="button"
                onClick={() => setActiveItem(null)}
                className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
              >
                Fechar
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Content + sidebar */}
            <div className="grid grid-cols-1 lg:grid-cols-[1fr_220px] gap-4 p-5">
              <div className="min-w-0">{renderItemContent(item, { empresa, companyId, refetch })}</div>
              <aside className="lg:sticky lg:top-4 h-max rounded-md border border-border bg-muted/30 p-3 space-y-1">
                <SidebarAction icon={<Save className="h-4 w-4" />} label="Salvar" onClick={() => document.querySelector<HTMLButtonElement>("form button[type=submit]")?.click()} />
                <SidebarAction icon={<Paperclip className="h-4 w-4" />} label="Anexos" />
                <SidebarAction icon={<History className="h-4 w-4" />} label="Histórico de Alterações" />
              </aside>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}

function SidebarAction({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick?: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full flex items-center gap-2 px-2 py-2 rounded text-sm text-foreground hover:bg-background transition-colors"
    >
      <span className="text-primary">{icon}</span>
      {label}
    </button>
  );
}

