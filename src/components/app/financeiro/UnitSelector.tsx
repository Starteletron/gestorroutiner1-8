import { useId } from "react";
import { Building2, Layers } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { ReceivableUnit } from "@/hooks/useReceivableUnits";

/** Valor usado no seletor para o consolidado de matriz + filiais. */
export const ALL_UNITS = "all";

interface UnitSelectorProps {
  units: ReceivableUnit[];
  value: string;
  onChange: (value: string) => void;
  /** Só permite o consolidado quando o usuário tem acesso a mais de uma unidade. */
  allowAll: boolean;
  loading?: boolean;
  className?: string;
}

/** Seletor "Unidade de consulta": matriz, filial ou todas as unidades. */
const UnitSelector = ({ units, value, onChange, allowAll, loading, className }: UnitSelectorProps) => {
  const id = useId();
  const selected = units.find((u) => u.id === value) || null;
  const isAll = value === ALL_UNITS && allowAll;
  const disabled = loading || units.length === 0;

  return (
    <div className={cn("w-full max-w-full space-y-1 sm:w-[340px]", className)}>
      <label htmlFor={id} className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        Unidade de consulta
      </label>
      <Select value={isAll ? ALL_UNITS : selected?.id || ""} onValueChange={onChange} disabled={disabled}>
        <SelectTrigger id={id} aria-label="Unidade de consulta" className="h-auto min-h-10 w-full py-1.5 text-left">
          <span className="flex min-w-0 flex-1 items-center gap-2">
            {isAll ? (
              <>
                <Layers className="h-4 w-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">Todas as unidades</span>
                  <span className="block truncate text-[11px] text-muted-foreground">
                    Consolidado · {units.length} unidade(s)
                  </span>
                </span>
              </>
            ) : selected ? (
              <>
                <Building2 className="h-4 w-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">
                    {selected.isMatriz ? "Matriz" : "Filial"} — {selected.name}
                  </span>
                  <span className="block truncate text-[11px] text-muted-foreground">
                    {selected.cnpj ? `CNPJ: ${selected.cnpj}` : "CNPJ não informado"}
                  </span>
                </span>
              </>
            ) : (
              <span className="text-sm text-muted-foreground">
                {loading ? "Carregando unidades..." : "Selecione a unidade"}
              </span>
            )}
          </span>
        </SelectTrigger>
        <SelectContent className="min-w-[var(--radix-select-trigger-width)] max-w-[92vw]">
          {allowAll && (
            <SelectItem value={ALL_UNITS} className="py-2">
              <span className="flex items-center gap-2">
                <Layers className="h-4 w-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0">
                  <span className="block text-sm font-medium">Todas as unidades</span>
                  <span className="block text-[11px] text-muted-foreground">Consolidado da matriz e filiais</span>
                </span>
              </span>
            </SelectItem>
          )}
          {units.map((u) => (
            <SelectItem key={u.id} value={u.id} className="py-2">
              <span className="flex items-center gap-2">
                <Building2 className="h-4 w-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5">
                    <span className="truncate text-sm font-medium">{u.name}</span>
                    <Badge variant={u.isMatriz ? "default" : "secondary"} className="h-4 px-1.5 text-[10px]">
                      {u.isMatriz ? "Matriz" : "Filial"}
                    </Badge>
                  </span>
                  <span className="block truncate text-[11px] text-muted-foreground">
                    {u.cnpj ? `CNPJ: ${u.cnpj}` : "CNPJ não informado"}
                  </span>
                </span>
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
};

export default UnitSelector;
