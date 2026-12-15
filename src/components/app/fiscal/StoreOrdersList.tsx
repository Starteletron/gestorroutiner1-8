import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ShoppingCart, Search, User, CreditCard, Tag, Barcode } from "lucide-react";
import { Input } from "@/components/ui/input";
import { format } from "date-fns";

interface StoreOrdersListProps {
  companyId: string;
  competenceAnoMes: string; // yyyy-MM
}

export function StoreOrdersList({ companyId, competenceAnoMes }: StoreOrdersListProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = usePersistentFilter("StoreOrdersList:searchTerm", "");

  const { data: orders, isLoading } = useQuery({
    queryKey: ["store-orders-fiscal", companyId, competenceAnoMes],
    queryFn: async () => {
      // Fetch orders for this company in the specific competence month
      const startDate = `${competenceAnoMes}-01`;
      const [year, month] = competenceAnoMes.split("-").map(Number);
      const lastDay = new Date(year, month, 0).getDate();
      const endDate = `${competenceAnoMes}-${lastDay}T23:59:59`;

      const { data, error } = await supabase
        .from("store_orders")
        .select(`
          *,
          pdv_customers(nome, cpf_cnpj, email),
          company_members!store_orders_salesperson_id_fkey(nome)
        `)
        .eq("company_id", companyId)
        .gte("created_at", startDate)
        .lte("created_at", endDate)
        .order("created_at", { ascending: false });

      if (error) throw error;
      return data || [];
    },
    enabled: isOpen,
  });

  const filteredOrders = orders?.filter(order => {
    // Notas canceladas ou inutilizadas não contam
    if (order.status === "cancelada" || order.status === "inutilizada") return false;

    const q = searchTerm.toLowerCase();
    return (
      order.order_number?.toLowerCase().includes(q) ||
      order.produto_nome?.toLowerCase().includes(q) ||
      (order.pdv_customers as any)?.nome?.toLowerCase().includes(q)
    );
  });

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className="gap-2"
        onClick={() => setIsOpen(true)}
      >
        <ShoppingCart className="h-4 w-4" />
        Vendas do Mês
      </Button>

      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent className="max-w-6xl max-h-[85vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShoppingCart className="h-5 w-5" />
              Gestão de Pedidos - Detalhamento Fiscal ({competenceAnoMes})
            </DialogTitle>
          </DialogHeader>

          <div className="relative my-4">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Buscar por pedido, produto ou cliente..."
              className="pl-8"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          <div className="flex-1 overflow-auto border rounded-md">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[100px]">Pedido</TableHead>
                  <TableHead>Data</TableHead>
                  <TableHead>Cliente</TableHead>
                  <TableHead>Produto/Item</TableHead>
                  <TableHead>Qtd</TableHead>
                  <TableHead>Valores</TableHead>
                  <TableHead>Pagamento</TableHead>
                   <TableHead>Representante</TableHead>
                  <TableHead>Faturamento</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell colSpan={8} className="h-24 text-center text-muted-foreground">
                      Carregando pedidos...
                    </TableCell>
                  </TableRow>
                ) : filteredOrders?.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="h-24 text-center text-muted-foreground">
                      Nenhum pedido encontrado.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredOrders?.map((order) => {
                    const sns = (order.serial_numbers_assigned as string[]) || [];
                    return (
                      <TableRow key={order.id} className="hover:bg-muted/50 transition-colors">
                        <TableCell className="font-mono text-xs font-semibold">
                          #{order.order_number}
                        </TableCell>
                        <TableCell className="text-xs whitespace-nowrap text-muted-foreground">
                          {format(new Date(order.created_at), "dd/MM/yy HH:mm")}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col max-w-[150px]">
                            <span className="text-sm font-medium truncate flex items-center gap-1">
                              <User className="h-3 w-3 opacity-50" />
                              {(order.pdv_customers as any)?.nome || "Consumidor"}
                            </span>
                            {(order.pdv_customers as any)?.cpf_cnpj && (
                              <span className="text-[10px] text-muted-foreground">
                                Doc: {(order.pdv_customers as any).cpf_cnpj}
                              </span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col gap-1">
                            <span className="text-sm font-medium leading-none">{order.produto_nome}</span>
                            
                            {order.produto_nome?.includes("KIT DJI AGRAS T25P LITE") && (
                              <div className="mt-2 p-2 bg-amber-50 dark:bg-amber-950/20 rounded border border-amber-200 dark:border-amber-900/50">
                                <span className="text-[10px] font-bold text-amber-800 dark:text-amber-400 block mb-1">
                                  COMPOSIÇÃO DO KIT:
                                </span>
                                <ul className="text-[10px] space-y-0.5 text-amber-700 dark:text-amber-500 list-disc pl-3">
                                  <li>1 Aeronave T25P</li>
                                  <li>1 Controle Remoto RC Plus</li>
                                  <li>3 Baterias Inteligentes DB800</li>
                                  <li>1 Carregador Inteligente C8000</li>
                                  <li>Acessórios Inclusos</li>
                                </ul>
                              </div>
                            )}

                            <div className="flex items-center gap-2">
                               {order.product_id && (
                                <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                                  <Tag className="h-2.5 w-2.5" />
                                  SKC: {order.product_id.split("-")[0]}
                                </span>
                              )}
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge variant="secondary" className="font-bold">
                            {order.quantidade}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col">
                            <span className="text-sm font-bold">
                              {order.preco_total?.toLocaleString("pt-BR", {
                                style: "currency",
                                currency: "BRL",
                              })}
                            </span>
                            {order.quantidade > 1 && (
                              <span className="text-[10px] text-muted-foreground">
                                Un: {order.preco_unitario?.toLocaleString("pt-BR", {
                                  style: "currency",
                                  currency: "BRL",
                                })}
                              </span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col gap-1">
                            <Badge variant="outline" className="text-[10px] flex items-center gap-1 w-fit">
                              <CreditCard className="h-2.5 w-2.5" />
                              {order.forma_pagamento || "Não informado"}
                            </Badge>
                            <Badge variant="outline" className="text-[10px] capitalize whitespace-nowrap w-fit">
                              {order.status?.replace("_", " ")}
                            </Badge>
                          </div>
                        </TableCell>
                         <TableCell>
                          <span className="text-xs text-muted-foreground whitespace-nowrap">
                            {(order as any).company_members?.nome || "-"}
                          </span>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col gap-1">
                            <Badge 
                              variant={order.status === "nf_emitida" ? "default" : "secondary"} 
                              className={order.status === "nf_emitida" ? "bg-emerald-500 text-[10px]" : "text-[10px]"}
                            >
                              {order.status === "nf_emitida" ? "Faturado (NF-e)" : "Aguardando NF"}
                            </Badge>
                            {order.forma_entrega && (
                              <span className="text-[10px] text-muted-foreground">
                                Entrega: {order.forma_entrega}
                              </span>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
