import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState, useMemo, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useAuth } from "@/contexts/AuthContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useLanguage } from "@/contexts/LanguageContext";
import { useModuleWriteAccess } from "@/hooks/useModuleWriteAccess";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Clock, CheckCircle, Ship, Truck, Search, FileText, Anchor, ShieldCheck, ArrowRight, ArrowLeft, ShoppingBag, User } from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { cn } from "@/lib/utils";

import imgPedidoFeito from "@/assets/logistics/pedido-feito.png";
import imgDespachado from "@/assets/logistics/despachado.png";
import imgLogisticaInternacional from "@/assets/logistics/logistica-internacional.png";
import imgDesembaracado from "@/assets/logistics/desembaracado.png";
import imgLogisticaDomestica from "@/assets/logistics/logistica-domestica.png";
import imgRecebido from "@/assets/logistics/recebido.png";
import PurchaseReceivingDialog from "@/components/cliente/PurchaseReceivingDialog";

const PURCHASE_STEPS = [
  { key: "pedido_feito", label: "Pedido Feito", icon: FileText, color: "text-slate-500", bg: "bg-slate-500", image: imgPedidoFeito },
  { key: "despachado", label: "Despachado", icon: Ship, color: "text-blue-500", bg: "bg-blue-500", image: imgDespachado },
  { key: "logistica_internacional", label: "Logística Internacional", icon: Anchor, color: "text-indigo-500", bg: "bg-indigo-500", image: imgLogisticaInternacional },
  { key: "desembaracado", label: "Desembaraçado", icon: ShieldCheck, color: "text-amber-500", bg: "bg-amber-500", image: imgDesembaracado },
  { key: "logistica_domestica", label: "Logística Doméstica", icon: Truck, color: "text-orange-500", bg: "bg-orange-500", image: imgLogisticaDomestica },
  { key: "recebido", label: "Recebido", icon: CheckCircle, color: "text-emerald-500", bg: "bg-emerald-500", image: imgRecebido },
];

const STATUS_CONFIG: Record<string, { label: string; color: string }> = {
  pedido_feito: { label: "Pedido Feito", color: "bg-slate-500" },
  despachado: { label: "Despachado", color: "bg-blue-500" },
  logistica_internacional: { label: "Logística Internacional", color: "bg-indigo-500" },
  desembaracado: { label: "Desembaraçado", color: "bg-amber-500" },
  logistica_domestica: { label: "Logística Doméstica", color: "bg-orange-500" },
  recebido: { label: "Recebido", color: "bg-emerald-500" },
};

const PurchaseLogisticsTab = ({ onDetailViewChange }: { onDetailViewChange?: (isDetail: boolean) => void }) => {
  const { selectedCompany, isPdvOnly } = useClient();
  const { user, roles } = useAuth();
  const { isDark, theme } = useClientThemeClasses();
  const { t } = useLanguage();
  const { canWrite } = useModuleWriteAccess();
  const isAdmin = roles.includes("cliente_admin");
  const isEstoquista = isPdvOnly || roles.includes("cliente_pdv");

  const canAdvanceStep = (nextStep: string | null) => {
    if (!nextStep) return false;
    if (isAdmin) return true;
    if (nextStep === "recebido" && (isEstoquista || canWrite("armazem_estoque") || canWrite("gestao_armazem") || canWrite("pdv"))) return true;
    if (nextStep !== "recebido" && (canWrite("pdv_entregas") || canWrite("pdv"))) return true;
    return false;
  };
  const queryClient = useQueryClient();

  const [searchTerm, setSearchTerm] = usePersistentFilter("PurchaseLogisticsTab:searchTerm", "");
  const [selectedPurchase, setSelectedPurchase] = useState<any>(null);
  const [statusObservacao, setStatusObservacao] = useState("");
  const [receivingDialogOpen, setReceivingDialogOpen] = useState(false);
  const [receivingPurchase, setReceivingPurchase] = useState<any>(null);

  useEffect(() => {
    onDetailViewChange?.(!!selectedPurchase);
  }, [selectedPurchase, onDetailViewChange]);

  const { data: purchases, isLoading } = useQuery({
    queryKey: ["purchase-logistics", selectedCompany?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("purchases")
        .select("*")
        .eq("company_id", selectedCompany!.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!selectedCompany?.id,
  });

  const { data: statusHistory } = useQuery({
    queryKey: ["purchase-status-history", selectedPurchase?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("purchase_status_history")
        .select("*")
        .eq("purchase_id", selectedPurchase!.id)
        .order("created_at", { ascending: true });
      if (error) throw error;

      // Fetch user names for each changed_by
      const userIds = [...new Set(data?.map(h => h.changed_by).filter(Boolean) as string[])];
      let userMap: Record<string, string> = {};
      if (userIds.length > 0) {
        const { data: profiles } = await supabase
          .from("profiles")
          .select("id, full_name")
          .in("id", userIds);
        profiles?.forEach(p => { userMap[p.id] = p.full_name || ""; });
      }
      return data?.map(h => ({ ...h, _user_name: h.changed_by ? userMap[h.changed_by] || null : null })) || [];
    },
    enabled: !!selectedPurchase?.id,
  });

  const updateStatusMutation = useMutation({
    mutationFn: async ({ purchaseId, newStatus }: { purchaseId: string; newStatus: string }) => {
      const { error } = await supabase
        .from("purchases")
        .update({ status: newStatus })
        .eq("id", purchaseId);
      if (error) throw error;

      await supabase.from("purchase_status_history").insert({
        purchase_id: purchaseId,
        status: newStatus,
        observacao: statusObservacao || null,
        changed_by: user?.id,
      });

      if (newStatus === "recebido") {
        const { data: items } = await supabase
          .from("purchase_items")
          .select("product_id, quantity")
          .eq("purchase_id", purchaseId)
          .not("product_id", "is", null);

        if (items && items.length > 0) {
          const movements = items.map((item: any) => ({
            company_id: selectedCompany!.id,
            product_id: item.product_id,
            type: "entrada" as const,
            quantity: item.quantity,
            reference_id: purchaseId,
            notes: "Recebimento de compra",
            created_by: user?.id,
          }));
          await supabase.from("stock_movements").insert(movements);
        }
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["purchase-logistics"] });
      queryClient.invalidateQueries({ queryKey: ["purchase-status-history"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-products"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-products-stock"] });
      toast.success("Status da compra atualizado!");
      setStatusObservacao("");
      if (selectedPurchase) {
        const next = getNextStatus(selectedPurchase.status);
        setSelectedPurchase({ ...selectedPurchase, status: next || selectedPurchase.status });
      }
    },
    onError: (err: any) => {
      toast.error("Erro ao atualizar: " + err.message);
    },
  });

  const getNextStatus = (currentStatus: string): string | null => {
    const visibleSteps = getVisibleSteps(selectedPurchase);
    const idx = visibleSteps.findIndex(s => s.key === currentStatus);
    if (idx < 0 || idx >= visibleSteps.length - 1) return null;
    return visibleSteps[idx + 1].key;
  };

  const getVisibleSteps = (purchase: any) => {
    if (!purchase) return PURCHASE_STEPS;
    if (purchase.tipo === "nacional") {
      return PURCHASE_STEPS.filter(s => !["logistica_internacional", "desembaracado"].includes(s.key));
    }
    return PURCHASE_STEPS;
  };

  const getCurrentStepIndex = (purchase: any) => {
    const steps = getVisibleSteps(purchase);
    return steps.findIndex(s => s.key === purchase.status);
  };

  const filteredPurchases = useMemo(() => {
    if (!purchases) return [];
    if (!searchTerm) return purchases;
    const term = searchTerm.toLowerCase();
    return purchases.filter(
      (p) =>
        (p.supplier_name || "").toLowerCase().includes(term) ||
        (p.bl_number || "").toLowerCase().includes(term)
    );
  }, [purchases, searchTerm]);

  const formatDate = (d: string | null) => {
    if (!d) return null;
    return format(new Date(d), "dd/MM/yy HH:mm", { locale: ptBR });
  };

  if (!selectedCompany) return null;

  // ── TIMELINE DETAIL VIEW ──
  if (selectedPurchase) {
    const purchase = selectedPurchase;
    const visibleSteps = getVisibleSteps(purchase);
    const currentIdx = getCurrentStepIndex(purchase);
    const nextStatus = getNextStatus(purchase.status);
    const statusConf = STATUS_CONFIG[purchase.status] || { label: purchase.status, color: "bg-slate-500" };

    return (
      <div className="space-y-4">
        {/* Back button */}
        <button
          onClick={() => setSelectedPurchase(null)}
          className={cn(
            "flex items-center gap-2 text-sm font-medium px-3 py-2 rounded-lg transition-colors",
            isDark ? "text-slate-300 hover:bg-white/10" : "text-slate-600 hover:bg-slate-100"
          )}
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar
        </button>

        {/* Purchase summary header */}
        <div>
          <div className="p-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <h2 className={cn("text-lg font-bold", theme.textPrimary)}>
                  {purchase.supplier_name || "Compra"}
                </h2>
                <div className={cn("flex items-center gap-3 text-sm mt-1 flex-wrap", theme.textSecondary)}>
                  <span>{purchase.tipo === "importacao" ? "📦 Importação" : "📦 Nacional"}</span>
                  {purchase.bl_number && <span>BL: {purchase.bl_number}</span>}
                  <span className="font-semibold">R$ {Number(purchase.total).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</span>
                </div>
              </div>
              <Badge className={cn(statusConf.color, "text-white text-xs border-0")}>
                {statusConf.label}
              </Badge>
            </div>
          </div>
        </div>

        {/* Interactive Timeline */}
        <div className="overflow-hidden">
          <div className="p-4 md:p-6">
            {/* MOBILE: Vertical timeline */}
            <div className="md:hidden space-y-4">
              {visibleSteps.map((step, i) => {
                const isReached = i <= currentIdx;
                const isCurrent = i === currentIdx;
                const histEntry = statusHistory?.find((h) => h.status === step.key);
                const timestamp = histEntry?.created_at || null;

                return (
                  <div key={step.key} className="flex gap-3">
                    <div className="flex flex-col items-center">
                      <div className={cn(
                        "w-3 h-3 rounded-full shrink-0 z-10 transition-all",
                        isReached
                          ? "bg-gradient-to-br from-amber-400 to-orange-500 shadow-lg shadow-amber-500/30"
                          : (isDark ? "bg-slate-700" : "bg-slate-300")
                      )} />
                      {i < visibleSteps.length - 1 && (
                        <div className={cn("w-0.5 flex-1 min-h-[20px]", isReached ? "bg-gradient-to-b from-blue-500 to-blue-500/30" : (isDark ? "bg-white/10" : "bg-slate-200"))} />
                      )}
                    </div>
                    <div className="pb-4 min-w-0">
                      <div className="flex items-center gap-2">
                        <img src={step.image} alt={step.label} className={cn("w-28 h-28 object-contain rounded-lg", !isReached && "grayscale opacity-40")} />
                        <p className={cn("text-sm font-medium", isReached ? theme.textPrimary : theme.textMuted)}>{step.label}</p>
                        {isCurrent && <span className={cn("w-2 h-2 rounded-full animate-pulse", isDark ? "bg-emerald-400" : "bg-emerald-600")} />}
                      </div>
                      {timestamp && (
                        <p className={cn("text-xs mt-1 flex items-center gap-1", theme.textSecondary)}>
                          <Clock className="h-3 w-3" />
                          {formatDate(timestamp)}
                        </p>
                      )}
                      {(histEntry as any)?._user_name && (
                        <p className={cn("text-xs mt-0.5 flex items-center gap-1", theme.textSecondary)}>
                          <User className="h-3 w-3" />
                          {(histEntry as any)._user_name}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* DESKTOP: Horizontal timeline */}
            <div className="hidden md:block">
              {/* Labels row */}
              <div className="flex mb-2 overflow-x-auto" style={{ paddingLeft: "20px", paddingRight: "20px" }}>
                {visibleSteps.map((step, i) => {
                  const isReached = i <= currentIdx;
                  const isCurrent = i === currentIdx;
                  return (
                    <div key={step.key} className="flex-1 min-w-[140px] flex flex-col items-center text-center px-1">
                      <Badge className={cn(
                        "text-[10px] border-0 mb-2 whitespace-nowrap",
                        isReached
                          ? isCurrent
                            ? "bg-emerald-500/20 text-emerald-400"
                            : "bg-blue-500/10 text-blue-400"
                          : (isDark ? "bg-white/5 text-slate-500" : "bg-slate-100 text-slate-400")
                      )}>
                        {step.label}
                      </Badge>
                      <img
                        src={step.image}
                        alt={step.label}
                        className={cn("w-44 h-44 object-contain rounded-lg mb-1", !isReached && "grayscale opacity-30")}
                      />
                    </div>
                  );
                })}
              </div>

              {/* Progress bar with dots */}
              <div className="relative flex items-center mx-5 my-4">
                {/* Background line */}
                <div className={cn("absolute inset-x-0 h-1 rounded-full", isDark ? "bg-white/10" : "bg-slate-200")} />
                {/* Active line */}
                <div
                  className="absolute left-0 h-1 rounded-full bg-gradient-to-r from-blue-500 to-cyan-400 transition-all duration-500"
                  style={{ width: `${currentIdx >= 0 ? (currentIdx / (visibleSteps.length - 1)) * 100 : 0}%` }}
                />
                {/* Dots */}
                {visibleSteps.map((step, i) => {
                  const isReached = i <= currentIdx;
                  const isCurrent = i === currentIdx;
                  return (
                    <div
                      key={step.key}
                      className="flex-1 flex justify-center relative z-10"
                      style={i === 0 ? { flex: 0 } : i === visibleSteps.length - 1 ? { flex: 0 } : {}}
                    >
                      <div className={cn(
                        "w-4 h-4 rounded-full border-2 transition-all",
                        isReached
                          ? "bg-gradient-to-br from-amber-400 to-orange-500 border-amber-400 shadow-lg shadow-amber-500/30"
                          : isDark ? "bg-slate-800 border-slate-600" : "bg-white border-slate-300",
                        isCurrent && "ring-4 ring-emerald-500/20"
                      )} />
                    </div>
                  );
                })}
              </div>

              {/* Details row below dots */}
              <div className="flex" style={{ paddingLeft: "20px", paddingRight: "20px" }}>
                {visibleSteps.map((step, i) => {
                  const isReached = i <= currentIdx;
                  const isCurrent = i === currentIdx;
                  const histEntry = statusHistory?.find((h) => h.status === step.key);
                  const timestamp = histEntry?.created_at || null;

                  return (
                    <div key={step.key} className="flex-1 text-center px-1">
                      {isCurrent && (
                        <p className={cn("text-[10px] font-medium flex items-center justify-center gap-1 mb-1", "text-emerald-400")}>
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                          Etapa atual
                        </p>
                      )}
                      {timestamp && (
                        <p className={cn("text-[10px] mb-1 flex items-center justify-center gap-0.5", theme.textSecondary)}>
                          <Clock className="h-2.5 w-2.5" />
                          {formatDate(timestamp)}
                        </p>
                      )}
                      {(histEntry as any)?._user_name && (
                        <p className={cn("text-[10px] mb-1 flex items-center justify-center gap-0.5", theme.textSecondary)}>
                          <User className="h-2.5 w-2.5" />
                          {(histEntry as any)._user_name}
                        </p>
                      )}
                      {histEntry?.observacao && (
                        <p className={cn("text-[10px]", theme.textSecondary)}>• {histEntry.observacao}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Advance status - discrete */}
        {canAdvanceStep(nextStatus) && nextStatus && (
          <div className="flex items-center gap-2 justify-end">
            <Input
              placeholder="Observação (opcional)"
              value={statusObservacao}
              onChange={(e) => setStatusObservacao(e.target.value)}
              className={cn("max-w-xs text-xs h-8", theme.inputBg, theme.border, theme.textPrimary)}
            />
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                if (nextStatus === "recebido") {
                  // Open receiving dialog instead of directly advancing
                  setReceivingPurchase(purchase);
                  setReceivingDialogOpen(true);
                } else {
                  updateStatusMutation.mutate({ purchaseId: purchase.id, newStatus: nextStatus });
                }
              }}
              disabled={updateStatusMutation.isPending}
              className={cn("text-xs gap-1.5 h-8", isDark ? "text-slate-400 hover:text-white hover:bg-white/10" : "text-muted-foreground hover:text-foreground")}
            >
              Avançar para {STATUS_CONFIG[nextStatus]?.label}
              <ArrowRight className="h-3 w-3" />
            </Button>
          </div>
        )}

        {/* Receiving Dialog */}
        {receivingPurchase && (
          <PurchaseReceivingDialog
            open={receivingDialogOpen}
            onOpenChange={(open) => {
              setReceivingDialogOpen(open);
              if (!open) setReceivingPurchase(null);
            }}
            purchase={receivingPurchase}
            onComplete={() => {
              // After receiving, advance status to recebido
              updateStatusMutation.mutate({
                purchaseId: receivingPurchase.id,
                newStatus: "recebido",
              });
              setReceivingPurchase(null);
            }}
          />
        )}

        {/* Details section */}
        <div>
          <div className="p-4 space-y-2 text-xs">
            <h3 className={cn("text-sm font-semibold mb-2", theme.textPrimary)}>Detalhes da Compra</h3>
            <p className={theme.textSecondary}>📦 Tipo: <span className={theme.textPrimary}>{purchase.tipo === "importacao" ? "Importação" : "Nacional"}</span></p>
            {purchase.bl_number && (
              <p className={theme.textSecondary}>📄 BL: <span className={theme.textPrimary}>{purchase.bl_number}</span></p>
            )}
            {purchase.packing_list_number && (
              <p className={theme.textSecondary}>📄 Packing: <span className={theme.textPrimary}>{purchase.packing_list_number}</span></p>
            )}
            {purchase.previsao_chegada && (
              <p className={theme.textSecondary}>📅 Previsão: <span className={theme.textPrimary}>{format(new Date(purchase.previsao_chegada), "dd/MM/yyyy", { locale: ptBR })}</span></p>
            )}
            {statusHistory && statusHistory.length > 0 && (
              <div className={cn("pt-3 mt-3 border-t border-dashed", isDark ? "border-white/10" : "border-slate-200")}>
                <p className={cn("text-[10px] uppercase font-semibold mb-1 tracking-wide", theme.textSecondary)}>Histórico</p>
                {statusHistory.map((h, i) => {
                  const conf = STATUS_CONFIG[h.status];
                  return (
                    <div key={h.id || i} className={cn("flex items-center gap-2 py-0.5", theme.textSecondary)}>
                      <Clock className="h-2.5 w-2.5" />
                      <span>{formatDate(h.created_at)}</span>
                      <span>→</span>
                      <span className={theme.textPrimary}>{conf?.label || h.status}</span>
                      {h.observacao && <span>({h.observacao})</span>}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ── CARDS GRID VIEW ──
  return (
    <div className="space-y-4">
      {/* Grid */}
      {isLoading ? (
        <p className={cn("text-center py-12", theme.textSecondary)}>{t.loading}</p>
      ) : filteredPurchases.length === 0 ? (
        <Card className={theme.cardClass}>
          <CardContent className="py-12 text-center">
            <ShoppingBag className={cn("h-12 w-12 mx-auto mb-3", theme.textSecondary)} />
            <p className={cn("text-sm", theme.textSecondary)}>
              {purchases?.length === 0 ? "Nenhuma compra encontrada." : "Nenhum resultado para a busca."}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredPurchases.map((purchase) => {
            const statusConf = STATUS_CONFIG[purchase.status] || { label: purchase.status, color: "bg-slate-500" };
            const isCompleted = purchase.status === "recebido";
            return (
              <button
                key={purchase.id}
                onClick={() => setSelectedPurchase(purchase)}
                className={cn(
                  "rounded-2xl border-2 p-5 text-left transition-all hover:scale-[1.02] hover:shadow-lg",
                  isDark
                    ? "bg-[#0a0a0a] border-white/15 hover:border-[#1e3a5f] hover:shadow-[#1e3a5f]/10"
                    : "bg-white border-slate-200 hover:border-[#1e3a5f] hover:shadow-slate-200"
                )}
              >
                <div className="flex items-center gap-3 mb-3">
                  <div className={cn(
                    "w-12 h-12 rounded-full shrink-0 flex items-center justify-center overflow-hidden",
                    isDark ? "bg-[#1e3a5f]" : "bg-[#1e3a5f]/10"
                  )}>
                    <img
                      src={PURCHASE_STEPS.find(s => s.key === purchase.status)?.image || imgPedidoFeito}
                      alt=""
                      className="w-10 h-10 object-contain"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className={cn("text-base font-bold leading-tight truncate", theme.textPrimary)}>
                      {purchase.supplier_name || "Fornecedor"}
                    </p>
                    <p className={cn("text-sm truncate", theme.textSecondary)}>
                      {purchase.tipo === "importacao" ? "Importação" : "Nacional"}
                    </p>
                  </div>
                </div>

                <div className={cn("flex items-center justify-between mt-2 pt-3 border-t text-xs", isDark ? "border-white/10" : "border-slate-100")}>
                  <Badge className={cn(
                    "text-[10px] border-0",
                    isCompleted
                      ? "bg-emerald-500/20 text-emerald-500"
                      : "bg-amber-500/20 text-amber-400"
                  )}>
                    {statusConf.label}
                  </Badge>
                  <span className={cn("font-semibold", theme.textPrimary)}>
                    R$ {Number(purchase.total).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default PurchaseLogisticsTab;
