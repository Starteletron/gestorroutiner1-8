import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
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
import { Input } from "@/components/ui/input";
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
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  Loader2,
  MapPin,
  Pencil,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { formatBRL, groupTomador, groupTomadorCustomerId, mergeItemsForUnified, type KanbanOrderGroup } from "./pedidos-kanban-utils";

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
  /** UF da empresa emitente (fallback quando o cliente não tem UF). */
  ufEmitente?: string | null;
  environment?: "sandbox" | "production";
  onEmitted: (info: EmittedInvoiceInfo) => void | Promise<void>;
}

interface AddressDraft {
  cep: string;
  rua: string;
  numero: string;
  bairro: string;
  cidade: string;
  uf: string;
  inscricaoEstadual: string;
  indicadorIe: string;
}

const onlyDigits = (v: unknown) => String(v ?? "").replace(/\D/g, "");

const formatCep = (v: string) => {
  const d = onlyDigits(v).slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
};

const addressFromCustomer = (c: any): AddressDraft => ({
  cep: c?.endereco_cep ? formatCep(String(c.endereco_cep)) : "",
  rua: c?.endereco_rua || "",
  numero: c?.endereco_numero || "",
  bairro: c?.endereco_bairro || "",
  cidade: c?.endereco_cidade || "",
  uf: String(c?.endereco_uf || "").toUpperCase(),
  inscricaoEstadual: c?.inscricao_estadual || "",
  indicadorIe: String(c?.indicador_ie || (c?.inscricao_estadual ? "1" : "9")),
});

const isAddressComplete = (c: any) =>
  Boolean(c?.endereco_rua && c?.endereco_cidade && c?.endereco_uf && c?.endereco_cep);

const KanbanInvoiceDialog = ({
  open,
  onOpenChange,
  groups,
  companyId,
  productsMap,
  fiscalDefaults = {},
  ufEmitente = null,
  environment = "sandbox",
  onEmitted,
}: Props) => {
  const queryClient = useQueryClient();
  const unified = groups.length > 1;
  const primary =
    groups.find((g) => g.customer && (g.customer.nome || g.customer.cpf_cnpj)) || groups[0];
  // Tomador: quando o pedido tem contrato, o tomador é a contraparte do contrato.
  const primaryTomador = primary ? groupTomador(primary) : {};

  const [docType, setDocType] = useState<DocType>("NFE");
  const [scenarioId, setScenarioId] = useState("");
  const [emitting, setEmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Cliente editável localmente (endereço/IE) — persiste em pdv_customers ao salvar.
  const [customer, setCustomer] = useState<any>(primaryTomador || {});
  const [addressOpen, setAddressOpen] = useState(false);
  const [addressDraft, setAddressDraft] = useState<AddressDraft>(() => addressFromCustomer(primaryTomador));
  const [cepLoading, setCepLoading] = useState(false);
  const [savingAddress, setSavingAddress] = useState(false);
  const ufInputRef = useRef<HTMLInputElement | null>(null);

  // Correções de NCM por item (chave = id do item ou índice).
  const [ncmEdits, setNcmEdits] = useState<Record<string, string>>({});
  const [ncmSaveToProduct, setNcmSaveToProduct] = useState<Record<string, boolean>>({});
  const [openNcmKey, setOpenNcmKey] = useState<string | null>(null);
  const [savingNcmKey, setSavingNcmKey] = useState<string | null>(null);
  const ncmInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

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
    setCustomer(primaryTomador || {});
    setAddressDraft(addressFromCustomer(primaryTomador));
    setAddressOpen(false);
    setNcmEdits({});
    setNcmSaveToProduct({});
    setOpenNcmKey(null);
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
    if (activeScenarios.length > 0) setScenarioId((prev) => prev || activeScenarios[0]?.id || "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, activeScenarios]);

  // Lembra o último cenário usado nesta empresa para agilizar as próximas emissões.
  useEffect(() => {
    if (!scenarioId || !companyId) return;
    try {
      localStorage.setItem(`fiscal:last-scenario:${companyId}`, scenarioId);
    } catch {
      /* storage indisponível */
    }
  }, [scenarioId, companyId]);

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

  /** Mapa de produtos com as correções de NCM já aplicadas localmente. */
  const effectiveProductsMap = useMemo(() => {
    const map: Record<string, any> = { ...productsMap };
    items.forEach((item: any, idx: number) => {
      const key = String(item.id ?? idx);
      const edited = ncmEdits[key];
      if (edited && item.product_id) {
        map[item.product_id] = { ...(map[item.product_id] || {}), ncm: onlyDigits(edited) };
      }
    });
    return map;
  }, [productsMap, items, ncmEdits]);

  const prepared = useMemo(() => {
    const scenario = activeScenarios.find((s: any) => s.id === scenarioId);
    const problems: string[] = [];
    if (!scenarioId || !scenario) problems.push("Selecione um cenário fiscal ativo.");
    if (scenarioId && rules.length === 0) problems.push("O cenário fiscal selecionado não possui regras ativas.");

    const getFiscal = (item: any) => buildItemFiscalBase(item, effectiveProductsMap, fiscalDefaults);
    problems.push(
      ...validateEmission({ customer, items, docType, getFiscal, productsMap: effectiveProductsMap }),
    );

    const indicadorIeCadastro = String(
      customer?.indicador_ie || (customer?.inscricao_estadual ? "1" : "9"),
    );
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
      items,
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
      scenario,
      problems,
      indicadorIe,
      ufEfetiva,
      ufAssumida,
      inscricaoEstadual: contribuinte ? customer?.inscricao_estadual || undefined : undefined,
      built,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scenarioId, activeScenarios, rules, items, docType, effectiveProductsMap, fiscalDefaults, environment, customer, ufEmitente]);

  const addressMissing = docType !== "NFCE" && !isAddressComplete(customer);
  const isPessoaFisica =
    String(customer?.tipo_pessoa || "").toLowerCase() === "fisica" ||
    onlyDigits(customer?.cpf_cnpj).length === 11 ||
    String(customer?.categoria || "").toLowerCase().includes("final");

  /** Diagnóstico fiscal de cada item (NCM/CFOP) para exibir badge e corrigir inline. */
  const itemDiagnostics = useMemo(() => {
    const scenario = activeScenarios.find((s: any) => s.id === scenarioId);
    const indicadorIeCadastro = String(
      customer?.indicador_ie || (customer?.inscricao_estadual ? "1" : "9"),
    );
    const indicadorIe =
      environment === "sandbox" && indicadorIeCadastro === "1" ? "9" : indicadorIeCadastro;
    const contribuinte = indicadorIe === "1";
    const { ufDestino: ufEfetiva } = resolveUfDestino({
      customerUf: customer?.endereco_uf,
      ufEmitente,
      docType,
    });
    const built = buildEmissionItems({
      items,
      rules,
      scenario,
      ufDestino: ufEfetiva,
      ufEmitente,
      docType,
      coluna: resolveColunaCenario(true, contribuinte),
      consumidorFinal: true,
      getFiscal: (item: any) => buildItemFiscalBase(item, effectiveProductsMap, fiscalDefaults),
    });
    return items.map((item: any, idx: number) => {
      const key = String(item.id ?? idx);
      const base = buildItemFiscalBase(item, effectiveProductsMap, fiscalDefaults);
      const payload: any = built.items[idx] || {};
      const ncm = onlyDigits(payload.ncm || base.ncm);
      const cfop = String(payload.cfop || base.cfop || "");
      const ncmOk = ncm.length === 8 && ncm !== "00000000";
      const cfopOk = Boolean(cfop);
      const cstOk = Boolean(payload.cst_icms || base.cst_icms);
      return {
        key,
        ncm,
        cfop,
        ncmOk,
        cfopOk,
        cstOk,
        ready: ncmOk && cfopOk && cstOk,
      };
    });
  }, [items, rules, activeScenarios, scenarioId, customer, environment, effectiveProductsMap, fiscalDefaults, ufEmitente, docType]);

  const handleCepBlur = async () => {
    const digits = onlyDigits(addressDraft.cep);
    if (digits.length !== 8) return;
    setCepLoading(true);
    try {
      const res = await fetch(`https://viacep.com.br/ws/${digits}/json/`);
      const data = await res.json();
      if (data?.erro) {
        toast.error("CEP não encontrado.");
        return;
      }
      setAddressDraft((prev) => ({
        ...prev,
        rua: data.logradouro || prev.rua,
        bairro: data.bairro || prev.bairro,
        cidade: data.localidade || prev.cidade,
        uf: String(data.uf || prev.uf).toUpperCase(),
      }));
    } catch {
      toast.error("Não foi possível consultar o CEP agora.");
    } finally {
      setCepLoading(false);
    }
  };

  const handleSaveAddress = async () => {
    const digits = onlyDigits(addressDraft.cep);
    if (!addressDraft.rua || !addressDraft.cidade || !addressDraft.uf || digits.length !== 8) {
      toast.error("Preencha CEP, rua, cidade e UF para completar o endereço.");
      return;
    }
    const patch = {
      endereco_cep: digits,
      endereco_rua: addressDraft.rua.trim(),
      endereco_numero: addressDraft.numero.trim(),
      endereco_bairro: addressDraft.bairro.trim(),
      endereco_cidade: addressDraft.cidade.trim(),
      endereco_uf: addressDraft.uf.toUpperCase(),
      inscricao_estadual: addressDraft.inscricaoEstadual.trim() || null,
      indicador_ie: addressDraft.indicadorIe,
    };
    setCustomer((prev: any) => ({ ...prev, ...patch }));
    setAddressOpen(false);

    const customerId = (primary ? groupTomadorCustomerId(primary) : null) || customer?.id;
    if (!customerId) {
      toast.success("Endereço atualizado para esta emissão.");
      return;
    }
    setSavingAddress(true);
    try {
      const { error: updErr } = await supabase
        .from("pdv_customers")
        .update(patch as any)
        .eq("id", customerId);
      if (updErr) throw updErr;
      void queryClient.invalidateQueries({ queryKey: ["store-orders"] });
      toast.success("Endereço salvo no cadastro do cliente.");
    } catch (err: any) {
      toast.error(
        `Endereço aplicado nesta emissão, mas não foi salvo no cadastro: ${err?.message || "erro desconhecido"}`,
      );
    } finally {
      setSavingAddress(false);
    }
  };

  const handleSaveNcm = async (item: any, key: string) => {
    const digits = onlyDigits(ncmEdits[key] ?? "");
    if (digits.length !== 8) {
      toast.error("Informe os 8 dígitos do NCM.");
      return;
    }
    setNcmEdits((prev) => ({ ...prev, [key]: digits }));
    setOpenNcmKey(null);

    if (ncmSaveToProduct[key] && item?.product_id) {
      setSavingNcmKey(key);
      try {
        const { error: updErr } = await supabase
          .from("products")
          .update({ ncm: digits } as any)
          .eq("id", item.product_id);
        if (updErr) throw updErr;
        void queryClient.invalidateQueries({ queryKey: ["store-orders-products"] });
        toast.success(`NCM ${digits} salvo no cadastro do produto.`);
      } catch (err: any) {
        toast.error(
          `NCM aplicado nesta emissão, mas não foi salvo no produto: ${err?.message || "erro desconhecido"}`,
        );
      } finally {
        setSavingNcmKey(null);
      }
    } else {
      toast.success(`NCM ${digits} aplicado a este item.`);
    }
  };

  const handleEmit = async () => {
    if (!primary) return;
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
              // Tomador/destinatário da nota: contraparte do contrato quando o pedido tem contrato.
              receiver: {
                name: customer?.nome || "",
                document: onlyDigits(customer?.cpf_cnpj),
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

  const addressComplete = isAddressComplete(customer);

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!emitting) onOpenChange(v); }}>
      <DialogContent className="max-w-2xl max-h-[90vh] flex flex-col gap-3 p-4 sm:p-6">
        <DialogHeader className="shrink-0">
          <DialogTitle className="flex items-center gap-2 text-base font-bold pr-6">
            <FileText className="h-5 w-5 text-emerald-600 shrink-0" />
            <span className="truncate">
              {unified
                ? `Emitir 1 nota única para ${groups.length} pedidos`
                : `Emitir nota fiscal — Pedido #${primary?.order_number || "—"}`}
            </span>
            {environment === "sandbox" && (
              <Badge variant="outline" className="ml-1 text-[10px] shrink-0">Homologação</Badge>
            )}
          </DialogTitle>
        </DialogHeader>

        <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-3">
          {/* Card do cliente com ação rápida de endereço */}
          <div className="rounded-lg border p-3 text-sm space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-semibold truncate">{customer?.nome || "Cliente não informado"}</p>
                {customer?.cpf_cnpj && (
                  <p className="text-xs text-muted-foreground">CPF/CNPJ: {customer.cpf_cnpj}</p>
                )}
                {unified && (
                  <p className="text-xs text-muted-foreground">
                    Pedidos: {groups.map((g) => `#${g.order_number || g.key}`).join(", ")}
                  </p>
                )}
              </div>
              <span className="font-bold text-primary shrink-0">{formatBRL(total)}</span>
            </div>

            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span
                className={cn(
                  "inline-flex items-center gap-1 text-[11px] font-medium",
                  addressComplete ? "text-emerald-700" : "text-amber-700",
                )}
              >
                <MapPin className="h-3.5 w-3.5" />
                {addressComplete
                  ? `${customer.endereco_rua}, ${customer.endereco_numero || "s/n"} · ${customer.endereco_cidade}/${customer.endereco_uf}`
                  : "Endereço do cliente incompleto"}
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 text-xs gap-1.5"
                disabled={emitting}
                onClick={() => {
                  setAddressDraft(addressFromCustomer(customer));
                  setAddressOpen((v) => !v);
                }}
              >
                <Pencil className="h-3.5 w-3.5" />
                Completar / Editar Endereço
              </Button>
            </div>

            {prepared.ufAssumida && prepared.ufEfetiva && (
              <p className="text-[11px] text-sky-700 dark:text-sky-400">
                Cliente sem UF cadastrada — usando a UF do emitente ({prepared.ufEfetiva}) para aplicar as regras do cenário.
              </p>
            )}

            {addressOpen && (
              <div className="rounded-md border bg-muted/30 p-3 space-y-2">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div className="col-span-2 sm:col-span-1">
                    <label className="text-[10px] uppercase tracking-wider text-muted-foreground">CEP</label>
                    <Input
                      value={addressDraft.cep}
                      onChange={(e) => setAddressDraft((p) => ({ ...p, cep: formatCep(e.target.value) }))}
                      onBlur={handleCepBlur}
                      placeholder="00000-000"
                      className="h-9 text-xs"
                      disabled={cepLoading}
                    />
                  </div>
                  <div className="col-span-2 sm:col-span-3">
                    <label className="text-[10px] uppercase tracking-wider text-muted-foreground">Rua</label>
                    <Input
                      value={addressDraft.rua}
                      onChange={(e) => setAddressDraft((p) => ({ ...p, rua: e.target.value }))}
                      className="h-9 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] uppercase tracking-wider text-muted-foreground">Número</label>
                    <Input
                      value={addressDraft.numero}
                      onChange={(e) => setAddressDraft((p) => ({ ...p, numero: e.target.value }))}
                      className="h-9 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] uppercase tracking-wider text-muted-foreground">Bairro</label>
                    <Input
                      value={addressDraft.bairro}
                      onChange={(e) => setAddressDraft((p) => ({ ...p, bairro: e.target.value }))}
                      className="h-9 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] uppercase tracking-wider text-muted-foreground">Cidade</label>
                    <Input
                      value={addressDraft.cidade}
                      onChange={(e) => setAddressDraft((p) => ({ ...p, cidade: e.target.value }))}
                      className="h-9 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] uppercase tracking-wider text-muted-foreground">UF</label>
                    <Input
                      ref={ufInputRef}
                      value={addressDraft.uf}
                      onChange={(e) =>
                        setAddressDraft((p) => ({ ...p, uf: e.target.value.toUpperCase().slice(0, 2) }))
                      }
                      className="h-9 text-xs uppercase"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="text-[10px] uppercase tracking-wider text-muted-foreground">
                      Inscrição Estadual
                    </label>
                    <Input
                      value={addressDraft.inscricaoEstadual}
                      onChange={(e) =>
                        setAddressDraft((p) => ({ ...p, inscricaoEstadual: e.target.value }))
                      }
                      className="h-9 text-xs"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="text-[10px] uppercase tracking-wider text-muted-foreground">
                      Indicador de IE
                    </label>
                    <Select
                      value={addressDraft.indicadorIe}
                      onValueChange={(v) => setAddressDraft((p) => ({ ...p, indicadorIe: v }))}
                    >
                      <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="1">Contribuinte de ICMS</SelectItem>
                        <SelectItem value="9">Não contribuinte</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-8 text-xs"
                    onClick={() => setAddressOpen(false)}
                    disabled={savingAddress}
                  >
                    Cancelar
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                    onClick={handleSaveAddress}
                    disabled={savingAddress}
                  >
                    {savingAddress && <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />}
                    Salvar endereço
                  </Button>
                </div>
              </div>
            )}

            {/* Atalho NFC-e quando falta endereço e o cliente é pessoa física */}
            {addressMissing && isPessoaFisica && (
              <div className="rounded-md border border-sky-300 bg-sky-50 p-2.5 text-[11px] text-sky-800 flex items-center justify-between gap-2 flex-wrap">
                <span>Para emitir sem endereço completo, altere o documento para NFC-e (modelo 65).</span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-[11px] border-sky-400 text-sky-800 hover:bg-sky-100"
                  onClick={() => setDocType("NFCE")}
                  disabled={emitting}
                >
                  Mudar para NFC-e
                </Button>
              </div>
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
                <SelectTrigger id="kanban-scenario-select">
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

          {/* Itens com diagnóstico fiscal e correção de NCM */}
          <div className="border rounded-lg divide-y">
            {items.map((item: any, idx: number) => {
              const key = String(item.id ?? idx);
              const diag = itemDiagnostics[idx];
              const editing = openNcmKey === key;
              const ncmValue = ncmEdits[key] ?? diag?.ncm ?? "";
              return (
                <div key={key} className="p-2.5 text-sm space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium truncate">
                        {item.produto_nome || item.product_name || `Item ${idx + 1}`}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {Number(item.quantidade || 1)} × {formatBRL(item.preco_unitario)}
                      </p>
                    </div>
                    <span className="font-semibold shrink-0">{formatBRL(item.preco_total)}</span>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    {diag?.ready ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700">
                        <CheckCircle2 className="h-3 w-3" />
                        NCM {diag.ncm} · CFOP {diag.cfop}
                      </span>
                    ) : (
                      <>
                        {!diag?.ncmOk && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800">
                            <AlertTriangle className="h-3 w-3" /> NCM inválido
                          </span>
                        )}
                        {!diag?.cfopOk && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-red-100 text-red-700">
                            <AlertTriangle className="h-3 w-3" /> Sem CFOP
                          </span>
                        )}
                        {diag?.ncmOk && diag?.cfopOk && !diag?.cstOk && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800">
                            <AlertTriangle className="h-3 w-3" /> CST/CSOSN de ICMS ausente
                          </span>
                        )}
                      </>
                    )}
                    {!diag?.ncmOk && !editing && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 text-[11px] gap-1"
                        onClick={() => setOpenNcmKey(key)}
                        disabled={emitting}
                      >
                        <Pencil className="h-3 w-3" /> Corrigir NCM
                      </Button>
                    )}
                  </div>

                  {editing && (
                    <div className="rounded-md border bg-muted/30 p-2.5 space-y-2">
                      <div className="flex items-center gap-2">
                        <Input
                          ref={(el) => {
                            ncmInputRefs.current[key] = el;
                          }}
                          value={ncmValue}
                          onChange={(e) =>
                            setNcmEdits((prev) => ({
                              ...prev,
                              [key]: onlyDigits(e.target.value).slice(0, 8),
                            }))
                          }
                          placeholder="8 dígitos do NCM"
                          inputMode="numeric"
                          className="h-9 text-xs font-mono"
                          autoFocus
                        />
                        <Button
                          type="button"
                          size="sm"
                          className="h-9 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                          onClick={() => handleSaveNcm(item, key)}
                          disabled={savingNcmKey === key}
                        >
                          {savingNcmKey === key && <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />}
                          Aplicar
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-9 text-xs"
                          onClick={() => setOpenNcmKey(null)}
                        >
                          Cancelar
                        </Button>
                      </div>
                      {item?.product_id && (
                        <label className="flex items-center gap-2 text-[11px] text-muted-foreground cursor-pointer">
                          <input
                            type="checkbox"
                            checked={!!ncmSaveToProduct[key]}
                            onChange={(e) =>
                              setNcmSaveToProduct((prev) => ({ ...prev, [key]: e.target.checked }))
                            }
                            className="h-3.5 w-3.5"
                          />
                          Salvar NCM no cadastro do produto
                        </label>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Painel de pendências interativo */}
          {prepared.problems.length > 0 && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-800 space-y-1.5">
              <p className="font-semibold flex items-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5" /> Pendências antes de emitir
              </p>
              <ul className="space-y-1">
                {prepared.problems.slice(0, 8).map((p, i) => {
                  const lower = p.toLowerCase();
                  const isAddress = lower.includes("endereço");
                  const isUf = lower.includes("exigem uf") || lower.includes("sem uf");
                  const isColumn = lower.includes("preenchida apenas para") || lower.includes("coluna correspondente");
                  const isNcm = lower.includes("ncm");
                  const isScenario = lower.includes("cenário") || isColumn;
                  const clickable = isAddress || isUf || isNcm || isScenario;
                  return (
                    <li key={i}>
                      <button
                        type="button"
                        disabled={!clickable}
                        onClick={() => {
                          if (isAddress || isUf) {
                            setAddressDraft(addressFromCustomer(customer));
                            setAddressOpen(true);
                            setTimeout(() => ufInputRef.current?.focus(), 80);
                          } else if (isNcm) {
                            const idx = itemDiagnostics.findIndex((d) => !d.ncmOk);
                            const target = idx >= 0 ? itemDiagnostics[idx] : itemDiagnostics[0];
                            if (target) {
                              setOpenNcmKey(target.key);
                              setTimeout(() => ncmInputRefs.current[target.key]?.focus(), 50);
                            }
                          } else if (isScenario) {
                            const el = document.getElementById("kanban-scenario-select");
                            el?.focus();
                          }
                        }}
                        className={cn(
                          "text-left w-full rounded px-1.5 py-0.5 -mx-1.5 transition-colors",
                          clickable ? "hover:bg-amber-100 underline decoration-amber-400/70" : "cursor-default",
                        )}
                      >
                        • {p}
                      </button>
                    </li>
                  );
                })}
                {prepared.problems.length > 8 && <li>• (+{prepared.problems.length - 8} pendências)</li>}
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

        <DialogFooter className="shrink-0 gap-2 pt-2 border-t">
          <Button variant="outline" disabled={emitting} onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            className={cn("bg-emerald-600 hover:bg-emerald-700 text-white")}
            disabled={emitting || prepared.problems.length > 0}
            onClick={handleEmit}
          >
            {emitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            Emitir {docType === "NFCE" ? "NFC-e" : "NF-e"} · {formatBRL(total)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default KanbanInvoiceDialog;
