import { useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface ContractCustomerOption {
  id: string;
  name: string;
  document?: string | null;
}

interface ContractCustomersPickerProps {
  customers: ContractCustomerOption[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  /** Altura máxima da lista com rolagem (px). */
  maxHeight?: number;
  className?: string;
  emptyLabel?: string;
}

/**
 * Lista de "Clientes relacionados" do contrato com pesquisa em tempo real pelo nome
 * (ou documento). Os clientes já marcados continuam selecionados mesmo quando o
 * filtro de busca os esconde da lista.
 */
export function ContractCustomersPicker({
  customers,
  selectedIds,
  onChange,
  maxHeight = 190,
  className,
  emptyLabel = "Nenhum cliente encontrado.",
}: ContractCustomersPickerProps) {
  const [search, setSearch] = useState("");

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    const list = [...customers].sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
    if (!term) return list;
    return list.filter((c) => {
      const name = (c.name || "").toLowerCase();
      const doc = (c.document || "").toLowerCase();
      return name.includes(term) || doc.includes(term);
    });
  }, [customers, search]);

  const toggle = (id: string, checked: boolean) => {
    if (checked) {
      if (!selectedSet.has(id)) onChange([...selectedIds, id]);
    } else {
      onChange(selectedIds.filter((item) => item !== id));
    }
  };

  return (
    <div className={cn("space-y-2", className)}>
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Pesquisar cliente pelo nome..."
          className="h-9 pl-8 pr-8 text-[13px]"
          aria-label="Pesquisar cliente pelo nome"
        />
        {search && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setSearch("")}
            className="absolute right-1 top-1/2 h-7 w-7 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            aria-label="Limpar pesquisa"
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        )}
      </div>

      <div
        className="overflow-y-auto rounded-lg border border-border bg-background/60 p-1"
        style={{ maxHeight }}
      >
        {filtered.length === 0 ? (
          <p className="px-2 py-4 text-center text-xs text-muted-foreground">{emptyLabel}</p>
        ) : (
          <ul className="space-y-0.5">
            {filtered.map((c) => {
              const checked = selectedSet.has(c.id);
              return (
                <li key={c.id}>
                  <label
                    className={cn(
                      "flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-[13px] transition-colors hover:bg-muted/60",
                      checked && "bg-muted/40",
                    )}
                  >
                    <Checkbox
                      checked={checked}
                      onCheckedChange={(value) => toggle(c.id, value === true)}
                    />
                    <span className="flex-1 truncate">{c.name}</span>
                    {c.document && (
                      <span className="shrink-0 text-[11px] text-muted-foreground">{c.document}</span>
                    )}
                  </label>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <p className="text-[11px] text-muted-foreground">
        {selectedIds.length === 0
          ? "Nenhum cliente selecionado"
          : `${selectedIds.length} cliente${selectedIds.length > 1 ? "s" : ""} selecionado${selectedIds.length > 1 ? "s" : ""}`}
      </p>
    </div>
  );
}

export default ContractCustomersPicker;
