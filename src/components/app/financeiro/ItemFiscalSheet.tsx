import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import type { ItemTaxes, ReducaoBaseDetalhe } from "@/lib/fiscal/computeTaxes";
import { RULE_LEVEL_LABELS, type RuleLevel } from "@/lib/fiscal/resolveFiscalRule";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";

interface ItemFiscalSheetProps {
  open: boolean;
  onClose: () => void;
  item: any;
  prod: any;
  fiscal: Record<string, any>;
  dirty: boolean;
  saving: boolean;
  missingScenario?: string[];
  taxes?: ItemTaxes;
  levels?: Partial<Record<string, RuleLevel>>;
  onUpdate: (patch: Record<string, any>) => void;
  onSaveInvoice: () => void;
  onSaveProduct: () => void;
}

const money = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const pct = (v: number, decimals = 2) =>
  `${v.toLocaleString("pt-BR", { minimumFractionDigits: decimals, maximumFractionDigits: 6 })}%`;

const ReducaoCard = ({
  title,
  detalhe,
  aliquota,
  valorImposto,
  baseBrutaLabel,
}: {
  title: string;
  detalhe: ReducaoBaseDetalhe;
  aliquota: number;
  valorImposto: number;
  baseBrutaLabel?: string;
}) => (
  <div className="border border-amber-500/50">
    <div className="bg-amber-500/10 border-b border-amber-500/50 px-3 py-2">
      <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">{title}</p>
    </div>
    <dl className="divide-y divide-border text-xs">
      {[
        [baseBrutaLabel ?? "Faturamento (R$)", money(detalhe.baseBruta)],
        ["Margem de Dedução", pct(detalhe.percentualReducao, 4)],
        ["Valor da Redução (R$)", money(detalhe.valorReducao)],
        ["Base Reduzida", money(detalhe.baseReduzida)],
        ["Alíquota", pct(aliquota)],
        ["Valor do imposto", money(valorImposto)],
      ].map(([label, value], i) => (
        <div key={label} className={cn("flex items-center justify-between px-3 py-2", i % 2 === 1 && "bg-muted/30")}>
          <dt className="text-muted-foreground">{label}</dt>
          <dd className={cn("tabular-nums font-medium text-foreground", label === "Base Reduzida" && "font-bold")}>
            {value}
          </dd>
        </div>
      ))}
    </dl>
  </div>
);

const Field = ({
  label,
  title,
  children,
  className,
  required,
  missing,
}: {
  label: string;
  title: string;
  children: React.ReactNode;
  className?: string;
  required?: boolean;
  missing?: boolean;
}) => (
  <div className={className}>
    <Label
      className={cn(
        "text-[10px] uppercase leading-tight block mb-1",
        missing && "text-destructive font-semibold"
      )}
      title={title}
    >
      {label}
      {required && " *"}
    </Label>
    {children}
  </div>
);

const SectionTitle = ({ children, hint }: { children: React.ReactNode; hint?: string }) => (
  <div className="flex items-baseline justify-between gap-3 border-b border-border pb-1.5">
    <p className="text-xs font-semibold uppercase tracking-wider text-foreground">{children}</p>
    {hint && <span className="text-[10px] text-muted-foreground">{hint}</span>}
  </div>
);

const ItemFiscalSheet = ({
  open,
  onClose,
  item,
  prod,
  fiscal,
  dirty,
  saving,
  missingScenario,
  taxes,
  levels,
  onUpdate,
  onSaveInvoice,
  onSaveProduct,
}: ItemFiscalSheetProps) => {
  const { theme } = useClientThemeClasses();
  const inputCls = "h-9 text-sm rounded-none shadow-none";

  const filled = (keys: string[]) =>
    `${keys.filter((k) => String(fiscal?.[k] ?? "").trim() !== "" && String(fiscal?.[k]) !== "0").length}/${keys.length} preenchidos`;

  const rows = taxes
    ? ([
        ["ICMS", taxes.icms, "icms"],
        ["FCP", taxes.fcp, "fcp"],
        ["ICMS-ST", taxes.icmsSt, "icms_st"],
        ["FCP-ST", taxes.fcpSt, "fcp"],
        ["IPI", taxes.ipi, "ipi"],
        ["PIS", taxes.pis, "pis"],
        ["COFINS", taxes.cofins, "cofins"],
      ] as const)
    : [];

  const efetivo =
    taxes && taxes.valorItem > 0 ? (taxes.totalTributos / taxes.valorItem) * 100 : 0;

  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
      <SheetContent
        side="right"
        className="w-full sm:max-w-3xl p-0 gap-0 rounded-none border-l border-border shadow-none flex flex-col"
      >
        <SheetHeader className="px-6 py-4 border-b border-border text-left">
          <SheetTitle className="text-base font-semibold">
            Dados Fiscais — {item?.produto_nome || "Item"}
          </SheetTitle>
          <SheetDescription className="text-xs">
            {prod?.sku ? `SKU: ${prod.sku}` : ""}
            {prod?.codigo_fiscal ? ` · Cód. Fiscal: ${prod.codigo_fiscal}` : ""}
          </SheetDescription>
          {(!prod?.ncm || !prod?.cfop) && (
            <p className="text-xs text-amber-500 pt-1">
              ⚠ Complete os dados obrigatórios no cadastro do produto
            </p>
          )}
        </SheetHeader>

        <Tabs defaultValue="resumo" className="flex-1 flex flex-col min-h-0">
          <div className="px-6 pt-3 border-b border-border">
            <TabsList className="h-9 p-0 bg-transparent gap-1 rounded-none">
              {[
                ["resumo", "Resumo"],
                ["item", "Item"],
                ["bases", "Bases"],
                ["st", "ST e Extras"],
              ].map(([v, label]) => (
                <TabsTrigger
                  key={v}
                  value={v}
                  className="rounded-none text-xs h-9 px-4 border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:text-foreground data-[state=active]:font-semibold"
                >
                  {label}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>

          {/* RESUMO */}
          <TabsContent value="resumo" className="flex-1 overflow-y-auto px-6 py-5 space-y-5 m-0">
            {missingScenario && missingScenario.length > 0 && (
              <div className="border border-amber-500/50 bg-amber-500/10 px-3 py-2 text-xs text-amber-600 dark:text-amber-400 space-y-1">
                {missingScenario.map((msg, i) => (
                  <p key={i}>⚠ {msg}</p>
                ))}
              </div>
            )}

            {taxes ? (
              <>
                <div className="grid grid-cols-3 gap-3">
                  {[
                    ["Valor do item", money(taxes.valorItem)],
                    ["Total de tributos", money(taxes.totalTributos)],
                    ["Carga efetiva", `${efetivo.toFixed(2)}%`],
                  ].map(([label, value]) => (
                    <div key={label} className="border border-border bg-muted/40 px-3 py-2.5">
                      <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</p>
                      <p className="text-base font-bold tabular-nums text-foreground">{value}</p>
                    </div>
                  ))}
                </div>

                {(() => {
                  const r2 = (n: number) => Math.round(n * 100) / 100;
                  const qtd = Number((item as any)?.quantidade ?? 0);
                  const unit = Number((item as any)?.preco_unitario ?? 0);
                  const totalGravado = Number((item as any)?.preco_total ?? 0);
                  const bruto = r2(qtd * unit) || totalGravado;
                  const descontoItem = Math.max(0, Number((item as any)?.desconto ?? 0));
                  const desconto = r2(Math.min(bruto, Math.max(r2(bruto - totalGravado), descontoItem)));
                  const liquido = r2(bruto - desconto);
                  if (!(desconto > 0.004)) return null;

                  return (
                    <div className="grid grid-cols-3 gap-3">
                      {[
                        ["Valor bruto (qtd × unit.)", money(bruto)],
                        ["Desconto do item", money(desconto)],
                        ["Valor líquido (base)", money(liquido)],
                      ].map(([label, value]) => (
                        <div key={label} className="border border-border px-3 py-2">
                          <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</p>
                          <p className="text-sm font-semibold tabular-nums text-foreground">{value}</p>
                        </div>
                      ))}
                    </div>
                  );
                })()}


                <div className="space-y-2">
                  <SectionTitle hint="conforme o cenário aplicado">Cálculo dos impostos</SectionTitle>
                  <div className="border border-border">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="bg-muted border-b border-border">
                          <th className="text-left px-3 py-2.5 font-semibold text-foreground">Imposto</th>
                          <th className="text-right px-3 py-2.5 font-semibold text-foreground">Base</th>
                          <th className="text-right px-3 py-2.5 font-semibold text-foreground">Alíq. %</th>
                          <th className="text-right px-3 py-2.5 font-semibold text-foreground">Valor</th>
                          <th className="text-left px-3 py-2.5 font-semibold text-foreground">Origem da regra</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map(([label, l, key], i) => {
                          const ativo = (l?.valor ?? 0) > 0;
                          return (
                            <tr
                              key={label}
                              className={cn(
                                "border-b border-border last:border-b-0",
                                i % 2 === 1 && "bg-muted/30",
                                !ativo && "text-muted-foreground"
                              )}
                            >
                              <td className={cn("px-3 py-2.5", ativo && "font-semibold text-foreground")}>
                                {label}
                                {label === "ICMS" && (taxes?.reducaoBaseIcms ?? 0) > 0 && (
                                  <span className="ml-2 text-[10px] font-normal text-amber-600">
                                    base reduzida {taxes!.reducaoBaseIcms.toFixed(2).replace(".", ",")}%
                                  </span>
                                )}
                              </td>
                              <td className="px-3 py-2.5 text-right tabular-nums">
                                {money(l.base)}
                                {label === "ICMS" && taxes?.reducaoIcmsDetalhe && (
                                  <span className="block text-[10px] text-muted-foreground">
                                    bruta {money(taxes.reducaoIcmsDetalhe.baseBruta)} − {pct(taxes.reducaoIcmsDetalhe.percentualReducao)}
                                  </span>
                                )}
                                {label === "ICMS-ST" && taxes?.reducaoIcmsStDetalhe && (
                                  <span className="block text-[10px] text-muted-foreground">
                                    c/ MVA {money(taxes.reducaoIcmsStDetalhe.baseBruta)} − {pct(taxes.reducaoIcmsStDetalhe.percentualReducao)}
                                  </span>
                                )}
                              </td>
                              <td className="px-3 py-2.5 text-right tabular-nums">
                                {l.aliquota ? l.aliquota.toFixed(2) : "—"}
                              </td>
                              <td
                                className={cn(
                                  "px-3 py-2.5 text-right tabular-nums",
                                  ativo ? "font-bold text-foreground" : ""
                                )}
                              >
                                {money(l.valor)}
                              </td>
                              <td className="px-3 py-2.5">
                                {levels?.[key] ? (
                                  <span className="inline-block bg-muted px-2 py-0.5 text-[10px] font-medium text-foreground border border-border">
                                    {RULE_LEVEL_LABELS[levels[key] as RuleLevel]}
                                  </span>
                                ) : (
                                  <span className="text-[10px] text-muted-foreground">Não configurado</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot>
                        <tr className="border-t-2 border-border bg-muted/60">
                          <td className="px-3 py-3 font-semibold text-sm text-foreground" colSpan={3}>
                            Total de tributos do item
                          </td>
                          <td className="px-3 py-3 text-right font-bold text-sm tabular-nums text-foreground">
                            {money(taxes.totalTributos)}
                          </td>
                          <td />
                        </tr>
                      </tfoot>
                    </table>
                  </div>

                  {taxes.reducaoIcmsDetalhe && (
                    <ReducaoCard
                      title="Redução de Base ICMS"
                      detalhe={taxes.reducaoIcmsDetalhe}
                      aliquota={taxes.icms.aliquota}
                      valorImposto={taxes.icms.valor}
                    />
                  )}
                  {taxes.reducaoIcmsStDetalhe && (
                    <ReducaoCard
                      title="Redução de Base ICMS-ST"
                      detalhe={taxes.reducaoIcmsStDetalhe}
                      aliquota={taxes.icmsSt.aliquota}
                      valorImposto={taxes.icmsSt.valor}
                      baseBrutaLabel="Base com MVA (R$)"
                    />
                  )}

                  <p className={cn("text-[10px] italic", theme.textSecondary)}>
                    Valores calculados sobre {money(taxes.valorItem)} para conferência em tela.
                  </p>
                </div>
              </>
            ) : (
              <p className="text-xs text-muted-foreground">
                Selecione e aplique um cenário fiscal para ver o cálculo dos impostos deste item.
              </p>
            )}
          </TabsContent>

          {/* ITEM */}
          <TabsContent value="item" className="flex-1 overflow-y-auto px-6 py-5 space-y-4 m-0">
            <SectionTitle
              hint={filled(["ncm", "cfop", "origem", "cst_icms", "aliquota_icms", "cst_pis", "aliquota_pis", "cst_cofins", "aliquota_cofins"])}
            >
              Dados Fiscais do Item
            </SectionTitle>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              <Field label="Código Fiscal (interno)" title="Código interno do produto usado pela contabilidade/fiscal (opcional).">
                <Input value={fiscal.codigo_fiscal} onChange={(e) => onUpdate({ codigo_fiscal: e.target.value })} className={inputCls} />
              </Field>
              <Field label="NCM (classificação do produto)" required missing={!String(fiscal.ncm || "").trim()} title="Nomenclatura Comum do Mercosul – 8 dígitos que identificam o produto na tabela TIPI.">
                <Input value={fiscal.ncm} onChange={(e) => onUpdate({ ncm: e.target.value })} className={inputCls} placeholder="00000000" />
              </Field>
              <Field label="CFOP (natureza da operação)" required missing={!String(fiscal.cfop || "").trim()} title="Código Fiscal de Operações e Prestações. Ex.: 5102 = venda dentro do estado; 6102 = venda para outro estado.">
                <Input value={fiscal.cfop} onChange={(e) => onUpdate({ cfop: e.target.value })} className={inputCls} placeholder="5102" />
              </Field>
              <Field label="CEST (só se ICMS-ST)" title="Código Especificador da Substituição Tributária. Obrigatório apenas para produtos sujeitos a ICMS-ST.">
                <Input value={fiscal.cest} onChange={(e) => onUpdate({ cest: e.target.value })} className={inputCls} />
              </Field>
              <Field label="Origem (0=Nacional, 1-8=Importado)" title="Origem da mercadoria: 0=Nacional, 1=Importado direto, 2=Importado adquirido no mercado interno, 3=Nacional c/ conteúdo importado >40%, etc.">
                <Input value={fiscal.origem} onChange={(e) => onUpdate({ origem: e.target.value })} className={inputCls} placeholder="0" />
              </Field>
              <Field label="CST/CSOSN ICMS" title="Situação Tributária do ICMS (Lucro Real/Presumido). Ex.: 00=tributado integral, 40=isento, 41=não tributado, 60=ICMS cobrado por ST. Simples usa CSOSN (101, 102, 500…).">
                <Input value={fiscal.cst_icms} onChange={(e) => onUpdate({ cst_icms: e.target.value })} className={inputCls} />
              </Field>
              <Field label="Alíquota ICMS %" title="Alíquota de ICMS aplicada sobre a base de cálculo. Ex.: 18% em SP, 20% no RJ.">
                <Input type="number" step="0.01" value={fiscal.aliquota_icms} onChange={(e) => onUpdate({ aliquota_icms: e.target.value })} className={inputCls} />
              </Field>
              <Field label="CST PIS" title="Situação Tributária do PIS. Ex.: 01=tributado alíquota básica, 07=isento, 49=outras operações de saída.">
                <Input value={fiscal.cst_pis} onChange={(e) => onUpdate({ cst_pis: e.target.value })} className={inputCls} />
              </Field>
              <Field label="Alíquota PIS %" title="Alíquota do PIS. Cumulativo=0,65% / Não-cumulativo=1,65%. Deixe 0 se CST for de isenção/não incidência.">
                <Input type="number" step="0.01" value={fiscal.aliquota_pis} onChange={(e) => onUpdate({ aliquota_pis: e.target.value })} className={inputCls} />
              </Field>
              <Field label="CST COFINS" title="Situação Tributária do COFINS. Segue a mesma lógica do CST PIS.">
                <Input value={fiscal.cst_cofins} onChange={(e) => onUpdate({ cst_cofins: e.target.value })} className={inputCls} />
              </Field>
              <Field label="Alíquota COFINS %" title="Alíquota do COFINS. Cumulativo=3% / Não-cumulativo=7,6%. Deixe 0 se CST for de isenção/não incidência.">
                <Input type="number" step="0.01" value={fiscal.aliquota_cofins} onChange={(e) => onUpdate({ aliquota_cofins: e.target.value })} className={inputCls} />
              </Field>
            </div>
          </TabsContent>

          {/* BASES */}
          <TabsContent value="bases" className="flex-1 overflow-y-auto px-6 py-5 space-y-4 m-0">
            <SectionTitle hint="como o valor que sofre imposto é apurado">Bases de Cálculo</SectionTitle>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              <Field
                label="Tipo da Base ICMS"
                required
                title="Define se a base de ICMS será 100% do valor, reduzida, isenta ou não tributada. Use esta opção para corrigir rejeição: Total da BC ICMS difere do somatório dos itens."
                className="col-span-2 md:col-span-3"
              >
                <Select
                  value={fiscal.tipo_base_icms || "integral"}
                  onValueChange={(v) => {
                    const patch: any = { tipo_base_icms: v };
                    if (v === "integral") patch.reducao_bc_icms = "0";
                    if (v === "reduzida") patch.modalidade_bc_icms = fiscal.modalidade_bc_icms || "3";
                    if (v === "isenta" || v === "nao_tributada") {
                      patch.reducao_bc_icms = "100";
                      patch.aliquota_icms = "0";
                    }
                    onUpdate(patch);
                  }}
                >
                  <SelectTrigger className={inputCls}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-none">
                    <SelectItem value="integral">Integral — BC = 100% do item</SelectItem>
                    <SelectItem value="reduzida">Reduzida — aplica % de redução</SelectItem>
                    <SelectItem value="isenta">Isenta — BC ICMS zerada</SelectItem>
                    <SelectItem value="nao_tributada">Não tributada — BC ICMS zerada</SelectItem>
                    <SelectItem value="st">Substituição Tributária</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Modalidade BC ICMS (0-3)" title="Modalidade da Base de Cálculo do ICMS: 0=Margem de Valor Agregado, 1=Pauta, 2=Preço tabelado máx., 3=Valor da operação (padrão para venda).">
                <Input value={fiscal.modalidade_bc_icms} onChange={(e) => onUpdate({ modalidade_bc_icms: e.target.value })} className={inputCls} placeholder="3 = valor da operação" />
              </Field>
              <Field label="Redução BC ICMS %" title="Percentual de redução aplicado na base de cálculo do ICMS (benefício fiscal). Ex.: 33,33% para cesta básica. Use 0 se não houver.">
                <Input type="number" step="0.01" value={fiscal.reducao_bc_icms} onChange={(e) => onUpdate({ reducao_bc_icms: e.target.value })} className={inputCls} />
              </Field>
              <Field label="FCP % (Fundo Combate Pobreza)" title="Fundo de Combate à Pobreza – adicional de ICMS (geralmente 1% a 2%) em produtos supérfluos. 0 se não se aplica.">
                <Input type="number" step="0.01" value={fiscal.percentual_fcp} onChange={(e) => onUpdate({ percentual_fcp: e.target.value })} className={inputCls} />
              </Field>
              <Field label="Modalidade BC PIS (0=%, 1=R$/un)" title="Modalidade da Base de Cálculo do PIS: 0=Percentual sobre o valor (padrão) / 1=Valor em reais por unidade.">
                <Input value={fiscal.pis_bc_modalidade} onChange={(e) => onUpdate({ pis_bc_modalidade: e.target.value })} className={inputCls} placeholder="0" />
              </Field>
              <Field label="Modalidade BC COFINS (0=%, 1=R$/un)" title="Modalidade da Base de Cálculo do COFINS: 0=Percentual sobre o valor (padrão) / 1=Valor em reais por unidade.">
                <Input value={fiscal.cofins_bc_modalidade} onChange={(e) => onUpdate({ cofins_bc_modalidade: e.target.value })} className={inputCls} placeholder="0" />
              </Field>
            </div>
          </TabsContent>

          {/* ST E EXTRAS */}
          <TabsContent value="st" className="flex-1 overflow-y-auto px-6 py-5 space-y-6 m-0">
            <div className="space-y-4">
              <SectionTitle hint="só se o produto estiver sujeito">ICMS ST – Substituição Tributária</SectionTitle>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                <Field label="CST ICMS-ST" title="CST específico do ICMS-ST. Ex.: 10=tributado c/ cobrança de ST, 30=isento c/ cobrança de ST, 70=redução BC c/ ST.">
                  <Input value={fiscal.cst_icms_st} onChange={(e) => onUpdate({ cst_icms_st: e.target.value })} className={inputCls} />
                </Field>
                <Field label="Modalidade BC ST (0-5)" title="Modalidade da BC do ICMS-ST: 0=Preço tabelado, 1=Lista negativa, 2=Lista positiva, 3=Lista neutra, 4=Margem Valor Agregado (MVA), 5=Pauta.">
                  <Input value={fiscal.modalidade_bc_icms_st} onChange={(e) => onUpdate({ modalidade_bc_icms_st: e.target.value })} className={inputCls} placeholder="4 = MVA" />
                </Field>
                <Field label="MVA % (Margem Valor Agregado)" title="Margem de Valor Agregado – percentual acrescentado ao preço para estimar o valor final ao consumidor e calcular o ICMS-ST.">
                  <Input type="number" step="0.01" value={fiscal.mva_icms_st} onChange={(e) => onUpdate({ mva_icms_st: e.target.value })} className={inputCls} />
                </Field>
                <Field label="Redução BC ST %" title="Redução aplicada na base de cálculo do ICMS-ST, quando houver benefício fiscal. Use 0 se não houver.">
                  <Input type="number" step="0.01" value={fiscal.reducao_bc_icms_st} onChange={(e) => onUpdate({ reducao_bc_icms_st: e.target.value })} className={inputCls} />
                </Field>
                <Field label="Alíquota ICMS-ST %" title="Alíquota interna do ICMS no estado de destino, usada para calcular o ICMS-ST devido.">
                  <Input type="number" step="0.01" value={fiscal.aliquota_icms_st} onChange={(e) => onUpdate({ aliquota_icms_st: e.target.value })} className={inputCls} />
                </Field>
                <Field label="FCP-ST % (FCP retido por ST)" title="Adicional do FCP retido por Substituição Tributária. 0 quando não se aplica.">
                  <Input type="number" step="0.01" value={fiscal.percentual_fcp_st} onChange={(e) => onUpdate({ percentual_fcp_st: e.target.value })} className={inputCls} />
                </Field>
              </div>
            </div>

            <div className="space-y-4">
              <SectionTitle>Dados complementares do item</SectionTitle>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                <Field label="GTIN / EAN" title="Código de barras GTIN/EAN do produto. Use SEM GTIN quando não houver.">
                  <Input value={fiscal.gtin} onChange={(e) => onUpdate({ gtin: e.target.value })} className={inputCls} placeholder="SEM GTIN" />
                </Field>
                <Field label="Cód. Benefício Fiscal" title="Código do benefício fiscal concedido pelo estado (cBenef), quando houver.">
                  <Input value={fiscal.codigo_beneficio_fiscal} onChange={(e) => onUpdate({ codigo_beneficio_fiscal: e.target.value })} className={inputCls} />
                </Field>
                <Field label="Peso Líquido (kg)" title="Peso líquido do item em quilos (usado no transporte).">
                  <Input type="number" step="0.001" value={fiscal.peso_liquido} onChange={(e) => onUpdate({ peso_liquido: e.target.value })} className={inputCls} />
                </Field>
                <Field label="Peso Bruto (kg)" title="Peso bruto do item em quilos (com embalagem).">
                  <Input type="number" step="0.001" value={fiscal.peso_bruto} onChange={(e) => onUpdate({ peso_bruto: e.target.value })} className={inputCls} />
                </Field>
              </div>
            </div>
          </TabsContent>
        </Tabs>

        <div className="border-t border-border px-6 py-4 flex flex-wrap items-center justify-between gap-3">
          <p className={cn("text-[10px] italic", theme.textSecondary)}>
            {dirty ? "Existem alterações não salvas neste item." : "Os valores vêm do cadastro do produto. Salve para aplicar."}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" className="h-8 text-xs rounded-none" onClick={onClose}>
              Fechar
            </Button>
            <Button variant="outline" size="sm" className="h-8 text-xs rounded-none" onClick={onSaveInvoice}>
              Salvar nesta nota
            </Button>
            <Button size="sm" className="h-8 text-xs rounded-none" disabled={saving} onClick={onSaveProduct}>
              {saving ? "Salvando..." : "Salvar no cadastro do produto"}
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
};

export default ItemFiscalSheet;
