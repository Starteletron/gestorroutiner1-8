import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { CERT_TYPES } from "@/lib/certificados";

export type CertShortcut = "todos" | "validos" | "vencidos" | "7dias" | "30dias" | "sem";

export interface CertFilterState {
  search: string;
  status: string;
  tipo: string;
  periodo: string;
  responsavel: string;
  shortcut: CertShortcut;
}

export const EMPTY_FILTERS: CertFilterState = {
  search: "",
  status: "todos",
  tipo: "todos",
  periodo: "todos",
  responsavel: "todos",
  shortcut: "todos",
};

const SHORTCUTS: { key: CertShortcut; label: string }[] = [
  { key: "todos", label: "Todos" },
  { key: "validos", label: "Válidos" },
  { key: "vencidos", label: "Vencidos" },
  { key: "7dias", label: "Vencem em 7 dias" },
  { key: "30dias", label: "Vencem em 30 dias" },
  { key: "sem", label: "Sem certificado" },
];

export function CertFilters({
  value,
  onChange,
  responsaveis,
  total,
}: {
  value: CertFilterState;
  onChange: (v: CertFilterState) => void;
  responsaveis: { id: string; nome: string }[];
  total: number;
}) {
  const set = (patch: Partial<CertFilterState>) => onChange({ ...value, ...patch });
  const hasFilters =
    value.search || value.status !== "todos" || value.tipo !== "todos" ||
    value.periodo !== "todos" || value.responsavel !== "todos" || value.shortcut !== "todos";

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {SHORTCUTS.map((s) => (
          <Button
            key={s.key}
            size="sm"
            variant={value.shortcut === s.key ? "default" : "outline"}
            className="h-8 text-xs"
            onClick={() => set({ shortcut: s.key })}
          >
            {s.label}
          </Button>
        ))}
        <span className="ml-auto self-center text-xs text-muted-foreground">
          {total} empresa(s)
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
        <div className="relative lg:col-span-2">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Buscar por razão social, nome fantasia ou CNPJ..."
            value={value.search}
            onChange={(e) => set({ search: e.target.value })}
            className="pl-9 h-9"
          />
        </div>
        <Select value={value.status} onValueChange={(v) => set({ status: v })}>
          <SelectTrigger className="h-9"><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos os status</SelectItem>
            <SelectItem value="valido">Válido</SelectItem>
            <SelectItem value="vence_breve">Vence em breve</SelectItem>
            <SelectItem value="vencido">Vencido</SelectItem>
            <SelectItem value="sem_certificado">Sem certificado</SelectItem>
          </SelectContent>
        </Select>
        <Select value={value.tipo} onValueChange={(v) => set({ tipo: v })}>
          <SelectTrigger className="h-9"><SelectValue placeholder="Tipo" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos os tipos</SelectItem>
            {CERT_TYPES.map((t) => (
              <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={value.periodo} onValueChange={(v) => set({ periodo: v })}>
          <SelectTrigger className="h-9"><SelectValue placeholder="Vencimento" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Qualquer período</SelectItem>
            <SelectItem value="vencido">Vencidos</SelectItem>
            <SelectItem value="7dias">Até 7 dias</SelectItem>
            <SelectItem value="15dias">Até 15 dias</SelectItem>
            <SelectItem value="30dias">Até 30 dias</SelectItem>
            <SelectItem value="futuro">Mais de 30 dias</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Select value={value.responsavel} onValueChange={(v) => set({ responsavel: v })}>
          <SelectTrigger className="h-9 w-full sm:w-[260px]">
            <SelectValue placeholder="Responsável técnico" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos os responsáveis técnicos</SelectItem>
            {responsaveis.map((r) => (
              <SelectItem key={r.id} value={r.id}>{r.nome}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        {hasFilters && (
          <Button
            size="sm"
            variant="ghost"
            className={cn("h-8 gap-1 text-xs text-muted-foreground")}
            onClick={() => onChange(EMPTY_FILTERS)}
          >
            <X className="h-3.5 w-3.5" /> Limpar filtros
          </Button>
        )}
      </div>
    </div>
  );
}
