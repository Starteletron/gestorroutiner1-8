import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useAuth } from "@/contexts/AuthContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useLanguage } from "@/contexts/LanguageContext";
import { useModuleWriteAccess } from "@/hooks/useModuleWriteAccess";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { Truck, MapPin, Clock, CheckCircle, XCircle, Package, Phone, Plus, Pencil, Eye, User, CreditCard, ShoppingBag } from "lucide-react";
import PurchaseLogisticsTab from "@/components/cliente/PurchaseLogisticsTab";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { cn } from "@/lib/utils";
import { ReorderableTabsList } from "@/components/ui/reorderable-tabs-list";

interface Delivery {
  id: string;
  sale_id: string;
  customer_id: string | null;
  driver_id: string | null;
  endereco_rua: string;
  endereco_numero: string | null;
  endereco_complemento: string | null;
  endereco_bairro: string | null;
  endereco_cidade: string | null;
  endereco_uf: string | null;
  endereco_cep: string | null;
  taxa_entrega: number;
  data_prevista: string | null;
  data_entregue: string | null;
  status: string;
  observacoes: string | null;
  retirado_por: string | null;
  created_at: string;
  sales?: { sale_number: number; total: number; customer_name: string | null; payment_method: string; parcelas: number };
  pdv_customers?: { nome: string; telefone: string | null } | null;
  pdv_delivery_drivers?: { nome: string; telefone: string | null } | null;
}

interface Driver {
  id: string;
  nome: string;
  telefone: string | null;
  veiculo_tipo: string | null;
  veiculo_placa: string | null;
  ativo: boolean;
}

interface DeliveryHistory {
  id: string;
  status: string;
  observacao: string | null;
  created_at: string;
}

// statusLabels is now a function to support translations
const getStatusLabels = (t: any): Record<string, string> => ({
  pendente: t.awaitingPickup,
  a_caminho: t.onTheWay,
  entregue: t.delivered,
  cancelada: t.cancelled,
});

const statusColors: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  pendente: "secondary",
  a_caminho: "default",
  entregue: "default",
  cancelada: "destructive",
};

const PDVEntregas = () => {
  const { selectedCompany } = useClient();
  const { user, roles } = useAuth();
  const isClientAdmin = roles.includes("cliente_admin");
  const { isDark, theme } = useClientThemeClasses();
  const { t } = useLanguage();
  const { canWrite } = useModuleWriteAccess();
  const canManageDeliveries = canWrite("pdv_entregas") || canWrite("pdv");
  const queryClient = useQueryClient();
  const statusLabels = getStatusLabels(t);
  const [activeTab, setActiveTab] = useState("entregas");
  const [driverDialogOpen, setDriverDialogOpen] = useState(false);
  const [detailDialogOpen, setDetailDialogOpen] = useState(false);
  const [selectedDelivery, setSelectedDelivery] = useState<Delivery | null>(null);
  const [editingDriver, setEditingDriver] = useState<Driver | null>(null);
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);
  const [driverForm, setDriverForm] = useState({
    nome: "",
    telefone: "",
    veiculo_tipo: "",
    veiculo_placa: "",
  });
  const [statusFilter, setStatusFilter] = usePersistentFilter("PDVEntregas:statusFilter", "all");
  const [newStatus, setNewStatus] = useState("");
  const [statusObservacao, setStatusObservacao] = useState("");

  const { data: deliveries, isLoading } = useQuery({
    queryKey: ["pdv-deliveries", selectedCompany?.id, statusFilter],
    queryFn: async () => {
      let query = supabase
        .from("pdv_deliveries")
        .select(`
          *,
          sales (sale_number, total, customer_name, payment_method, parcelas),
          pdv_customers (nome, telefone),
          pdv_delivery_drivers (nome, telefone)
        `)
        .eq("company_id", selectedCompany!.id)
        .order("created_at", { ascending: false });

      if (statusFilter !== "all") {
        query = query.eq("status", statusFilter);
      }

      const { data, error } = await query;
      if (error) throw error;
      return data as Delivery[];
    },
    enabled: !!selectedCompany?.id,
  });

  const { data: drivers } = useQuery({
    queryKey: ["pdv-drivers", selectedCompany?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("pdv_delivery_drivers")
        .select("*")
        .eq("company_id", selectedCompany!.id)
        .eq("ativo", true)
        .order("nome");

      if (error) throw error;
      return data as Driver[];
    },
    enabled: !!selectedCompany?.id,
  });

  const { data: deliveryHistory } = useQuery({
    queryKey: ["pdv-delivery-history", selectedDelivery?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("pdv_delivery_history")
        .select("*")
        .eq("delivery_id", selectedDelivery!.id)
        .order("created_at", { ascending: false });

      if (error) throw error;
      return data as DeliveryHistory[];
    },
    enabled: !!selectedDelivery?.id,
  });

  // Fetch sale items for selected delivery
  const { data: saleItems } = useQuery({
    queryKey: ["pdv-delivery-sale-items", selectedDelivery?.sale_id],
    queryFn: async () => {
      if (!selectedDelivery?.sale_id) return [];
      const { data, error } = await supabase
        .from("sale_items")
        .select("id, product_id, product_name, quantity, unit_price, total, kit_instance_id")
        .eq("sale_id", selectedDelivery.sale_id);
      if (error) throw error;
      return data || [];
    },
    enabled: !!selectedDelivery?.sale_id,
  });

  // Fetch kit instance details for items that have kit_instance_id
  const kitInstanceIds = saleItems?.filter(i => i.kit_instance_id).map(i => i.kit_instance_id!) || [];
  const { data: kitDetails } = useQuery({
    queryKey: ["pdv-delivery-kit-details", kitInstanceIds],
    queryFn: async () => {
      if (kitInstanceIds.length === 0) return [];
      const { data, error } = await supabase
        .from("kit_instances")
        .select(`
          id, name, serial_number,
          product_kits (name, product_kit_items (quantity, product_id, products (id, name))),
          kit_instance_serials (product_id, product_serial_numbers (serial_number))
        `)
        .in("id", kitInstanceIds);
      if (error) throw error;
      return data || [];
    },
    enabled: kitInstanceIds.length > 0,
  });

  const saveDriverMutation = useMutation({
    mutationFn: async (data: typeof driverForm) => {
      const payload = {
        nome: data.nome,
        telefone: data.telefone || null,
        veiculo_tipo: data.veiculo_tipo || null,
        veiculo_placa: data.veiculo_placa || null,
      };

      if (editingDriver) {
        const { error } = await supabase
          .from("pdv_delivery_drivers")
          .update(payload)
          .eq("id", editingDriver.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("pdv_delivery_drivers")
          .insert({ ...payload, company_id: selectedCompany!.id });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["pdv-drivers"] });
      toast.success(editingDriver ? "Entregador atualizado!" : "Entregador cadastrado!");
      resetDriverForm();
    },
    onError: () => {
      toast.error("Erro ao salvar entregador");
    },
  });


  const updateSalePaymentMutation = useMutation({
    mutationFn: async ({ saleId, paymentMethod, previousMethod }: { saleId: string; paymentMethod: string; previousMethod: string }) => {
      // Update payment method on the sale
      const { error } = await supabase
        .from("sales")
        .update({ payment_method: paymentMethod })
        .eq("id", saleId);
      if (error) throw error;

      // If changing TO emprestimo, create a merchandise_loans record
      if (paymentMethod === "emprestimo" && previousMethod !== "emprestimo") {
        // Get sale details
        const { data: sale } = await supabase
          .from("sales")
          .select("customer_name, customer_document, company_id")
          .eq("id", saleId)
          .single();

        if (sale) {
          const { data: loan, error: loanError } = await supabase
            .from("merchandise_loans")
            .insert({
              company_id: sale.company_id,
              sale_id: saleId,
              customer_name: sale.customer_name || null,
              customer_document: sale.customer_document || null,
              status: "emprestado",
            })
            .select()
            .single();

          if (loanError) throw loanError;

          // Get sale items and create loan items
          const { data: items } = await supabase
            .from("sale_items")
            .select("product_id, quantity")
            .eq("sale_id", saleId);

          if (items && items.length > 0) {
            const loanItems = items.map((item: any) => ({
              loan_id: loan.id,
              product_id: item.product_id,
              quantity: item.quantity,
            }));
            const { error: itemsError } = await supabase
              .from("merchandise_loan_items")
              .insert(loanItems);
            if (itemsError) throw itemsError;
          }
        }
      }

      // If changing FROM emprestimo to another method, remove the loan record
      if (previousMethod === "emprestimo" && paymentMethod !== "emprestimo") {
        // Find and delete the loan linked to this sale
        const { data: existingLoan } = await supabase
          .from("merchandise_loans")
          .select("id")
          .eq("sale_id", saleId)
          .eq("status", "emprestado")
          .maybeSingle();

        if (existingLoan) {
          // Delete loan items first
          await supabase
            .from("merchandise_loan_items")
            .delete()
            .eq("loan_id", existingLoan.id);
          // Delete the loan
          await supabase
            .from("merchandise_loans")
            .delete()
            .eq("id", existingLoan.id);
        }
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["pdv-deliveries"] });
      queryClient.invalidateQueries({ queryKey: ["merchandise-loans"] });
      toast.success("Forma de pagamento atualizada!");
    },
    onError: (err: any) => {
      toast.error("Erro ao atualizar pagamento: " + err.message);
    },
  });


  const updateDeliveryMutation = useMutation({
    mutationFn: async ({ id, status, driver_id, sale_id }: { id: string; status?: string; driver_id?: string; sale_id?: string }) => {
      const updates: Record<string, unknown> = {};
      if (status) {
        updates.status = status;
        if (status === "entregue") {
          updates.data_entregue = new Date().toISOString();
        }
      }
      if (driver_id !== undefined) {
        updates.driver_id = driver_id || null;
      }

      const { error } = await supabase
        .from("pdv_deliveries")
        .update(updates as any)
        .eq("id", id);
      if (error) throw error;

      // When marking as "a_caminho", product leaves warehouse - deduct stock
      if (status === "a_caminho" && sale_id) {
        const { data: saleItems, error: itemsError } = await supabase
          .from("sale_items")
          .select("product_id, quantity, products(is_service)")
          .eq("sale_id", sale_id);

        if (itemsError) throw itemsError;

        const stockMovements = (saleItems || [])
          .filter((item: any) => !item.products?.is_service)
          .map((item: any) => ({
            company_id: selectedCompany!.id,
            product_id: item.product_id,
            type: "venda" as const,
            quantity: -item.quantity,
            reference_id: sale_id,
            created_by: user?.id,
          }));

        if (stockMovements.length > 0) {
          const { error: stockError } = await supabase
            .from("stock_movements")
            .insert(stockMovements);
          if (stockError) throw stockError;
        }
      }

      // Adicionar histórico
      if (status) {
        await supabase.from("pdv_delivery_history").insert({
          delivery_id: id,
          status,
          observacao: statusObservacao || null,
        });
      }

      return { status, driver_id };
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["pdv-deliveries"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-delivery-history"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-products"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-products-stock"] });
      toast.success("Entrega atualizada!");
      setNewStatus("");
      setStatusObservacao("");
      // Update selectedDelivery state so UI reflects the change immediately
      if (selectedDelivery) {
        setSelectedDelivery({
          ...selectedDelivery,
          ...(result.status ? { status: result.status } : {}),
          ...(result.driver_id !== undefined ? { driver_id: result.driver_id || null } : {}),
        });
      }
    },
    onError: () => {
      toast.error("Erro ao atualizar entrega");
    },
  });

  // Cancel sale mutation - reverses stock and reassembles kits
  const cancelSaleMutation = useMutation({
    mutationFn: async ({ deliveryId, saleId, deliveryStatus }: { deliveryId: string; saleId: string; deliveryStatus: string }) => {
      // If delivery was "a_caminho" or "entregue", stock was already deducted - need to reverse
      if (deliveryStatus === "a_caminho" || deliveryStatus === "entregue") {
        // Get sale items with kit info
        const { data: saleItems, error: itemsError } = await supabase
          .from("sale_items")
          .select("product_id, quantity, kit_instance_id, products(is_service)")
          .eq("sale_id", saleId);
        if (itemsError) throw itemsError;

        // Reverse stock movements for non-service items
        const stockReversals = (saleItems || [])
          .filter((item: any) => !item.products?.is_service)
          .map((item: any) => ({
            company_id: selectedCompany!.id,
            product_id: item.product_id,
            type: "entrada" as const,
            quantity: item.quantity,
            notes: "Cancelamento de venda - estoque devolvido",
            reference_id: saleId,
            created_by: user?.id,
          }));

        if (stockReversals.length > 0) {
          const { error: stockError } = await supabase
            .from("stock_movements")
            .insert(stockReversals);
          if (stockError) throw stockError;
        }
      }

      // Check for kit instances that need reassembly
      const { data: kitSaleItems } = await supabase
        .from("sale_items")
        .select("kit_instance_id")
        .eq("sale_id", saleId)
        .not("kit_instance_id", "is", null);

      // Reassemble any kits
      for (const item of (kitSaleItems || [])) {
        if (item.kit_instance_id) {
          if (deliveryStatus === "a_caminho" || deliveryStatus === "entregue") {
            // Stock was already deducted during transit - we need to restore component stock
            // The "entrada" reversal for sale items above already handled product-level stock
            // But for kits, we need to also reverse the kit disassembly
            const { data: kitInstance } = await supabase
              .from("kit_instances")
              .select("id, kit_id, product_kits(product_kit_items(product_id, quantity), name)")
              .eq("id", item.kit_instance_id)
              .single();

            if (kitInstance) {
              const kitItems = (kitInstance.product_kits as any)?.product_kit_items || [];
              
              // Re-deduct components from free stock (back into the kit)
              for (const ki of kitItems) {
                await supabase.from("stock_movements").insert({
                  company_id: selectedCompany!.id,
                  product_id: ki.product_id,
                  type: "saida",
                  quantity: ki.quantity,
                  notes: `${t.kitReassemblyNote}: ${(kitInstance.product_kits as any)?.name || "Kit"}`,
                  created_by: user?.id,
                });
              }
            }
          }
          // else: delivery was "pendente" - stock was never affected, just reassemble

          // Set kit instance back to "montado"
          await supabase
            .from("kit_instances")
            .update({ status: "montado", disassembled_at: null })
            .eq("id", item.kit_instance_id);
        }
      }

      // Update delivery status to cancelada
      const { error: deliveryError } = await supabase
        .from("pdv_deliveries")
        .update({ status: "cancelada" })
        .eq("id", deliveryId);
      if (deliveryError) throw deliveryError;

      // Update sale status to cancelada
      const { data: saleData, error: saleError } = await supabase
        .from("sales")
        .update({ status: "cancelada" })
        .eq("id", saleId)
        .select("notes, customer_id")
        .maybeSingle();
      if (saleError) throw saleError;

      const orderNumberMatch = saleData?.notes?.match(/Pedido Site #(\d+)/i);
      if (orderNumberMatch?.[1] && saleData?.customer_id) {
        const { data: anchorOrder } = await supabase
          .from("store_orders")
          .select("created_at")
          .eq("company_id", selectedCompany!.id)
          .eq("customer_id", saleData.customer_id)
          .eq("order_number", orderNumberMatch[1])
          .maybeSingle();

        if (anchorOrder?.created_at) {
          const anchorTime = new Date(anchorOrder.created_at).getTime();
          const { data: relatedOrders } = await supabase
            .from("store_orders")
            .select("id, created_at")
            .eq("company_id", selectedCompany!.id)
            .eq("customer_id", saleData.customer_id)
            .neq("status", "cancelado");

          const relatedOrderIds = (relatedOrders || [])
            .filter((order: any) => Math.abs(new Date(order.created_at).getTime() - anchorTime) < 5000)
            .map((order: any) => order.id);

          if (relatedOrderIds.length > 0) {
            const { error: orderSyncError } = await supabase
              .from("store_orders")
              .update({
                status: "cancelado",
                motivo_cancelamento: "Sincronizado pelo cancelamento da venda",
                updated_at: new Date().toISOString(),
              } as any)
              .in("id", relatedOrderIds);
            if (orderSyncError) throw orderSyncError;
          }
        }
      }

      // Add delivery history
      await supabase.from("pdv_delivery_history").insert({
        delivery_id: deliveryId,
        status: "cancelada",
        observacao: "Venda cancelada - produtos devolvidos ao estoque",
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["pdv-deliveries"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-delivery-history"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-products"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-products-stock"] });
      queryClient.invalidateQueries({ queryKey: ["kit-instances"] });
      queryClient.invalidateQueries({ queryKey: ["stock-movements"] });
      toast.success("Venda cancelada! Produtos devolvidos ao estoque.");
      setDetailDialogOpen(false);
    },
    onError: () => {
      toast.error("Erro ao cancelar venda");
    },
  });

  const resetDriverForm = () => {
    setDriverForm({ nome: "", telefone: "", veiculo_tipo: "", veiculo_placa: "" });
    setEditingDriver(null);
    setDriverDialogOpen(false);
  };

  const handleEditDriver = (driver: Driver) => {
    setEditingDriver(driver);
    setDriverForm({
      nome: driver.nome,
      telefone: driver.telefone || "",
      veiculo_tipo: driver.veiculo_tipo || "",
      veiculo_placa: driver.veiculo_placa || "",
    });
    setDriverDialogOpen(true);
  };

  const handleViewDelivery = (delivery: Delivery) => {
    setSelectedDelivery(delivery);
    setDetailDialogOpen(true);
  };

  const pendingCount = deliveries?.filter((d) => d.status === "pendente").length || 0;
  const inTransitCount = deliveries?.filter((d) => d.status === "a_caminho").length || 0;
  const deliveredCount = deliveries?.filter((d) => d.status === "entregue").length || 0;

  if (!selectedCompany) {
    return (
      <Card className={theme.cardClass}>
        <CardContent className={cn("p-6 text-center", theme.textSecondary)}>
          {t.selectCompanyToManage} {t.deliveries.toLowerCase()}.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <ReorderableTabsList groupKey="PDVEntregas" className={cn(isDark && "bg-[#111111]")}>
           <TabsTrigger value="entregas" className={cn("flex items-center gap-2", isDark && "data-[state=active]:bg-[#1e3a5f] data-[state=active]:text-white")}>
            <Truck className="h-4 w-4" />
            Vendas
            {pendingCount > 0 && (
              <Badge variant="secondary" className={cn("ml-1", isDark && "bg-[#111111] text-white")}>{pendingCount}</Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="compras" className={cn("flex items-center gap-2", isDark && "data-[state=active]:bg-[#1e3a5f] data-[state=active]:text-white")}>
            <ShoppingBag className="h-4 w-4" />
            Compras
          </TabsTrigger>
          <TabsTrigger value="entregadores" className={cn("flex items-center gap-2", isDark && "data-[state=active]:bg-[#1e3a5f] data-[state=active]:text-white")}>
            <Package className="h-4 w-4" />
            {t.deliveryDrivers}
          </TabsTrigger>
        </ReorderableTabsList>

        <TabsContent value="entregas" className="mt-4 space-y-4">
          {/* Resumo */}
          <div className="grid gap-4 md:grid-cols-4">
            <div className="p-4 flex items-center gap-3">
              <div className={cn("p-2 rounded-full", isDark ? "bg-orange-500/20 text-orange-400" : "bg-orange-100 text-orange-600")}>
                <Clock className="h-5 w-5" />
              </div>
              <div>
                <p className={cn("text-2xl font-bold", theme.textPrimary)}>{pendingCount}</p>
                <p className={cn("text-sm", theme.textSecondary)}>{t.pendingDeliveries}</p>
              </div>
            </div>
            <div className="p-4 flex items-center gap-3">
              <div className={cn("p-2 rounded-full", isDark ? "bg-blue-500/20 text-blue-400" : "bg-blue-100 text-blue-600")}>
                <Truck className="h-5 w-5" />
              </div>
              <div>
                <p className={cn("text-2xl font-bold", theme.textPrimary)}>{inTransitCount}</p>
                <p className={cn("text-sm", theme.textSecondary)}>{t.inTransit}</p>
              </div>
            </div>
            <div className="p-4 flex items-center gap-3">
              <div className={cn("p-2 rounded-full", isDark ? "bg-emerald-500/20 text-emerald-400" : "bg-emerald-100 text-emerald-600")}>
                <CheckCircle className="h-5 w-5" />
              </div>
              <div>
                <p className={cn("text-2xl font-bold", theme.textPrimary)}>{deliveredCount}</p>
                <p className={cn("text-sm", theme.textSecondary)}>{t.delivered}</p>
              </div>
            </div>
          </div>

          {/* Filtro */}
          <div className="flex gap-4">
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className={cn("w-48", theme.inputBg, theme.border, theme.textPrimary)}>
                <SelectValue placeholder="Filtrar por status" />
              </SelectTrigger>
              <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                <SelectItem value="all" className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>{t.all}</SelectItem>
                <SelectItem value="pendente" className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>{t.awaitingPickup}</SelectItem>
                <SelectItem value="a_caminho" className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>{t.onTheWay}</SelectItem>
                <SelectItem value="entregue" className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>{t.delivered}</SelectItem>
                <SelectItem value="cancelada" className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>{t.cancelled}</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Lista de entregas */}
          <div>
              {isLoading ? (
                <p className={cn("p-4", theme.textSecondary)}>{t.loading}</p>
              ) : !deliveries?.length ? (
                <p className={cn("p-4 text-center", theme.textSecondary)}>{t.noDeliveries}</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className={cn(isDark && "border-white/10")}>
                      <TableHead className={theme.textSecondary}>{t.saleNumber}</TableHead>
                      <TableHead className={theme.textSecondary}>{t.customer}</TableHead>
                      <TableHead className={theme.textSecondary}>{t.address}</TableHead>
                      <TableHead className={theme.textSecondary}>{t.driver}</TableHead>
                      <TableHead className={theme.textSecondary}>{t.status}</TableHead>
                      <TableHead className={theme.textSecondary}>{t.deliveryFee}</TableHead>
                      <TableHead className="w-[80px]"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {deliveries.map((delivery) => (
                      <TableRow key={delivery.id} className={cn(isDark && "border-white/10", theme.tableRowHover)}>
                        <TableCell className={theme.textPrimary}>
                          #{delivery.sales?.sale_number || "-"}
                        </TableCell>
                        <TableCell className={theme.textPrimary}>
                          {delivery.pdv_customers?.nome || delivery.sales?.customer_name || "-"}
                        </TableCell>
                        <TableCell>
                          <div className={cn("text-sm", theme.textPrimary)}>
                            {delivery.endereco_rua}, {delivery.endereco_numero}
                            {delivery.endereco_bairro && ` - ${delivery.endereco_bairro}`}
                          </div>
                          {delivery.endereco_cidade && (
                            <div className={cn("text-xs", theme.textSecondary)}>
                              {delivery.endereco_cidade}/{delivery.endereco_uf}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className={theme.textPrimary}>
                          {delivery.pdv_delivery_drivers?.nome || (
                            <span className={theme.textSecondary}>{t.notAssigned}</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge variant={statusColors[delivery.status]}>
                            {statusLabels[delivery.status] || delivery.status}
                          </Badge>
                        </TableCell>
                        <TableCell className={theme.accent}>
                          R$ {Number(delivery.taxa_entrega || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                        </TableCell>
                        <TableCell>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleViewDelivery(delivery)}
                            className={cn(isDark && "text-white hover:bg-white/10")}
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
          </div>
        </TabsContent>


        <TabsContent value="compras" className="mt-4">
          <PurchaseLogisticsTab />
        </TabsContent>

        <TabsContent value="entregadores" className="mt-4 space-y-4">
          {canManageDeliveries && (
          <div className="flex justify-end">
            <Dialog open={driverDialogOpen} onOpenChange={setDriverDialogOpen}>
              <DialogTrigger asChild>
                <Button onClick={() => { resetDriverForm(); setDriverDialogOpen(true); }} className={cn(theme.accentBg, "text-white hover:opacity-90")}>
                  <Plus className="h-4 w-4 mr-2" />
                  {t.newDriver}
                </Button>
              </DialogTrigger>
              <DialogContent className={cn(isDark && "bg-[#161b22] border-white/10")}>
                <DialogHeader>
                  <DialogTitle className={theme.textPrimary}>{editingDriver ? t.editDriver : t.newDriver}</DialogTitle>
                </DialogHeader>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!driverForm.nome.trim()) {
                      toast.error("Nome é obrigatório");
                      return;
                    }
                    saveDriverMutation.mutate(driverForm);
                  }}
                  className="space-y-4"
                >
                  <div>
                    <Label className={theme.textSecondary}>Nome *</Label>
                    <Input
                      value={driverForm.nome}
                      onChange={(e) => setDriverForm({ ...driverForm, nome: e.target.value })}
                      required
                      className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                    />
                  </div>
                  <div>
                    <Label className={theme.textSecondary}>Telefone</Label>
                    <Input
                      value={driverForm.telefone}
                      onChange={(e) => setDriverForm({ ...driverForm, telefone: e.target.value })}
                      className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label className={theme.textSecondary}>Tipo de Veículo</Label>
                      <Input
                        value={driverForm.veiculo_tipo}
                        onChange={(e) => setDriverForm({ ...driverForm, veiculo_tipo: e.target.value })}
                        placeholder="Moto, Carro..."
                        className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                      />
                    </div>
                    <div>
                      <Label className={theme.textSecondary}>Placa</Label>
                      <Input
                        value={driverForm.veiculo_placa}
                        onChange={(e) => setDriverForm({ ...driverForm, veiculo_placa: e.target.value })}
                        className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button type="button" variant="outline" onClick={resetDriverForm} className={cn(isDark && "bg-[#111111] border-white/15 text-white hover:bg-[#1e3050]")}>
                      Cancelar
                    </Button>
                    <Button type="submit" disabled={saveDriverMutation.isPending} className={cn(theme.accentBg, "text-white hover:opacity-90")}>
                      Salvar
                    </Button>
                  </div>
                </form>
              </DialogContent>
            </Dialog>
          </div>
          )}

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {drivers?.map((driver) => (
              <Card key={driver.id} className={theme.cardClass}>
                <CardHeader className={cn("pb-2", theme.border, "border-b")}>
                  <div className="flex items-center justify-between">
                    <CardTitle className={cn("text-base flex items-center gap-2", theme.textPrimary)}>
                      <Truck className={cn("h-4 w-4", theme.accent)} />
                      {driver.nome}
                    </CardTitle>
                    {canManageDeliveries && (
                      <Button variant="ghost" size="icon" onClick={() => handleEditDriver(driver)} className={cn(isDark && "text-white hover:bg-white/10")}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="text-sm space-y-1 pt-4">
                  {driver.telefone && (
                    <p className={cn("flex items-center gap-2", theme.textSecondary)}>
                      <Phone className="h-3 w-3" /> {driver.telefone}
                    </p>
                  )}
                  {driver.veiculo_tipo && (
                    <p className={theme.textSecondary}>
                      {driver.veiculo_tipo} {driver.veiculo_placa && `(${driver.veiculo_placa})`}
                    </p>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>
      </Tabs>

      {/* Dialog de detalhes da entrega */}
      <Dialog open={detailDialogOpen} onOpenChange={setDetailDialogOpen}>
        <DialogContent className={cn("max-w-lg p-0 overflow-hidden", isDark ? "bg-[#0d1a2d] border-white/10" : "bg-background border-border")}>
          {selectedDelivery && (
            <>
              {/* Header com gradiente */}
              <div className={cn("px-6 pt-6 pb-4", isDark ? "bg-gradient-to-b from-[#1e3a5f]/60 to-transparent" : "bg-gradient-to-b from-primary/5 to-transparent")}>
                <div className="flex items-start justify-between">
                  <div>
                    <p className={cn("text-xs font-medium uppercase tracking-wider mb-1", theme.textSecondary)}>Entrega</p>
                    <h2 className={cn("text-xl font-bold", theme.textPrimary)}>
                      Venda #{selectedDelivery.sales?.sale_number}
                    </h2>
                  </div>
                  <Badge
                    className={cn(
                      "text-xs font-semibold px-3 py-1 rounded-full border-0",
                      selectedDelivery.status === "pendente" && (isDark ? "bg-amber-500/20 text-amber-400" : "bg-amber-100 text-amber-700"),
                      selectedDelivery.status === "a_caminho" && (isDark ? "bg-blue-500/20 text-blue-400" : "bg-blue-100 text-blue-700"),
                      selectedDelivery.status === "entregue" && (isDark ? "bg-emerald-500/20 text-emerald-400" : "bg-emerald-100 text-emerald-700"),
                      selectedDelivery.status === "cancelada" && (isDark ? "bg-red-500/20 text-red-400" : "bg-red-100 text-red-700"),
                    )}
                  >
                    {statusLabels[selectedDelivery.status]}
                  </Badge>
                </div>
              </div>

              <div className="px-6 pb-6 space-y-5 max-h-[70vh] overflow-y-auto">
                {/* Endereço */}
                <div className={cn("flex items-start gap-3 p-3 rounded-xl", isDark ? "bg-[#111111]/60" : "bg-muted/50")}>
                  <div className={cn("p-2 rounded-lg shrink-0", isDark ? "bg-[#1e3a5f]" : "bg-primary/10")}>
                    <MapPin className={cn("h-4 w-4", isDark ? "text-blue-400" : "text-primary")} />
                  </div>
                  <div>
                    <p className={cn("text-sm font-medium", theme.textPrimary)}>
                      {selectedDelivery.endereco_rua}, {selectedDelivery.endereco_numero}
                      {selectedDelivery.endereco_complemento && ` - ${selectedDelivery.endereco_complemento}`}
                    </p>
                    <p className={cn("text-xs mt-0.5", theme.textSecondary)}>
                      {selectedDelivery.endereco_bairro && `${selectedDelivery.endereco_bairro} - `}
                      {selectedDelivery.endereco_cidade && `${selectedDelivery.endereco_cidade}`}
                      {selectedDelivery.endereco_uf && `/${selectedDelivery.endereco_uf}`}
                    </p>
                  </div>
                </div>

                {/* Itens da venda */}
                {saleItems && saleItems.length > 0 && (
                  <div>
                    <p className={cn("text-xs font-semibold uppercase tracking-wider mb-3", theme.textSecondary)}>
                      Itens ({saleItems.length})
                    </p>
                    <div className="space-y-2">
                      {saleItems.map((item) => {
                        const kitInfo = kitDetails?.find(k => k.id === item.kit_instance_id);
                        const isKit = !!item.kit_instance_id;
                        return (
                          <div
                            key={item.id}
                            className={cn(
                              "p-3 rounded-xl transition-colors",
                              isDark ? "bg-[#111111]/40 hover:bg-[#111111]/60" : "bg-muted/30 hover:bg-muted/50"
                            )}
                          >
                            <div className="flex items-center justify-between gap-3">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className={cn(
                                  "w-8 h-8 rounded-lg flex items-center justify-center shrink-0 text-sm",
                                  isKit
                                    ? (isDark ? "bg-purple-500/20" : "bg-purple-100")
                                    : (isDark ? "bg-[#1e3a5f]" : "bg-primary/10")
                                )}>
                                  {isKit ? "🧰" : <Package className={cn("h-3.5 w-3.5", isDark ? "text-blue-400" : "text-primary")} />}
                                </div>
                                <div className="min-w-0">
                                  <p className={cn("text-sm font-medium", theme.textPrimary)}>
                                    {isKit && kitInfo ? (kitInfo.product_kits as any)?.name || item.product_name : item.product_name}
                                  </p>
                                  {isKit && kitInfo?.serial_number && (
                                    <p className={cn("text-xs", theme.textSecondary)}>SN: {kitInfo.serial_number}</p>
                                  )}
                                </div>
                              </div>
                              <div className="text-right shrink-0">
                                <p className={cn("text-sm font-bold tabular-nums", isDark ? "text-emerald-400" : "text-emerald-600")}>
                                  R$ {Number(item.total).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                                </p>
                                <p className={cn("text-xs tabular-nums", theme.textSecondary)}>
                                  {item.quantity}× R$ {Number(item.unit_price).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                                </p>
                              </div>
                            </div>
                            {isKit && kitInfo && (
                              <div className={cn("mt-2.5 ml-10 space-y-1")}>
                                {((kitInfo.product_kits as any)?.product_kit_items || []).map((ki: any, idx: number) => {
                                  const serials = ((kitInfo as any).kit_instance_serials || []) as any[];
                                  const itemSN = serials.find((s: any) => s.product_id === ki.products?.id);
                                  const snText = itemSN?.product_serial_numbers?.serial_number;
                                  return (
                                    <div key={idx} className={cn("flex items-center gap-2 text-xs", theme.textSecondary)}>
                                      <span className={cn("w-1.5 h-1.5 rounded-full shrink-0", isDark ? "bg-blue-400/50" : "bg-primary/30")} />
                                      <span className="break-all">{ki.products?.name || "Produto"}</span>
                                      <span className={cn("font-medium shrink-0", theme.textPrimary)}>×{ki.quantity}</span>
                                      {snText && (
                                        <span className={cn("ml-1 font-mono text-[10px] px-1.5 py-0.5 rounded", isDark ? "bg-white/5 text-blue-300" : "bg-muted text-muted-foreground")}>
                                          SN: {snText}
                                        </span>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Pagamento, Entregador & Taxa */}
                <div className="grid grid-cols-3 gap-4">
                  <div>
                    <p className={cn("text-xs font-semibold uppercase tracking-wider mb-2", theme.textSecondary)}>Pagamento</p>
                    {canManageDeliveries ? (
                      <Select
                        value={selectedDelivery.sales?.payment_method || ""}
                        onValueChange={(value) => {
                          if (selectedDelivery.sale_id) {
                            updateSalePaymentMutation.mutate({ saleId: selectedDelivery.sale_id, paymentMethod: value, previousMethod: selectedDelivery.sales?.payment_method || "" });
                          }
                        }}
                      >
                        <SelectTrigger className={cn("h-10 rounded-xl", isDark ? "bg-[#111111] border-white/10 text-white" : "")}>
                          <div className="flex items-center gap-2">
                            <CreditCard className={cn("h-3.5 w-3.5 shrink-0", isDark ? "text-blue-400" : "text-primary")} />
                            <SelectValue placeholder="Selecionar" />
                          </div>
                        </SelectTrigger>
                        <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                          <SelectItem value="dinheiro" className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>Dinheiro</SelectItem>
                          <SelectItem value="pix" className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>Pix</SelectItem>
                          <SelectItem value="cartao_credito" className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>Crédito</SelectItem>
                          <SelectItem value="cartao_debito" className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>Débito</SelectItem>
                          <SelectItem value="financiamento" className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>Financiamento</SelectItem>
                          <SelectItem value="boleto" className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>Boleto</SelectItem>
                          <SelectItem value="emprestimo" className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>Empréstimo</SelectItem>
                        </SelectContent>
                      </Select>
                    ) : (
                      <div className={cn("h-10 px-3 rounded-xl flex items-center gap-2", isDark ? "bg-[#111111]/60" : "bg-muted/50")}>
                        <CreditCard className={cn("h-3.5 w-3.5 shrink-0", isDark ? "text-blue-400" : "text-primary")} />
                        <span className={cn("text-sm font-medium truncate", theme.textPrimary)}>
                          {(() => {
                            const method = selectedDelivery.sales?.payment_method || "";
                            const parcelas = selectedDelivery.sales?.parcelas || 1;
                            const labels: Record<string, string> = {
                              dinheiro: "Dinheiro",
                              pix: "Pix",
                              cartao_credito: "Crédito",
                              cartao_debito: "Débito",
                              financiamento: "Financiamento",
                              boleto: "Boleto",
                              emprestimo: "Empréstimo",
                            };
                            const label = labels[method] || method;
                            return parcelas > 1 ? `${label} ${parcelas}×` : label;
                          })()}
                        </span>
                      </div>
                    )}
                  </div>
                  <div>
                    <p className={cn("text-xs font-semibold uppercase tracking-wider mb-2", theme.textSecondary)}>Entregador</p>
                    <Select
                      value={selectedDelivery.driver_id || "none"}
                      onValueChange={(value) =>
                        updateDeliveryMutation.mutate({ id: selectedDelivery.id, driver_id: value === "none" ? "" : value })
                      }
                    >
                      <SelectTrigger className={cn("h-10 rounded-xl", isDark ? "bg-[#111111] border-white/10 text-white" : "")}>
                        <SelectValue placeholder="Selecionar" />
                      </SelectTrigger>
                      <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                        <SelectItem value="none" className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>Nenhum</SelectItem>
                        {drivers?.map((driver) => (
                          <SelectItem key={driver.id} value={driver.id} className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>
                            {driver.nome}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <p className={cn("text-xs font-semibold uppercase tracking-wider mb-2", theme.textSecondary)}>Taxa</p>
                    <div className={cn("h-10 px-3 rounded-xl flex items-center", isDark ? "bg-[#111111]/60" : "bg-muted/50")}>
                      <span className={cn("text-sm font-semibold tabular-nums", isDark ? "text-emerald-400" : "text-emerald-600")}>
                        R$ {Number(selectedDelivery.taxa_entrega || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Retirado por e Status são gerenciados exclusivamente pelo módulo de Logística */}

                {/* Histórico */}
                {deliveryHistory && deliveryHistory.length > 0 && (
                  <div>
                    <p className={cn("text-xs font-semibold uppercase tracking-wider mb-3", theme.textSecondary)}>Histórico</p>
                    <div className="space-y-2 max-h-40 overflow-y-auto">
                      {deliveryHistory.map((h) => (
                        <div key={h.id} className={cn("flex items-start gap-3 text-sm")}>
                          <div className={cn("w-2 h-2 rounded-full mt-1.5 shrink-0", 
                            h.status === "entregue" ? "bg-emerald-500" :
                            h.status === "a_caminho" ? "bg-blue-500" :
                            h.status === "cancelada" ? "bg-red-500" : "bg-amber-500"
                          )} />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className={cn("font-medium text-xs", theme.textPrimary)}>
                                {statusLabels[h.status] || h.status}
                              </span>
                              <span className={cn("text-xs", theme.textSecondary)}>
                                {format(new Date(h.created_at), "dd/MM HH:mm", { locale: ptBR })}
                              </span>
                            </div>
                            {h.observacao && (
                              <p className={cn("text-xs mt-0.5", theme.textSecondary)}>{h.observacao}</p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Cancel operation button - only for sócio/administrador */}
                {isClientAdmin && selectedDelivery.status !== "cancelada" && (
                  <div className={cn("border-t pt-4 mt-2", isDark ? "border-white/10" : "border-border")}>
                    <Button
                      variant="destructive"
                      className="w-full"
                      onClick={() => setCancelConfirmOpen(true)}
                      disabled={cancelSaleMutation.isPending}
                    >
                      <XCircle className="h-4 w-4 mr-2" />
                      Cancelar Operação
                    </Button>
                  </div>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Cancel confirmation dialog */}
      <AlertDialog open={cancelConfirmOpen} onOpenChange={setCancelConfirmOpen}>
        <AlertDialogContent className={cn(isDark && "bg-[#0f1c30] border-white/10")}>
          <AlertDialogHeader>
            <AlertDialogTitle className={cn(isDark && "text-white")}>Cancelar operação</AlertDialogTitle>
            <AlertDialogDescription className={cn(isDark && "text-gray-400")}>
              Tem certeza que deseja cancelar esta venda? Todos os produtos serão devolvidos ao estoque e os kits serão remontados. Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className={cn(isDark && "bg-white/5 border-white/10 text-white hover:bg-white/10")}>
              Não, manter
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (selectedDelivery?.sale_id) {
                  cancelSaleMutation.mutate({
                    deliveryId: selectedDelivery.id,
                    saleId: selectedDelivery.sale_id,
                    deliveryStatus: selectedDelivery.status,
                  });
                }
                setCancelConfirmOpen(false);
              }}
            >
              Sim, cancelar operação
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default PDVEntregas;
