import { useState } from "react";
import {
  ChevronLeft,
  CheckCircle,
  XCircle,
  FileText,
  Truck,
  Calendar,
  Image as ImageIcon,
  User,
  Phone,
  Mail,
  MapPin,
  CreditCard,
  History,
  ExternalLink,
  Loader2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useModuleWriteAccess } from "@/hooks/useModuleWriteAccess";
import {
  getDeliveryStatusInfo,
  normalizeDeliveryStatus,
  useDeliveryHistory,
  useUpdateDeliveryStatus,
  type DeliveryStatusKey,
} from "@/hooks/useDeliveryStatus";

const formatPrice = (v: number) =>
  (v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const formatDate = (d?: string | null) =>
  d
    ? new Date(d).toLocaleDateString("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "-";

interface Props {
  order: any;
  productsMap: Record<string, any>;
  onBack: () => void;
}

export const LogisticaOrderDetail = ({ order, productsMap, onBack }: Props) => {
  const isRetirada = (order.forma_entrega || "").toLowerCase() === "retirada";
  const status = getDeliveryStatusInfo(order.status, isRetirada);
  const isCancelled = status.key === "cancelada";

  const { canWrite } = useModuleWriteAccess();
  const canManage = canWrite("pdv_entregas") || canWrite("pdv") || canWrite("logistica");

  const { data: history = [] } = useDeliveryHistory(order.key);
  const updateStatus = useUpdateDeliveryStatus();

  const [pendingStatus, setPendingStatus] = useState<DeliveryStatusKey | null>(null);
  const [observacao, setObservacao] = useState("");

  const nfNumero = order.nota_fiscal_numero || order.spedy_invoice_number || null;
  const nfUrl = order.nota_fiscal_url || order.spedy_invoice_pdf_url || null;
  const hasNf = !!nfNumero;

  const steps: { key: string; label: string; done: boolean }[] = [
    { key: "criado", label: "Pedido criado", done: true },
    { key: "nf", label: "NF emitida", done: hasNf },
    {
      key: "saida",
      label: isRetirada ? "Pronto para retirada" : "A caminho",
      done: status.key === "a_caminho" || status.key === "entregue",
    },
    {
      key: "fim",
      label: isRetirada ? "Retirado" : "Entregue",
      done: status.key === "entregue",
    },
  ];

  const subtotal = (order.items || []).reduce(
    (acc: number, it: any) => acc + Number(it.preco_total || 0),
    0
  );
  const desconto = Number(order.desconto_total || 0);

  const customer = order.customer;
  const customerName = customer?.nome || order.customerDisplay || null;
  const customerDocument = customer?.cpf_cnpj || order.customerDocument || null;
  const getProductImage = (pid?: string | null) =>
    pid && productsMap[pid]?.thumbnail ? productsMap[pid].thumbnail : null;

  const confirmChange = () => {
    if (!pendingStatus) return;
    updateStatus.mutate(
      {
        deliveryId: order.key,
        saleId: order.sale_id,
        status: pendingStatus,
        observacao: observacao.trim() || null,
      },
      {
        onSuccess: () => {
          setPendingStatus(null);
          setObservacao("");
          onBack();
        },
      }
    );
  };

  const actionLabel: Record<string, string> = {
    a_caminho: isRetirada ? "Marcar como pronto para retirada" : "Marcar como a caminho",
    entregue: isRetirada ? "Confirmar retirada" : "Confirmar entrega",
    cancelada: "Cancelar pedido",
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={onBack} className="gap-1">
          <ChevronLeft className="h-4 w-4" />
          Voltar
        </Button>
        <div className="flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            {order.order_number && (
              <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                #{order.order_number}
              </span>
            )}
            <h2 className="text-lg font-bold text-slate-800">Detalhes do Pedido</h2>
            <Badge
              className="text-[11px] px-2 py-0.5 font-medium border-0"
              style={{ backgroundColor: `${status.color}20`, color: status.color }}
            >
              {status.label}
            </Badge>
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-500 mt-1 flex-wrap">
            <span className="flex items-center gap-1">
              <Calendar className="h-3 w-3" />
              {formatDate(order.date)}
            </span>
            {customerName && <span className="truncate">{customerName}</span>}
            {order.vendedor && (
              <span className="flex items-center gap-1 truncate">
                <User className="h-3 w-3" />
                Vendedor: {order.vendedor}
              </span>
            )}
            <span className="font-semibold text-slate-700">
              {formatPrice(order.totalPrice)}
            </span>
          </div>
        </div>
      </div>

      {/* Ações de etapa */}
      {canManage && !isCancelled && (
        <Card className="bg-white border border-slate-200 p-4">
          <h3 className="text-xs font-semibold text-slate-600 uppercase tracking-wider mb-3">
            Atualizar etapa
          </h3>
          <div className="flex flex-wrap gap-2">
            {status.key === "pendente" && (
              <Button
                size="sm"
                className="bg-blue-600 hover:bg-blue-700 text-white"
                onClick={() => setPendingStatus("a_caminho")}
              >
                <Truck className="h-4 w-4 mr-1.5" />
                {actionLabel.a_caminho}
              </Button>
            )}
            {(status.key === "pendente" || status.key === "a_caminho") && (
              <Button
                size="sm"
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
                onClick={() => setPendingStatus("entregue")}
              >
                <CheckCircle className="h-4 w-4 mr-1.5" />
                {actionLabel.entregue}
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              className="border-red-300 text-red-600 hover:bg-red-50"
              onClick={() => setPendingStatus("cancelada")}
            >
              <XCircle className="h-4 w-4 mr-1.5" />
              {actionLabel.cancelada}
            </Button>
          </div>
          {status.key === "pendente" && (
            <p className="text-[11px] text-slate-500 mt-2">
              Ao marcar a saída, a baixa de estoque dos itens é registrada automaticamente.
            </p>
          )}
        </Card>
      )}

      <Card className="bg-white border border-slate-200 p-5">
        {/* Acompanhamento */}
        <div>
          <h3 className="text-xs font-semibold text-slate-600 uppercase tracking-wider mb-4">
            Acompanhamento
          </h3>
          <div className="flex items-center gap-1">
            {steps.map((step, i, arr) => {
              const done = !isCancelled && step.done;
              return (
                <div key={step.key} className="flex items-center gap-1 flex-1">
                  <div className="flex flex-col items-center flex-1">
                    <div
                      className={`w-7 h-7 rounded-full flex items-center justify-center ${
                        done ? "shadow-sm" : "border-2 border-slate-200"
                      }`}
                      style={{ backgroundColor: done ? status.color : "white" }}
                    >
                      {done ? (
                        <CheckCircle className="h-3.5 w-3.5 text-white" />
                      ) : (
                        <div className="w-2 h-2 rounded-full bg-slate-300" />
                      )}
                    </div>
                    <span
                      className={`text-[10px] mt-1 text-center leading-tight ${
                        done ? "font-medium text-slate-700" : "text-slate-400"
                      }`}
                    >
                      {step.label}
                    </span>
                  </div>
                  {i < arr.length - 1 && (
                    <div
                      className="h-0.5 w-full mt-[-14px]"
                      style={{
                        backgroundColor: done && arr[i + 1].done ? status.color : "#e2e8f0",
                      }}
                    />
                  )}
                </div>
              );
            })}
          </div>
          {isCancelled && (
            <div className="mt-3 px-3 py-2 bg-red-50 rounded-lg text-xs text-red-600 flex items-center gap-2">
              <XCircle className="h-4 w-4 shrink-0" />
              <span>Pedido cancelado</span>
            </div>
          )}
          {!hasNf && !isCancelled && (
            <div className="mt-3 px-3 py-2 bg-amber-50 rounded-lg text-xs text-amber-700">
              Nota fiscal ainda não emitida para este pedido.
            </div>
          )}
        </div>

        {/* NF */}
        {hasNf && (
          <div className="mt-4 flex items-center gap-2 text-xs text-slate-600">
            <FileText className="h-3.5 w-3.5 text-slate-400" />
            <span>
              NF: <strong className="text-slate-700">{nfNumero}</strong>
            </span>
            {nfUrl && (
              <a
                href={nfUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-blue-600 hover:underline"
              >
                abrir <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        )}

        {/* Items */}
        <div className="space-y-2 mt-6">
          <h3 className="text-xs font-semibold text-slate-600 uppercase tracking-wider">
            Itens do Pedido
          </h3>
          {order.items?.map((item: any) => {
            const imgUrl = getProductImage(item.product_id);
            const prod = productsMap[item.product_id];
            return (
              <div
                key={item.id}
                className="flex items-center gap-3 py-3 px-3 bg-slate-50 rounded-lg"
              >
                {imgUrl ? (
                  <img
                    src={imgUrl}
                    alt={item.produto_nome}
                    className="w-14 h-14 rounded-lg object-cover border border-slate-200 shrink-0"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-lg bg-slate-200 flex items-center justify-center shrink-0">
                    <ImageIcon className="h-5 w-5 text-slate-400" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-slate-700 truncate">
                    {item.produto_nome}
                  </p>
                  {prod?.sku && (
                    <p className="text-[10px] text-slate-400">SKU: {prod.sku}</p>
                  )}
                  <p className="text-xs text-slate-500">
                    {item.quantidade}x {formatPrice(item.preco_unitario)}
                    {item.desconto_valor > 0 && item.preco_original && (
                      <span className="ml-1 text-slate-400 line-through">
                        {formatPrice(item.preco_original)}
                      </span>
                    )}
                  </p>
                  {item.desconto_valor > 0 && item.desconto_nome && (
                    <p className="text-[10px] text-emerald-600 font-medium">
                      {item.desconto_nome} (-
                      {formatPrice(item.desconto_valor * item.quantidade)})
                    </p>
                  )}
                </div>
                <span className="text-sm font-semibold text-slate-800 shrink-0">
                  {formatPrice(item.preco_total)}
                </span>
              </div>
            );
          })}
        </div>

        {/* Totais */}
        <div className="mt-4 pt-4 border-t border-slate-100 space-y-1 text-xs text-slate-600 max-w-xs ml-auto">
          <div className="flex justify-between">
            <span>Subtotal</span>
            <span>{formatPrice(subtotal)}</span>
          </div>
          {desconto > 0 && (
            <div className="flex justify-between text-emerald-600">
              <span>Desconto</span>
              <span>-{formatPrice(desconto)}</span>
            </div>
          )}
          <div className="flex justify-between text-sm font-semibold text-slate-800 pt-1 border-t border-slate-100">
            <span>Total</span>
            <span>{formatPrice(order.totalPrice)}</span>
          </div>
        </div>

        {/* Payment / Delivery info */}
        <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-600">
          <div className="flex items-center gap-2">
            <CreditCard className="h-3.5 w-3.5 text-slate-400" />
            <span>
              Pagamento:{" "}
              <strong className="text-slate-700">{order.forma_pagamento || "-"}</strong>
              {order.parcelas > 1 && ` (${order.parcelas}x)`}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Truck className="h-3.5 w-3.5 text-slate-400" />
            <span>
              Entrega:{" "}
              <strong className="text-slate-700 capitalize">
                {order.forma_entrega || "-"}
              </strong>
            </span>
          </div>
          {order.data_entregue && (
            <div className="flex items-center gap-2">
              <CheckCircle className="h-3.5 w-3.5 text-slate-400" />
              <span>
                {isRetirada ? "Retirado em" : "Entregue em"}:{" "}
                <strong className="text-slate-700">{formatDate(order.data_entregue)}</strong>
              </span>
            </div>
          )}
        </div>

        {order.observacao && (
          <div className="mt-3 px-3 py-2 bg-amber-50 rounded-lg text-xs text-amber-700">
            <strong>Obs:</strong> {order.observacao}
          </div>
        )}

        {/* Customer */}
        {(customer || customerName || customerDocument) && (
          <div className="mt-4 pt-4 border-t border-slate-100">
            <h3 className="text-xs font-semibold text-slate-600 uppercase tracking-wider mb-2">
              Dados do Cliente
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-slate-600">
              {customerName && (
                <div className="flex items-center gap-1.5">
                  <User className="h-3.5 w-3.5 text-slate-400" />
                  <span>{customerName}</span>
                </div>
              )}
              {customerDocument && (
                <div className="flex items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5 text-slate-400" />
                  <span>{customerDocument}</span>
                </div>
              )}
              {customer?.email && (
                <div className="flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5 text-slate-400" />
                  <span>{customer.email}</span>
                </div>
              )}
              {customer?.telefone && (
                <div className="flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5 text-slate-400" />
                  <span>{customer.telefone}</span>
                </div>
              )}
              {customer?.endereco_cidade && (
                <div className="flex items-center gap-1.5 sm:col-span-2">
                  <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                  <span>
                    {[
                      customer.endereco_rua,
                      customer.endereco_numero,
                      customer.endereco_bairro,
                      customer.endereco_cidade,
                      customer.endereco_uf,
                      customer.endereco_cep,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Histórico */}
        <div className="mt-4 pt-4 border-t border-slate-100">
          <h3 className="text-xs font-semibold text-slate-600 uppercase tracking-wider mb-2 flex items-center gap-1.5">
            <History className="h-3.5 w-3.5 text-slate-400" />
            Histórico
          </h3>
          {history.length === 0 ? (
            <p className="text-xs text-slate-400">Nenhuma movimentação registrada.</p>
          ) : (
            <div className="space-y-2">
              {history.map((h: any) => {
                const info = getDeliveryStatusInfo(h.status, isRetirada);
                return (
                  <div key={h.id} className="flex items-start gap-2 text-xs">
                    <span
                      className="w-2 h-2 rounded-full mt-1.5 shrink-0"
                      style={{ backgroundColor: info.color }}
                    />
                    <div>
                      <p className="font-medium text-slate-700">{info.label}</p>
                      <p className="text-slate-400">{formatDate(h.created_at)}</p>
                      {h.observacao && (
                        <p className="text-slate-500 mt-0.5">{h.observacao}</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </Card>

      <Dialog open={!!pendingStatus} onOpenChange={(o) => !o && setPendingStatus(null)}>
        <DialogContent className="rounded-none shadow-none">
          <DialogHeader>
            <DialogTitle>
              {pendingStatus ? actionLabel[pendingStatus] : ""}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">
              {pendingStatus === "a_caminho"
                ? "A saída registra a baixa de estoque dos itens deste pedido."
                : pendingStatus === "cancelada"
                ? "Informe o motivo do cancelamento."
                : "Confirme a conclusão desta etapa."}
            </p>
            <Textarea
              placeholder={
                pendingStatus === "cancelada"
                  ? "Motivo do cancelamento"
                  : "Observação (opcional)"
              }
              value={observacao}
              onChange={(e) => setObservacao(e.target.value)}
              rows={3}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPendingStatus(null)}>
              Voltar
            </Button>
            <Button
              onClick={confirmChange}
              disabled={
                updateStatus.isPending ||
                (pendingStatus === "cancelada" && observacao.trim().length < 3)
              }
              className={
                pendingStatus === "cancelada"
                  ? "bg-red-600 hover:bg-red-700 text-white"
                  : ""
              }
            >
              {updateStatus.isPending && (
                <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
              )}
              Confirmar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default LogisticaOrderDetail;
