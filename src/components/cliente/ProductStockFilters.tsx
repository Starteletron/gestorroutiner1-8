import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Filter, X, SlidersHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";

export interface StockFilters {
  zona: string;
  corredor: string;
  prateleira: string;
  nivel_prateleira: string;
  bloco_prateleira: string;
  modelId: string;
  categoryId: string;
  stockStatus: string; // "all" | "low" | "out" | "available"
  activeStatus: string; // "all" | "active" | "inactive"
}

export const initialFilters: StockFilters = {
  zona: "",
  corredor: "",
  prateleira: "",
  nivel_prateleira: "",
  bloco_prateleira: "",
  modelId: "",
  categoryId: "",
  stockStatus: "all",
  activeStatus: "all",
};

interface Props {
  filters: StockFilters;
  onFiltersChange: (filters: StockFilters) => void;
  products: any[];
  models: any[];
  categories: any[];
  isDark: boolean;
  theme: any;
}

export function getActiveFilterCount(filters: StockFilters): number {
  let count = 0;
  if (filters.zona) count++;
  if (filters.corredor) count++;
  if (filters.prateleira) count++;
  if (filters.nivel_prateleira) count++;
  if (filters.bloco_prateleira) count++;
  if (filters.modelId) count++;
  if (filters.categoryId) count++;
  if (filters.stockStatus !== "all") count++;
  if (filters.activeStatus !== "all") count++;
  return count;
}

const ProductStockFilters = ({ filters, onFiltersChange, products, models, categories, isDark, theme }: Props) => {
  const [open, setOpen] = useState(false);
  const activeCount = getActiveFilterCount(filters);

  // Extract unique values from products for filter options
  const uniqueZonas = [...new Set((products || []).map((p: any) => p.zona).filter(Boolean))].sort();
  const uniqueCorredores = [...new Set((products || []).map((p: any) => p.corredor).filter(Boolean))].sort();
  const uniquePrateleiras = [...new Set((products || []).map((p: any) => p.prateleira).filter(Boolean))].sort();
  const uniqueNiveis = [...new Set((products || []).map((p: any) => p.nivel_prateleira).filter(Boolean))].sort();
  const uniqueBlocos = [...new Set((products || []).map((p: any) => p.bloco_prateleira).filter(Boolean))].sort();

  const update = (key: keyof StockFilters, value: string) => {
    onFiltersChange({ ...filters, [key]: value });
  };

  const clearAll = () => {
    onFiltersChange(initialFilters);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className={cn(
            "h-8 text-xs gap-1.5 relative",
            theme.inputBg, theme.border, theme.textPrimary,
            activeCount > 0 && (isDark ? "border-blue-400/50 text-blue-400" : "border-blue-500/50 text-blue-600")
          )}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          Filtros
          {activeCount > 0 && (
            <Badge className="h-4 min-w-4 px-1 text-[9px] bg-blue-500 text-white ml-0.5">
              {activeCount}
            </Badge>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className={cn(
          "w-80 p-0",
          isDark && "bg-[#161b22] border-white/10"
        )}
      >
        <div className={cn("flex items-center justify-between px-4 py-3 border-b", isDark ? "border-white/10" : "border-border")}>
          <span className={cn("text-sm font-semibold", theme.textPrimary)}>Filtros</span>
          {activeCount > 0 && (
            <Button variant="ghost" size="sm" className="h-6 text-xs text-destructive" onClick={clearAll}>
              <X className="h-3 w-3 mr-1" />
              Limpar
            </Button>
          )}
        </div>

        <div className="p-4 space-y-3 max-h-[60vh] overflow-y-auto">
          {/* Status do Estoque */}
          <div className="space-y-1.5">
            <Label className={cn("text-xs", theme.textSecondary)}>Status do Estoque</Label>
            <Select value={filters.stockStatus} onValueChange={(v) => update("stockStatus", v)}>
              <SelectTrigger className={cn("h-8 text-xs", theme.inputBg, theme.border, theme.textPrimary)}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                <SelectItem value="all" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>Todos</SelectItem>
                <SelectItem value="available" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>Em estoque</SelectItem>
                <SelectItem value="low" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>Estoque baixo</SelectItem>
                <SelectItem value="out" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>Sem estoque</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Status Ativo */}
          <div className="space-y-1.5">
            <Label className={cn("text-xs", theme.textSecondary)}>Status</Label>
            <Select value={filters.activeStatus} onValueChange={(v) => update("activeStatus", v)}>
              <SelectTrigger className={cn("h-8 text-xs", theme.inputBg, theme.border, theme.textPrimary)}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                <SelectItem value="all" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>Todos</SelectItem>
                <SelectItem value="active" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>Ativos</SelectItem>
                <SelectItem value="inactive" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>Inativos</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Categoria */}
          {categories && categories.length > 0 && (
            <div className="space-y-1.5">
              <Label className={cn("text-xs", theme.textSecondary)}>Categoria</Label>
              <Select value={filters.categoryId || "all"} onValueChange={(v) => update("categoryId", v === "all" ? "" : v)}>
                <SelectTrigger className={cn("h-8 text-xs", theme.inputBg, theme.border, theme.textPrimary)}>
                  <SelectValue placeholder="Todas" />
                </SelectTrigger>
                <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                  <SelectItem value="all" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>Todas</SelectItem>
                  {categories.map((c: any) => (
                    <SelectItem key={c.id} value={c.id} className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Modelo compatível */}
          {models && models.length > 0 && (
            <div className="space-y-1.5">
              <Label className={cn("text-xs", theme.textSecondary)}>Modelo Compatível</Label>
              <Select value={filters.modelId || "all"} onValueChange={(v) => update("modelId", v === "all" ? "" : v)}>
                <SelectTrigger className={cn("h-8 text-xs", theme.inputBg, theme.border, theme.textPrimary)}>
                  <SelectValue placeholder="Todos" />
                </SelectTrigger>
                <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                  <SelectItem value="all" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>Todos</SelectItem>
                  {models.map((m: any) => (
                    <SelectItem key={m.id} value={m.id} className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>
                      {m.name} {m.category ? `(${m.category})` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Localização - Zona */}
          {uniqueZonas.length > 0 && (
            <div className="space-y-1.5">
              <Label className={cn("text-xs", theme.textSecondary)}>Zona/Setor</Label>
              <Select value={filters.zona || "all"} onValueChange={(v) => update("zona", v === "all" ? "" : v)}>
                <SelectTrigger className={cn("h-8 text-xs", theme.inputBg, theme.border, theme.textPrimary)}>
                  <SelectValue placeholder="Todas" />
                </SelectTrigger>
                <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                  <SelectItem value="all" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>Todas</SelectItem>
                  {uniqueZonas.map((z) => (
                    <SelectItem key={z as string} value={z as string} className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>{z as string}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Corredor */}
          {uniqueCorredores.length > 0 && (
            <div className="space-y-1.5">
              <Label className={cn("text-xs", theme.textSecondary)}>Corredor</Label>
              <Select value={filters.corredor || "all"} onValueChange={(v) => update("corredor", v === "all" ? "" : v)}>
                <SelectTrigger className={cn("h-8 text-xs", theme.inputBg, theme.border, theme.textPrimary)}>
                  <SelectValue placeholder="Todos" />
                </SelectTrigger>
                <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                  <SelectItem value="all" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>Todos</SelectItem>
                  {uniqueCorredores.map((c) => (
                    <SelectItem key={c as string} value={c as string} className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>{c as string}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Prateleira */}
          {uniquePrateleiras.length > 0 && (
            <div className="space-y-1.5">
              <Label className={cn("text-xs", theme.textSecondary)}>Prateleira</Label>
              <Select value={filters.prateleira || "all"} onValueChange={(v) => update("prateleira", v === "all" ? "" : v)}>
                <SelectTrigger className={cn("h-8 text-xs", theme.inputBg, theme.border, theme.textPrimary)}>
                  <SelectValue placeholder="Todas" />
                </SelectTrigger>
                <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                  <SelectItem value="all" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>Todas</SelectItem>
                  {uniquePrateleiras.map((p) => (
                    <SelectItem key={p as string} value={p as string} className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>{p as string}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Nível */}
          {uniqueNiveis.length > 0 && (
            <div className="space-y-1.5">
              <Label className={cn("text-xs", theme.textSecondary)}>Nível</Label>
              <Select value={filters.nivel_prateleira || "all"} onValueChange={(v) => update("nivel_prateleira", v === "all" ? "" : v)}>
                <SelectTrigger className={cn("h-8 text-xs", theme.inputBg, theme.border, theme.textPrimary)}>
                  <SelectValue placeholder="Todos" />
                </SelectTrigger>
                <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                  <SelectItem value="all" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>Todos</SelectItem>
                  {uniqueNiveis.map((n) => (
                    <SelectItem key={n as string} value={n as string} className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>{n as string}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Bloco */}
          {uniqueBlocos.length > 0 && (
            <div className="space-y-1.5">
              <Label className={cn("text-xs", theme.textSecondary)}>Bloco/Posição</Label>
              <Select value={filters.bloco_prateleira || "all"} onValueChange={(v) => update("bloco_prateleira", v === "all" ? "" : v)}>
                <SelectTrigger className={cn("h-8 text-xs", theme.inputBg, theme.border, theme.textPrimary)}>
                  <SelectValue placeholder="Todos" />
                </SelectTrigger>
                <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                  <SelectItem value="all" className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>Todos</SelectItem>
                  {uniqueBlocos.map((b) => (
                    <SelectItem key={b as string} value={b as string} className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>{b as string}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </div>

        {/* Active filters summary */}
        {activeCount > 0 && (
          <div className={cn("px-4 py-2.5 border-t flex flex-wrap gap-1.5", isDark ? "border-white/10" : "border-border")}>
            {filters.stockStatus !== "all" && (
              <Badge variant="secondary" className="text-[10px] h-5 gap-1">
                {filters.stockStatus === "available" ? "Em estoque" : filters.stockStatus === "low" ? "Estoque baixo" : "Sem estoque"}
                <X className="h-2.5 w-2.5 cursor-pointer" onClick={() => update("stockStatus", "all")} />
              </Badge>
            )}
            {filters.activeStatus !== "all" && (
              <Badge variant="secondary" className="text-[10px] h-5 gap-1">
                {filters.activeStatus === "active" ? "Ativos" : "Inativos"}
                <X className="h-2.5 w-2.5 cursor-pointer" onClick={() => update("activeStatus", "all")} />
              </Badge>
            )}
            {filters.categoryId && (
              <Badge variant="secondary" className="text-[10px] h-5 gap-1">
                Categoria: {categories.find((c: any) => c.id === filters.categoryId)?.name || "..."}
                <X className="h-2.5 w-2.5 cursor-pointer" onClick={() => update("categoryId", "")} />
              </Badge>
            )}
            {filters.modelId && (
              <Badge variant="secondary" className="text-[10px] h-5 gap-1">
                Modelo: {models.find((m: any) => m.id === filters.modelId)?.name || "..."}
                <X className="h-2.5 w-2.5 cursor-pointer" onClick={() => update("modelId", "")} />
              </Badge>
            )}
            {filters.zona && (
              <Badge variant="secondary" className="text-[10px] h-5 gap-1">
                Zona: {filters.zona}
                <X className="h-2.5 w-2.5 cursor-pointer" onClick={() => update("zona", "")} />
              </Badge>
            )}
            {filters.corredor && (
              <Badge variant="secondary" className="text-[10px] h-5 gap-1">
                Corredor: {filters.corredor}
                <X className="h-2.5 w-2.5 cursor-pointer" onClick={() => update("corredor", "")} />
              </Badge>
            )}
            {filters.prateleira && (
              <Badge variant="secondary" className="text-[10px] h-5 gap-1">
                Prat: {filters.prateleira}
                <X className="h-2.5 w-2.5 cursor-pointer" onClick={() => update("prateleira", "")} />
              </Badge>
            )}
            {filters.nivel_prateleira && (
              <Badge variant="secondary" className="text-[10px] h-5 gap-1">
                Nível: {filters.nivel_prateleira}
                <X className="h-2.5 w-2.5 cursor-pointer" onClick={() => update("nivel_prateleira", "")} />
              </Badge>
            )}
            {filters.bloco_prateleira && (
              <Badge variant="secondary" className="text-[10px] h-5 gap-1">
                Bloco: {filters.bloco_prateleira}
                <X className="h-2.5 w-2.5 cursor-pointer" onClick={() => update("bloco_prateleira", "")} />
              </Badge>
            )}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
};

export default ProductStockFilters;
