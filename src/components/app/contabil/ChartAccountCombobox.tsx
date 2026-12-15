import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Check, ChevronsUpDown, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { grupoLabel } from "@/lib/chart-accounts-xlsx";
import type { ChartAccount } from "./ChartAccountDialog";

export const NONE = "none";

const norm = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const MAX_RESULTS = 80;

interface Props {
  value: string | null | undefined;
  onChange: (value: string) => void;
  options: ChartAccount[];
  placeholder?: string;
  className?: string;
  onCreateNew?: (query: string) => void;
}

export default function ChartAccountCombobox({
  value,
  onChange,
  options,
  placeholder = "Sem vínculo",
  className,
  onCreateNew,
}: Props) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const selected = options.find((a) => a.id === value);

  const filtered = useMemo(() => {
    const terms = norm(search).split(/\s+/).filter(Boolean);
    const list = terms.length
      ? options.filter((a) => {
          const hay = norm(`${a.codigo} ${a.descricao} ${a.subgrupo ?? ""} ${grupoLabel(a.grupo)}`);
          return terms.every((t) => hay.includes(t));
        })
      : options;
    return list.slice(0, MAX_RESULTS);
  }, [options, search]);

  const hidden = Math.max(
    0,
    (search.trim()
      ? options.filter((a) => {
          const terms = norm(search).split(/\s+/).filter(Boolean);
          const hay = norm(`${a.codigo} ${a.descricao} ${a.subgrupo ?? ""} ${grupoLabel(a.grupo)}`);
          return terms.every((t) => hay.includes(t));
        }).length
      : options.length) - filtered.length,
  );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className={cn(
            "w-full justify-between h-8 font-normal text-xs",
            !selected && "text-muted-foreground",
            className,
          )}
        >
          <span className="truncate">
            {selected ? `${selected.codigo} — ${selected.descricao}` : placeholder}
          </span>
          <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[360px] p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput
            placeholder="Buscar por código, descrição ou grupo..."
            value={search}
            onValueChange={setSearch}
          />
          <CommandList className="max-h-72">
            <CommandEmpty>
              <div className="py-4 px-3 text-sm text-muted-foreground space-y-2">
                <p>Nenhuma conta encontrada.</p>
                {onCreateNew && search.trim() && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="gap-2"
                    onClick={() => {
                      onCreateNew(search.trim());
                      setOpen(false);
                      setSearch("");
                    }}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Criar conta "{search.trim()}"
                  </Button>
                )}
              </div>
            </CommandEmpty>
            <CommandGroup>
              <CommandItem
                value={NONE}
                onSelect={() => {
                  onChange(NONE);
                  setOpen(false);
                  setSearch("");
                }}
                className="cursor-pointer"
              >
                <Check className={cn("mr-2 h-4 w-4", !value ? "opacity-100" : "opacity-0")} />
                Sem vínculo
              </CommandItem>
              {filtered.map((a) => (
                <CommandItem
                  key={a.id}
                  value={a.id}
                  onSelect={() => {
                    onChange(a.id);
                    setOpen(false);
                    setSearch("");
                  }}
                  className="cursor-pointer"
                >
                  <Check
                    className={cn("mr-2 h-4 w-4 shrink-0", value === a.id ? "opacity-100" : "opacity-0")}
                  />
                  <div className="flex flex-col min-w-0">
                    <span className="truncate">
                      <span className="font-mono text-[11px] mr-1">{a.codigo}</span>
                      {a.descricao}
                    </span>
                    <span className="text-[10px] text-muted-foreground">
                      {grupoLabel(a.grupo)}
                      {a.subgrupo ? ` · ${a.subgrupo}` : ""}
                    </span>
                  </div>
                  {a.aceita_imobilizado && (
                    <Badge variant="secondary" className="ml-auto text-[9px]">
                      imob.
                    </Badge>
                  )}
                </CommandItem>
              ))}
              {hidden > 0 && (
                <div className="px-3 py-2 text-[11px] text-muted-foreground">
                  +{hidden} contas — refine a busca
                </div>
              )}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
