import { cn } from "@/lib/utils";
import type { ReceivableSituation } from "@/lib/receivables";

export interface SituationTab {
  value: ReceivableSituation;
  label: string;
  count?: number;
  tone?: string;
}

interface Props {
  tabs: SituationTab[];
  value: ReceivableSituation;
  onChange: (value: ReceivableSituation) => void;
}

/** Abas de situação dos títulos, com a quantidade calculada sobre a lista já carregada. */
const ReceivableSituationTabs = ({ tabs, value, onChange }: Props) => (
  <div
    role="tablist"
    aria-label="Situação dos títulos"
    className="flex w-full gap-1 overflow-x-auto rounded-xl border border-border/70 bg-muted/40 p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
  >
    {tabs.map((tab) => {
      const active = tab.value === value;
      return (
        <button
          key={tab.value}
          type="button"
          role="tab"
          aria-selected={active}
          aria-pressed={active}
          onClick={() => onChange(tab.value)}
          className={cn(
            "flex min-w-fit flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all sm:px-3 sm:text-sm",
            active
              ? "bg-background text-foreground shadow-sm ring-1 ring-border"
              : "text-muted-foreground hover:bg-background/60 hover:text-foreground",
          )}
        >
          <span className={cn(active && tab.tone)}>{tab.label}</span>
          {typeof tab.count === "number" && (
            <span
              className={cn(
                "rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums leading-none",
                active ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground",
              )}
            >
              {tab.count}
            </span>
          )}
        </button>
      );
    })}
  </div>
);

export default ReceivableSituationTabs;
