import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { CompetenceOption } from "@/hooks/useCompetenceSelector";

interface CompetenceNavigatorProps {
  competences: CompetenceOption[];
  selectedId: string;
  onSelect: (id: string) => void;
  onPrev: () => void;
  onNext: () => void;
  isChanging?: boolean;
  className?: string;
}

export function formatCompetenceLabel(anoMes: string) {
  if (!anoMes) return "-";
  const [year, month] = anoMes.split("-").map(Number);
  if (!year || !month) return anoMes;
  return format(new Date(year, month - 1, 1), "MMMM/yyyy", { locale: ptBR });
}

/** Seletor de competência com navegação mês a mês, usado no DP e no Contábil. */
export function CompetenceNavigator({
  competences,
  selectedId,
  onSelect,
  onPrev,
  onNext,
  isChanging,
  className,
}: CompetenceNavigatorProps) {
  return (
    <div className={`flex items-center gap-1 ${className || ""}`}>
      <Button
        variant="outline"
        size="icon"
        className="h-9 w-9"
        onClick={onPrev}
        disabled={isChanging}
        aria-label="Competência anterior"
      >
        <ChevronLeft className="h-4 w-4" />
      </Button>
      <Select value={selectedId} onValueChange={onSelect}>
        <SelectTrigger className="w-[200px]">
          {isChanging ? (
            <span className="flex items-center gap-2 text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Carregando...
            </span>
          ) : (
            <SelectValue placeholder="Competência" />
          )}
        </SelectTrigger>
        <SelectContent>
          {competences.map((c) => (
            <SelectItem key={c.id} value={c.id}>
              <div className="flex items-center gap-2">
                <span className="capitalize">{formatCompetenceLabel(c.ano_mes)}</span>
                {c.status === "fechada" && (
                  <span className="text-xs text-muted-foreground">(fechada)</span>
                )}
              </div>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button
        variant="outline"
        size="icon"
        className="h-9 w-9"
        onClick={onNext}
        disabled={isChanging}
        aria-label="Próxima competência"
      >
        <ChevronRight className="h-4 w-4" />
      </Button>
    </div>
  );
}
