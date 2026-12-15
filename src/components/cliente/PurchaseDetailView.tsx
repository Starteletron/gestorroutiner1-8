import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useLanguage } from "@/contexts/LanguageContext";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Separator } from "@/components/ui/separator";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  ArrowLeft, Package, Clock, AlertTriangle, CheckCircle2, Link2, Link2Off, Pencil, Search, Ship, ShoppingBag, Truck, Camera, X,
} from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { useMediaViewer } from "@/components/ui/MediaViewer";

const STATUS_CONFIG: Record<string, { label: string; color: string }> = {
  pedido_feito: { label: "Pedido feito", color: "bg-slate-500" },
  despachado: { label: "Despachado", color: "bg-blue-500" },
  logistica_internacional: { label: "Logística Internacional", color: "bg-indigo-500" },
  desembaraco_aduaneiro: { label: "Desembaraço", color: "bg-purple-500" },
  desembaracado: { label: "Desembaraçado", color: "bg-amber-500" },
  logistica_domestica: { label: "Logística Doméstica", color: "bg-orange-500" },
  recebido: { label: "Recebido", color: "bg-emerald-500" },
};

interface PurchaseDetailViewProps {
  purchase: any;
  onBack: () => void;
  canWrite: boolean;
}

const PurchaseDetailView = ({ purchase, onBack, canWrite }: PurchaseDetailViewProps) => {
  const { user } = useAuth();
  const { isDark, theme } = useClientThemeClasses();
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const { openMedia } = useMediaViewer();
  const [linkingItemId, setLinkingItemId] = useState<string | null>(null);
  const [selectedProductId, setSelectedProductId] = useState<string>("");
  const [productSearch, setProductSearch] = usePersistentFilter<string>("PurchaseDetailView:productSearch", "");

  const { data: items, isLoading: itemsLoading } = useQuery({
    queryKey: ["purchase-items", purchase.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("purchase_items")
        .select("*")
        .eq("purchase_id", purchase.id)
        .order("created_at");
      if (error) throw error;
      return data;
    },
    enabled: !!purchase.id,
  });

  const { data: products } = useQuery({
    queryKey: ["company-products-for-link", purchase.company_id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("products")
        .select("id, name, sku, stock_quantity")
        .eq("company_id", purchase.company_id)
        .eq("is_service", false)
        .eq("active", true)
        .order("name");
      if (error) throw error;
      return data;
    },
    enabled: !!purchase.company_id,
  });

  const { data: statusHistory } = useQuery({
    queryKey: ["purchase-status-history", purchase.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("purchase_status_history")
        .select("*")
        .eq("purchase_id", purchase.id)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data;
    },
    enabled: !!purchase.id,
  });

  const { data: receivingRecords } = useQuery({
    queryKey: ["purchase-receiving", purchase.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("purchase_receiving")
        .select("*")
        .eq("purchase_id", purchase.id)
        .order("created_at");
      if (error) throw error;

      // Fetch user names
      const userIds = [...new Set(data?.map((r: any) => r.recebido_por).filter(Boolean) as string[])];
      let userMap: Record<string, string> = {};
      if (userIds.length > 0) {
        const { data: profiles } = await supabase.from("profiles").select("id, full_name").in("id", userIds);
        profiles?.forEach(p => { userMap[p.id] = p.full_name || ""; });
      }
      return data?.map((r: any) => ({ ...r, _user_name: r.recebido_por ? userMap[r.recebido_por] || null : null })) || [];
    },
    enabled: !!purchase.id,
  });

  const [previewPhoto, setPreviewPhoto] = useState<string | null>(null);

  const linkProductMutation = useMutation({
    mutationFn: async ({ itemId, productId }: { itemId: string; productId: string }) => {
      const product = products?.find(p => p.id === productId);
      const { error } = await supabase
        .from("purchase_items")
        .update({ product_id: productId, product_name: product?.name || undefined })
        .eq("id", itemId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Produto vinculado ao estoque!");
      setLinkingItemId(null);
      setSelectedProductId("");
      setProductSearch("");
      queryClient.invalidateQueries({ queryKey: ["purchase-items", purchase.id] });
    },
    onError: (err: any) => toast.error(err.message),
  });

  const unlinkProductMutation = useMutation({
    mutationFn: async (itemId: string) => {
      const { error } = await supabase
        .from("purchase_items")
        .update({ product_id: null })
        .eq("id", itemId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Vínculo removido");
      queryClient.invalidateQueries({ queryKey: ["purchase-items", purchase.id] });
    },
    onError: (err: any) => toast.error(err.message),
  });

  const startLinking = (itemId: string, currentProductId?: string | null) => {
    setLinkingItemId(itemId);
    setSelectedProductId(currentProductId || "");
    setProductSearch("");
  };

  const filteredProducts = (products || []).filter((p: any) => {
    if (!productSearch.trim()) return true;
    const q = productSearch.toLowerCase();
    return (
      (p.name || "").toLowerCase().includes(q) ||
      (p.sku || "").toLowerCase().includes(q) ||
      (p.barcode || "").toLowerCase().includes(q)
    );
  }).slice(0, 50);

  const statusConf = STATUS_CONFIG[purchase.status] || { label: purchase.status, color: "bg-slate-500" };
  const isImport = purchase.tipo === "importacao";
  const unlinkedItems = items?.filter(i => !i.product_id) || [];

  return (
    <div className="space-y-5">
      {/* Back + Header */}
      <div className="flex items-center gap-3">
        <button
          onClick={onBack}
          className={cn(
            "flex items-center gap-1.5 text-sm font-medium px-3 py-2 rounded-lg transition-colors",
            isDark ? "text-slate-300 hover:bg-white/10" : "text-slate-600 hover:bg-slate-100"
          )}
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar
        </button>
      </div>

      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className={cn("text-xl font-bold", theme.textPrimary)}>
            {purchase.supplier_name || "Pedido de Compra"}
          </h2>
          <div className={cn("flex items-center gap-3 text-sm mt-1 flex-wrap", theme.textSecondary)}>
            <span className="flex items-center gap-1">
              {isImport ? <><Ship className="h-3.5 w-3.5" /> Importação</> : <><ShoppingBag className="h-3.5 w-3.5" /> Nacional</>}
            </span>
            {purchase.invoice_number && (
              (purchase as any).nota_url ? (
                <button
                  type="button"
                  onClick={() => openMedia((purchase as any).nota_url)}
                  className="text-primary hover:underline"
                >
                  NF: {purchase.invoice_number}
                </button>
              ) : <span>NF: {purchase.invoice_number}</span>
            )}
            {purchase.data_pedido && (
              <span>{format(new Date(purchase.data_pedido), "dd/MM/yyyy")}</span>
            )}
            <span className="font-semibold">R$ {Number(purchase.total).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</span>
          </div>
        </div>
        <Badge className={cn(statusConf.color, "text-white text-xs border-0")}>{statusConf.label}</Badge>
      </div>

      {/* Unlinked items alert */}
      {unlinkedItems.length > 0 && (
        <div className={cn(
          "p-3 rounded-lg border flex items-start gap-3",
          isDark ? "bg-amber-500/10 border-amber-500/30" : "bg-amber-50 border-amber-200"
        )}>
          <AlertTriangle className={cn("h-5 w-5 shrink-0 mt-0.5", isDark ? "text-amber-400" : "text-amber-600")} />
          <div>
            <p className={cn("text-sm font-medium", isDark ? "text-amber-300" : "text-amber-800")}>
              {unlinkedItems.length} produto{unlinkedItems.length > 1 ? "s" : ""} sem vínculo com o estoque
            </p>
            <p className={cn("text-xs mt-0.5", isDark ? "text-amber-400/70" : "text-amber-700/70")}>
              Vincule ao produto cadastrado para que a entrada no estoque funcione corretamente.
            </p>
          </div>
        </div>
      )}

      {purchase.status === "recebido" && (
        <div className={cn("flex items-center gap-2 p-3 rounded-lg", isDark ? "bg-emerald-500/10" : "bg-emerald-50")}>
          <CheckCircle2 className="h-5 w-5 text-emerald-500" />
          <span className={cn("text-sm font-medium", isDark ? "text-emerald-400" : "text-emerald-700")}>
            Pedido recebido — estoque atualizado automaticamente
          </span>
        </div>
      )}

      {/* Products table */}
      <div>
        <h3 className={cn("text-sm font-semibold mb-3 flex items-center gap-2", theme.textPrimary)}>
          <Package className="h-4 w-4" /> Produtos do Pedido
        </h3>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className={cn(isDark && "border-white/10")}>
                <TableHead className={cn("text-xs", theme.textSecondary)}>Produto</TableHead>
                <TableHead className={cn("text-xs", theme.textSecondary)}>Código</TableHead>
                <TableHead className={cn("text-xs", theme.textSecondary)}>NCM</TableHead>
                <TableHead className={cn("text-xs", theme.textSecondary)}>CFOP</TableHead>
                <TableHead className={cn("text-xs", theme.textSecondary)}>CEST</TableHead>
                <TableHead className={cn("text-xs", theme.textSecondary)}>Vínculo Estoque</TableHead>
                <TableHead className={cn("text-xs text-right", theme.textSecondary)}>Qtd</TableHead>
                <TableHead className={cn("text-xs text-right", theme.textSecondary)}>Custo Unit.</TableHead>
                <TableHead className={cn("text-xs text-right", theme.textSecondary)}>Total</TableHead>
                <TableHead className={cn("text-xs text-right", theme.textSecondary)}>ICMS %</TableHead>
                <TableHead className={cn("text-xs text-right", theme.textSecondary)}>ICMS R$</TableHead>
                {canWrite && <TableHead className="w-10"></TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {itemsLoading ? (
                <TableRow>
                  <TableCell colSpan={canWrite ? 11 : 10} className={cn("text-center py-6", theme.textSecondary)}>Carregando...</TableCell>
                </TableRow>
              ) : items && items.length > 0 ? (
                items.map((item) => {
                  const isUnlinked = !item.product_id;
                  const isLinking = linkingItemId === item.id;
                  const linkedProduct = item.product_id ? products?.find(p => p.id === item.product_id) : null;

                  return (
                    <TableRow
                      key={item.id}
                      className={cn(
                        isDark && "border-white/10",
                        isUnlinked && (isDark ? "bg-amber-500/5" : "bg-amber-50/50")
                      )}
                    >
                      <TableCell>
                        <div className="flex items-center gap-2">
                          {isUnlinked && (
                            <AlertTriangle className={cn("h-3.5 w-3.5 shrink-0", isDark ? "text-amber-400" : "text-amber-500")} />
                          )}
                          <span className={cn("text-sm", theme.textPrimary)}>{item.product_name}</span>
                        </div>
                      </TableCell>
                      <TableCell className={cn("text-xs font-mono", theme.textPrimary)}>{(item as any).sku || "—"}</TableCell>
                      <TableCell className={cn("text-xs font-mono", theme.textPrimary)}>{(item as any).ncm || "—"}</TableCell>
                      <TableCell className={cn("text-xs font-mono", theme.textPrimary)}>{(item as any).cfop || "—"}</TableCell>
                      <TableCell className={cn("text-xs font-mono", theme.textPrimary)}>{(item as any).cest || "—"}</TableCell>
                      <TableCell>
                        {isLinking ? (
                          <div className="min-w-[280px] space-y-1.5">
                            <div className="relative">
                              <Search className={cn("absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5", theme.textSecondary)} />
                              <Input
                                autoFocus
                                value={productSearch}
                                onChange={(e) => setProductSearch(e.target.value)}
                                placeholder="Buscar por nome, SKU ou código de barras..."
                                className={cn("h-8 pl-7 text-xs", theme.inputBg, theme.border, theme.textPrimary)}
                              />
                            </div>
                            <div className={cn(
                              "max-h-52 overflow-y-auto rounded-md border",
                              isDark ? "bg-[#111111] border-white/10" : "bg-white border-slate-200"
                            )}>
                              {filteredProducts.length === 0 ? (
                                <div className={cn("text-xs px-2 py-3 text-center", theme.textSecondary)}>
                                  Nenhum produto encontrado
                                </div>
                              ) : (
                                filteredProducts.map((p: any) => {
                                  const isSel = p.id === selectedProductId;
                                  return (
                                    <button
                                      key={p.id}
                                      type="button"
                                      onClick={() => setSelectedProductId(p.id)}
                                      className={cn(
                                        "w-full text-left px-2 py-1.5 text-xs flex items-center justify-between gap-2 transition-colors",
                                        isSel
                                          ? (isDark ? "bg-emerald-500/20 text-emerald-300" : "bg-emerald-100 text-emerald-800")
                                          : (isDark ? "hover:bg-white/5 text-white" : "hover:bg-slate-100 text-slate-800")
                                      )}
                                    >
                                      <span className="truncate">{p.name}</span>
                                      {p.sku && <span className="font-mono opacity-70 shrink-0">{p.sku}</span>}
                                    </button>
                                  );
                                })
                              )}
                            </div>
                            <div className="flex items-center gap-1 justify-end">
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 text-xs"
                                onClick={() => { setLinkingItemId(null); setSelectedProductId(""); setProductSearch(""); }}
                              >
                                Cancelar
                              </Button>
                              <Button
                                size="sm"
                                className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                                disabled={!selectedProductId || linkProductMutation.isPending}
                                onClick={() => linkProductMutation.mutate({ itemId: item.id, productId: selectedProductId })}
                              >
                                Vincular
                              </Button>
                            </div>
                          </div>
                        ) : linkedProduct ? (
                          <Badge variant="outline" className={cn("text-xs", isDark ? "border-emerald-500/40 text-emerald-400" : "border-emerald-300 text-emerald-700")}>
                            ✓ {linkedProduct.name}
                          </Badge>
                        ) : isUnlinked ? (
                          <span className={cn("text-xs", isDark ? "text-amber-400/70" : "text-amber-600/70")}>
                            Sem vínculo
                          </span>
                        ) : (
                          <span className={cn("text-xs", theme.textSecondary)}>Vinculado</span>
                        )}
                      </TableCell>
                      <TableCell className={cn("text-sm text-right", theme.textPrimary)}>{Number(item.quantity)} {item.unit || "un"}</TableCell>
                      <TableCell className={cn("text-sm text-right", theme.textPrimary)}>R$ {Number(item.unit_cost).toFixed(2)}</TableCell>
                      <TableCell className={cn("text-sm text-right font-medium", theme.accent)}>R$ {Number(item.total).toFixed(2)}</TableCell>
                      <TableCell className={cn("text-sm text-right", theme.textPrimary)}>{Number(item.icms_aliquota || 0)}%</TableCell>
                      <TableCell className={cn("text-sm text-right", theme.textPrimary)}>R$ {Number(item.icms_valor || 0).toFixed(2)}</TableCell>
                      {canWrite && (
                        <TableCell>
                          {!isLinking && (
                            <div className="flex items-center gap-0.5">
                              {isUnlinked ? (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className={cn("h-7 w-7", isDark ? "hover:bg-white/10 text-amber-400" : "text-amber-600 hover:bg-amber-50")}
                                  onClick={() => startLinking(item.id)}
                                  title="Vincular ao estoque"
                                >
                                  <Link2 className="h-3.5 w-3.5" />
                                </Button>
                              ) : (
                                <>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className={cn("h-7 w-7", isDark ? "hover:bg-white/10 text-sky-400" : "text-sky-600 hover:bg-sky-50")}
                                    onClick={() => startLinking(item.id, item.product_id)}
                                    title="Trocar vínculo"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className={cn("h-7 w-7", isDark ? "hover:bg-white/10 text-rose-400" : "text-rose-600 hover:bg-rose-50")}
                                    onClick={() => {
                                      if (confirm("Remover vínculo deste produto com o estoque?")) {
                                        unlinkProductMutation.mutate(item.id);
                                      }
                                    }}
                                    title="Remover vínculo"
                                    disabled={unlinkProductMutation.isPending}
                                  >
                                    <Link2Off className="h-3.5 w-3.5" />
                                  </Button>
                                </>
                              )}
                            </div>
                          )}
                        </TableCell>
                      )}
                    </TableRow>
                  );
                })
              ) : (
                <TableRow>
                  <TableCell colSpan={canWrite ? 11 : 10} className={cn("text-center py-6", theme.textSecondary)}>Nenhum item registrado.</TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Additional info */}
      <Separator className={cn(isDark && "bg-white/10")} />

      <div className={cn("grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm", theme.textSecondary)}>
        {/* Custo Real */}
        {(purchase as any).custo_real != null && Number((purchase as any).custo_real) > 0 && (
          <div>
            <span className="text-xs uppercase tracking-wider opacity-70">Custo Real</span>
            <p className={cn("font-medium", theme.accent)}>R$ {Number((purchase as any).custo_real).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</p>
            {Number(purchase.total) > 0 && Number((purchase as any).custo_real) < Number(purchase.total) && (
              <p className={cn("text-[10px]", isDark ? "text-emerald-400" : "text-emerald-600")}>
                Desconto: R$ {(Number(purchase.total) - Number((purchase as any).custo_real)).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
              </p>
            )}
          </div>
        )}
        {/* ICMS */}
        {(Number((purchase as any).icms_aliquota) > 0 || Number((purchase as any).icms_valor) > 0) && (
          <>
            {Number((purchase as any).icms_aliquota) > 0 && (
              <div>
                <span className="text-xs uppercase tracking-wider opacity-70">ICMS Alíquota</span>
                <p className={cn("font-medium", theme.textPrimary)}>{Number((purchase as any).icms_aliquota)}%</p>
              </div>
            )}
            <div>
              <span className="text-xs uppercase tracking-wider opacity-70">ICMS Valor (Crédito)</span>
              <p className={cn("font-medium", theme.textPrimary)}>R$ {Number((purchase as any).icms_valor).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</p>
            </div>
          </>
        )}
        {isImport && (
          <>
            {purchase.bl_number && (
              <div>
                <span className="text-xs uppercase tracking-wider opacity-70">BL</span>
                <p className={cn("font-medium", theme.textPrimary)}>{purchase.bl_number}</p>
              </div>
            )}
            {purchase.packing_list_number && (
              <div>
                <span className="text-xs uppercase tracking-wider opacity-70">Packing List</span>
                <p className={cn("font-medium", theme.textPrimary)}>{purchase.packing_list_number}</p>
              </div>
            )}
            {purchase.previsao_chegada && (
              <div>
                <span className="text-xs uppercase tracking-wider opacity-70">Previsão de Chegada</span>
                <p className={cn("font-medium", theme.textPrimary)}>
                  {format(new Date(purchase.previsao_chegada), "dd/MM/yyyy")}
                </p>
              </div>
            )}
            {purchase.fornecedor_pais && (
              <div>
                <span className="text-xs uppercase tracking-wider opacity-70">País</span>
                <p className={cn("font-medium", theme.textPrimary)}>{purchase.fornecedor_pais}</p>
              </div>
            )}
          </>
        )}
        {purchase.notes && (
          <div className="sm:col-span-2">
            <span className="text-xs uppercase tracking-wider opacity-70">Observações</span>
            <p className={cn("font-medium", theme.textPrimary)}>{purchase.notes}</p>
          </div>
        )}
        {(purchase as any).informacoes_complementares && (
          <div className="sm:col-span-2">
            <span className="text-xs uppercase tracking-wider opacity-70">Informações Complementares</span>
            <p className={cn("font-medium", theme.textPrimary)}>{(purchase as any).informacoes_complementares}</p>
          </div>
        )}
      </div>

      {/* Receiving Records */}
      {receivingRecords && receivingRecords.length > 0 && (
        <>
          <Separator className={cn(isDark && "bg-white/10")} />
          <div>
            <h3 className={cn("text-sm font-semibold mb-3 flex items-center gap-2", theme.textPrimary)}>
              <Truck className="h-4 w-4" /> Registro de Recebimento
            </h3>
            {receivingRecords[0]?.transportadora && (
              <p className={cn("text-xs mb-2", theme.textSecondary)}>
                Transportadora: <span className={cn("font-medium", theme.textPrimary)}>{receivingRecords[0].transportadora}</span>
              </p>
            )}
            <div className="space-y-2">
              {receivingRecords.map((rec: any) => (
                <div
                  key={rec.id}
                  className={cn(
                    "rounded-lg border p-3 text-xs space-y-1.5",
                    rec.condicao === "com_avaria"
                      ? (isDark ? "border-amber-500/40 bg-amber-500/5" : "border-amber-200 bg-amber-50/50")
                      : (isDark ? "border-white/10 bg-white/[0.02]" : "border-slate-200")
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className={cn("font-medium", theme.textPrimary)}>
                      {items?.find((it: any) => it.id === rec.purchase_item_id)?.product_name || "Produto"}
                    </span>
                    {rec.condicao === "sem_avaria" ? (
                      <Badge className="bg-emerald-500/20 text-emerald-500 text-[10px] border-0">
                        <CheckCircle2 className="h-3 w-3 mr-1" /> Sem avaria
                      </Badge>
                    ) : (
                      <Badge className="bg-amber-500/20 text-amber-500 text-[10px] border-0">
                        <AlertTriangle className="h-3 w-3 mr-1" /> Com avaria
                      </Badge>
                    )}
                  </div>
                  <p className={theme.textSecondary}>
                    Qtd recebida: <span className={theme.textPrimary}>{Number(rec.quantidade_recebida)}</span>
                  </p>
                  <p className={theme.textSecondary}>
                    Data: <span className={theme.textPrimary}>
                      {format(new Date(rec.data_recebimento), "dd/MM/yyyy HH:mm", { locale: ptBR })}
                    </span>
                  </p>
                  {(rec as any)._user_name && (
                    <p className={theme.textSecondary}>
                      Recebido por: <span className={theme.textPrimary}>{(rec as any)._user_name}</span>
                    </p>
                  )}
                  {rec.condicao === "com_avaria" && rec.avaria_descricao && (
                    <p className={cn("pt-1", isDark ? "text-amber-300" : "text-amber-700")}>
                      Avaria: {rec.avaria_descricao}
                    </p>
                  )}
                  {rec.condicao === "com_avaria" && rec.avaria_fotos && rec.avaria_fotos.length > 0 && (
                    <div className="flex gap-2 pt-1 flex-wrap">
                      {rec.avaria_fotos.map((url: string, i: number) => (
                        <img
                          key={i}
                          src={url}
                          alt="Avaria"
                          className="w-14 h-14 rounded object-cover cursor-pointer border border-white/10 hover:opacity-80 transition-opacity"
                          onClick={() => setPreviewPhoto(url)}
                        />
                      ))}
                    </div>
                  )}
                  {rec.serial_numbers && rec.serial_numbers.length > 0 && (
                    <div className="pt-1.5">
                      <p className={cn("text-[10px] font-medium mb-1", theme.textSecondary)}>
                        Números de Série ({rec.serial_numbers.length}):
                      </p>
                      <div className="flex flex-wrap gap-1">
                        {rec.serial_numbers.map((sn: string, idx: number) => (
                          <Badge
                            key={`${rec.id}-sn-${idx}`}
                            variant="outline"
                            className={cn(
                              "text-[10px] font-mono",
                              isDark
                                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400"
                                : "bg-emerald-50 border-emerald-200 text-emerald-700"
                            )}
                          >
                            {sn}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {/* Photo preview */}
      {previewPhoto && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setPreviewPhoto(null)}
        >
          <img src={previewPhoto} alt="Preview" className="max-w-full max-h-full rounded-lg" />
        </div>
      )}

      {/* Status history */}
      {statusHistory && statusHistory.length > 0 && (
        <>
          <Separator className={cn(isDark && "bg-white/10")} />
          <div>
            <h3 className={cn("text-sm font-semibold mb-3 flex items-center gap-2", theme.textPrimary)}>
              <Clock className="h-4 w-4" /> Histórico
            </h3>
            <div className="space-y-1">
              {statusHistory.map((h, i) => {
                const conf = STATUS_CONFIG[h.status];
                return (
                  <div key={h.id || i} className={cn("flex items-center gap-2 text-xs py-1", theme.textSecondary)}>
                    <Clock className="h-3 w-3 shrink-0" />
                    <span>{format(new Date(h.created_at), "dd/MM/yy HH:mm", { locale: ptBR })}</span>
                    <span>→</span>
                    <Badge className={cn(conf?.color || "bg-slate-500", "text-white text-[10px] border-0 h-5")}>
                      {conf?.label || h.status}
                    </Badge>
                    {h.observacao && <span className="italic">({h.observacao})</span>}
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default PurchaseDetailView;
