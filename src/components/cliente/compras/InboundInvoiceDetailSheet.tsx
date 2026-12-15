import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const brl = (v: unknown) =>
  (Number(v ?? 0) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const dt = (v: unknown) => {
  if (!v) return "—";
  const d = new Date(String(v));
  return isNaN(d.getTime()) ? String(v) : d.toLocaleString("pt-BR");
};

const get = (obj: any, ...paths: string[]) => {
  for (const p of paths) {
    const value = p.split(".").reduce<any>((acc, key) => (acc == null ? acc : acc[key]), obj);
    if (value !== undefined && value !== null && value !== "") return value;
  }
  return null;
};

function Field({ label, value }: { label: string; value: unknown }) {
  return (
    <div className="space-y-0.5">
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="text-sm break-words text-foreground">{value === null || value === undefined || value === "" ? "—" : String(value)}</p>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-3">
      <h4 className="text-sm font-semibold text-foreground">{title}</h4>
      {children}
      <Separator />
    </div>
  );
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  invoice: any | null;
}

export default function InboundInvoiceDetailSheet({ open, onOpenChange, invoice }: Props) {
  const { isDark } = useClientThemeClasses();
  const payload = invoice?.payload ?? {};
  const issuer = get(payload, "issuer", "emitente") ?? {};
  const issuerAddress = get(issuer, "address") ?? {};
  const recipient = get(payload, "recipient", "receiver") ?? {};
  const transport = get(payload, "transport", "transportation") ?? {};
  const totals = get(payload, "totals", "total") ?? {};
  const items: any[] = get(payload, "items", "products", "lines") ?? [];
  const payments: any[] = get(payload, "payments") ?? [];
  const events: any[] = invoice?.eventos ?? [];

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className={`w-full sm:max-w-3xl p-0 bg-background text-foreground ${isDark ? "dark" : ""}`}>
        <SheetHeader className="p-6 pb-2">
          <SheetTitle className="flex flex-wrap items-center gap-2">
            NF-e {invoice?.numero ?? "—"}
            {invoice?.serie && <span className="text-muted-foreground text-sm">série {invoice.serie}</span>}
            {invoice?.is_complete ? (
              <Badge variant="secondary">XML completo</Badge>
            ) : (
              <Badge variant="outline">Resumo (manifeste para liberar o XML)</Badge>
            )}
          </SheetTitle>
          <SheetDescription className="break-all font-mono text-xs">{invoice?.access_key}</SheetDescription>
        </SheetHeader>

        <ScrollArea className="h-[calc(100vh-7rem)] px-6 pb-8">
          <div className="space-y-5">
            <Section title="Identificação">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <Field label="Número" value={invoice?.numero} />
                <Field label="Série" value={invoice?.serie} />
                <Field label="Emissão" value={dt(invoice?.emissao ?? get(payload, "issuedOn", "creationTime"))} />
                <Field label="Valor total" value={brl(invoice?.valor_total ?? get(payload, "amount"))} />
                <Field label="Situação" value={invoice?.status} />
                <Field label="Manifestação" value={invoice?.manifestation_status} />
                <Field label="Natureza da operação" value={get(payload, "operationNature", "naturezaOperacao")} />
                <Field label="Modelo" value={get(payload, "model")} />
                <Field label="Protocolo" value={get(payload, "authorization.protocol", "protocol")} />
                <Field label="NSU" value={invoice?.nsu ?? get(payload, "nsu")} />
                <Field label="Ambiente" value={(invoice?.environment_type ?? get(payload, "environmentType")) === "homologation" ? "Homologação" : "Produção"} />
              </div>
            </Section>

            <Section title="Emitente">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <Field label="Nome" value={invoice?.emitente_nome ?? get(issuer, "name", "legalName")} />
                <Field label="CNPJ" value={invoice?.emitente_cnpj} />
                <Field label="IE" value={get(issuer, "stateTaxNumber", "ie")} />
                <Field label="Logradouro" value={get(issuerAddress, "street")} />
                <Field label="Número" value={get(issuerAddress, "number")} />
                <Field label="Bairro" value={get(issuerAddress, "district")} />
                <Field label="Município" value={get(issuerAddress, "cityName", "city")} />
                <Field label="UF" value={get(issuerAddress, "state")} />
                <Field label="CEP" value={get(issuerAddress, "postalCode")} />
              </div>
            </Section>

            <Section title="Destinatário">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <Field label="Nome" value={get(recipient, "name", "corporateName")} />
                <Field label="CNPJ/CPF" value={get(recipient, "federalTaxNumber")} />
                <Field label="IE" value={get(recipient, "stateTaxNumber")} />
              </div>
            </Section>

            <Section title="Itens">
              {items.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Os itens só ficam disponíveis após a manifestação liberar o XML completo.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader className="bg-muted/60 dark:bg-muted/25">
                      <TableRow>
                        <TableHead>Código</TableHead>
                        <TableHead>Descrição</TableHead>
                        <TableHead>NCM</TableHead>
                        <TableHead>CFOP</TableHead>
                        <TableHead className="text-right">Qtd</TableHead>
                        <TableHead className="text-right">Unit.</TableHead>
                        <TableHead className="text-right">Total</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {items.map((it, idx) => (
                        <TableRow key={idx}>
                          <TableCell className="text-xs">{get(it, "code", "sku") ?? "—"}</TableCell>
                          <TableCell className="text-xs">{get(it, "description", "name") ?? "—"}</TableCell>
                          <TableCell className="text-xs">{get(it, "ncm", "ncmCode") ?? "—"}</TableCell>
                          <TableCell className="text-xs">{get(it, "cfop") ?? "—"}</TableCell>
                          <TableCell className="text-right text-xs">{get(it, "quantity", "qty") ?? "—"}</TableCell>
                          <TableCell className="text-right text-xs">{brl(get(it, "unitAmount", "unitPrice"))}</TableCell>
                          <TableCell className="text-right text-xs">{brl(get(it, "totalAmount", "total"))}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </Section>

            <Section title="Totais e impostos">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <Field label="Produtos" value={brl(get(totals, "productsAmount", "products"))} />
                <Field label="Frete" value={brl(get(totals, "freightAmount", "freight"))} />
                <Field label="Desconto" value={brl(get(totals, "discountAmount", "discount"))} />
                <Field label="Base ICMS" value={brl(get(totals, "icmsBase"))} />
                <Field label="ICMS" value={brl(get(totals, "icmsAmount"))} />
                <Field label="ICMS ST" value={brl(get(totals, "icmsStAmount"))} />
                <Field label="IPI" value={brl(get(totals, "ipiAmount"))} />
                <Field label="PIS" value={brl(get(totals, "pisAmount"))} />
                <Field label="COFINS" value={brl(get(totals, "cofinsAmount"))} />
                <Field label="Total da nota" value={brl(get(totals, "invoiceAmount") ?? invoice?.valor_total)} />
              </div>
            </Section>

            <Section title="Transporte">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <Field label="Modalidade do frete" value={get(transport, "freightModality", "modality")} />
                <Field label="Transportadora" value={get(transport, "carrier.name", "carrierName")} />
                <Field label="CNPJ" value={get(transport, "carrier.federalTaxNumber")} />
                <Field label="Placa" value={get(transport, "vehicle.plate")} />
                <Field label="Volumes" value={get(transport, "volumes.0.quantity", "volumeQuantity")} />
                <Field label="Peso bruto" value={get(transport, "volumes.0.grossWeight")} />
              </div>
            </Section>

            <Section title="Pagamento">
              {payments.length === 0 ? (
                <p className="text-sm text-muted-foreground">Sem informações de pagamento.</p>
              ) : (
                <div className="space-y-2">
                  {payments.map((p, i) => (
                    <div key={i} className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                      <Field label="Forma" value={get(p, "method", "paymentMethod")} />
                      <Field label="Valor" value={brl(get(p, "amount", "value"))} />
                      <Field label="Vencimento" value={dt(get(p, "dueDate"))} />
                    </div>
                  ))}
                </div>
              )}
            </Section>

            <Section title="Informações complementares">
              <p className="whitespace-pre-wrap text-sm">
                {get(payload, "additionalInformation", "additionalInfo", "informacoesComplementares") ?? "—"}
              </p>
            </Section>

            <div className="space-y-2">
              <h4 className="text-sm font-semibold">Eventos</h4>
              {events.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhum evento registrado.</p>
              ) : (
                <div className="space-y-2">
                  {events.map((e, i) => (
                    <div key={i} className="rounded-md border border-border p-2 text-xs">
                      <div className="flex justify-between gap-2">
                        <span className="font-medium">{get(e, "type", "description", "event") ?? "Evento"}</span>
                        <span className="text-muted-foreground">{dt(get(e, "date", "createdAt"))}</span>
                      </div>
                      {get(e, "message", "detail") && <p className="mt-1 text-muted-foreground">{get(e, "message", "detail")}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </ScrollArea>
      </SheetContent>
    </Sheet>
  );
}
