import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  useServiceCatalog,
  useServiceInvoiceSettings,
  useServiceInvoiceEmission,
  type EmitServiceInvoiceInput,
  type ServiceCatalogItem,
} from "@/hooks/useServiceInvoices";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { AlertTriangle, CheckCircle2, Clock, Loader2, XCircle } from "lucide-react";
import { buildServiceInvoiceDescription } from "@/components/cliente/pedidos/pedidos-kanban-utils";

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  /** Pedidos de serviço selecionados (vendas do PDV / Lava-Jato) */
  orders: any[];
  companyId: string;
  environment?: "sandbox" | "production";
  onDone?: () => void;
}

type ResultStatus = "pending" | "running" | "ok" | "processing" | "error";

interface OrderResult {
  key: string;
  status: ResultStatus;
  message?: string;
}

const formatPrice = (v: number) =>
  (v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const onlyDigits = (v: unknown) => String(v ?? "").replace(/\D/g, "");

const BatchEmitServiceInvoiceDialog = ({
  open,
  onOpenChange,
  orders,
  companyId,
  environment = "sandbox",
  onDone,
}: Props) => {
  const queryClient = useQueryClient();
  const { services } = useServiceCatalog(companyId, true);
  const { settings } = useServiceInvoiceSettings(companyId);
  const { emit } = useServiceInvoiceEmission(companyId);

  const [defaultServiceId, setDefaultServiceId] = useState("");
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState<Record<string, OrderResult>>({});

  useEffect(() => {
    if (!open) return;
    setResults({});
    setOverrides({});
    if (defaultServiceId && services.some((s) => s.id === defaultServiceId)) return;
    // Serviço já vinculado a algum item do pedido, senão o primeiro do catálogo
    const fromOrders = orders
      .flatMap((o: any) => (o.items || []).map((i: any) => i.service_catalog_id))
      .find((id: string | null) => id && services.some((s) => s.id === id));
    setDefaultServiceId(fromOrders || services[0]?.id || "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, services, orders]);

  /** Serviço aplicado ao pedido: escolha manual → item do pedido → padrão do lote */
  const resolveService = (order: any): ServiceCatalogItem | null => {
    const manual = overrides[order.key];
    const fromItem = (order.items || []).map((i: any) => i.service_catalog_id).find(Boolean);
    const id = manual || fromItem || defaultServiceId;
    return services.find((s) => s.id === id) || null;
  };

  const prepareOrder = (order: any) => {
    const service = resolveService(order);
    const customer = order.customer || {};
    const amount = Number(order.totalPrice) || 0;
    const problems: string[] = [];

    if (!settings) problems.push("Configuração de NFS-e da empresa não encontrada.");
    if (!service) problems.push("Nenhum serviço do catálogo selecionado.");

    const federalCode = service?.federal_service_code || settings?.default_federal_service_code || "";
    const nationalCode = service?.national_taxation_code || settings?.default_national_taxation_code || "";
    const cnae = service?.cnae_code || settings?.default_cnae_code || "";
    const issRate = Number(service?.iss_rate ?? settings?.default_iss_rate ?? 0);

    if (!federalCode) problems.push("Serviço sem código da LC 116 (federal).");
    if (!nationalCode) problems.push("Serviço sem código de tributação nacional.");
    if (amount <= 0) problems.push("Pedido sem valor para emissão.");
    if (!customer?.nome) problems.push("Tomador sem nome.");
    const document = onlyDigits(customer?.cpf_cnpj);
    if (document && document.length !== 11 && document.length !== 14) {
      problems.push("CPF/CNPJ do tomador inválido.");
    }

    const description =
      buildServiceInvoiceDescription([
        {
          key: order.key,
          origem: order.origem || "sale",
          order_number: order.order_number || null,
          sale_number: null,
          sale_id: order.sale_id || null,
          lavajato_order_id: order.lavajato_order_id || null,
          lavajato_numero: null,
          placa: order.placa || null,
          vehicle: order.vehicle || null,
          tipo_venda: order.origem_tipo || null,
          is_service_sale: true,
          origem_pdv: !!order.origem_pdv,
          date: order.date || "",
          customer: customer,
          customer_id: order.customer_id || null,
          items: order.items || [],
          totalPrice: amount,
          status: "pendente",
          forma_pagamento: null,
          forma_entrega: null,
          observacao: null,
          comprovante_url: null,
          nota_fiscal_url: null,
          nota_fiscal_numero: null,
        } as any,
      ]) ||
      service?.default_description ||
      `Serviços — Pedido ${order.order_number || ""}`.trim();

    const payload: EmitServiceInvoiceInput = {
      description,
      amount,
      additional_information: `Pedido ${order.order_number || order.key}`,
      send_email: settings?.send_email_to_customer ?? true,
      service_catalog_id: service?.id ?? null,
      federal_service_code: null,
      city_service_code: null,
      national_taxation_code: null,
      cnae_code: null,
      nbs_code: service?.nbs_code ?? null,
      taxation_type: service?.taxation_type || settings?.default_taxation_type || "taxationInMunicipality",
      tax_location: service?.tax_location || settings?.default_tax_location || "companyMunicipality",
      iss_rate: issRate,
      iss_base: amount,
      iss_amount: (amount * issRate) / 100,
      net_amount: amount,
      rates: {
        ir: Number(service?.ir_rate ?? 0),
        pis: Number(service?.pis_rate ?? 0),
        cofins: Number(service?.cofins_rate ?? 0),
        csll: Number(service?.csll_rate ?? 0),
        inss: Number(service?.inss_rate ?? 0),
      },
      withheld: {
        iss: !!service?.iss_withheld,
        ir: !!service?.ir_withheld,
        pis: !!service?.pis_withheld,
        cofins: !!service?.cofins_withheld,
        csll: !!service?.csll_withheld,
        inss: !!service?.inss_withheld,
      },
      customer_id: order.customer_id || null,
      origin_type: "venda",
      origin_id: order.key,
      receiver: {
        name: customer?.nome || "",
        document,
        email: customer?.email || "",
        phone: customer?.telefone || "",
        state_tax_number: customer?.inscricao_estadual || "",
        address: {
          street: customer?.endereco_rua || "",
          number: customer?.endereco_numero || "",
          district: customer?.endereco_bairro || "",
          postal_code: onlyDigits(customer?.endereco_cep),
          city_name: customer?.endereco_cidade || "",
          state: customer?.endereco_uf || "",
        },
      },
    };

    return { service, problems, payload };
  };

  const prepared = useMemo(
    () => orders.map((o) => ({ order: o, prep: prepareOrder(o) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [orders, services, settings, defaultServiceId, overrides],
  );

  const emitables = prepared.filter((p) => p.prep.problems.length === 0);

  /** Marca o pedido como emitido quando o município autoriza a nota. */
  const persistInvoiceOnSale = async (order: any, data: any) => {
    if (!order?.key) return;
    const numero = data?.number ? String(data.number) : null;
    const pdf = data?.pdf_url || data?.pdfUrl || null;
    const chave = data?.access_key || data?.chave_acesso || null;
    try {
      if (String(order.key).startsWith("lavajato:")) {
        await supabase
          .from("lavajato_orders")
          .update({
            nota_fiscal_numero: numero,
            nota_fiscal_url: pdf,
            nota_fiscal_chave: chave,
            nota_fiscal_emitida_em: new Date().toISOString(),
          } as any)
          .eq("id", String(order.key).replace("lavajato:", ""));
        return;
      }
      // A tabela sales só aceita status 'concluida'/'cancelada'; o avanço no Kanban usa pipeline_stage.
      await supabase
        .from("sales")
        .update({
          pipeline_stage: "nf_emitida",
          nota_fiscal_numero: numero,
          nota_fiscal_url: pdf,
          nota_fiscal_chave: chave,
        } as any)
        .eq("id", order.key);
    } catch {
      /* a nota já foi emitida; não interrompe o lote */
    }
  };

  const runBatch = async (only?: string[]) => {
    const queue = emitables.filter((p) => !only || only.includes(p.order.key));
    if (queue.length === 0) return;
    setRunning(true);
    const next: Record<string, OrderResult> = { ...results };
    queue.forEach((p) => {
      next[p.order.key] = { key: p.order.key, status: "pending" };
    });
    setResults({ ...next });

    for (const { order, prep } of queue) {
      setResults((r) => ({ ...r, [order.key]: { key: order.key, status: "running" } }));
      try {
        const data: any = await emit.mutateAsync(prep.payload);
        if (data?.status === "rejected") {
          throw new Error(data?.rejection_reason || "NFS-e rejeitada pelo município.");
        }
        if (data?.status === "authorized") {
          await persistInvoiceOnSale(order, data);
          setResults((r) => ({ ...r, [order.key]: { key: order.key, status: "ok" } }));
        } else {
          setResults((r) => ({
            ...r,
            [order.key]: {
              key: order.key,
              status: "processing",
              message: "Enviada — o município está processando a nota.",
            },
          }));
        }
      } catch (err: any) {
        setResults((r) => ({
          ...r,
          [order.key]: { key: order.key, status: "error", message: err?.message || "Erro desconhecido" },
        }));
      }
    }

    setRunning(false);
    [
      "financeiro-pdv-sales",
      "financeiro-pdv-invoice-status",
      "financeiro-pedidos-site",
      "fiscal-invoices",
      "service-invoices",
      "store-orders",
      "lavajato-orders",
    ].forEach((k) => queryClient.invalidateQueries({ queryKey: [k] }));
    onDone?.();
    toast.success("Emissão de NFS-e em lote finalizada.");
  };

  const values = Object.values(results);
  const authorized = values.filter((r) => r.status === "ok").length;
  const processing = values.filter((r) => r.status === "processing").length;
  const failed = values.filter((r) => r.status === "error");
  const done = authorized + processing + failed.length;
  const total = values.length;

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!running) onOpenChange(v); }}>
      <DialogContent className="max-w-3xl rounded-none">
        <DialogHeader>
          <DialogTitle className="text-base font-bold">
            Emitir NFS-e em lote
            {environment === "sandbox" && (
              <Badge variant="outline" className="ml-2 rounded-none text-[10px]">Homologação</Badge>
            )}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] uppercase tracking-wider text-muted-foreground">
                Serviço padrão do lote
              </label>
              <Select value={defaultServiceId} onValueChange={setDefaultServiceId} disabled={running}>
                <SelectTrigger className="rounded-none">
                  <SelectValue placeholder={services.length ? "Selecione um serviço" : "Nenhum serviço cadastrado"} />
                </SelectTrigger>
                <SelectContent className="max-h-[320px]">
                  {services.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                      {s.federal_service_code ? ` · LC ${s.federal_service_code}` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col justify-end">
              <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Total selecionado</p>
              <p className="text-lg font-bold text-primary">
                {formatPrice(orders.reduce((s, o) => s + Number(o.totalPrice || 0), 0))}
              </p>
            </div>
          </div>

          <div className="border rounded-none max-h-[45vh] overflow-y-auto divide-y">
            {prepared.map(({ order, prep }) => {
              const res = results[order.key];
              return (
                <div key={order.key} className="p-3 text-sm flex items-start gap-3">
                  <div className="mt-0.5">
                    {res?.status === "ok" ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    ) : res?.status === "processing" ? (
                      <Clock className="h-4 w-4 text-blue-500" />
                    ) : res?.status === "error" ? (
                      <XCircle className="h-4 w-4 text-red-600" />
                    ) : res?.status === "running" ? (
                      <Loader2 className="h-4 w-4 animate-spin text-primary" />
                    ) : prep.problems.length ? (
                      <AlertTriangle className="h-4 w-4 text-amber-500" />
                    ) : (
                      <div className="h-4 w-4 border" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-[11px] font-bold">#{order.order_number || "—"}</span>
                      <span className="font-medium truncate">{order.customer?.nome || "Tomador"}</span>
                      <span className="text-primary font-semibold">{formatPrice(order.totalPrice)}</span>
                      {prep.service && (
                        <Badge variant="outline" className="rounded-none text-[10px]">{prep.service.name}</Badge>
                      )}
                    </div>
                    {!running && !res && services.length > 0 && (
                      <Select
                        value={overrides[order.key] || prep.service?.id || ""}
                        onValueChange={(v) => setOverrides((o) => ({ ...o, [order.key]: v }))}
                      >
                        <SelectTrigger className="rounded-none h-7 text-xs w-full sm:w-72">
                          <SelectValue placeholder="Serviço deste pedido" />
                        </SelectTrigger>
                        <SelectContent className="max-h-[280px]">
                          {services.map((s) => (
                            <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                    {res?.status === "error" && (
                      <p className="text-xs text-red-600 whitespace-pre-wrap">{res.message}</p>
                    )}
                    {res?.status === "processing" && (
                      <p className="text-xs text-blue-600">{res.message}</p>
                    )}
                    {!res && prep.problems.length > 0 && (
                      <ul className="text-xs text-amber-600 space-y-0.5">
                        {prep.problems.slice(0, 4).map((p, i) => <li key={i}>• {p}</li>)}
                        {prep.problems.length > 4 && <li>• (+{prep.problems.length - 4} pendências)</li>}
                      </ul>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="text-xs text-muted-foreground">
            {total > 0
              ? `Processados ${done} de ${total} · ${authorized} autorizada(s)${
                  processing ? ` · ${processing} em processamento` : ""
                }${failed.length ? ` · ${failed.length} com falha` : ""}`
              : `${emitables.length} de ${prepared.length} pedido(s) prontos para emissão`}
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" className="rounded-none" disabled={running} onClick={() => onOpenChange(false)}>
            Fechar
          </Button>
          {failed.length > 0 && !running && (
            <Button
              variant="outline"
              className="rounded-none"
              onClick={() => runBatch(failed.map((f) => f.key))}
            >
              Tentar novamente ({failed.length})
            </Button>
          )}
          <Button
            className="rounded-none"
            disabled={running || emitables.length === 0}
            onClick={() => runBatch()}
          >
            {running && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            Emitir {emitables.length} NFS-e
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default BatchEmitServiceInvoiceDialog;
