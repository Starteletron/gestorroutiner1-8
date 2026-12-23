import { useMemo, useState } from "react";
import { Briefcase, Check, ChevronsUpDown, Package, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { cn } from "@/lib/utils";

export type ContractItemKind = "servico" | "produto";

export interface ContractItemOption {
  id: string;
  name: string;
  kind: ContractItemKind;
  unit?: string | null;
  price?: number | null;
}

interface ContractItemComboboxProps {
  items: ContractItemOption[];
  value: string;
  onChange: (id: string) => void;
  kind: ContractItemKind;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  /** Botão "+ Adicionar" que recebe o foco após escolher o item. */
  addButtonRef?: { current: HTMLButtonElement | null };
  emptyLabel?: string;
}

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

function normalizeText(value: string): string {
  return (value || "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();
}

/**
 * Combobox pesquisável (Popover + Command) para escolher um serviço ou produto
 * do catálogo no formulário de contrato. Filtra por nome, valor e unidade.
 */
export function ContractItemCombobox({
  items,
  value,
  onChange,
  kind,
  placeholder,
  disabled,
  className,
  addButtonRef,
  emptyLabel,
}: ContractItemComboboxProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const isService = kind === "servico";
  const Icon = isService ? Briefcase : Package;
  const resolvedPlaceholder =
    placeholder ?? (isService ? "Pesquisar e selecionar um serviço..." : "Pesquisar e selecionar um produto...");
  const resolvedEmpty = emptyLabel ?? (isService ? "Nenhum serviço encontrado." : "Nenhum produto encontrado.");

  const kindItems = useMemo(
    () =>
      items
        .filter((item) => item.kind === kind)
        .sort((a, b) => a.name.localeCompare(b.name, "pt-BR")),
    [items, kind],
  );

  const filtered = useMemo(() => {
    const term = normalizeText(search);
    if (!term) return kindItems;
    return kindItems.filter((item) => {
      const name = normalizeText(item.name);
      const unit = normalizeText(item.unit || "");
      const price = item.price != null ? brl(Number(item.price)) : "";
      const pricePlain = item.price != null ? String(Number(item.price)).replace(".", ",") : "";
      return (
        name.includes(term) ||
        unit.includes(term) ||
        normalizeText(price).includes(term) ||
        pricePlain.includes(term)
      );
    });
  }, [kindItems, search]);

  const selected = kindItems.find((item) => item.id === value) || null;

  const handleSelect = (id: string) => {
    onChange(id);
    setOpen(false);
    setSearch("");
    // Foca o botão "+ Adicionar" para inclusão rápida no contrato.
    window.setTimeout(() => addButtonRef?.current?.focus(), 0);
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setSearch("");
      }}
    >
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          className={cn(
            "h-9 w-full justify-between gap-2 px-3 text-left text-[13px] font-normal",
            !selected && "text-muted-foreground",
            className,
          )}
        >
          <span className="flex min-w-0 flex-1 items-center gap-2">
            {selected ? (
              <Icon className="h-3.5 w-3.5 shrink-0 text-primary" />
            ) : (
              <Search className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            )}
            <span className="truncate">{selected ? selected.name : resolvedPlaceholder}</span>
          </span>
          <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] min-w-[280px] p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput
            value={search}
            onValueChange={setSearch}
            placeholder={isService ? "Digite o nome do serviço ou valor..." : "Digite o nome do produto ou valor..."}
          />
          <CommandList className="max-h-60 overflow-y-auto">
            {filtered.length === 0 ? (
              <CommandEmpty>{resolvedEmpty}</CommandEmpty>
            ) : (
              <CommandGroup>
                {filtered.map((item) => {
                  const active = item.id === value;
                  const price = item.price != null ? Number(item.price) : null;
                  return (
                    <CommandItem
                      key={item.id}
                      value={item.id}
                      onSelect={() => handleSelect(item.id)}
                      className="flex items-center gap-2"
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-medium text-foreground">
                          {item.name}
                        </span>
                        <span className="block text-[11px] text-muted-foreground">
                          {price != null ? brl(price) : "Sem valor definido"}
                          {item.unit ? ` · ${item.unit}` : ""}
                        </span>
                      </span>
                      <Check
                        className={cn(
                          "h-3.5 w-3.5 shrink-0 text-primary",
                          active ? "opacity-100" : "opacity-0",
                        )}
                      />
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

export default ContractItemCombobox;
