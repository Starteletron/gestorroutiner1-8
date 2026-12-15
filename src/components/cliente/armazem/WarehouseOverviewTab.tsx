import { cn } from "@/lib/utils";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import {
  Clock,
  Truck,
  PackageCheck,
  AlertTriangle,
  Package,
  ImageOff,
  MapPin,
} from "lucide-react";

interface WarehouseOverviewTabProps {
  pendingCount: number;
  inTransitCount: number;
  deliveredCount: number;
  openDamagesCount: number;
  outOfStockProducts: any[];
  lowStockProducts: any[];
  productsWithoutImage: any[];
  productsWithLocationCount: number;
  serialStats?: {
    kitCount: number;
    unitCount: number;
    total: number;
  };
}

const StatCard = ({ icon: Icon, label, value, color, theme }: { icon: any; label: string; value: number; color: string; theme: any }) => (
  <div className="flex items-center gap-2 py-2">
    <div className={cn("w-8 h-8 rounded-lg flex items-center justify-center shrink-0 relative", color)}>
      <Icon className="h-4 w-4" />
      {value > 0 && (label === "Aguardando" || label === "Avarias" || label === "Sem estoque") && (
        <span className="absolute -top-1 -right-1 flex h-3 w-3">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
          <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500 border border-white dark:border-[#050505]"></span>
        </span>
      )}
    </div>
    <div className="min-w-0">
      <p className={cn("text-lg font-bold tabular-nums leading-tight", theme.textPrimary)}>{value}</p>
      <p className={cn("text-[10px] leading-tight truncate", theme.textSecondary)}>{label}</p>
    </div>
  </div>
);

const WarehouseOverviewTab = ({
  pendingCount,
  inTransitCount,
  deliveredCount,
  openDamagesCount,
  outOfStockProducts,
  lowStockProducts,
  productsWithoutImage,
  productsWithLocationCount,
  serialStats,
}: WarehouseOverviewTabProps) => {
  const { theme } = useClientThemeClasses();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-x-6 gap-y-1">
        <StatCard icon={Clock} label="Aguardando" value={pendingCount} color="bg-amber-500/20 text-amber-400" theme={theme} />
        <StatCard icon={Truck} label="Em Trânsito" value={inTransitCount} color="bg-blue-500/20 text-blue-400" theme={theme} />
        <StatCard icon={PackageCheck} label="Entregues" value={deliveredCount} color="bg-emerald-500/20 text-emerald-400" theme={theme} />
        <StatCard icon={AlertTriangle} label="Avarias" value={openDamagesCount} color="bg-red-500/20 text-red-400" theme={theme} />
        <StatCard icon={Package} label="Sem estoque" value={outOfStockProducts.length} color="bg-red-500/20 text-red-400" theme={theme} />
        <StatCard icon={Package} label="Estoque baixo" value={lowStockProducts.length} color="bg-amber-500/20 text-amber-400" theme={theme} />
        <StatCard icon={ImageOff} label="Sem imagem" value={productsWithoutImage.length} color="bg-purple-500/20 text-purple-400" theme={theme} />
        <StatCard icon={MapPin} label="Endereçados" value={productsWithLocationCount} color="bg-indigo-500/20 text-indigo-400" theme={theme} />
        {serialStats && (
          <>
            
            <StatCard icon={Package} label="KIT" value={serialStats.kitCount} color="bg-blue-500/20 text-blue-400" theme={theme} />
            <StatCard icon={Package} label="UND" value={serialStats.unitCount} color="bg-emerald-500/20 text-emerald-400" theme={theme} />
            <StatCard icon={Package} label="TOTAL" value={serialStats.total} color="bg-slate-500/20 text-slate-400" theme={theme} />
          </>
        )}
      </div>

      {productsWithoutImage.length > 0 && (
        <div>
          <p className={cn("text-xs font-semibold mb-2", theme.textSecondary)}>Produtos sem imagem:</p>
          <div className="space-y-1 max-h-40 overflow-y-auto">
            {productsWithoutImage.slice(0, 10).map((p: any) => (
              <div key={p.id} className={cn("flex items-center gap-2 text-xs py-1 px-2 rounded", theme.textPrimary, theme.mutedBg)}>
                <ImageOff className={cn("h-3 w-3 shrink-0", theme.textSecondary)} />
                <span className="truncate">{p.name}</span>
                {p.sku && <span className={cn("shrink-0", theme.textSecondary)}>({p.sku})</span>}
              </div>
            ))}
            {productsWithoutImage.length > 10 && (
              <p className={cn("text-[11px] pl-2", theme.textSecondary)}>
                e mais {productsWithoutImage.length - 10} produtos...
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default WarehouseOverviewTab;
