import { useState } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { UFS, normalize } from "@/lib/icms-interstate";

interface Props {
  value: string;
  onChange: (uf: string) => void;
  placeholder?: string;
  allowAll?: boolean;
  className?: string;
}

export default function UfCombobox({
  value,
  onChange,
  placeholder = "Selecione a UF",
  allowAll,
  className,
}: Props) {
  const [open, setOpen] = useState(false);
  const selected = UFS.find((u) => u.sigla === value);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className={cn("w-full justify-between font-normal", className)}
        >
          {selected ? (
            <span className="truncate">
              <span className="font-semibold">{selected.sigla}</span>{" "}
              <span className="text-muted-foreground">— {selected.nome}</span>
            </span>
          ) : value === "__all" ? (
            "Todas as UFs"
          ) : (
            <span className="text-muted-foreground">{placeholder}</span>
          )}
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
        <Command
          filter={(itemValue, search) => {
            const uf = UFS.find((u) => u.sigla === itemValue);
            const hay = normalize(`${uf?.sigla ?? itemValue} ${uf?.nome ?? ""} ${uf?.regiao ?? ""}`);
            return hay.includes(normalize(search)) ? 1 : 0;
          }}
        >
          <CommandInput placeholder="Pesquisar por sigla ou nome..." />
          <CommandList>
            <CommandEmpty>Nenhuma UF encontrada.</CommandEmpty>
            <CommandGroup>
              {allowAll && (
                <CommandItem
                  value="__all"
                  onSelect={() => {
                    onChange("__all");
                    setOpen(false);
                  }}
                >
                  <Check
                    className={cn(
                      "mr-2 h-4 w-4",
                      value === "__all" ? "opacity-100" : "opacity-0"
                    )}
                  />
                  Todas as UFs
                </CommandItem>
              )}
              {UFS.map((uf) => (
                <CommandItem
                  key={uf.sigla}
                  value={uf.sigla}
                  onSelect={() => {
                    onChange(uf.sigla);
                    setOpen(false);
                  }}
                >
                  <Check
                    className={cn(
                      "mr-2 h-4 w-4",
                      value === uf.sigla ? "opacity-100" : "opacity-0"
                    )}
                  />
                  <span className="font-semibold w-8">{uf.sigla}</span>
                  <span className="truncate">{uf.nome}</span>
                  <span className="ml-auto text-xs text-muted-foreground">{uf.regiao}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
