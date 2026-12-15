import { useState } from "react";
import { Check, ChevronsUpDown, Package } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export type UnitOption = { value: string; label: string; bundle?: boolean };

// Lista completa de unidades comerciais mais comuns no Brasil (SEFAZ/NFe/SPED)
export const UNIT_OPTIONS: UnitOption[] = [
  // Unidades simples
  { value: "un", label: "UN — Unidade" },
  { value: "pc", label: "PC — Peça" },
  { value: "sv", label: "SV — Serviço" },
  { value: "hr", label: "HR — Hora" },
  { value: "dia", label: "DIA — Diária" },
  { value: "mes", label: "MES — Mensalidade" },
  // Peso
  { value: "kg", label: "KG — Quilograma" },
  { value: "g", label: "G — Grama" },
  { value: "mg", label: "MG — Miligrama" },
  { value: "t", label: "T — Tonelada" },
  { value: "ar", label: "@ — Arroba (15kg)" },
  // Volume
  { value: "l", label: "L — Litro" },
  { value: "ml", label: "ML — Mililitro" },
  { value: "m3", label: "M³ — Metro cúbico" },
  { value: "cm3", label: "CM³ — Centímetro cúbico" },
  // Comprimento
  { value: "m", label: "M — Metro" },
  { value: "cm", label: "CM — Centímetro" },
  { value: "mm", label: "MM — Milímetro" },
  { value: "km", label: "KM — Quilômetro" },
  // Área
  { value: "m2", label: "M² — Metro quadrado" },
  { value: "cm2", label: "CM² — Centímetro quadrado" },
  { value: "ha", label: "HA — Hectare" },
  // Embalagens / Conjuntos (bundle = precisa de componentes)
  { value: "kit", label: "KIT — Kit / Conjunto de produtos", bundle: true },
  { value: "cj", label: "CJ — Conjunto", bundle: true },
  { value: "cx", label: "CX — Caixa", bundle: true },
  { value: "cxa", label: "CXA — Caixa (variante)", bundle: true },
  { value: "fd", label: "FD — Fardo", bundle: true },
  { value: "pct", label: "PCT — Pacote", bundle: true },
  { value: "pacote", label: "PACOTE — Pacote (composto)", bundle: true },
  { value: "conjunto", label: "CONJUNTO — Conjunto de itens", bundle: true },
  { value: "combo", label: "COMBO — Combo", bundle: true },
  { value: "dz", label: "DZ — Dúzia (12 un)", bundle: true },
  { value: "duzia", label: "DÚZIA — Dúzia", bundle: true },
  { value: "cento", label: "CENTO — Cento (100 un)", bundle: true },
  { value: "milheiro", label: "MILHEIRO — Milheiro (1000 un)", bundle: true },
  { value: "par", label: "PAR — Par (2 un)", bundle: true },
  { value: "gf", label: "GF — Garrafa" },
  { value: "gl", label: "GL — Galão" },
  { value: "rol", label: "ROL — Rolo" },
  { value: "sc", label: "SC — Saco" },
  { value: "sa", label: "SA — Saca" },
  { value: "tb", label: "TB — Tambor" },
  { value: "amp", label: "AMP — Ampola" },
  { value: "fr", label: "FR — Frasco" },
  { value: "lat", label: "LAT — Lata" },
  { value: "tub", label: "TUB — Tubo" },
  { value: "res", label: "RES — Resma" },
  { value: "bd", label: "BD — Balde" },
  { value: "bl", label: "BL — Bloco" },
  { value: "jg", label: "JG — Jogo", bundle: true },
];

const BUNDLE_KEYS = new Set(
  UNIT_OPTIONS.filter((u) => u.bundle).map((u) => u.value.toLowerCase())
);

export function isBundleUnit(value: string): boolean {
  const v = (value || "").trim().toLowerCase();
  if (!v) return false;
  return BUNDLE_KEYS.has(v);
}

interface UnitComboboxProps {
  value: string;
  onChange: (value: string) => void;
  className?: string;
  placeholder?: string;
  disabled?: boolean;
}

export function UnitCombobox({ value, onChange, className, placeholder = "un", disabled }: UnitComboboxProps) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");

  const selected = UNIT_OPTIONS.find((u) => u.value.toLowerCase() === (value || "").toLowerCase());
  const displayLabel = selected ? selected.label : value || placeholder;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          disabled={disabled}
          aria-expanded={open}
          className={cn("w-full justify-between font-normal", className)}
        >
          <span className="truncate flex items-center gap-2">
            {isBundleUnit(value) && <Package className="h-3.5 w-3.5 text-primary shrink-0" />}
            {displayLabel}
          </span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[320px] p-0" align="start">
        <Command
          filter={(v, search) => {
            if (!search) return 1;
            return v.toLowerCase().includes(search.toLowerCase()) ? 1 : 0;
          }}
        >
          <CommandInput
            placeholder="Digitar ou buscar unidade..."
            value={typed}
            onValueChange={setTyped}
          />
          <CommandList className="max-h-72">
            <CommandEmpty>
              {typed.trim() ? (
                <button
                  type="button"
                  className="w-full text-left px-2 py-2 text-sm hover:bg-accent rounded"
                  onClick={() => {
                    onChange(typed.trim());
                    setTyped("");
                    setOpen(false);
                  }}
                >
                  Usar "<b>{typed.trim()}</b>" como unidade personalizada
                </button>
              ) : (
                <span className="text-sm text-muted-foreground px-2 py-2 block">Nenhuma unidade</span>
              )}
            </CommandEmpty>
            <CommandGroup heading="Unidades compostas (kit/pacote)">
              {UNIT_OPTIONS.filter((u) => u.bundle).map((u) => (
                <CommandItem
                  key={u.value}
                  value={`${u.value} ${u.label}`}
                  onSelect={() => {
                    onChange(u.value);
                    setOpen(false);
                    setTyped("");
                  }}
                >
                  <Check className={cn("mr-2 h-4 w-4", value?.toLowerCase() === u.value ? "opacity-100" : "opacity-0")} />
                  <Package className="mr-2 h-3.5 w-3.5 text-primary" />
                  {u.label}
                </CommandItem>
              ))}
            </CommandGroup>
            <CommandGroup heading="Unidades simples">
              {UNIT_OPTIONS.filter((u) => !u.bundle).map((u) => (
                <CommandItem
                  key={u.value}
                  value={`${u.value} ${u.label}`}
                  onSelect={() => {
                    onChange(u.value);
                    setOpen(false);
                    setTyped("");
                  }}
                >
                  <Check className={cn("mr-2 h-4 w-4", value?.toLowerCase() === u.value ? "opacity-100" : "opacity-0")} />
                  {u.label}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
