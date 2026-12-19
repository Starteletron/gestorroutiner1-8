import { useMemo, useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Building2, Loader2, Search, Star } from "lucide-react";
import { useOfficeCompanies } from "@/hooks/useOfficeCompanies";

export interface EmpresaVinculoRow {
  company_id: string;
  principal: boolean;
  funcao: string;
}

interface Props {
  value: EmpresaVinculoRow[];
  onChange: (rows: EmpresaVinculoRow[]) => void;
  defaultFuncao?: string;
}

const onlyDigits = (v: string | null | undefined) => (v || "").replace(/\D/g, "");

function formatCnpj(value: string | null | undefined) {
  const d = onlyDigits(value).slice(0, 14);
  if (d.length <= 2) return d;
  if (d.length <= 5) return `${d.slice(0, 2)}.${d.slice(2)}`;
  if (d.length <= 8) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5)}`;
  if (d.length <= 12) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8)}`;
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
}

/** Seleção das empresas pelas quais o responsável técnico responde. */
export function ResponsavelEmpresasPicker({ value, onChange, defaultFuncao }: Props) {
  const { companies, isLoading, error } = useOfficeCompanies();
  const [search, setSearch] = useState("");

  const selectedMap = useMemo(() => new Map(value.map((v) => [v.company_id, v])), [value]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const qDigits = onlyDigits(q);
    if (!q) return companies;
    return companies.filter((c) => {
      const nome = `${c.nome_fantasia || ""} ${c.razao_social || ""}`.toLowerCase();
      const cnpj = onlyDigits(c.cnpj);
      return nome.includes(q) || (qDigits.length > 0 && cnpj.includes(qDigits));
    });
  }, [companies, search]);

  const toggle = (companyId: string, checked: boolean) => {
    if (checked) {
      onChange([
        ...value,
        { company_id: companyId, principal: value.length === 0, funcao: defaultFuncao || "" },
      ]);
    } else {
      const next = value.filter((v) => v.company_id !== companyId);
      // Se o principal foi removido, promove o primeiro restante
      if (next.length > 0 && !next.some((v) => v.principal)) {
        next[0] = { ...next[0], principal: true };
      }
      onChange(next);
    }
  };

  const setPrincipal = (companyId: string) => {
    onChange(value.map((v) => ({ ...v, principal: v.company_id === companyId })));
  };

  const setFuncao = (companyId: string, funcao: string) => {
    onChange(value.map((v) => (v.company_id === companyId ? { ...v, funcao } : v)));
  };

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Carregando empresas do escritório…
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
        Não foi possível carregar as empresas: {(error as Error).message}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Buscar empresa por nome ou CNPJ..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Badge variant="outline" className="w-fit shrink-0">
          <Building2 className="mr-1 h-3 w-3" />
          {value.length} empresa(s) selecionada(s)
        </Badge>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-md border border-dashed py-8 text-center text-sm text-muted-foreground">
          {companies.length === 0
            ? "Nenhuma empresa cadastrada no escritório."
            : "Nenhuma empresa encontrada para a busca."}
        </div>
      ) : (
        <div className="max-h-[46vh] space-y-2 overflow-y-auto pr-1">
          {filtered.map((c) => {
            const row = selectedMap.get(c.id);
            const checked = !!row;
            return (
              <div
                key={c.id}
                className={`rounded-md border p-3 transition-colors ${checked ? "border-primary/50 bg-primary/5" : "bg-card"}`}
              >
                <div className="flex items-start gap-3">
                  <Checkbox
                    id={`empresa-${c.id}`}
                    checked={checked}
                    onCheckedChange={(v) => toggle(c.id, v === true)}
                    className="mt-0.5"
                  />
                  <div className="min-w-0 flex-1">
                    <Label htmlFor={`empresa-${c.id}`} className="cursor-pointer font-medium">
                      {c.nome_fantasia || c.razao_social}
                    </Label>
                    <p className="text-xs text-muted-foreground">
                      {c.nome_fantasia && c.razao_social ? `${c.razao_social} · ` : ""}
                      {c.cnpj ? `CNPJ ${formatCnpj(c.cnpj)}` : "CNPJ não informado"}
                    </p>
                  </div>
                  {checked && row?.principal && (
                    <Badge className="shrink-0 border-primary/30 bg-primary/15 text-primary" variant="outline">
                      <Star className="mr-1 h-3 w-3" /> Principal
                    </Badge>
                  )}
                </div>

                {checked && row && (
                  <div className="mt-3 grid gap-3 pl-7 md:grid-cols-[1fr_auto] md:items-center">
                    <div className="space-y-1">
                      <Label className="text-xs">Função nesta empresa</Label>
                      <Input
                        value={row.funcao}
                        onChange={(e) => setFuncao(c.id, e.target.value)}
                        placeholder="Ex.: Contador responsável, Revisor fiscal..."
                      />
                    </div>
                    <div className="flex items-center gap-2 md:pt-4">
                      <Switch
                        checked={row.principal}
                        onCheckedChange={() => setPrincipal(c.id)}
                        disabled={row.principal}
                      />
                      <span className="text-xs text-muted-foreground">Responsável principal</span>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
