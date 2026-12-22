import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { 
  Search, 
  ShoppingCart, 
  Eye, 
  Edit, 
  Trash2, 
  DollarSign, 
  TrendingUp,
  Package,
  Users
} from "lucide-react";

interface PDVVendasTabProps {
  companyId: string;
  competencia: string;
}

const PDVVendasTab = ({ companyId, competencia }: PDVVendasTabProps) => {
  const queryClient = useQueryClient();
  const [search, setSearch] = usePersistentFilter("PDVVendasTab:search", "");
  const [selectedSale, setSelectedSale] = useState<any | null>(null);
  const [viewDialogOpen, setViewDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  // Fetch sales for the selected company and period
  const { data: sales = [], isLoading } = useQuery({
    queryKey: ["admin-pdv-sales", companyId, competencia],
    queryFn: async () => {
      const startDate = `${competencia}-01`;
      const endDate = new Date(competencia + "-01");
      endDate.setMonth(endDate.getMonth() + 1);
      
      const { data, error } = await supabase
        .from("sales")
        .select(`
          *,
          sale_items(*, products(name, sku)),
          company_salespeople(nome),
          pdv_deliveries(forma_entrega)
        `)
        .eq("company_id", companyId)
        .gte("created_at", startDate)
        .lt("created_at", endDate.toISOString().split("T")[0])
        .order("created_at", { ascending: false });

      if (error) throw error;
      return data || [];
    },
    enabled: !!companyId,
  });

  // Calculate summary metrics
  const totalVendas = sales.reduce((sum, s) => sum + (s.revenue_generating === false ? 0 : Number(s.total)), 0);
  const totalItens = sales.reduce((sum, s) => sum + (s.sale_items?.length || 0), 0);
  const ticketMedio = sales.length > 0 ? totalVendas / sales.length : 0;
  const vendasConcluidas = sales.filter(s => s.status === "concluida").length;

  // Filter sales
  const filteredSales = sales.filter(sale => {
    const searchLower = search.toLowerCase();
    return (
      sale.customer_name?.toLowerCase().includes(searchLower) ||
      sale.sale_number?.toString().includes(searchLower) ||
      sale.customer_document?.includes(search)
    );
  });

  // Update sale mutation
  const updateSaleMutation = useMutation({
    mutationFn: async (data: { id: string; status: string; notes: string; discount: number }) => {
      const newTotal = (selectedSale?.subtotal || 0) - data.discount;
      const { error } = await supabase
        .from("sales")
        .update({ 
          status: data.status, 
          notes: data.notes,
          discount: data.discount,
          total: newTotal,
          updated_at: new Date().toISOString()
        })
        .eq("id", data.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-pdv-sales"] });
      toast.success("Venda atualizada com sucesso!");
      setEditDialogOpen(false);
    },
    onError: () => {
      toast.error("Erro ao atualizar venda");
    },
  });

  // Delete sale mutation
  const deleteSaleMutation = useMutation({
    mutationFn: async (id: string) => {
      // First delete sale items
      const { error: itemsError } = await supabase
        .from("sale_items")
        .delete()
        .eq("sale_id", id);
      if (itemsError) throw itemsError;

      // Then delete sale
      const { error } = await supabase
        .from("sales")
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-pdv-sales"] });
      toast.success("Venda excluída com sucesso!");
      setDeleteDialogOpen(false);
    },
    onError: () => {
      toast.error("Erro ao excluir venda");
    },
  });

  const getStatusBadge = (status: string) => {
    const statusMap: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
      concluida: { label: "Concluída", variant: "default" },
      pendente: { label: "Pendente", variant: "secondary" },
      cancelada: { label: "Cancelada", variant: "destructive" },
    };
    const s = statusMap[status] || { label: status, variant: "outline" };
    return <Badge variant={s.variant}>{s.label}</Badge>;
  };

  const handleEdit = (sale: any) => {
    setSelectedSale({ ...sale });
    setEditDialogOpen(true);
  };

  const handleView = (sale: any) => {
    setSelectedSale(sale);
    setViewDialogOpen(true);
  };

  const handleDelete = (sale: any) => {
    setSelectedSale(sale);
    setDeleteDialogOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Total em Vendas</CardTitle>
            <DollarSign className="h-4 w-4 text-green-600" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-green-600">
              R$ {totalVendas.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Qtd. Vendas</CardTitle>
            <ShoppingCart className="h-4 w-4 text-blue-600" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{sales.length}</p>
            <p className="text-xs text-muted-foreground">{vendasConcluidas} concluídas</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Ticket Médio</CardTitle>
            <TrendingUp className="h-4 w-4 text-purple-600" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-purple-600">
              R$ {ticketMedio.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Total Itens</CardTitle>
            <Package className="h-4 w-4 text-orange-600" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{totalItens}</p>
          </CardContent>
        </Card>
      </div>

      {/* Search */}
      <div className="flex items-center gap-4">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar por cliente, nº venda..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
      </div>

      {/* Sales Table */}
      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <p className="text-muted-foreground">Carregando vendas...</p>
            </div>
          ) : filteredSales.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <ShoppingCart className="h-12 w-12 text-muted-foreground/30 mb-4" />
              <p className="text-muted-foreground">Nenhuma venda encontrada</p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nº</TableHead>
                  <TableHead>Data</TableHead>
                  <TableHead>Cliente</TableHead>
                  <TableHead>Vendedor</TableHead>
                  <TableHead>Itens</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredSales.map((sale) => (
                  <TableRow key={sale.id}>
                    <TableCell className="font-medium">#{sale.sale_number}</TableCell>
                    <TableCell>
                      {format(new Date(sale.created_at), "dd/MM/yyyy HH:mm", { locale: ptBR })}
                    </TableCell>
                    <TableCell>{sale.customer_name || "—"}</TableCell>
                    <TableCell>{sale.company_salespeople?.nome || "—"}</TableCell>
                    <TableCell>{sale.sale_items?.length || 0}</TableCell>
                    <TableCell className="text-right font-medium">
                      R$ {Number(sale.total).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                    </TableCell>
                    <TableCell>{getStatusBadge(sale.status)}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon" onClick={() => handleView(sale)}>
                          <Eye className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="icon" onClick={() => handleEdit(sale)}>
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="icon" onClick={() => handleDelete(sale)}>
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* View Sale Dialog */}
      <Dialog open={viewDialogOpen} onOpenChange={setViewDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Detalhes da Venda #{selectedSale?.sale_number}</DialogTitle>
          </DialogHeader>
          {selectedSale && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-sm text-muted-foreground">Cliente</p>
                  <p className="font-medium">{selectedSale.customer_name || "Não informado"}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Documento</p>
                  <p className="font-medium">{selectedSale.customer_document || "Não informado"}</p>
                </div>
                 <div>
                  <p className="text-sm text-muted-foreground">Pagamento</p>
                  <p className="font-medium">{selectedSale.payment_method || "—"}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Entrega</p>
                  <p className="font-medium capitalize">{selectedSale.pdv_deliveries?.[0]?.forma_entrega || selectedSale.forma_entrega || "—"}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Status</p>
                  {getStatusBadge(selectedSale.status)}
                </div>
              </div>

              <div>
                <p className="text-sm text-muted-foreground mb-2">Itens da Venda</p>
                <div className="border rounded-lg overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Produto</TableHead>
                        <TableHead className="text-right">Qtd</TableHead>
                        <TableHead className="text-right">Preço</TableHead>
                        <TableHead className="text-right">Total</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {selectedSale.sale_items?.map((item: any) => (
                        <TableRow key={item.id}>
                          <TableCell>
                            <span className="inline-flex items-center gap-1.5">
                              {item.products?.name || item.product_name}
                              {item.service_catalog_id && (
                                <span className="rounded border border-cyan-500/40 bg-cyan-500/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-cyan-600 dark:text-cyan-300">
                                  Serviço
                                </span>
                              )}
                            </span>
                          </TableCell>
                          <TableCell className="text-right">{item.quantity}</TableCell>
                          <TableCell className="text-right">
                            R$ {Number(item.unit_price).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                          </TableCell>
                          <TableCell className="text-right font-medium">
                            R$ {Number(item.total).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>

              <div className="flex justify-between items-center pt-4 border-t">
                <div>
                  <p className="text-sm text-muted-foreground">Subtotal</p>
                  <p className="font-medium">
                    R$ {Number(selectedSale.subtotal).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Desconto</p>
                  <p className="font-medium text-red-600">
                    - R$ {Number(selectedSale.discount || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Total</p>
                  <p className="text-xl font-bold text-green-600">
                    R$ {Number(selectedSale.total).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                  </p>
                </div>
              </div>

              {selectedSale.notes && (
                <div>
                  <p className="text-sm text-muted-foreground">Observações</p>
                  <p className="text-sm">{selectedSale.notes}</p>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Edit Sale Dialog */}
      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Editar Venda #{selectedSale?.sale_number}</DialogTitle>
          </DialogHeader>
          {selectedSale && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>Status</Label>
                <Select
                  value={selectedSale.status}
                  onValueChange={(v) => setSelectedSale({ ...selectedSale, status: v })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="concluida">Concluída</SelectItem>
                    <SelectItem value="pendente">Pendente</SelectItem>
                    <SelectItem value="cancelada">Cancelada</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Desconto (R$)</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={selectedSale.discount || 0}
                  onChange={(e) => setSelectedSale({ ...selectedSale, discount: parseFloat(e.target.value) || 0 })}
                />
              </div>

              <div className="space-y-2">
                <Label>Observações</Label>
                <Textarea
                  value={selectedSale.notes || ""}
                  onChange={(e) => setSelectedSale({ ...selectedSale, notes: e.target.value })}
                  rows={3}
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditDialogOpen(false)}>
              Cancelar
            </Button>
            <Button
              onClick={() => updateSaleMutation.mutate({
                id: selectedSale.id,
                status: selectedSale.status,
                notes: selectedSale.notes,
                discount: selectedSale.discount || 0,
              })}
              disabled={updateSaleMutation.isPending}
            >
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Excluir Venda</DialogTitle>
          </DialogHeader>
          <p>
            Tem certeza que deseja excluir a venda #{selectedSale?.sale_number}? Esta ação não pode ser desfeita.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteDialogOpen(false)}>
              Cancelar
            </Button>
            <Button
              variant="destructive"
              onClick={() => deleteSaleMutation.mutate(selectedSale.id)}
              disabled={deleteSaleMutation.isPending}
            >
              Excluir
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default PDVVendasTab;
