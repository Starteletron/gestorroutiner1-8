import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Loader2, Pencil, Plus, Trash2, Calculator } from "lucide-react";
import { useServiceFiscalScenarios } from "@/hooks/useServiceFiscalScenarios";
import { TAXATION_TYPES, TAX_LOCATIONS } from "@/hooks/useServiceInvoices";
import {
  BASE_MODES, CST_PIS_COFINS, IBS_CBS_CST, SERVICE_REGIMES, SOCIAL_WITHHELD_DESCRIPTIONS,
  socialDescriptionLocks,
  WITHHELD_MODES, blankScenario, computeScenarioTaxes, issRateAllowed, normalizeScenario, scenarioTemplate,
  type ServiceFiscalScenario, type ServiceScenarioRetention, type WithheldMode,
} from "@/lib/fiscal/serviceScenario";

const brl = (v: number) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
/** Aceita "1000", "1.000,50" e "1000.50". */
const num = (v: string) => {
  const raw = String(v ?? "").trim().replace(/[^\d.,-]/g, "");
  if (!raw) return 0;
  const normalized = raw.includes(",")
    ? raw.replace(/\./g, "").replace(",", ".")
    : raw;
  return Number(normalized) || 0;
};
const regimeLabel = (v: string) => SERVICE_REGIMES.find((r) => r.value === v)?.label ?? v;

type FormState = ReturnType<typeof blankScenario> & { id?: string };

export function ServiceFiscalScenariosTab({ companyId }: { companyId: string }) {
  const { scenarios, isLoading, save, remove } = useServiceFiscalScenarios(companyId);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<FormState>(blankScenario());
  const [example, setExample] = useState("1000");
  const [exampleDeductions, setExampleDeductions] = useState("");
  const [exampleDiscount, setExampleDiscount] = useState("");
  const [exampleIsPJ, setExampleIsPJ] = useState(true);

  const openNew = () => { setForm(blankScenario()); setOpen(true); };
  const openEdit = (s: ServiceFiscalScenario) => {
    setForm({
      id: s.id, nome: s.nome, descricao: s.descricao ?? "", ativo: s.ativo, is_default: s.is_default,
      regime: s.regime, iss: { ...s.iss }, pis_cofins: { ...s.pis_cofins },
      retencoes: JSON.parse(JSON.stringify(s.retencoes)), ibs_cbs: { ...s.ibs_cbs },
    });
    setOpen(true);
  };

  const applyTemplate = (regime: string) => {
    setForm((f) => ({ ...f, ...scenarioTemplate(regime) }));
  };

  const issAllowed = issRateAllowed(form.regime);

  const exampleAmount = num(example);
  // Campo vazio => usa o percentual de deduções padrão do cenário.
  const deductionsInput = exampleDeductions.trim() === "" ? undefined : num(exampleDeductions);
  const discountInput = num(exampleDiscount);

  const preview = useMemo(
    () => computeScenarioTaxes(
      normalizeScenario({ ...form, id: form.id ?? "preview", company_id: companyId }),
      {
        amount: exampleAmount,
        deductions: deductionsInput,
        discount: discountInput,
        receiverIsCompany: exampleIsPJ,
      },
    ),
    [form, exampleAmount, deductionsInput, discountInput, exampleIsPJ, companyId],
  );

  const r = preview.retentions;
  const totalWithheld =
    (preview.iss.withheld ? preview.iss.amount : 0) +
    r.ir.amount + r.csll.amount + r.pis.amount + r.cofins.amount + r.inss.amount;

  const setRetention = (
    key: "ir" | "csll" | "pis" | "cofins" | "inss",
    patch: Partial<ServiceScenarioRetention>,
  ) => setForm((f) => ({
    ...f,
    retencoes: { ...f.retencoes, [key]: { ...f.retencoes[key], ...patch } },
  }));

  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-4 space-y-0">
        <div>
          <CardTitle>Cenários fiscais de serviço</CardTitle>
          <CardDescription>
            Define ISS, PIS/COFINS, retenções federais e IBS/CBS por regime tributário. O serviço aponta
            para o cenário e a NFS-e sai com os impostos destacados.
          </CardDescription>
        </div>
        <Button onClick={openNew} className="gap-2"><Plus className="h-4 w-4" /> Novo cenário</Button>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex justify-center py-10"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
        ) : scenarios.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">
            Nenhum cenário fiscal de serviço cadastrado. Crie um a partir de um modelo por regime.
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Cenário</TableHead>
                <TableHead>Regime</TableHead>
                <TableHead>ISS</TableHead>
                <TableHead>PIS / COFINS</TableHead>
                <TableHead>IBS/CBS</TableHead>
                <TableHead className="w-24" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {scenarios.map((s) => (
                <TableRow key={s.id}>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{s.nome}</span>
                      {s.is_default && <Badge variant="secondary">Padrão</Badge>}
                      {!s.ativo && <Badge variant="outline">Inativo</Badge>}
                    </div>
                    {s.descricao && <p className="text-xs text-muted-foreground">{s.descricao}</p>}
                  </TableCell>
                  <TableCell className="text-sm">{regimeLabel(s.regime)}</TableCell>
                  <TableCell className="text-sm">{issRateAllowed(s.regime) ? `${s.iss.rate}%` : "—"}</TableCell>
                  <TableCell className="text-sm">
                    CST {s.pis_cofins.cst || "—"} · {s.pis_cofins.pis_rate}% / {s.pis_cofins.cofins_rate}%
                  </TableCell>
                  <TableCell className="text-sm">{s.ibs_cbs.enabled ? "Ativo" : "—"}</TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <Button size="icon" variant="ghost" onClick={() => openEdit(s)}><Pencil className="h-4 w-4" /></Button>
                      <Button size="icon" variant="ghost" onClick={() => remove.mutate(s.id)}>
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

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[92vh] max-w-4xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{form.id ? "Editar cenário fiscal de serviço" : "Novo cenário fiscal de serviço"}</DialogTitle>
          </DialogHeader>

          <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
            <div className="space-y-2">
              <Label>Nome *</Label>
              <Input value={form.nome} placeholder="Ex.: Serviços - Lucro Presumido"
                onChange={(e) => setForm({ ...form, nome: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Regime tributário</Label>
              <Select value={form.regime} onValueChange={applyTemplate}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {SERVICE_REGIMES.map((r) => <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}
                </SelectContent>
              </Select>
              <p className="text-[11px] text-muted-foreground">Trocar o regime aplica o modelo padrão de alíquotas.</p>
            </div>
          </div>
          <div className="space-y-2">
            <Label>Descrição</Label>
            <Textarea rows={2} value={form.descricao ?? ""}
              onChange={(e) => setForm({ ...form, descricao: e.target.value })} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex items-center justify-between rounded-md border p-3">
              <Label>Cenário ativo</Label>
              <Switch checked={form.ativo} onCheckedChange={(v) => setForm({ ...form, ativo: v })} />
            </div>
            <div className="flex items-center justify-between rounded-md border p-3">
              <Label>Padrão da empresa</Label>
              <Switch checked={form.is_default} onCheckedChange={(v) => setForm({ ...form, is_default: v })} />
            </div>
          </div>

          <Tabs defaultValue="iss" className="space-y-4">
            <TabsList className="grid w-full grid-cols-4">
              <TabsTrigger value="iss">ISS</TabsTrigger>
              <TabsTrigger value="pis">PIS/COFINS</TabsTrigger>
              <TabsTrigger value="ret">Retenções</TabsTrigger>
              <TabsTrigger value="ibs">IBS/CBS</TabsTrigger>
            </TabsList>

            <TabsContent value="iss" className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Tipo de tributação</Label>
                  <Select value={form.iss.taxation_type}
                    onValueChange={(v) => setForm({ ...form, iss: { ...form.iss, taxation_type: v } })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {TAXATION_TYPES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Local de tributação</Label>
                  <Select value={form.iss.tax_location}
                    onValueChange={(v) => setForm({ ...form, iss: { ...form.iss, tax_location: v } })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {TAX_LOCATIONS.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-2">
                  <Label>Alíquota ISS (%)</Label>
                  <Input
                    value={issAllowed ? String(form.iss.rate) : ""}
                    disabled={!issAllowed}
                    placeholder={issAllowed ? "" : "Aplicada pelo município"}
                    onChange={(e) => setForm({ ...form, iss: { ...form.iss, rate: num(e.target.value) } })} />
                </div>
                <div className="space-y-2">
                  <Label>Deduções padrão (% do serviço)</Label>
                  <Input value={String(form.iss.deductions_rate)}
                    onChange={(e) => setForm({ ...form, iss: { ...form.iss, deductions_rate: num(e.target.value) } })} />
                </div>
                <div className="space-y-2">
                  <Label>ISS retido</Label>
                  <Select value={form.iss.withheld_mode}
                    onValueChange={(v) => setForm({ ...form, iss: { ...form.iss, withheld_mode: v as WithheldMode } })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {WITHHELD_MODES.map((m) => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              {!issAllowed && (
                <p className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">
                  No Ambiente Nacional a alíquota de ISS é aplicada pelo município; ela não pode ser
                  informada na DPS para prestador não optante do Simples Nacional. Por isso o campo fica
                  desabilitado neste regime.
                </p>
              )}
            </TabsContent>

            <TabsContent value="pis" className="space-y-4">
              <p className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">
                Alíquotas <b>destacadas</b> na nota (tributos apurados pelo prestador). As alíquotas de
                PIS/COFINS <b>retidas pelo tomador</b> ficam na aba Retenções e são independentes destas.
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Situação tributária do PIS/COFINS (CST)</Label>
                  <Select value={form.pis_cofins.cst || "none"}
                    onValueChange={(v) => setForm({ ...form, pis_cofins: { ...form.pis_cofins, cst: v === "none" ? "" : v } })}>
                    <SelectTrigger><SelectValue placeholder="Não informado" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Não informado</SelectItem>
                      {CST_PIS_COFINS.map((c) => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Base de cálculo</Label>
                  <Select value={form.pis_cofins.base_mode}
                    onValueChange={(v) => setForm({ ...form, pis_cofins: { ...form.pis_cofins, base_mode: v as any } })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {BASE_MODES.map((b) => <SelectItem key={b.value} value={b.value}>{b.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                {form.pis_cofins.base_mode === "percent" && (
                  <div className="space-y-2">
                    <Label>Percentual da base (%)</Label>
                    <Input value={String(form.pis_cofins.base_percent)}
                      onChange={(e) => setForm({ ...form, pis_cofins: { ...form.pis_cofins, base_percent: num(e.target.value) } })} />
                  </div>
                )}
                <div className="space-y-2">
                  <Label>PIS - Alíquota destacada (%)</Label>
                  <Input value={String(form.pis_cofins.pis_rate)}
                    onChange={(e) => setForm({ ...form, pis_cofins: { ...form.pis_cofins, pis_rate: num(e.target.value) } })} />
                </div>
                <div className="space-y-2">
                  <Label>COFINS - Alíquota destacada (%)</Label>
                  <Input value={String(form.pis_cofins.cofins_rate)}
                    onChange={(e) => setForm({ ...form, pis_cofins: { ...form.pis_cofins, cofins_rate: num(e.target.value) } })} />
                </div>
              </div>
            </TabsContent>

            <TabsContent value="ret" className="space-y-4">
              <div className="space-y-2">
                <Label>Descrição Contribuições Sociais - Retidas</Label>
                <Select value={form.retencoes.social_description}
                  onValueChange={(v) => {
                    // Tributo declarado como "não retido" não pode ficar com alíquota/regra de retenção.
                    const locks = socialDescriptionLocks(v);
                    const clear = (cfg: ServiceScenarioRetention, locked: boolean) =>
                      locked ? { ...cfg, rate: 0, withheld_mode: "never" as WithheldMode } : cfg;
                    setForm({
                      ...form,
                      retencoes: {
                        ...form.retencoes,
                        social_description: v,
                        csll: clear(form.retencoes.csll, locks.csll),
                        pis: clear(form.retencoes.pis, locks.pis),
                        cofins: clear(form.retencoes.cofins, locks.cofins),
                      },
                    });
                  }}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {SOCIAL_WITHHELD_DESCRIPTIONS.map((d) => <SelectItem key={d.value} value={d.value}>{d.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>

              <p className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">
                Valores <b>retidos na fonte pelo tomador</b>. Não substituem as alíquotas destacadas de
                PIS/COFINS da aba anterior — aqui a base é sempre o valor do serviço.
              </p>

              <div className="space-y-3 rounded-md border p-3">
                <div className="hidden grid-cols-[90px_1fr_1fr_1fr_1fr] gap-3 text-[11px] font-medium uppercase text-muted-foreground sm:grid">
                  <span>Tributo</span><span>Alíquota retida (%)</span><span>Quando reter</span>
                  <span>Serviço mín. (R$)</span><span>Imposto mín. (R$)</span>
                </div>
                {([
                  ["ir", "IRRF"], ["csll", "CSLL"], ["pis", "PIS"], ["cofins", "COFINS"], ["inss", "INSS"],
                ] as const).map(([key, label]) => {
                  const locked = (socialDescriptionLocks(form.retencoes.social_description) as Record<string, boolean>)[key] === true;
                  return (
                  <div key={key} className="grid gap-3 sm:grid-cols-[90px_1fr_1fr_1fr_1fr] sm:items-center">
                    <div>
                      <Label className="text-xs">{label}</Label>
                      {locked && (
                        <p className="text-[10px] text-muted-foreground">
                          não retido pela descrição escolhida
                        </p>
                      )}
                    </div>
                    <Input value={String(form.retencoes[key].rate)} disabled={locked}
                      onChange={(e) => setRetention(key, { rate: num(e.target.value) })} />
                    <Select value={form.retencoes[key].withheld_mode} disabled={locked}
                      onValueChange={(v) => setRetention(key, { withheld_mode: v as WithheldMode })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {WITHHELD_MODES.map((m) => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}
                      </SelectContent>
                    </Select>
                    <Input value={String(form.retencoes[key].min_service_amount)} disabled={locked}
                      onChange={(e) => setRetention(key, { min_service_amount: num(e.target.value) })} />
                    <Input value={String(form.retencoes[key].min_tax_amount)} disabled={locked}
                      onChange={(e) => setRetention(key, { min_tax_amount: num(e.target.value) })} />
                  </div>
                  );
                })}
              </div>
            </TabsContent>

            <TabsContent value="ibs" className="space-y-4">
              <div className="flex items-center justify-between rounded-md border p-3">
                <div>
                  <Label>Destacar IBS/CBS na nota</Label>
                  <p className="text-xs text-muted-foreground">Reforma tributária: envia o bloco IBS/CBS na NFS-e.</p>
                </div>
                <Switch checked={form.ibs_cbs.enabled}
                  onCheckedChange={(v) => setForm({ ...form, ibs_cbs: { ...form.ibs_cbs, enabled: v } })} />
              </div>

              {form.ibs_cbs.enabled && (
                <>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label>Código de Situação Tributária</Label>
                      <Select value={form.ibs_cbs.cst}
                        onValueChange={(v) => setForm({ ...form, ibs_cbs: { ...form.ibs_cbs, cst: v } })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {IBS_CBS_CST.map((c) => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>Código de Classificação Tributária (cClassTrib)</Label>
                      <Input value={form.ibs_cbs.class_trib} placeholder="000001"
                        onChange={(e) => setForm({ ...form, ibs_cbs: { ...form.ibs_cbs, class_trib: e.target.value.replace(/\D/g, "") } })} />
                    </div>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-3">
                    <div className="space-y-2">
                      <Label>Item da NBS</Label>
                      <Input value={form.ibs_cbs.nbs} placeholder="122051900"
                        onChange={(e) => setForm({ ...form, ibs_cbs: { ...form.ibs_cbs, nbs: e.target.value.replace(/\D/g, "") } })} />
                    </div>
                    <div className="space-y-2">
                      <Label>Código indicador da operação</Label>
                      <Input value={form.ibs_cbs.operation_code} placeholder="030101"
                        onChange={(e) => setForm({ ...form, ibs_cbs: { ...form.ibs_cbs, operation_code: e.target.value.replace(/\D/g, "") } })} />
                    </div>
                    <div className="space-y-2">
                      <Label>Reembolso / repasse (R$)</Label>
                      <Input value={String(form.ibs_cbs.reimbursement_amount)}
                        onChange={(e) => setForm({ ...form, ibs_cbs: { ...form.ibs_cbs, reimbursement_amount: num(e.target.value) } })} />
                    </div>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label>Base de cálculo para IBS/CBS</Label>
                      <Select value={form.ibs_cbs.base_mode}
                        onValueChange={(v) => setForm({ ...form, ibs_cbs: { ...form.ibs_cbs, base_mode: v as any } })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="total">Valor total do serviço</SelectItem>
                          <SelectItem value="net">Valor líquido (menos deduções e descontos)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>Tipo de operação (opcional)</Label>
                      <Select
                        value={form.ibs_cbs.operation_type || "none"}
                        onValueChange={(v) => setForm({ ...form, ibs_cbs: { ...form.ibs_cbs, operation_type: v === "none" ? "" : v } })}
                      >
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">Não informar</SelectItem>
                          <SelectItem value="supplyWithSubsequentPayment">Fornecimento com pagamento posterior</SelectItem>
                          <SelectItem value="paymentReceivedAfterSupply">Recebimento com fornecimento já realizado</SelectItem>
                          <SelectItem value="supplyWithPriorPayment">Fornecimento com pagamento já realizado</SelectItem>
                          <SelectItem value="paymentReceivedBeforeSupply">Recebimento com fornecimento posterior</SelectItem>
                          <SelectItem value="simultaneousSupplyAndPayment">Fornecimento e pagamento concomitantes</SelectItem>
                        </SelectContent>
                      </Select>
                      <p className="text-[11px] text-muted-foreground">
                        Use apenas em operações com entes governamentais ou bens imóveis.
                      </p>
                    </div>
                  </div>
                  <label className="flex items-start gap-3 rounded-md border p-3 text-sm">
                    <input
                      type="checkbox"
                      className="mt-0.5 h-4 w-4 accent-primary"
                      checked={form.ibs_cbs.personal_use}
                      onChange={(e) => setForm({ ...form, ibs_cbs: { ...form.ibs_cbs, personal_use: e.target.checked } })}
                    />
                    <span>
                      Operação de uso ou consumo pessoal
                      <span className="block text-[11px] text-muted-foreground">
                        Deixe desmarcado na prestação normal de serviços — marcado, o IBS/CBS não é destacado como tributo devido.
                      </span>
                    </span>
                  </label>
                  <div className="space-y-3 rounded-md border p-3">
                    <div className="hidden grid-cols-[130px_1fr_1fr] gap-3 text-[11px] font-medium uppercase text-muted-foreground sm:grid">
                      <span>Tributo</span><span>Alíquota (%)</span><span>Redução da alíquota (%)</span>
                    </div>
                    {([
                      ["cbs_rate", "cbs_reduction", "CBS"],
                      ["ibs_uf_rate", "ibs_uf_reduction", "IBS Estadual"],
                      ["ibs_mun_rate", "ibs_mun_reduction", "IBS Municipal"],
                    ] as const).map(([rateKey, redKey, label]) => (
                      <div key={label} className="grid gap-3 sm:grid-cols-[130px_1fr_1fr] sm:items-center">
                        <Label className="text-xs">{label}</Label>
                        <Input value={String(form.ibs_cbs[rateKey])}
                          onChange={(e) => setForm({ ...form, ibs_cbs: { ...form.ibs_cbs, [rateKey]: num(e.target.value) } })} />
                        <Input value={String(form.ibs_cbs[redKey])}
                          onChange={(e) => setForm({ ...form, ibs_cbs: { ...form.ibs_cbs, [redKey]: num(e.target.value) } })} />
                      </div>
                    ))}
                  </div>
                </>
              )}
            </TabsContent>
          </Tabs>

          <div className="space-y-3 rounded-md border bg-muted/30 p-3">
            <div className="flex flex-wrap items-end gap-3">
              <div className="flex items-center gap-2 self-center">
                <Calculator className="h-4 w-4 text-muted-foreground" />
                <span className="text-sm font-medium">Prévia do cálculo</span>
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">Serviço (R$)</Label>
                <Input className="h-8 w-32" value={example} onChange={(e) => setExample(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">Deduções (R$)</Label>
                <Input className="h-8 w-28" value={exampleDeductions} placeholder="0,00"
                  onChange={(e) => setExampleDeductions(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">Descontos (R$)</Label>
                <Input className="h-8 w-28" value={exampleDiscount} placeholder="0,00"
                  onChange={(e) => setExampleDiscount(e.target.value)} />
              </div>
              <div className="flex items-center gap-2 self-center">
                <Switch checked={exampleIsPJ} onCheckedChange={setExampleIsPJ} />
                <span className="text-xs text-muted-foreground">Tomador PJ</span>
              </div>
            </div>

            <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
              <span>Serviço: <b>{brl(exampleAmount)}</b></span>
              <span>Valor líquido: <b>{brl(preview.netBase)}</b></span>
            </div>

            <div className="space-y-1">
              <p className="text-[11px] font-medium uppercase text-muted-foreground">Tributos destacados</p>
              <div className="grid gap-2 text-xs sm:grid-cols-3">
                <span>
                  {preview.iss.informed
                    ? <>ISS ({preview.iss.rate}%): <b>{brl(preview.iss.amount)}</b>{preview.iss.withheld ? " (retido)" : ""}</>
                    : <>ISS: <b>apurado pelo município</b></>}
                </span>
                <span>Base PIS/COFINS: <b>{brl(preview.pisCofins.base)}</b></span>
                <span>
                  PIS ({preview.pisCofins.pisRate}%): <b>{brl(preview.pisCofins.pisAmount)}</b> ·
                  {" "}COFINS ({preview.pisCofins.cofinsRate}%): <b>{brl(preview.pisCofins.cofinsAmount)}</b>
                </span>
              </div>
            </div>

            <div className="space-y-1">
              <p className="text-[11px] font-medium uppercase text-muted-foreground">Retenções do tomador</p>
              <div className="grid gap-2 text-xs sm:grid-cols-3">
                <span>IRRF: <b>{brl(preview.retentions.ir.amount)}</b></span>
                <span>
                  CSLL/PIS/COFINS: <b>{brl(preview.retentions.socialWithheldTotal)}</b>
                </span>
                <span>INSS: <b>{brl(preview.retentions.inss.amount)}</b></span>
              </div>
            </div>

            {preview.ibsCbs && (
              <div className="space-y-1">
                <p className="text-[11px] font-medium uppercase text-muted-foreground">IBS / CBS</p>
                <div className="grid gap-2 text-xs sm:grid-cols-3">
                  <span>
                    Base ({form.ibs_cbs.base_mode === "total"
                      ? "valor total"
                      : "líquido, após deduções, descontos e tributos destacados"}):{" "}
                    <b>{brl(preview.ibsCbs.base)}</b>
                  </span>
                  <span>CBS ({preview.ibsCbs.cbsEffectiveRate}%): <b>{brl(preview.ibsCbs.cbsAmount)}</b></span>
                  <span>
                    IBS UF ({preview.ibsCbs.ibsUfEffectiveRate}%): <b>{brl(preview.ibsCbs.ibsUfAmount)}</b> ·
                    {" "}Mun. ({preview.ibsCbs.ibsMunEffectiveRate}%): <b>{brl(preview.ibsCbs.ibsMunAmount)}</b> ·
                    {" "}Total: <b>{brl(preview.ibsCbs.ibsTotal)}</b>
                  </span>
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-4 border-t pt-2 text-xs">
              <span>Total retido: <b>{brl(totalWithheld)}</b></span>
              <span>Líquido a receber: <b>{brl(Math.max(exampleAmount - totalWithheld, 0))}</b></span>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button
              disabled={!form.nome.trim() || save.isPending}
              onClick={async () => { await save.mutateAsync(form as any); setOpen(false); }}
            >
              {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
