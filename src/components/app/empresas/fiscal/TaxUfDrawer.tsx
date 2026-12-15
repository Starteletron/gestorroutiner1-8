import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Layers } from "lucide-react";
import { UFS, UF_LABELS, TAX_TYPE_LABELS, TaxType } from "@/lib/fiscal/catalogs";
import type { FiscalRuleRecord } from "@/lib/fiscal/resolveFiscalRule";
import { TaxRuleFormDrawer } from "./TaxRuleFormDrawer";
import type { RuleTarget } from "./types";
import { cn } from "@/lib/utils";

interface Props {
  open: boolean;
  onClose: () => void;
  scenarioId: string;
  taxType: TaxType;
  target: RuleTarget;
  rules: FiscalRuleRecord[];
}

export function TaxUfDrawer({ open, onClose, scenarioId, taxType, target, rules }: Props) {
  const [ufAberta, setUfAberta] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [bulkOpen, setBulkOpen] = useState(false);

  const matches = (r: FiscalRuleRecord) => {
    if (target.kind === "ncm") return r.ncm === target.ncm && !r.product_id;
    if (target.kind === "product") return r.product_id === target.productId;
    return r.is_general_rule && !r.ncm && !r.product_id;
  };

  const ruleForUf = (uf: string) => rules.find((r) => matches(r) && r.uf === uf) ?? null;
  const configuradas = UFS.filter((uf) => !!ruleForUf(uf)).length;

  const toggle = (uf: string) =>
    setSelected((s) => (s.includes(uf) ? s.filter((u) => u !== uf) : [...s, uf]));
  const allSelected = selected.length === UFS.length;

  const existingByUf = Object.fromEntries(selected.map((uf) => [uf, ruleForUf(uf)]));

  return (
    <>
      <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
        <DialogContent className="max-w-3xl w-[calc(100vw-2rem)] p-0 gap-0 rounded-none border border-border shadow-none flex flex-col max-h-[85vh]">
          <DialogHeader className="px-6 py-4 border-b border-border text-left">
            <DialogTitle className="text-base">
              {TAX_TYPE_LABELS[taxType]} — {target.label}
            </DialogTitle>
            <DialogDescription>
              Selecione o estado de destino para configurar. {configuradas} de {UFS.length} preenchidos.
              Marque vários estados para aplicar a mesma regra geral a todos de uma vez.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-6 py-3">
            <div className="flex items-center gap-4">
              <label className="flex cursor-pointer items-center gap-2 text-sm">
                <Checkbox
                  checked={allSelected}
                  onCheckedChange={(c) => setSelected(c ? [...UFS] : [])}
                />
                <span>Selecionar todos os estados</span>
              </label>
              {selected.length > 0 && (
                <Badge variant="secondary" className="text-[10px]">{selected.length} selecionados</Badge>
              )}
            </div>
            <div className="flex gap-2">
              {selected.length > 0 && (
                <Button variant="ghost" size="sm" onClick={() => setSelected([])}>Limpar</Button>
              )}
              <Button size="sm" disabled={selected.length === 0} onClick={() => setBulkOpen(true)}>
                <Layers className="mr-2 h-4 w-4" /> Aplicar regra geral aos selecionados
              </Button>
            </div>
          </div>

          <ScrollArea className="flex-1">
            <div className="p-4 grid gap-2 sm:grid-cols-2">
              {UFS.map((uf) => {
                const rule = ruleForUf(uf);
                const checked = selected.includes(uf);
                return (
                  <div
                    key={uf}
                    className={cn(
                      "flex items-center gap-3 rounded-none border px-3 py-2.5 transition-colors",
                      checked
                        ? "border-primary bg-primary/5"
                        : rule
                          ? "border-warning/60 bg-warning/5"
                          : "border-border bg-card",
                    )}
                  >
                    <Checkbox checked={checked} onCheckedChange={() => toggle(uf)} aria-label={`Selecionar ${uf}`} />
                    <button
                      onClick={() => setUfAberta(uf)}
                      className="flex flex-1 items-center justify-between text-left"
                    >
                      <span className="text-sm">
                        <span className="font-semibold mr-2">{uf}</span>
                        <span className="text-muted-foreground">{UF_LABELS[uf]}</span>
                      </span>
                      <Badge variant={rule ? "default" : "outline"} className="text-[10px]">
                        {rule ? "Configurado" : "Não preenchido"}
                      </Badge>
                    </button>
                  </div>
                );
              })}
            </div>
          </ScrollArea>
        </DialogContent>
      </Dialog>


      {ufAberta && (
        <TaxRuleFormDrawer
          open={!!ufAberta}
          onClose={() => setUfAberta(null)}
          scenarioId={scenarioId}
          taxType={taxType}
          target={target}
          uf={ufAberta}
          existing={ruleForUf(ufAberta)}
        />
      )}

      {bulkOpen && (
        <TaxRuleFormDrawer
          open={bulkOpen}
          onClose={() => { setBulkOpen(false); setSelected([]); }}
          scenarioId={scenarioId}
          taxType={taxType}
          target={target}
          uf={null}
          existing={ruleForUf(selected[0]) ?? null}
          bulkUfs={selected}
          existingByUf={existingByUf}
        />
      )}
    </>
  );
}
