import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useFiscalScenarios } from "@/hooks/useFiscalScenarios";
import type { FiscalRuleRecord } from "@/lib/fiscal/resolveFiscalRule";
import {
  buildEmissionItems,
  buildItemFiscalBase,
  resolveColunaCenario,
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
import { AlertTriangle, CheckCircle2, FileText, Loader2, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatBRL, mergeItemsForUnified, type KanbanOrderGroup } from "./pedidos-kanban-utils";

type DocType = "NFE" | "NFCE";

export interface EmittedInvoiceInfo {
  number: string | null;
  accessKey: string | null;
  pdfUrl: string | null;
  xmlUrl: string | null;
  status: string | null;
  raw: any;
}

/** Extrai número, chave e URLs da resposta da emissão (Spedy / NFS-e). */
export const extractInvoiceInfo = (data: any): EmittedInvoiceInfo => ({
  number:
    data?.invoice?.number ?? data?.number ?? data?.invoice_number ?? data?.nota_fiscal_numero ?? null,
  accessKey:
    data?.invoice?.access_key ??
    data?.access_key ??
    data?.chave_acesso ??
    data?.invoice?.chave_acesso ??
    null,
  pdfUrl: data?.pdf_url ?? data?.invoice?.pdf_url ?? data?.pdfUrl ?? null,
  xmlUrl: data?.xml_url ?? data?.invoice?.xml_url ?? data?.xmlUrl ?? null,
  status: data?.status ?? data?.invoice?.status ?? null,
  raw: data,
});

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  /** Um pedido (emissão individual) ou vários do mesmo cliente (nota única). */
  groups: KanbanOrderGroup[];
  companyId: string;
  productsMap: Record<string, any>;
  fiscalDefaults?: Record<string, any>;
  environment?: "sandbox" | "production";
  onEmitted: (info: EmittedInvoiceInfo) => void | Promise<void>;
}

const KanbanInvoiceDialog = ({
  open,
  onOpenChange,
  groups,
  companyId,
  productsMap,
  fiscalDefaults = {},
  environment = "sandbox",
  onEmitted,
}: Props) => {
  const unified = groups.length > 1;
  const primary = groups[0];
  const customer: any = primary?.customer || {};

  const [docType, setDocType] = useState<DocType>("NFE");
  const [scenarioId, setScenarioId] = useState("");
  const [emitting, setEmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const items = useMemo(
    () => (unified ? mergeItemsForUnified(groups) : groups.flatMap((g) => g.items || [])),
    [groups, unified],
  );
  const total = useMemo(() => groups.reduce((sum, g) => sum + g.totalPrice, 0), [groups]);

  const { data: scenarios = [] } = useFiscalScenarios(companyId);
  const activeScenarios = useMemo(
    () => (scenarios as any[]).filter((s: any) => s.ativo),
    [scenarios],
  );

  useEffect(() => {
    if (!open) return;
    setError(null);
    setEmitting(false);
    const fromOrders = groups.map((g) => g.fiscal_scenario_id).find(Boolean);
    if (fromOrders && activeScenarios.some((s: any) => s.id === fromOrders)) {
      setScenarioId(fromOrders);
      return;
    }
    try {
      const last = localStorage.getItem(`fiscal:last-scenario:${companyId}`);
      if (last && activeScenarios.some((s: any) => s.id === last)) {
        setScenarioId(last);
        return;
      }
    } catch {
      /* storage indisponível */
    }
    if (activeScenarios.length > 0) setScenarioId((prev) => prev || activeScenarios[0].id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, activeScenarios]);

  const { data: rules = [] } = useQuery({
    queryKey: ["kanban-fiscal-rules", scenarioId],
    enabled: open && !!scenarioId,
    queryFn: async () => {
      const { data, error: err } = await supabase
        .from("fiscal_rules")
        .select("*")
        .eq("scenario_id", scenarioId)
        .eq("ativo", true);
      if (err) throw err;
      return (data || []) as unknown as FiscalRuleRecord[];
    },
  });

  const prepared = useMemo(() => {
    const scenario = activeScenarios.find((s: any) => s.id === scenarioId);
    const problems: string[] = [];
    if (!scenarioId || !scenario) problems.push("Selecione um cenário fiscal ativo.");
    if (scenarioId && rules.length === 0) problems.push("O cenário fiscal selecionado não possui regras ativas.");

    const getFiscal = (item: any) => buildItemFiscalBase(item, productsMap, fiscalDefaults);
    problems.push(...validateEmission({ customer, items, docType, getFiscal, productsMap }));

    const indicadorIeCadastro = String(
      customer?.indicador_ie || (customer?.inscricao_estadual ? "1" : "9"),
    );
    const indicadorIe =
      environment === "sandbox" && indicadorIeCadastro === "1" ? "9" : indicadorIeCadastro;
    const contribuinte = indicadorIe === "1";
    const consumidorFinal = true;

    const built = buildEmissionItems({
      items,
      rules,
      scenario,
      ufDestino: (customer?.endereco_uf || "").toUpperCase() || null,
      coluna: resolveColunaCenario(consumidorFinal, contribuinte),
      consumidorFinal,
      getFiscal,
    });
    problems.push(...built.pendencias);

    return {
      scenario,
      problems,
      indicadorIe,
      inscricaoEstadual: contribuinte ? customer?.inscricao_estadual || undefined : undefined,
      built,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scenarioId, activeScenarios, rules, items, docType, productsMap, fiscalDefaults, environment]);

  const handleEmit = async () => {
    if (prepared.problems.length > 0) {
      toast.error(
        `Não é possível emitir a nota:\n• ${prepared.problems.slice(0, 5).join("\n• ")}${
          prepared.problems.length > 5 ? `\n(+${prepared.problems.length - 5} pendências)` : ""
        }`,
        { duration: 10000 },
      );
      return;
    }
    setEmitting(true);
    setError(null);
    try {
      const primarySaleId =
        primary.origem === "store_order"
          ? primary.items[0]?.id || primary.key
          : primary.sale_id || primary.key;
      const observacoes = prepared.built.infos.join(" ");
      const { data, error: invokeError } = await supabase.functions.invoke(
        "emit-spedy-product-invoice",
        {
          body: {
            sale_id: primarySaleId,
            fiscal_document_type: docType,
            overrides: {
              natureza_operacao: prepared.scenario?.natureza_operacao || undefined,
              finalidade: prepared.scenario?.finalidade || "1",
              indicador_presenca: "9",
              consumidor_final: "1",
              indicador_ie: prepared.indicadorIe,
              inscricao_estadual: prepared.inscricaoEstadual,
              modalidade_frete: "9",
              numero_pedido_compra: primary.order_number ? String(primary.order_number) : undefined,
              observacoes: observacoes || undefined,
              additionalInformation: observacoes || undefined,
              reuse_canceled_number: false,
              items: prepared.built.items,
            },
          },
        },
      );
      if (invokeError) {
        const info = await resolveSpedyInvokeError(invokeError, "Falha ao emitir a nota fiscal.");
        throw new Error(info.message);
      }
      if (data?.ok === false) {
        const info = resolveSpedyDataError(data, "Falha ao emitir a nota fiscal.");
        throw new Error(info.message);
      }
      const info = extractInvoiceInfo(data);
      await onEmitted(info);
      toast.success(
        environment === "sandbox"
          ? "Nota fiscal emitida em homologação com sucesso!"
          : "Nota fiscal emitida com sucesso!",
      );
      onOpenChange(false);
    } catch (err: any) {
      const message = err?.message || "Erro ao emitir a nota fiscal.";
      setError(message);
      toast.error(message, { duration: 12000 });
    } finally {
      setEmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!emitting) onOpenChange(v); }}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base font-bold">
            <FileText className="h-5 w-5 text-emerald-600" />
            {unified
              ? `Emitir 1 nota única para ${groups.length} pedidos`
              : `Emitir nota fiscal — Pedido #${primary?.order_number || "—"}`}
            {environment === "sandbox" && (
              <Badge variant="outline" className="ml-1 text-[10px]">Homologação</Badge>
            )}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="rounded-lg border p-3 text-sm space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold">{customer?.nome || "Cliente não informado"}</span>
              <span className="font-bold text-primary">{formatBRL(total)}</span>
            </div>
            {customer?.cpf_cnpj && (
              <p className="text-xs text-muted-foreground">CPF/CNPJ: {customer.cpf_cnpj}</p>
            )}
            {unified && (
              <p className="text-xs text-muted-foreground">
                Pedidos: {groups.map((g) => `#${g.order_number || g.key}`).join(", ")}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] uppercase tracking-wider text-muted-foreground">Documento</label>
              <Select value={docType} onValueChange={(v) => setDocType(v as DocType)} disabled={emitting}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="NFE">NF-e (modelo 55)</SelectItem>
                  <SelectItem value="NFCE">NFC-e (modelo 65)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-[11px] uppercase tracking-wider text-muted-foreground">Cenário fiscal</label>
              <Select value={scenarioId} onValueChange={setScenarioId} disabled={emitting}>
                <SelectTrigger>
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

          <div className="border rounded-lg max-h-[30vh] overflow-y-auto divide-y">
            {items.map((item: any, idx: number) => (
              <div key={item.id || idx} className="p-2.5 text-sm flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium truncate">{item.produto_nome || item.product_name || `Item ${idx + 1}`}</p>
                  <p className="text-xs text-muted-foreground">
                    {Number(item.quantidade || 1)} × {formatBRL(item.preco_unitario)}
                  </p>
                </div>
                <span className="font-semibold shrink-0">{formatBRL(item.preco_total)}</span>
              </div>
            ))}
          </div>

          {prepared.problems.length > 0 && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-800 space-y-1">
              <p className="font-semibold flex items-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5" /> Pendências antes de emitir
              </p>
              <ul className="space-y-0.5">
                {prepared.problems.slice(0, 6).map((p, i) => (
                  <li key={i}>• {p}</li>
                ))}
                {prepared.problems.length > 6 && <li>• (+{prepared.problems.length - 6} pendências)</li>}
              </ul>
            </div>
          )}

          {prepared.problems.length === 0 && (
            <p className="text-xs text-emerald-700 flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5" /> Pedido validado e pronto para emissão.
            </p>
          )}

          {error && (
            <div className="rounded-lg border border-red-300 bg-red-50 p-3 text-xs text-red-700 flex items-start gap-2">
              <XCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span className="whitespace-pre-wrap">{error}</span>
            </div>
          )}
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" disabled={emitting} onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            className={cn("bg-emerald-600 hover:bg-emerald-700 text-white")}
            disabled={emitting || prepared.problems.length > 0}
            onClick={handleEmit}
          >
            {emitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            Emitir {docType === "NFCE" ? "NFC-e" : "NF-e"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default KanbanInvoiceDialog;
