import LavaJatoOrderOperations from "@/components/lavajato/LavaJatoOrderOperations";
import { useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Eye, FileSpreadsheet, FileText, Loader2, Receipt, Trash2 } from "lucide-react";
import { exportLavaJatoExcel, exportLavaJatoPdf } from "@/lib/lavajato-report";
import EmitServiceInvoiceDialog from "@/components/fiscal/EmitServiceInvoiceDialog";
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
import {
  useLavaJatoOrders, useLavaJatoDrivers, useLavaJatoOrderEvents, LAVAJATO_STATUS,
  formatOrderNumber, elapsedSeconds, formatDuration, LavaJatoOrder, useDeleteLavaJatoSale,
} from "@/hooks/useLavaJato";

const brl = (v: number) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export default function LavaJatoHistorico({ companyId }: { companyId: string }) {
  const { data: orders = [] } = useLavaJatoOrders(companyId);
  const { data: drivers = [] } = useLavaJatoDrivers(companyId);
  const [busca, setBusca] = useState("");
  const [status, setStatus] = useState("todos");
  const [driver, setDriver] = useState("todos");
  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");
  const [detalhe, setDetalhe] = useState<LavaJatoOrder | null>(null);
  const [excluir, setExcluir] = useState<LavaJatoOrder | null>(null);
  const deleteSale = useDeleteLavaJatoSale(companyId);

  const filtered = useMemo(() => {
    const term = busca.trim().toLowerCase();
    return orders.filter((o) => {
      if (status !== "todos" && o.status !== status) return false;
      if (driver !== "todos" && o.driver_id !== driver) return false;
      const d = o.entrada_at.slice(0, 10);
      if (de && d < de) return false;
      if (ate && d > ate) return false;
      if (!term) return true;
      return [o.placa, o.cliente_nome, formatOrderNumber(o.numero), ...(o.lavajato_order_items || []).map((i: any) => i.nome)]
        .filter(Boolean).join(" ").toLowerCase().includes(term);
    });
  }, [orders, busca, status, driver, de, ate]);

  const driverName = (id: string | null) => drivers.find((d: any) => d.id === id)?.nome || "—";

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-3"><CardTitle className="text-base">Filtros</CardTitle></CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="lg:col-span-2"><Label>Buscar</Label><Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Placa, cliente, ordem ou serviço" /></div>
          <div>
            <Label>Status</Label>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos</SelectItem>
                {LAVAJATO_STATUS.map((s) => <SelectItem key={s.key} value={s.key}>{s.label}</SelectItem>)}
                <SelectItem value="cancelada">Cancelada</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Motorista</Label>
            <Select value={driver} onValueChange={setDriver}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos</SelectItem>
                {drivers.map((d: any) => <SelectItem key={d.id} value={d.id}>{d.nome}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div><Label>De</Label><Input type="date" value={de} onChange={(e) => setDe(e.target.value)} /></div>
            <div><Label>Até</Label><Input type="date" value={ate} onChange={(e) => setAte(e.target.value)} /></div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3 flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
          <CardTitle className="text-base">Histórico de lavagens ({filtered.length})</CardTitle>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" disabled={!filtered.length} onClick={() => exportLavaJatoPdf({ orders: filtered, driverName, de, ate })}>
              <FileText className="h-4 w-4 mr-2" /> Exportar PDF
            </Button>
            <Button size="sm" variant="outline" disabled={!filtered.length} onClick={() => exportLavaJatoExcel({ orders: filtered, driverName, de, ate })}>
              <FileSpreadsheet className="h-4 w-4 mr-2" /> Exportar Excel
            </Button>
          </div>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Ordem</TableHead>
                <TableHead>Placa</TableHead>
                <TableHead>Cliente</TableHead>
                <TableHead>Entrada</TableHead>
                <TableHead>Duração</TableHead>
                <TableHead>Motorista</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 && (
                <TableRow><TableCell colSpan={9} className="text-center text-muted-foreground py-8">Nenhuma lavagem encontrada.</TableCell></TableRow>
              )}
              {filtered.map((o) => (
                <TableRow key={o.id}>
                  <TableCell className="font-mono text-xs">{formatOrderNumber(o.numero)}</TableCell>
                  <TableCell className="font-mono font-medium">{o.placa}</TableCell>
                  <TableCell className="max-w-[180px] truncate">{o.cliente_nome || "—"}</TableCell>
                  <TableCell className="text-xs">{new Date(o.entrada_at).toLocaleString("pt-BR")}</TableCell>
                  <TableCell className="text-xs">{o.inicio_at ? formatDuration(elapsedSeconds(o)) : "—"}</TableCell>
                  <TableCell className="text-xs">{driverName(o.driver_id)}</TableCell>
                  <TableCell>
                    <Badge variant={o.status === "finalizada" ? "default" : o.status === "cancelada" ? "destructive" : "secondary"}>
                      {LAVAJATO_STATUS.find((s) => s.key === o.status)?.label || o.status}
                    </Badge>
                  </TableCell>
                   <TableCell className="text-right">{brl(o.total)}
                     {o.revenue_generating === false && <span className="ml-1 text-xs text-muted-foreground">sem receita</span>}
                    {o.sale_id && (o.pagamento_status === "parcial" || (!o.pago && o.pagamento_status === "pendente")) ? (
                      <span className="ml-1 text-xs text-amber-600">
                        {o.pagamento_status === "parcial" ? `parcial · ${brl(Number(o.valor_pago) || 0)}` : "a receber"}
                      </span>
                    ) : o.pago ? (
                      <span className="ml-1 text-xs text-emerald-600">pago</span>
                    ) : null}</TableCell>
                  <TableCell>
                    <div className="flex items-center justify-end gap-1">
                      <Button size="icon" variant="ghost" onClick={() => setDetalhe(o)} title="Ver detalhes" aria-label={`Ver detalhes de ${formatOrderNumber(o.numero)}`}>
                        <Eye className="h-4 w-4" />
                      </Button>
                      <Button size="icon" variant="ghost" onClick={() => setExcluir(o)} title="Excluir venda" aria-label={`Excluir ${formatOrderNumber(o.numero)}`} className="text-destructive hover:text-destructive">
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <OrderDetail order={detalhe} companyId={companyId} onClose={() => setDetalhe(null)} driverName={driverName} />

      <AlertDialog open={!!excluir} onOpenChange={(open) => !open && !deleteSale.isPending && setExcluir(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir esta venda?</AlertDialogTitle>
            <AlertDialogDescription>
              {excluir ? `${formatOrderNumber(excluir.numero)} será excluída definitivamente. ` : ""}
              Os itens, recebimentos e lançamentos financeiros vinculados também serão removidos. Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteSale.isPending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleteSale.isPending || !excluir}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(event) => {
                event.preventDefault();
                if (!excluir) return;
                deleteSale.mutate(excluir, { onSuccess: () => setExcluir(null) });
              }}
            >
              {deleteSale.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Trash2 className="mr-2 h-4 w-4" />}
              {deleteSale.isPending ? "Excluindo..." : "Excluir venda"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function OrderDetail({ order, companyId, onClose, driverName }: { order: LavaJatoOrder | null; companyId: string; onClose: () => void; driverName: (id: string | null) => string }) {
  const { data: events = [] } = useLavaJatoOrderEvents(order?.id);
  const [emitirNfse, setEmitirNfse] = useState(false);
  const itens = (order?.lavajato_order_items || []).map((i: any) => i.nome).filter(Boolean).join(", ");
  return (
    <Dialog open={!!order} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-lg max-h-[90dvh] overflow-y-auto">
        <DialogHeader><DialogTitle>{order ? `${formatOrderNumber(order.numero)} — ${order.placa}` : ""}</DialogTitle></DialogHeader>
        {order && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-2">
              <div><span className="text-muted-foreground">Cliente:</span> {order.cliente_nome || "—"}</div>
              <div><span className="text-muted-foreground">Motorista:</span> {driverName(order.driver_id)}</div>
              <div><span className="text-muted-foreground">Entrada:</span> {new Date(order.entrada_at).toLocaleString("pt-BR")}</div>
              <div><span className="text-muted-foreground">Saída:</span> {order.saida_at ? new Date(order.saida_at).toLocaleString("pt-BR") : "—"}</div>
              <div><span className="text-muted-foreground">KM:</span> {order.quilometragem ?? "—"}</div>
              <div><span className="text-muted-foreground">Combustível:</span> {order.combustivel || "—"}</div>
            </div>
            <div>
              <p className="font-medium mb-1">Itens</p>
              {(order.lavajato_order_items || []).map((i: any) => (
                <div key={i.id} className="flex justify-between"><span>{i.nome}</span><span>{brl(i.total)}</span></div>
              ))}
              <div className="flex justify-between font-semibold pt-1 border-t mt-1"><span>Total</span><span>{brl(order.total)}</span></div>
              <p className="text-xs text-muted-foreground mt-1">
                {order.pago
                   ? order.revenue_generating === false
                     ? `Serviço prestado · ${order.forma_pagamento} — sem entrada no caixa`
                     : `Pago em ${order.forma_pagamento} — venda lançada no financeiro`
                  : order.sale_id
                    ? `Fiado — recebido ${brl(Number(order.valor_pago) || 0)} de ${brl(Number(order.total) || 0)} · saldo em Contas a Receber${order.fiado_vencimento ? ` (venc. ${new Date(`${order.fiado_vencimento}T12:00:00`).toLocaleDateString("pt-BR")})` : ""}`
                    : "Pagamento pendente"}
              </p>
            </div>
            <LavaJatoOrderOperations order={order} readonly />
            {order.observacoes && <p><span className="text-muted-foreground">Obs.:</span> {order.observacoes}</p>}
            <Button variant="outline" size="sm" className="w-full" onClick={() => setEmitirNfse(true)}>
              <Receipt className="h-4 w-4 mr-2" /> Emitir NFS-e desta ordem
            </Button>
            <EmitServiceInvoiceDialog
              companyId={companyId}
              open={emitirNfse}
              onOpenChange={setEmitirNfse}
              prefill={{
                description: `Serviços de lavagem automotiva — ${order.placa || ""}${itens ? `: ${itens}` : ""}`.trim(),
                amount: Number(order.total || 0),
                origin_type: "lavajato",
                origin_id: order.id,
                customer_id: order.customer_id,
                additional_information: `Ordem ${formatOrderNumber(order.numero)}`,
                items: order.lavajato_order_items ?? null,
                receiver: { name: order.cliente_nome || "" } as any,
              }}
            />
            <div>
              <p className="font-medium mb-1">Histórico</p>
              <div className="space-y-1 max-h-48 overflow-y-auto">
                {events.map((e: any) => (
                  <div key={e.id} className="text-xs text-muted-foreground">
                    {new Date(e.created_at).toLocaleString("pt-BR")} — {e.descricao || e.tipo}
                  </div>
                ))}
                {events.length === 0 && <p className="text-xs text-muted-foreground">Sem eventos.</p>}
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
