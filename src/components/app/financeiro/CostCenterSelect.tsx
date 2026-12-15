import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const NO_COST_CENTER = "none";

interface Props {
  companyId?: string | null;
  value: string | null | undefined;
  onChange: (value: string | null) => void;
  className?: string;
  placeholder?: string;
  disabled?: boolean;
}

interface CostCenterRow {
  id: string;
  nome: string | null;
  codigo: string | null;
}

export function useCostCenters(companyId?: string | null) {
  return useQuery({
    queryKey: ["cost-centers-select", companyId],
    queryFn: async () => {
      if (!companyId) return [] as CostCenterRow[];
      const { data, error } = await supabase
        .from("cost_centers")
        .select("id, nome, codigo, ativo")
        .eq("company_id", companyId)
        .order("nome");
      if (error) throw error;
      return ((data ?? []) as (CostCenterRow & { ativo: boolean | null })[])
        .filter((c) => c.ativo ?? true)
        .map(({ id, nome, codigo }) => ({ id, nome, codigo }));
    },
    enabled: !!companyId,
  });
}

export default function CostCenterSelect({
  companyId,
  value,
  onChange,
  className,
  placeholder = "Sem centro de custo",
  disabled,
}: Props) {
  const { data: centers = [] } = useCostCenters(companyId);

  return (
    <Select
      value={value || NO_COST_CENTER}
      onValueChange={(v) => onChange(v === NO_COST_CENTER ? null : v)}
      disabled={disabled}
    >
      <SelectTrigger className={className}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent className="max-h-72">
        <SelectItem value={NO_COST_CENTER}>Sem centro de custo</SelectItem>
        {centers.map((c) => (
          <SelectItem key={c.id} value={c.id}>
            {c.codigo ? `${c.codigo} · ` : ""}
            {c.nome}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
