import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useLanguage } from "@/contexts/LanguageContext";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Search, PackageOpen, HandCoins, Undo2, ChevronRight, ChevronDown, Package, Cpu, RotateCcw } from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { cn } from "@/lib/utils";
import LoanReturnDialog from "./LoanReturnDialog";

const normalizeText = (value?: string | null) =>
  (value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

const fmt = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

const MercadoriasEmprestadasTab = () => {
  const { selectedCompany } = useClient();
  const { isDark, theme } = useClientThemeClasses();
  const { t } = useLanguage();
  const [search, setSearch] = usePersistentFilter("MercadoriasEmprestadasTab:search", "");
  const [expandedSales, setExpandedSales] = useState<Set<string>>(new Set());
  const [returnSale, setReturnSale] = useState<any>(null);

  const toggleExpand = (saleId: string) => {
    setExpandedSales((prev) => {
      const next = new Set(prev);
      if (next.has(saleId)) next.delete(saleId);
      else next.add(saleId);
      return next;
    });
  };

  // 1) Fetch sales with payment_method = 'emprestimo'
  const { data: loanSales = [], isLoading: isLoadingSales } = useQuery({
    queryKey: ["emprestimo-sales", selectedCompany?.id],
    queryFn: async () => {
      if (!selectedCompany?.id) return [];
      const { data, error } = await supabase
        .from("sales")
        .select("id, sale_number, customer_name, customer_document, payment_method, total, status, created_at")
        .eq("company_id", selectedCompany.id)
        .not("status", "in", '("cancelada","Cancelada","cancelado","Cancelado")')
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []).filter((s: any) => normalizeText(s.payment_method) === "emprestimo");
    },
    enabled: !!selectedCompany?.id,
  });

  const saleIds = loanSales.map((s: any) => s.id).filter(Boolean);

  // 2) Fetch sale items
  const { data: saleItems = [], isLoading: isLoadingItems } = useQuery({
    queryKey: ["emprestimo-sale-items", saleIds.join(",")],
    queryFn: async () => {
      if (!saleIds.length) return [];
      const { data, error } = await supabase
        .from("sale_items")
        .select("id, sale_id, product_id, product_name, quantity, unit_price, total, kit_instance_id")
        .in("sale_id", saleIds);
      if (error) throw error;
      return data || [];
    },
    enabled: saleIds.length > 0,
  });

  // 3) Fetch kit instance serials for items that are kits
  const kitInstanceIds = saleItems
    .map((i: any) => i.kit_instance_id)
    .filter(Boolean) as string[];

  const { data: kitSerials = [] } = useQuery({
    queryKey: ["emprestimo-kit-serials", kitInstanceIds.join(",")],
    queryFn: async () => {
      if (!kitInstanceIds.length) return [];
      const { data, error } = await supabase
        .from("kit_instance_serials")
        .select("id, kit_instance_id, serial_number_id, product_id")
        .in("kit_instance_id", kitInstanceIds);
      if (error) throw error;
      return data || [];
    },
    enabled: kitInstanceIds.length > 0,
  });

  // 4) Fetch serial number details
  const serialIds = kitSerials.map((k: any) => k.serial_number_id).filter(Boolean) as string[];

  const { data: serialNumbers = [] } = useQuery({
    queryKey: ["emprestimo-serial-numbers", serialIds.join(",")],
    queryFn: async () => {
      if (!serialIds.length) return [];
      const { data, error } = await supabase
        .from("product_serial_numbers")
        .select("id, serial_number, product_id, status")
        .in("id", serialIds);
      if (error) throw error;
      return data || [];
    },
    enabled: serialIds.length > 0,
  });

  // 5) Fetch product names for serial components
  const componentProductIds = [
    ...new Set([
      ...kitSerials.map((k: any) => k.product_id).filter(Boolean),
      ...serialNumbers.map((s: any) => s.product_id).filter(Boolean),
    ]),
  ] as string[];

  const { data: componentProducts = [] } = useQuery({
    queryKey: ["emprestimo-component-products", componentProductIds.join(",")],
    queryFn: async () => {
      if (!componentProductIds.length) return [];
      const { data, error } = await supabase
        .from("products")
        .select("id, name, sku")
        .in("id", componentProductIds);
      if (error) throw error;
      return data || [];
    },
    enabled: componentProductIds.length > 0,
  });

  // 6) Also fetch standalone serial numbers (non-kit items sold with SN in product_name)
  const standaloneProductIds = saleItems
    .filter((i: any) => !i.kit_instance_id && i.product_id)
    .map((i: any) => i.product_id) as string[];

  const { data: standaloneSerials = [] } = useQuery({
    queryKey: ["emprestimo-standalone-serials", standaloneProductIds.join(",")],
    queryFn: async () => {
      if (!standaloneProductIds.length) return [];
      const { data, error } = await supabase
        .from("product_serial_numbers")
        .select("id, serial_number, product_id, status")
        .in("product_id", standaloneProductIds)
        .in("status", ["emprestado", "vendido"]);
      if (error) throw error;
      return data || [];
    },
    enabled: standaloneProductIds.length > 0,
  });

  // 7) Merchandise loans status
  const { data: loanReturns = [] } = useQuery({
    queryKey: ["merchandise-loans-status", selectedCompany?.id],
    queryFn: async () => {
      if (!selectedCompany?.id) return [];
      const { data, error } = await supabase
        .from("merchandise_loans")
        .select("id, sale_id, status, returned_at")
        .eq("company_id", selectedCompany.id);
      if (error) throw error;
      return data || [];
    },
    enabled: !!selectedCompany?.id,
  });

  // --- Build lookup maps ---
  const loanStatusMap = new Map(loanReturns.map((l: any) => [l.sale_id, l]));
  const serialMap = new Map(serialNumbers.map((s: any) => [s.id, s]));
  const productMap = new Map(componentProducts.map((p: any) => [p.id, p]));
  const standaloneSerialsMap = new Map<string, any[]>();
  standaloneSerials.forEach((s: any) => {
    const arr = standaloneSerialsMap.get(s.product_id) || [];
    arr.push(s);
    standaloneSerialsMap.set(s.product_id, arr);
  });

  // Group items by sale
  const itemsBySale = new Map<string, any[]>();
  saleItems.forEach((item: any) => {
    const arr = itemsBySale.get(item.sale_id) || [];
    arr.push(item);
    itemsBySale.set(item.sale_id, arr);
  });

  // Kit serials grouped by kit_instance_id
  const kitSerialsByInstance = new Map<string, any[]>();
  kitSerials.forEach((ks: any) => {
    const arr = kitSerialsByInstance.get(ks.kit_instance_id) || [];
    const sn = serialMap.get(ks.serial_number_id);
    const prod = productMap.get(ks.product_id) || productMap.get(sn?.product_id);
    arr.push({
      serial_number: sn?.serial_number || "—",
      product_name: prod?.name || "Componente",
      product_sku: prod?.sku,
    });
    kitSerialsByInstance.set(ks.kit_instance_id, arr);
  });

  // Build enriched sale rows
  const enrichedSales = loanSales.map((sale: any) => {
    const items = itemsBySale.get(sale.id) || [];
    const loanInfo = loanStatusMap.get(sale.id);
    const isReturned = loanInfo?.status === "devolvido";

    const enrichedItems = items.map((item: any) => {
      const kitComponents = item.kit_instance_id
        ? kitSerialsByInstance.get(item.kit_instance_id) || []
        : [];
      
      // Try to extract SN from product_name (pattern: "SN: XXXXX")
      const snMatch = item.product_name?.match(/SN:\s*([A-Za-z0-9]+)/i);
      const standaloneSN = snMatch ? snMatch[1] : null;

      // Also check standalone serials from DB
      const dbSerials = standaloneSerialsMap.get(item.product_id) || [];

      return {
        ...item,
        kitComponents,
        standaloneSN,
        dbSerials,
      };
    });

    return {
      ...sale,
      items: enrichedItems,
      itemCount: items.length,
      isReturned,
      loanInfo,
    };
  });

  // Filter
  const filteredSales = enrichedSales.filter((sale: any) => {
    if (!search) return true;
    const s = search.toLowerCase();
    return (
      sale.customer_name?.toLowerCase().includes(s) ||
      sale.customer_document?.includes(s) ||
      sale.sale_number?.toString().includes(s) ||
      sale.items.some(
        (item: any) =>
          item.product_name?.toLowerCase().includes(s) ||
          item.standaloneSN?.toLowerCase().includes(s) ||
          item.kitComponents.some((kc: any) => kc.serial_number?.toLowerCase().includes(s))
      )
    );
  });

  const activeSales = enrichedSales.filter((s: any) => !s.isReturned);
  const returnedSales = enrichedSales.filter((s: any) => s.isReturned);

  const isLoading = isLoadingSales || isLoadingItems;

  return (
    <div className="space-y-4">
      {/* Summary */}
      <div className="grid grid-cols-2 gap-3">
        <Card className={cn(isDark && "bg-[#111111] border-white/10")}>
          <CardContent className="p-4 flex items-center gap-3">
            <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center", isDark ? "bg-orange-500/20" : "bg-orange-100")}>
              <HandCoins className={cn("h-5 w-5", isDark ? "text-orange-400" : "text-orange-600")} />
            </div>
            <div>
              <p className={cn("text-2xl font-bold", theme.textPrimary)}>{activeSales.length}</p>
              <p className={cn("text-xs", theme.textSecondary)}>{t.activeLoans}</p>
            </div>
          </CardContent>
        </Card>
        <Card className={cn(isDark && "bg-[#111111] border-white/10")}>
          <CardContent className="p-4 flex items-center gap-3">
            <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center", isDark ? "bg-green-500/20" : "bg-green-100")}>
              <Undo2 className={cn("h-5 w-5", isDark ? "text-green-400" : "text-green-600")} />
            </div>
            <div>
              <p className={cn("text-2xl font-bold", theme.textPrimary)}>{returnedSales.length}</p>
              <p className={cn("text-xs", theme.textSecondary)}>{t.returned2}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Search */}
      <div className="relative max-w-sm">
        <Search className={cn("absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4", theme.textSecondary)} />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t.searchClientProductSN}
          className={cn("pl-10", theme.inputBg, theme.border, theme.textPrimary)}
        />
      </div>

      {/* Sales list */}
      <div>
        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <p className={theme.textSecondary}>{t.loading}</p>
          </div>
        ) : filteredSales.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <PackageOpen className={cn("h-12 w-12 mb-4", isDark ? "text-white/20" : "text-slate-300")} />
            <p className={theme.textSecondary}>{t.noLoanFound}</p>
          </div>
        ) : (
          <div className="space-y-2">
            {filteredSales.map((sale: any) => {
              const isExpanded = expandedSales.has(sale.id);
              return (
                <Card
                  key={sale.id}
                  className={cn(
                    "overflow-hidden transition-colors",
                    isDark ? "bg-[#0a0a0a] border-white/10" : "bg-white border-slate-200"
                  )}
                >
                  {/* Sale header row - clickable */}
                  <button
                    onClick={() => toggleExpand(sale.id)}
                    className={cn(
                      "w-full flex items-center gap-3 p-3 text-left transition-colors",
                      isDark ? "hover:bg-[#111111]" : "hover:bg-slate-50"
                    )}
                  >
                    <div className={cn("shrink-0 transition-transform", isExpanded && "rotate-0")}>
                      {isExpanded ? (
                        <ChevronDown className={cn("h-4 w-4", theme.textSecondary)} />
                      ) : (
                        <ChevronRight className={cn("h-4 w-4", theme.textSecondary)} />
                      )}
                    </div>

                    <div className="flex-1 min-w-0 grid grid-cols-[auto_1fr_auto_auto_auto] items-center gap-3">
                      <span className={cn("text-xs font-mono shrink-0", theme.textSecondary)}>
                        #{sale.sale_number}
                      </span>
                      <span className={cn("text-sm font-medium truncate", theme.textPrimary)}>
                        {sale.customer_name || t.noClient}
                      </span>
                      <span className={cn("text-xs shrink-0", theme.textSecondary)}>
                        {sale.itemCount} item(s)
                      </span>
                      <span className={cn("text-sm font-semibold shrink-0", theme.textPrimary)}>
                        {fmt(sale.total)}
                      </span>
                      {sale.isReturned ? (
                        <Badge className="bg-green-500/20 text-green-500 border-green-500/30 text-[10px] shrink-0">
                          {t.returnedBadge}
                        </Badge>
                      ) : (
                        <Badge className="bg-orange-500/20 text-orange-500 border-orange-500/30 text-[10px] shrink-0">
                          {t.loanedBadge}
                        </Badge>
                      )}
                    </div>

                    <span className={cn("text-[10px] shrink-0", theme.textMuted)}>
                      {format(new Date(sale.created_at), "dd/MM/yy", { locale: ptBR })}
                    </span>
                  </button>

                  {/* Expanded details */}
                  {isExpanded && (
                    <div className={cn("border-t px-4 pb-3 pt-2", isDark ? "border-white/10 bg-[#0d1a2d]" : "border-slate-100 bg-slate-50")}>
                      <p className={cn("text-xs font-semibold mb-2 uppercase tracking-wider", theme.textSecondary)}>
                        {t.loanProducts}
                      </p>
                      <div className="space-y-3">
                        {sale.items.map((item: any) => (
                          <div
                            key={item.id}
                            className={cn(
                              "rounded-lg p-3 space-y-2",
                              isDark ? "bg-[#111111]" : "bg-white border border-slate-200"
                            )}
                          >
                            {/* Product header */}
                            <div className="flex items-start gap-2">
                              <div className={cn("w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5", isDark ? "bg-[#1e3a5f]" : "bg-primary/10")}>
                                <Package className={cn("h-3.5 w-3.5", isDark ? "text-blue-400" : "text-primary")} />
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className={cn("text-sm font-medium", theme.textPrimary)}>
                                  {item.product_name || "Produto"}
                                </p>
                                <div className="flex items-center gap-3 mt-0.5">
                                  <span className={cn("text-xs", theme.textSecondary)}>
                                    Qtd: {item.quantity}
                                  </span>
                                  <span className={cn("text-xs", theme.textSecondary)}>
                                    Unit: {fmt(item.unit_price)}
                                  </span>
                                  <span className={cn("text-xs font-medium", theme.textPrimary)}>
                                    Total: {fmt(item.total)}
                                  </span>
                                </div>

                                {/* Standalone SN */}
                                {item.standaloneSN && !item.kit_instance_id && (
                                  <div className="mt-1.5 flex items-center gap-1.5">
                                    <Cpu className={cn("h-3 w-3", isDark ? "text-cyan-400" : "text-cyan-600")} />
                                    <span className={cn("text-xs font-mono", isDark ? "text-cyan-400" : "text-cyan-700")}>
                                      SN: {item.standaloneSN}
                                    </span>
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* Kit components with SNs */}
                            {item.kitComponents.length > 0 && (
                              <div className={cn("ml-9 space-y-1 pt-1 border-t", isDark ? "border-white/5" : "border-slate-100")}>
                                <p className={cn("text-[10px] uppercase tracking-wider font-semibold mb-1", theme.textMuted)}>
                                  {t.kitComponents2}
                                </p>
                                {item.kitComponents.map((comp: any, idx: number) => (
                                  <div key={idx} className="flex items-center gap-2">
                                    <div className={cn("w-1.5 h-1.5 rounded-full shrink-0", isDark ? "bg-cyan-500" : "bg-cyan-400")} />
                                    <span className={cn("text-xs", theme.textPrimary)}>
                                      {comp.product_name}
                                    </span>
                                    {comp.serial_number && comp.serial_number !== "—" && (
                                      <span className={cn("text-[10px] font-mono px-1.5 py-0.5 rounded", isDark ? "bg-cyan-500/10 text-cyan-400" : "bg-cyan-50 text-cyan-700")}>
                                        SN: {comp.serial_number}
                                      </span>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}

                            {/* DB serials for standalone products */}
                            {!item.kit_instance_id && item.dbSerials.length > 0 && !item.standaloneSN && (
                              <div className={cn("ml-9 space-y-1 pt-1 border-t", isDark ? "border-white/5" : "border-slate-100")}>
                                <p className={cn("text-[10px] uppercase tracking-wider font-semibold mb-1", theme.textMuted)}>
                                  {t.serialNumbers}
                                </p>
                                {item.dbSerials.map((sn: any) => (
                                  <div key={sn.id} className="flex items-center gap-2">
                                    <div className={cn("w-1.5 h-1.5 rounded-full shrink-0", isDark ? "bg-cyan-500" : "bg-cyan-400")} />
                                    <span className={cn("text-[10px] font-mono px-1.5 py-0.5 rounded", isDark ? "bg-cyan-500/10 text-cyan-400" : "bg-cyan-50 text-cyan-700")}>
                                      SN: {sn.serial_number}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                      {/* Return button */}
                      {!sale.isReturned && (
                        <div className="mt-3 flex justify-end">
                          <Button
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              setReturnSale(sale);
                            }}
                            className="bg-green-600 hover:bg-green-700 text-white gap-1.5"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            {t.registerReturn}
                          </Button>
                        </div>
                      )}
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        )}
      </div>
      {/* Return Dialog */}
      {returnSale && selectedCompany?.id && (
        <LoanReturnDialog
          open={!!returnSale}
          onOpenChange={(open) => { if (!open) setReturnSale(null); }}
          sale={returnSale}
          companyId={selectedCompany.id}
        />
      )}
    </div>
  );
};

export default MercadoriasEmprestadasTab;
