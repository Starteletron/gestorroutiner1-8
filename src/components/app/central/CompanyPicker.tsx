import { useState } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { cnpjBR } from "@/lib/central-rules";
import type { OfficeCompany } from "@/hooks/useOfficeCompanies";

interface Props {
  companies: OfficeCompany[];
  value: string;
  onChange: (id: string) => void;
  allLabel?: string;
  placeholder?: string;
  id?: string;
  className?: string;
}

export function CompanyPicker({ companies, value, onChange, allLabel, placeholder = "Selecione a empresa", id, className }: Props) {
  const [open, setOpen] = useState(false);
  const selected = companies.find((c) => c.id === value);
  const pick = (v: string) => { onChange(v); setOpen(false); };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button id={id} variant="outline" role="combobox" aria-expanded={open} className={cn("w-full justify-between font-normal", className)}>
          <span className="truncate">{selected ? selected.nome_fantasia || selected.razao_social : value ? "Empresa" : allLabel ?? placeholder}</span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] min-w-[280px] p-0" align="start">
        <Command>
          <CommandInput placeholder="Buscar empresa..." />
          <CommandList>
            <CommandEmpty>Nenhuma empresa encontrada.</CommandEmpty>
            <CommandGroup>
              {allLabel && (
                <CommandItem value={allLabel} onSelect={() => pick("")}>
                  <Check className={cn("mr-2 h-4 w-4", value ? "opacity-0" : "opacity-100")} />{allLabel}
                </CommandItem>
              )}
              {companies.map((c) => (
                <CommandItem key={c.id} value={`${c.razao_social} ${c.nome_fantasia ?? ""} ${c.cnpj ?? ""}`} onSelect={() => pick(c.id)}>
                  <Check className={cn("mr-2 h-4 w-4 shrink-0", value === c.id ? "opacity-100" : "opacity-0")} />
                  <span className="min-w-0">
                    <span className="block truncate">{c.nome_fantasia || c.razao_social}</span>
                    <span className="block text-xs text-muted-foreground">{cnpjBR(c.cnpj)}</span>
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
