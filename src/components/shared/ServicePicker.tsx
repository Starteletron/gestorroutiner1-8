import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Search } from "lucide-react";
import { useServiceCatalog, type ServiceCatalogItem } from "@/hooks/useServiceInvoices";

const brl = (v: number) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

interface ServicePickerProps {
  companyId: string;
  /** Filtra o catálogo pelo módulo (lavajato, vendas, cotacoes, financeiro, cliente) */
  moduleKey?: string;
  selectedId?: string | null;
  onSelect: (service: ServiceCatalogItem & Record<string, any>) => void;
  emptyMessage?: string;
}

/** Seletor reutilizável de serviços do catálogo central. */
export default function ServicePicker({
  companyId, moduleKey, selectedId, onSelect,
  emptyMessage = "Nenhum serviço disponível. Cadastre no módulo de Serviços.",
}: ServicePickerProps) {
  const { services, isLoading } = useServiceCatalog(companyId, true, moduleKey);
  const [search, setSearch] = useState("");

  const rows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (services as any[]).filter((s) =>
      !term
      || String(s.name ?? "").toLowerCase().includes(term)
      || String(s.code ?? "").toLowerCase().includes(term)
      || String(s.category ?? "").toLowerCase().includes(term),
    );
  }, [services, search]);

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input className="pl-9" placeholder="Buscar serviço..." value={search}
          onChange={(e) => setSearch(e.target.value)} />
      </div>

      <div className="max-h-72 space-y-1.5 overflow-y-auto">
        {isLoading && <p className="py-4 text-center text-sm text-muted-foreground">Carregando...</p>}
        {!isLoading && rows.length === 0 && (
          <p className="py-4 text-center text-sm text-muted-foreground">{emptyMessage}</p>
        )}
        {rows.map((s: any) => {
          const ready = s.emits_nfse === false
            || (!!s.federal_service_code && !!s.city_service_code && Number(s.iss_rate ?? 0) > 0);
          return (
            <button key={s.id} type="button" onClick={() => onSelect(s)}
              className={`flex w-full items-center justify-between gap-3 rounded-md border p-3 text-left transition-colors ${
                selectedId === s.id ? "border-primary bg-primary/10" : "hover:bg-muted"
              }`}>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{s.name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {[s.code, s.category, s.estimated_minutes ? `${s.estimated_minutes} min` : null]
                    .filter(Boolean).join(" • ") || "Sem categoria"}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {!ready && <Badge variant="destructive" className="text-[10px]">Fiscal incompleto</Badge>}
                <span className="text-sm font-semibold">{brl(s.default_price ?? s.suggested_amount ?? 0)}</span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
