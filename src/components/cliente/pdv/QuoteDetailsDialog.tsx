import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Copy, Download, FileSpreadsheet, Loader2, Pencil, Send, ShoppingCart } from "lucide-react";
import {
  QUOTE_STATUS_CLASSES,
  QUOTE_STATUS_LABELS,
  formatMoney,
  formatUnitLabel,
  type QuoteStatus,
} from "@/lib/quotes";

interface Props {
  quote: any | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit: (quoteId: string) => void;
  onConvert: (quoteId: string) => void;
  onPdf: (quoteId: string) => void;
  onXlsx?: (quoteId: string) => void;
  onSend: (quoteId: string) => void;
  onDuplicate: (quoteId: string) => void;
  canConvert?: boolean;
  canSend?: boolean;
  canPdf?: boolean;
}

const Info = ({ label, value }: { label: string; value?: string | null }) => (
  <div className="min-w-0">
    <p className="text-[10px] uppercase tracking-wide text-white/40">{label}</p>
    <p className="truncate text-sm text-white">{value || "—"}</p>
  </div>
);

const QuoteDetailsDialog = ({
  quote,
  open,
  onOpenChange,
  onEdit,
  onConvert,
  onPdf,
  onXlsx,
  onSend,
  onDuplicate,
  canConvert = true,
  canSend = true,
  canPdf = true,
}: Props) => {
  const { data: items = [], isLoading } = useQuery({
    queryKey: ["quote-items", quote?.id],
    enabled: !!quote?.id && open,
    queryFn: async () => {
      const { data } = await (supabase as any)
        .from("quote_items")
        .select("*")
        .eq("quote_id", quote.id)
        .order("position");
      return data || [];
    },
  });

  if (!quote) return null;
  const locked = quote.status === "convertida" || quote.status === "cancelada";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="font-pdv-body max-h-[88vh] max-w-4xl overflow-y-auto border-white/10 bg-[#0b0b0b] text-white">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-3 text-white">
            <span className="font-mono">{quote.quote_number}</span>
            <Badge variant="outline" className={cn("text-[10px]", QUOTE_STATUS_CLASSES[quote.status as QuoteStatus])}>
              {QUOTE_STATUS_LABELS[quote.status as QuoteStatus] || quote.status}
            </Badge>
            <span className="text-sm font-semibold text-emerald-400">{formatMoney(quote.total)}</span>
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          {/* Ações */}
          <div className="flex flex-wrap gap-2 rounded-lg border border-white/10 bg-white/5 p-2">
            <Button
              className="h-9 bg-[#e85d3a] text-white hover:bg-[#d24f2e]"
              disabled={locked}
              onClick={() => {
                onOpenChange(false);
                onEdit(quote.id);
              }}
            >
              <Pencil className="mr-2 h-4 w-4" /> Voltar ao PDV / Editar
            </Button>
            {canConvert && (
              <Button
                variant="outline"
                className="h-9 border-white/15 bg-transparent text-white hover:bg-white/10 hover:text-white"
                disabled={locked}
                onClick={() => {
                  onOpenChange(false);
                  onConvert(quote.id);
                }}
              >
                <ShoppingCart className="mr-2 h-4 w-4" /> Converter em venda
              </Button>
            )}
            {canPdf && (
              <Button
                variant="outline"
                className="h-9 border-white/15 bg-transparent text-white hover:bg-white/10 hover:text-white"
                onClick={() => onPdf(quote.id)}
              >
                <Download className="mr-2 h-4 w-4" /> PDF
              </Button>
            )}
            {canPdf && onXlsx && (
              <Button
                variant="outline"
                className="h-9 border-white/15 bg-transparent text-white hover:bg-white/10 hover:text-white"
                onClick={() => onXlsx(quote.id)}
              >
                <FileSpreadsheet className="mr-2 h-4 w-4" /> Planilha
              </Button>
            )}
            {canSend && (
              <Button
                variant="outline"
                className="h-9 border-white/15 bg-transparent text-white hover:bg-white/10 hover:text-white"
                onClick={() => onSend(quote.id)}
              >
                <Send className="mr-2 h-4 w-4" /> Enviar
              </Button>
            )}
            <Button
              variant="outline"
              className="h-9 border-white/15 bg-transparent text-white hover:bg-white/10 hover:text-white"
              onClick={() => onDuplicate(quote.id)}
            >
              <Copy className="mr-2 h-4 w-4" /> Duplicar
            </Button>
          </div>

          {locked && (
            <p className="text-[11px] text-white/45">
              Cotações convertidas ou canceladas não podem ser editadas — use “Duplicar” para criar uma nova versão.
            </p>
          )}

          {/* Dados */}
          <section className="grid gap-3 rounded-lg border border-white/10 bg-[#0a0a0a] p-3 sm:grid-cols-3">
            <Info label="Cliente" value={quote.customer_name} />
            <Info label="CPF / CNPJ" value={quote.customer_document} />
            <Info label="Contato" value={quote.customer_contact} />
            <Info label="Telefone" value={quote.customer_phone} />
            <Info label="E-mail" value={quote.customer_email} />
            <Info label="Vendedor" value={quote.salesperson_name} />
            <Info label="Pagamento" value={quote.payment_method} />
            <Info label="Condição" value={quote.payment_terms} />
            <Info label="Forma de entrega" value={quote.delivery_method} />
            <Info label="INCOTERM / Local" value={quote.incoterm} />
            <Info label="Prazo de entrega" value={quote.delivery_time} />
            <Info label="Local de entrega" value={quote.delivery_place} />
            <Info
              label="Validade"
              value={quote.validity_date ? new Date(`${quote.validity_date}T12:00:00`).toLocaleDateString("pt-BR") : null}
            />
            <div className="sm:col-span-3">
              <Info label="Endereço" value={quote.customer_address} />
            </div>
          </section>

          {/* Itens */}
          <div className="overflow-hidden rounded-lg border border-white/10 bg-[#0a0a0a]">
            <Table>
              <TableHeader className="bg-[#111111]">
                <TableRow className="border-white/10 hover:bg-transparent">
                  <TableHead className="h-9 text-[11px] uppercase text-white/50">Produto</TableHead>
                  <TableHead className="h-9 text-[11px] uppercase text-white/50">Unidade</TableHead>
                  <TableHead className="h-9 text-right text-[11px] uppercase text-white/50">Qtd</TableHead>
                  <TableHead className="h-9 text-right text-[11px] uppercase text-white/50">Unitário</TableHead>
                  <TableHead className="h-9 text-right text-[11px] uppercase text-white/50">Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading && (
                  <TableRow className="border-white/5 hover:bg-transparent">
                    <TableCell colSpan={5} className="py-6 text-center text-sm text-white/40">
                      <Loader2 className="mr-2 inline h-4 w-4 animate-spin" /> Carregando itens…
                    </TableCell>
                  </TableRow>
                )}
                {items.map((it: any) => (
                  <TableRow key={it.id} className="border-white/5 text-white/80 hover:bg-white/[0.04]">
                    <TableCell className="py-2 text-xs text-white">
                      <div className="flex items-center gap-1.5 font-medium">
                        {it.product_name}
                        {(it.service_catalog_id || (!it.product_id && String(it.description || "").toLowerCase() === "serviço")) && (
                          <span className="rounded border border-cyan-400/40 bg-cyan-500/15 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-cyan-300">
                            Serviço
                          </span>
                        )}
                      </div>
                      {(it.sku || it.product_code) && (
                        <div className="text-[10px] text-white/40">
                          {it.sku || it.product_code}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="py-2 text-xs text-white/60">
                      {formatUnitLabel(it)}
                      {it.source_warehouse_name && (
                        <span className="block text-[10px] text-white/35">{it.source_warehouse_name}</span>
                      )}
                    </TableCell>
                    <TableCell className="py-2 text-right text-xs tabular-nums">{Number(it.quantity)}</TableCell>
                    <TableCell className="py-2 text-right text-xs tabular-nums">{formatMoney(it.unit_price)}</TableCell>
                    <TableCell className="py-2 text-right text-xs font-semibold tabular-nums text-[#5b9bd5]">
                      {formatMoney(it.total)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Totais */}
          <div className="rounded-lg border border-white/10 bg-white/5 p-3 text-sm">
            <div className="flex justify-between">
              <span className="text-white/50">Subtotal</span>
              <span>{formatMoney(quote.subtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-white/50">Desconto</span>
              <span>- {formatMoney(quote.discount)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-white/50">Frete</span>
              <span>{formatMoney(quote.freight)}</span>
            </div>
            <div className="mt-1 flex justify-between border-t border-white/10 pt-1 text-base font-bold">
              <span>Total</span>
              <span className="text-emerald-400">{formatMoney(quote.total)}</span>
            </div>
          </div>

          {quote.notes && (
            <div className="rounded-lg border border-white/10 bg-[#0a0a0a] p-3">
              <p className="text-[10px] uppercase tracking-wide text-white/40">Observações</p>
              <p className="whitespace-pre-wrap text-sm text-white/80">{quote.notes}</p>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default QuoteDetailsDialog;
