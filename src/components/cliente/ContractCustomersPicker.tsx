import { useEffect, useMemo, useState } from "react";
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
  searchPlaceholder?: string;
  /**
   * Muda quando o diálogo do contrato abre/fecha. Ao mudar, a busca é limpa
   * automaticamente (o filtro "apenas selecionados" também volta ao padrão).
   */
  resetKey?: string | number | boolean;
}

/** Remove acentos, caixa e pontuação para comparar nomes e documentos. */
function normalizeText(value: string): string {
  return (value || "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();
}

function onlyDigits(value: string): string {
  return (value || "").replace(/\D/g, "");
}

/**
 * Lista de "Clientes relacionados" do contrato com pesquisa em tempo real pelo nome
 * ou CPF/CNPJ. Os clientes já marcados continuam selecionados mesmo quando o filtro
 * de busca os esconde da lista.
 */
export function ContractCustomersPicker({
  customers,
  selectedIds,
  onChange,
  maxHeight = 190,
  className,
  emptyLabel = "Nenhum cliente encontrado com esse termo.",
  searchPlaceholder = "Pesquisar cliente por nome ou CPF/CNPJ...",
  resetKey,
}: ContractCustomersPickerProps) {
  const [search, setSearch] = useState("");
  const [onlySelected, setOnlySelected] = useState(false);

  // Limpa a busca ao fechar/reabrir o diálogo do contrato.
  useEffect(() => {
    setSearch("");
    setOnlySelected(false);
  }, [resetKey]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const sorted = useMemo(
    () => [...customers].sort((a, b) => a.name.localeCompare(b.name, "pt-BR")),
    [customers],
  );

  const filtered = useMemo(() => {
    const term = normalizeText(search);
    const digits = onlyDigits(search);
    let list = sorted;
    if (onlySelected) list = list.filter((c) => selectedSet.has(c.id));
    if (!term && !digits) return list;
    return list.filter((c) => {
      const name = normalizeText(c.name);
      const doc = normalizeText(c.document || "");
      const docDigits = onlyDigits(c.document || "");
      const nameMatch = term.length > 0 && name.includes(term);
      const docMatch = term.length > 0 && doc.includes(term);
      const digitsMatch = digits.length > 0 && docDigits.includes(digits);
      return nameMatch || docMatch || digitsMatch;
    });
  }, [sorted, search, onlySelected, selectedSet]);

  const toggle = (id: string, checked: boolean) => {
    if (checked) {
      if (!selectedSet.has(id)) onChange([...selectedIds, id]);
    } else {
      onChange(selectedIds.filter((item) => item !== id));
    }
  };

  const hasSearch = search.trim().length > 0;

  return (
    <div className={cn("space-y-2", className)}>
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={searchPlaceholder}
          className="h-9 pl-8 pr-8 text-[13px]"
          aria-label="Pesquisar cliente por nome ou CPF/CNPJ"
        />
        {hasSearch && (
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

      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] text-muted-foreground">
          {selectedIds.length === 0
            ? "Nenhum cliente selecionado"
            : `${selectedIds.length} cliente${selectedIds.length > 1 ? "s" : ""} selecionado${selectedIds.length > 1 ? "s" : ""}`}
        </p>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => setOnlySelected((v) => !v)}
          className="h-6 px-2 text-[11px] font-medium text-primary hover:bg-primary/10"
        >
          {onlySelected ? "Ver todos" : `Apenas selecionados (${selectedIds.length})`}
        </Button>
      </div>

      <div
        className="overflow-y-auto rounded-lg border border-border bg-background/60 p-1"
        style={{ maxHeight }}
      >
        {filtered.length === 0 ? (
          <p className="px-2 py-4 text-center text-xs text-muted-foreground">
            {onlySelected && selectedIds.length === 0
              ? "Nenhum cliente selecionado ainda."
              : emptyLabel}
          </p>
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
    </div>
  );
}

export default ContractCustomersPicker;
