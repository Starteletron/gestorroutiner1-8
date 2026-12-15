import { useState } from "react";
import { cn } from "@/lib/utils";
import { Package, GitBranch, Activity, Info, BarChart3 } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import WarehouseOverviewTab from "./WarehouseOverviewTab";
import WarehouseActivitiesTab from "./WarehouseActivitiesTab";
import ExpeditionSalesDashboard from "./ExpeditionSalesDashboard";

interface BranchStat {
  branchName: string;
  branchId: string;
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

interface OverviewSubTabsProps {
  isDark: boolean;
  theme: any;
  branchStats: BranchStat[];
  pendingDeliveries: any[];
  inTransitDeliveries: any[];
  deliveredDeliveries: any[];
  openDamages: any[];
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

const OverviewSubTabs = ({
  isDark,
  theme,
  branchStats,
  pendingDeliveries,
  inTransitDeliveries,
  deliveredDeliveries,
  openDamages,
  outOfStockProducts,
  lowStockProducts,
  productsWithoutImage,
  productsWithLocationCount,
  serialStats,
}: OverviewSubTabsProps) => {
  const [subTab, setSubTab] = useState("produtos");

  return (
    <Tabs value={subTab} onValueChange={setSubTab}>
      <TabsList className={cn("inline-flex gap-1 bg-transparent h-auto p-0 mb-3")}>
        <TabsTrigger
          value="produtos"
          className={cn(
            "relative flex items-center gap-2 rounded-none px-3 py-2 transition-all",
            "data-[state=active]:shadow-none data-[state=active]:bg-transparent",
            isDark
              ? "text-slate-400 hover:text-white data-[state=active]:text-white"
              : "text-slate-500 hover:text-[#1e3a5f] data-[state=active]:text-[#1e3a5f]"
          )}
        >
          <Info className="h-4 w-4" />
          <span className="text-xs font-medium">Produtos</span>
          {subTab === "produtos" && (
            <span className={cn("absolute bottom-0 left-1/2 -translate-x-1/2 h-0.5 w-3/4 rounded-full", isDark ? "bg-[#5b9bd5]" : "bg-[#1e3a5f]")} />
          )}
        </TabsTrigger>
        <TabsTrigger
          value="atividades"
          className={cn(
            "relative flex items-center gap-2 rounded-none px-3 py-2 transition-all",
            "data-[state=active]:shadow-none data-[state=active]:bg-transparent",
            isDark
              ? "text-slate-400 hover:text-white data-[state=active]:text-white"
              : "text-slate-500 hover:text-[#1e3a5f] data-[state=active]:text-[#1e3a5f]"
          )}
        >
          <Activity className="h-4 w-4" />
          <span className="text-xs font-medium">Atividades</span>
          {subTab === "atividades" && (
            <span className={cn("absolute bottom-0 left-1/2 -translate-x-1/2 h-0.5 w-3/4 rounded-full", isDark ? "bg-[#5b9bd5]" : "bg-[#1e3a5f]")} />
          )}
        </TabsTrigger>
        <TabsTrigger
          value="vendas"
          className={cn(
            "relative flex items-center gap-2 rounded-none px-3 py-2 transition-all",
            "data-[state=active]:shadow-none data-[state=active]:bg-transparent",
            isDark
              ? "text-slate-400 hover:text-white data-[state=active]:text-white"
              : "text-slate-500 hover:text-[#1e3a5f] data-[state=active]:text-[#1e3a5f]"
          )}
        >
          <BarChart3 className="h-4 w-4" />
          <span className="text-xs font-medium">Vendas</span>
          {subTab === "vendas" && (
            <span className={cn("absolute bottom-0 left-1/2 -translate-x-1/2 h-0.5 w-3/4 rounded-full", isDark ? "bg-[#5b9bd5]" : "bg-[#1e3a5f]")} />
          )}
        </TabsTrigger>
      </TabsList>

      <TabsContent value="produtos" className="space-y-6 mt-0">
        <div className={cn("grid gap-6", branchStats.length > 0 ? "grid-cols-1 lg:grid-cols-2" : "grid-cols-1")}>
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <Package className={cn("h-4 w-4", isDark ? "text-[#5b9bd5]" : "text-[#1e3a5f]")} />
              <h3 className={cn("text-sm font-semibold", theme.textPrimary)}>Matriz</h3>
            </div>
            <WarehouseOverviewTab
              pendingCount={pendingDeliveries.length}
              inTransitCount={inTransitDeliveries.length}
              deliveredCount={deliveredDeliveries.length}
              openDamagesCount={openDamages.length}
              outOfStockProducts={outOfStockProducts}
              lowStockProducts={lowStockProducts}
              productsWithoutImage={productsWithoutImage}
              productsWithLocationCount={productsWithLocationCount}
              serialStats={serialStats}
            />
          </div>
          {branchStats.map((bs) => (
            <div key={bs.branchId} className="space-y-2">
              <div className="flex items-center gap-2">
                <GitBranch className={cn("h-4 w-4", isDark ? "text-[#5b9bd5]" : "text-[#1e3a5f]")} />
                <h3 className={cn("text-sm font-semibold", theme.textPrimary)}>{bs.branchName}</h3>
              </div>
              <WarehouseOverviewTab
                pendingCount={bs.pendingCount}
                inTransitCount={bs.inTransitCount}
                deliveredCount={bs.deliveredCount}
                openDamagesCount={bs.openDamagesCount}
                outOfStockProducts={bs.outOfStockProducts}
                lowStockProducts={bs.lowStockProducts}
                productsWithoutImage={bs.productsWithoutImage}
                productsWithLocationCount={bs.productsWithLocationCount}
                serialStats={bs.serialStats}
              />
            </div>
          ))}
        </div>
      </TabsContent>

      <TabsContent value="vendas" className="mt-0">
        <ExpeditionSalesDashboard />
      </TabsContent>

      <TabsContent value="atividades" className="mt-0">
        <WarehouseActivitiesTab />
      </TabsContent>
    </Tabs>
  );
};

export default OverviewSubTabs;
