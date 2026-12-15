import { ArrowRight, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ContractForOrder } from "@/lib/lavajato-rules";

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Large contract chooser shown beside the customer when opening a wash. */
export default function LavaJatoContractCard({ contracts, onPick }: { contracts: ContractForOrder[]; onPick: (contract: ContractForOrder | null) => void }) {
  return (
    <section aria-label="Contrato do cliente" className="flex h-full flex-col gap-3 rounded-2xl border border-primary/30 bg-primary/5 p-4">
      <div>
        <p className="flex items-center gap-2 text-base font-semibold text-foreground"><FileText className="h-5 w-5 text-primary" /> Contrato / convênio</p>
        <p className="mt-0.5 text-xs text-muted-foreground">Este cliente tem contrato ativo. Escolha como abrir a lavagem.</p>
      </div>
      <div className="grid gap-2">
        {contracts.map((c) => {
          const discount = Number(c.service_discount_value) || 0;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => onPick(c)}
              className="flex min-h-20 items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3 text-left transition hover:border-primary active:scale-[0.99]"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-lg font-bold text-foreground">{c.title}</p>
                <p className="text-xs text-muted-foreground">{c.contract_number}</p>
                <p className="mt-1 text-xs text-foreground/80">
                  A Prazo · recebimento em {Number(c.payment_term_days) || 0} dia(s)
                  {c.service_discount_type === "percentual" && discount > 0 ? ` · desconto de ${discount}%` : ""}
                  {c.service_discount_type === "valor" && discount > 0 ? ` · desconto de ${brl(discount)}` : ""}
                  {c.items?.length ? ` · ${c.items.length} serviço(s)` : ""}
                </p>
              </div>
              <ArrowRight className="h-5 w-5 shrink-0 text-primary" />
            </button>
          );
        })}
      </div>
      <Button type="button" size="lg" variant="outline" className="mt-auto h-12 border-border text-foreground hover:bg-muted" onClick={() => onPick(null)}>
        Prosseguir sem contrato
      </Button>
    </section>
  );
}
