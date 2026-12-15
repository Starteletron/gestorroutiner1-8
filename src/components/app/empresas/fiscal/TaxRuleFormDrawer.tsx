import { useEffect, useMemo, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Trash2, Check } from "lucide-react";
import { TAX_FORM_DEFS, FieldDef } from "@/lib/fiscal/fieldDefs";
import { TAX_TYPE_LABELS, TaxType, UF_LABELS } from "@/lib/fiscal/catalogs";
import type { FiscalRuleRecord } from "@/lib/fiscal/resolveFiscalRule";
import { useFiscalRuleMutations } from "@/hooks/useFiscalRules";
import type { RuleTarget, RuleParams } from "./types";

interface Props {
  open: boolean;
  onClose: () => void;
  scenarioId: string;
  taxType: TaxType;
  target: RuleTarget;
  uf: string | null;
  existing: FiscalRuleRecord | null;
  /** Aplicação em lote: grava a mesma regra para todos estes estados. */
  bulkUfs?: string[];
  existingByUf?: Record<string, FiscalRuleRecord | null>;
}


function FieldControl({
  field, value, onChange,
}: { field: FieldDef; value: any; onChange: (v: any) => void }) {
  if (field.type === "checkbox") {
    return (
      <label className="flex items-center gap-2 text-sm cursor-pointer py-1">
        <Checkbox checked={!!value} onCheckedChange={(c) => onChange(!!c)} />
        <span>{field.label}</span>
      </label>
    );
  }

  return (
    <div className="space-y-1.5">
      <Label className="text-xs text-muted-foreground">{field.label}</Label>
      {field.type === "select" ? (
        <Select value={value ?? ""} onValueChange={(v) => onChange(v === "__none__" ? null : v)}>
          <SelectTrigger className="h-9 rounded-none shadow-none">
            <SelectValue placeholder="Selecione">
              {field.valueOnly && value ? String(value) : undefined}
            </SelectValue>
          </SelectTrigger>
          <SelectContent
            position="popper"
            className="max-h-80 rounded-none shadow-none border-border w-auto min-w-[var(--radix-select-trigger-width)] max-w-[min(90vw,640px)]"
          >
            <SelectItem value="__none__">Não informado</SelectItem>
            {field.options?.map((o) => (
              <SelectItem key={o.value} value={o.value} wrapText className="py-2">
                {o.label}
              </SelectItem>

            ))}
          </SelectContent>
        </Select>

      ) : field.type === "textarea" ? (
        <Textarea
          rows={3}
          placeholder={field.placeholder}
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value === "" ? null : e.target.value)}
        />
      ) : (
        <Input
          className="h-9"
          type={field.type === "text" ? "text" : "number"}
          step={field.type === "percent" ? "0.01" : undefined}
          placeholder={field.placeholder}
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value === "" ? null : e.target.value)}
        />
      )}
    </div>
  );
}

function InfoComplementarBlock({
  value, onChange,
}: { value: string | null; onChange: (v: string | null) => void }) {
  const [editing, setEditing] = useState(false);
  const open = editing || !!value;

  return (
    <div className="space-y-1.5">
      <div className="text-sm text-foreground">Informações Complementares para a Nota Fiscal</div>
      {open ? (
        <Textarea
          rows={3}
          autoFocus={editing}
          placeholder="Texto que será incluído nas informações complementares da NF-e"
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value === "" ? null : e.target.value)}
        />
      ) : (
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="text-sm italic text-warning hover:underline text-left"
        >
          Não informado <span className="font-semibold">(clique aqui para configurar)</span>
        </button>
      )}
    </div>
  );
}

export function TaxRuleFormDrawer({
  open, onClose, scenarioId, taxType, target, uf, existing, bulkUfs, existingByUf,
}: Props) {
  const def = TAX_FORM_DEFS[taxType];
  const { save, remove } = useFiscalRuleMutations(scenarioId);
  const [params, setParams] = useState<RuleParams>({ columns: {}, common: {}, sections: {} });
  const isBulk = !!bulkUfs?.length;

  useEffect(() => {
    if (!open) return;
    const p = (existing?.params as RuleParams) || {};
    setParams({ columns: p.columns || {}, common: p.common || {}, sections: p.sections || {} });
  }, [open, existing]);

  const title = useMemo(() => {
    const parts = [TAX_TYPE_LABELS[taxType], target.label];
    if (isBulk) parts.push(`${bulkUfs!.length} estados selecionados`);
    else if (uf) parts.push(`${uf} - ${UF_LABELS[uf] ?? uf}`);
    return parts.join(" · ");
  }, [taxType, target, uf, isBulk, bulkUfs]);

  const setColumn = (col: string, key: string, v: any) =>
    setParams((p) => ({ ...p, columns: { ...p.columns, [col]: { ...(p.columns?.[col] || {}), [key]: v } } }));
  const setCommon = (key: string, v: any) =>
    setParams((p) => ({ ...p, common: { ...(p.common || {}), [key]: v } }));
  const setSection = (sec: string, key: string, v: any) =>
    setParams((p) => ({ ...p, sections: { ...p.sections, [sec]: { ...(p.sections?.[sec] || {}), [key]: v } } }));

  const handleConfirm = async () => {
    const targets = isBulk ? bulkUfs! : [uf];
    for (const alvo of targets) {
      await save.mutateAsync({
        id: (isBulk ? existingByUf?.[alvo as string]?.id : existing?.id) ?? undefined,
        scenario_id: scenarioId,
        tax_type: taxType,
        ncm: target.kind === "ncm" ? target.ncm ?? null : null,
        product_id: target.kind === "product" ? target.productId ?? null : null,
        uf: alvo,
        is_general_rule: target.kind === "general",
        params: params as any,
      });
    }
    onClose();
  };


  const handleRemove = async () => {
    if (!existing) return;
    await remove.mutateAsync(existing.id);
    onClose();
  };

  const single = def.columns.length === 1;
  const wide = def.layout === "wide";

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-4xl w-[calc(100vw-2rem)] p-0 gap-0 rounded-none border border-border shadow-none flex flex-col max-h-[88vh]">
        <DialogHeader className="px-6 py-4 border-b border-border text-left">
          {wide ? (
            <>
              <DialogTitle className="text-base font-normal">
                <span className="font-semibold underline underline-offset-4 decoration-warning">
                  Preencha as informações abaixo
                </span>{" "}
                para configurar o {TAX_TYPE_LABELS[taxType]}
              </DialogTitle>
              <DialogDescription>{title}</DialogDescription>
            </>
          ) : (
            <>
              <DialogTitle className="text-base">{title}</DialogTitle>
              <DialogDescription>
                Preencha os parâmetros do imposto para esta configuração.
              </DialogDescription>
            </>
          )}
        </DialogHeader>


        <ScrollArea className="flex-1">
          <div className="px-6 py-5 space-y-6">
            {def.infoComplementar ? (
              <InfoComplementarBlock
                value={params.common?.info_complementar ?? null}
                onChange={(v) => setCommon("info_complementar", v)}
              />
            ) : null}

            <div className={single ? "" : "grid gap-6 lg:grid-cols-3"}>
              {def.columns.map((col) => (
                <div key={col.key} className="space-y-3">
                  {col.hideLabel ? null : (
                    <div className="text-xs font-semibold uppercase tracking-wide text-warning">
                      {col.label}
                    </div>
                  )}
                  <div className={wide ? "space-y-4" : single ? "grid gap-4 sm:grid-cols-2" : "space-y-3"}>
                    {col.fields.map((field) => (
                      <div
                        key={field.key}
                        className={wide && !field.wide ? "max-w-xs" : undefined}
                      >
                        <FieldControl
                          field={field}
                          value={params.columns?.[col.key]?.[field.key]}
                          onChange={(v) => setColumn(col.key, field.key, v)}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>


            {def.commonFields?.length ? (
              <>
                <Separator />
                <div className="space-y-2">
                  <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Comportamento da operação
                  </div>
                  {def.commonFields.map((field) => (
                    <FieldControl
                      key={field.key}
                      field={field}
                      value={params.common?.[field.key]}
                      onChange={(v) => setCommon(field.key, v)}
                    />
                  ))}
                </div>
              </>
            ) : null}

            {def.extraSections?.map((sec) => (
              <div key={sec.key} className="space-y-3">
                <Separator />
                <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {sec.label}
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  {sec.fields.map((field) => (
                    <FieldControl
                      key={field.key}
                      field={field}
                      value={params.sections?.[sec.key]?.[field.key]}
                      onChange={(v) => setSection(sec.key, field.key, v)}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </ScrollArea>

        <div className="border-t border-border px-6 py-4 flex items-center justify-between gap-3">
          {isBulk ? (
            <span className="text-xs text-muted-foreground">
              Esta configuração será gravada para {bulkUfs!.length} estados, substituindo o que já existir neles.
            </span>
          ) : (
            <Button
              variant="ghost"
              className="text-destructive hover:text-destructive"
              disabled={!existing || remove.isPending}
              onClick={handleRemove}
            >
              <Trash2 className="h-4 w-4 mr-2" /> Remover esta configuração
            </Button>
          )}
          <div className="flex gap-2">
            <Button variant="outline" onClick={onClose}>Cancelar</Button>
            <Button onClick={handleConfirm} disabled={save.isPending}>
              <Check className="h-4 w-4 mr-2" />
              {isBulk ? `Aplicar a ${bulkUfs!.length} estados` : "Confirmar"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>

  );
}
