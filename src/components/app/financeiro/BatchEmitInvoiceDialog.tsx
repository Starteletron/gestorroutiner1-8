import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useFiscalScenarios } from "@/hooks/useFiscalScenarios";
import type { FiscalRuleRecord } from "@/lib/fiscal/resolveFiscalRule";
import {
  buildEmissionItems,
  buildItemFiscalBase,
  resolveColunaCenario,
  resolveUfDestino,
  validateEmission,
} from "@/lib/fiscal/emission";
import { resolveSpedyDataError, resolveSpedyInvokeError } from "@/lib/spedy-error";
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
import { AlertTriangle, CheckCircle2, Loader2, XCircle } from "lucide-react";

type DocType = "NFE" | "NFCE";

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  orders: any[];
  companyId: string;
  productsMap: Record<string, any>;
  fiscalDefaults?: Record<string, any>;
  /** UF da empresa emitente (fallback quando o cliente não tem UF). */
  ufEmitente?: string | null;
  environment?: "sandbox" | "production";
  onDone?: () => void;
}

interface OrderResult {
  key: string;
  status: "pending" | "running" | "ok" | "error";
  message?: string;
}

const formatPrice = (v: number) =>
  (v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const BatchEmitInvoiceDialog = ({
  open,
  onOpenChange,
  orders,
  companyId,
  productsMap,
  fiscalDefaults = {},
  ufEmitente = null,
  environment = "sandbox",
  onDone,
}: Props) => {
  const queryClient = useQueryClient();
  const [docType, setDocType] = useState<DocType>("NFE");
  const [defaultScenarioId, setDefaultScenarioId] = useState("");
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState<Record<string, OrderResult>>({});

  const { data: scenarios = [] } = useFiscalScenarios(companyId);
  const activeScenarios = useMemo(
    () => (scenarios as any[]).filter((s: any) => s.ativo),
    [scenarios],
  );

  useEffect(() => {
    if (!open) return;
    setResults({});
    if (defaultScenarioId) return;
    const fromOrders = orders.map((o) => o.fiscal_scenario_id).find(Boolean);
    if (fromOrders && activeScenarios.some((s: any) => s.id === fromOrders)) {
      setDefaultScenarioId(fromOrders);
      return;
    }
    try {
      const last = localStorage.getItem(`fiscal:last-scenario:${companyId}`);
      if (last && activeScenarios.some((s: any) => s.id === last)) setDefaultScenarioId(last);
    } catch {
      /* storage indisponível */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, activeScenarios, orders]);

  const scenarioIds = useMemo(() => {
    const ids = new Set<string>();
    orders.forEach((o) => {
      const id = o.fiscal_scenario_id || defaultScenarioId;
      if (id) ids.add(id);
    });
    return Array.from(ids);
  }, [orders, defaultScenarioId]);

  const { data: rulesByScenario = {} } = useQuery({
    queryKey: ["fiscal-rules-lote", scenarioIds.slice().sort().join(",")],
    enabled: open && scenarioIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("fiscal_rules")
        .select("*")
        .in("scenario_id", scenarioIds)
        .eq("ativo", true);
      if (error) throw error;
      const map: Record<string, FiscalRuleRecord[]> = {};
      ((data || []) as any[]).forEach((r: any) => {
        (map[r.scenario_id] ||= []).push(r as FiscalRuleRecord);
      });
      return map;
    },
  });

  /** Prepara o payload de um pedido: cenário, validações e itens já calculados. */
  const prepareOrder = (order: any) => {
    const scenarioId: string = order.fiscal_scenario_id || defaultScenarioId;
    const scenario = activeScenarios.find((s: any) => s.id === scenarioId);
    const rules = (rulesByScenario as Record<string, FiscalRuleRecord[]>)[scenarioId] || [];
    const problems: string[] = [];
    if (!scenarioId || !scenario) problems.push("Pedido sem cenário fiscal definido.");
    if (scenarioId && rules.length === 0) problems.push("O cenário fiscal não possui regras ativas.");

    const customer = order.customer || {};
    const getFiscal = (item: any) => buildItemFiscalBase(item, productsMap, fiscalDefaults);
    problems.push(
      ...validateEmission({ customer, items: order.items || [], docType, getFiscal, productsMap }),
    );

    const indicadorIeCadastro = String(
      customer?.indicador_ie || (customer?.inscricao_estadual ? "1" : "9"),
    );
    // Em homologação a SEFAZ recusa IEs reais (rejeição 209/233)
    const indicadorIe =
      environment === "sandbox" && indicadorIeCadastro === "1" ? "9" : indicadorIeCadastro;
    const contribuinte = indicadorIe === "1";
    const consumidorFinal = true;

    const { ufDestino: ufEfetiva, ufAssumida } = resolveUfDestino({
      customerUf: customer?.endereco_uf,
      ufEmitente,
      docType,
    });

    const built = buildEmissionItems({
      items: order.items || [],
      rules,
      scenario,
      ufDestino: ufEfetiva,
      ufEmitente,
      ufAssumida,
      docType,
      coluna: resolveColunaCenario(consumidorFinal, contribuinte),
      consumidorFinal,
      getFiscal,
    });
    problems.push(...built.pendencias);

    return {
      scenarioId,
      scenario,
      problems,
      indicadorIe,
      inscricaoEstadual: contribuinte ? customer?.inscricao_estadual || undefined : undefined,
      built,
    };
  };

  const prepared = useMemo(
    () => orders.map((o) => ({ order: o, prep: prepareOrder(o) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [orders, defaultScenarioId, rulesByScenario, docType, productsMap, ufEmitente],
  );

  const emitables = prepared.filter((p) => p.prep.problems.length === 0);

  /** Persiste o cenário aplicado no pedido, como acontece na tela de detalhe. */
  const persistScenario = async (order: any, scenarioId: string) => {
    if (order.fiscal_scenario_id === scenarioId) return;
    try {
      if (order.origem_pdv) {
        await supabase.from("sales").update({ fiscal_scenario_id: scenarioId }).eq("id", order.key);
      } else {
        const ids = Array.from(
          new Set((order.items || []).map((i: any) => i.source_order_id || i.id).filter(Boolean)),
        ) as string[];
        if (ids.length) {
          await supabase.from("store_orders").update({ fiscal_scenario_id: scenarioId }).in("id", ids);
          await supabase.from("food_orders").update({ fiscal_scenario_id: scenarioId }).in("id", ids);
        }
      }
    } catch {
      /* não impede a emissão */
    }
  };

  const runBatch = async (only?: string[]) => {
    const queue = emitables.filter((p) => !only || only.includes(p.order.key));
    if (queue.length === 0) return;
    setRunning(true);
    const next: Record<string, OrderResult> = { ...results };
    queue.forEach((p) => { next[p.order.key] = { key: p.order.key, status: "pending" }; });
    setResults({ ...next });

    for (const { order, prep } of queue) {
      setResults((r) => ({ ...r, [order.key]: { key: order.key, status: "running" } }));
      try {
        await persistScenario(order, prep.scenarioId);
        const observacoes = prep.built.infos.join(" ");
        const { data, error } = await supabase.functions.invoke("emit-spedy-product-invoice", {
          body: {
            sale_id: order.key,
            fiscal_document_type: docType,
            overrides: {
              natureza_operacao: prep.scenario?.natureza_operacao || undefined,
              finalidade: prep.scenario?.finalidade || "1",
              indicador_presenca: "9",
              consumidor_final: "1",
              indicador_ie: prep.indicadorIe,
              inscricao_estadual: prep.inscricaoEstadual,
              modalidade_frete: "9",
              numero_pedido_compra: order.order_number ? String(order.order_number) : undefined,
              observacoes: observacoes || undefined,
              additionalInformation: observacoes || undefined,
              reuse_canceled_number: false,
              items: prep.built.items,
            },
          },
        });
        if (error) {
          const info = await resolveSpedyInvokeError(error, "Falha ao emitir NF-e na Spedy.");
          throw new Error(info.message);
        }
        if (data?.ok === false) {
          const info = resolveSpedyDataError(data, "Falha ao emitir NF-e na Spedy.");
          throw new Error(info.message);
        }
        // Avança o pedido para a coluna "NF Emitida" do Kanban
        try {
          const numero = data?.invoice?.number ?? data?.number ?? data?.invoice_number ?? null;
          const pdf = data?.pdf_url ?? data?.invoice?.pdf_url ?? null;
          const chave = data?.access_key ?? data?.invoice?.access_key ?? data?.chave_acesso ?? null;
          if (order.origem_pdv) {
            await supabase
              .from("sales")
              .update({
                pipeline_stage: "nf_emitida",
                nota_fiscal_numero: numero ? String(numero) : undefined,
                nota_fiscal_url: pdf || undefined,
                nota_fiscal_chave: chave || undefined,
              } as any)
              .eq("id", order.key);
          } else {
            const ids = Array.from(
              new Set((order.items || []).map((i: any) => i.source_order_id || i.id).filter(Boolean)),
            ) as string[];
            if (ids.length) {
              await supabase
                .from("store_orders")
                .update({
                  status: "nf_emitida",
                  nota_fiscal_numero: numero ? String(numero) : undefined,
                  nota_fiscal_url: pdf || undefined,
                } as any)
                .in("id", ids);
            }
          }
        } catch {
          /* a nota já foi emitida; não interrompe o lote */
        }
        setResults((r) => ({ ...r, [order.key]: { key: order.key, status: "ok" } }));
      } catch (err: any) {
        setResults((r) => ({
          ...r,
          [order.key]: { key: order.key, status: "error", message: err?.message || "Erro desconhecido" },
        }));
      }
    }

    setRunning(false);
    ["financeiro-pdv-sales", "financeiro-pdv-invoice-status", "financeiro-pedidos-site", "fiscal-invoices", "store-orders", "lavajato-orders"].forEach(
      (k) => queryClient.invalidateQueries({ queryKey: [k] }),
    );
    onDone?.();
    toast.success("Emissão em lote finalizada.");
  };

  const done = Object.values(results).filter((r) => r.status === "ok" || r.status === "error").length;
  const failed = Object.values(results).filter((r) => r.status === "error");
  const total = Object.keys(results).length;

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!running) onOpenChange(v); }}>
      <DialogContent className="max-w-3xl rounded-none">
        <DialogHeader>
          <DialogTitle className="text-base font-bold">
            Emitir nota fiscal em lote
            {environment === "sandbox" && (
              <Badge variant="outline" className="ml-2 rounded-none text-[10px]">Homologação</Badge>
            )}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] uppercase tracking-wider text-muted-foreground">Documento</label>
              <Select value={docType} onValueChange={(v) => setDocType(v as DocType)} disabled={running}>
                <SelectTrigger className="rounded-none"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="NFE">NF-e (modelo 55)</SelectItem>
                  <SelectItem value="NFCE">NFC-e (modelo 65)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-[11px] uppercase tracking-wider text-muted-foreground">
                Cenário para pedidos sem cenário
              </label>
              <Select value={defaultScenarioId} onValueChange={setDefaultScenarioId} disabled={running}>
                <SelectTrigger className="rounded-none">
                  <SelectValue placeholder={activeScenarios.length ? "Selecione um cenário" : "Nenhum cenário ativo"} />
                </SelectTrigger>
                <SelectContent>
                  {activeScenarios.map((s: any) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.nome}
                      {s.natureza_operacao ? ` · ${s.natureza_operacao}` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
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
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-[11px] font-bold">#{order.order_number || "—"}</span>
                      <span className="font-medium truncate">{order.customer?.nome || "Cliente"}</span>
                      <span className="text-primary font-semibold">{formatPrice(order.totalPrice)}</span>
                      {prep.scenario && (
                        <Badge variant="outline" className="rounded-none text-[10px]">{prep.scenario.nome}</Badge>
                      )}
                    </div>
                    {res?.status === "error" && (
                      <p className="text-xs text-red-600 mt-1 whitespace-pre-wrap">{res.message}</p>
                    )}
                    {res?.status !== "error" && prep.problems.length > 0 && (
                      <ul className="text-xs text-amber-600 mt-1 space-y-0.5">
                        {prep.problems.slice(0, 4).map((p, i) => <li key={i}>• {p}</li>)}
                        {prep.problems.length > 4 && <li>• (+{prep.problems.length - 4} pendências)</li>}
                      </ul>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className={cn("text-xs text-muted-foreground")}>
            {total > 0
              ? `Processados ${done} de ${total}${failed.length ? ` · ${failed.length} com falha` : ""}`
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
            Emitir {emitables.length} nota(s)
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default BatchEmitInvoiceDialog;
