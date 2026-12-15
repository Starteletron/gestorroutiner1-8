import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { CreditCard, Save, Plus, Trash2, ChevronDown } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { useLavaJatoSettings, useSaveLavaJatoSettings } from "@/hooks/useLavaJatoApp";
import {
  PAYMENT_METHOD_CATALOG,
  DEFAULT_PAYMENT_METHODS,
  PaymentMethodOption,
  normalizePaymentMethod,
  CUSTOM_PREFIX,
  slugify,
  isCustomMethod,
} from "@/lib/payment-methods";
import { toast } from "sonner";

export default function LavaJatoPaymentMethodsCard({ companyId }: { companyId?: string }) {
  const { data: settings } = useLavaJatoSettings(companyId);
  const save = useSaveLavaJatoSettings(companyId);
  const [list, setList] = useState<PaymentMethodOption[]>(DEFAULT_PAYMENT_METHODS);
  const [novo, setNovo] = useState("");
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const saved = Array.isArray(settings?.formas_pagamento) ? settings!.formas_pagamento! : DEFAULT_PAYMENT_METHODS;
    const merged = PAYMENT_METHOD_CATALOG.map((c) => {
      const found = saved.find((s: any) => normalizePaymentMethod(s?.value ?? s?.label) === c.value);
      return {
        value: c.value,
        label: found?.label || c.label,
        ativo: found ? found.ativo !== false : false,
        gera_receita: found?.gera_receita !== false,
      };
    });
    const customs = (saved as any[])
      .filter((s: any) => isCustomMethod(s?.value))
      .map((s: any) => ({ value: String(s.value), label: String(s.label || s.value), ativo: s.ativo !== false, gera_receita: s.gera_receita !== false }));
    setList([...merged, ...customs]);
  }, [settings]);

  const toggle = (value: string, ativo: boolean) =>
    setList((prev) => prev.map((p) => (p.value === value ? { ...p, ativo } : p)));
  const rename = (value: string, label: string) =>
    setList((prev) => prev.map((p) => (p.value === value ? { ...p, label } : p)));
  const setRevenue = (value: string, gera_receita: boolean) =>
    setList((prev) => prev.map((p) => (p.value === value ? { ...p, gera_receita } : p)));

  const addCustom = () => {
    const label = novo.trim();
    if (!label) return toast.error("Informe o nome da forma de pagamento.");
    const value = `${CUSTOM_PREFIX}${slugify(label)}`;
    if (list.some((p) => p.value === value)) return toast.error("Essa forma já existe.");
    setList((prev) => [...prev, { value, label, ativo: true, gera_receita: true }]);
    setNovo("");
  };

  const removeCustom = (value: string) => setList((prev) => prev.filter((p) => p.value !== value));

  const handleSave = () => {
    const ativos = list.filter((p) => p.ativo).map((p) => ({ ...p, label: p.label.trim() || p.value }));
    if (!ativos.length) return toast.error("Ative pelo menos uma forma de pagamento.");
    if (!settings?.slug) return toast.error("Configure primeiro o endereço (slug) do app do Lava-Jato.");
    save.mutate({ ...settings, formas_pagamento: ativos });
  };

  return (
    <Card>
      <Collapsible open={open} onOpenChange={setOpen}>
        <CollapsibleTrigger asChild>
          <CardHeader className="pb-3 cursor-pointer select-none">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <CardTitle className="text-base flex items-center gap-2">
                  <CreditCard className="h-4 w-4 text-primary" /> Formas de pagamento
                  <Badge variant="secondary" className="text-[10px]">
                    {list.filter((p) => p.ativo).length} ativas
                  </Badge>
                </CardTitle>
                <CardDescription>
                  Escolha quais formas aparecem no app e na fila. O nome pode ser personalizado.
                </CardDescription>
              </div>
              <ChevronDown className={cn("h-4 w-4 shrink-0 transition-transform", open && "rotate-180")} />
            </div>
          </CardHeader>
        </CollapsibleTrigger>
        <CollapsibleContent>
      <CardContent className="space-y-3">
        <div className="grid gap-2 sm:grid-cols-2">
          {list.map((p) => (
             <div key={p.value} className="flex items-start gap-3 rounded-lg border p-2.5">
              <Switch checked={!!p.ativo} onCheckedChange={(v) => toggle(p.value, v)} />
              <div className="flex-1 min-w-0">
                <Input
                  value={p.label}
                  onChange={(e) => rename(p.value, e.target.value)}
                  disabled={!p.ativo}
                  className="h-8"
                />
                <Label className="text-[11px] text-muted-foreground">
                  {isCustomMethod(p.value) ? "personalizada" : p.value}
                </Label>
                 <div className="mt-2 flex items-center gap-2">
                   <Checkbox id={`revenue-${p.value}`} checked={p.gera_receita !== false} disabled={!p.ativo} onCheckedChange={(checked) => setRevenue(p.value, checked === true)} />
                   <Label htmlFor={`revenue-${p.value}`} className="cursor-pointer text-xs">Gera receita</Label>
                 </div>
              </div>
              {isCustomMethod(p.value) && (
                <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => removeCustom(p.value)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </div>
          ))}
        </div>
        <div className="flex gap-2">
          <Input
            value={novo}
            onChange={(e) => setNovo(e.target.value)}
            placeholder="Nova forma de pagamento (ex.: Vale-lavagem)"
            className="h-9"
            onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addCustom())}
          />
          <Button variant="outline" onClick={addCustom} className="gap-1 shrink-0">
            <Plus className="h-4 w-4" /> Adicionar
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
           Formas sem receita registram o serviço prestado, mas não lançam entrada no Financeiro (ex.: cartão fidelidade ou cashback).
        </p>

        <Button onClick={handleSave} disabled={save.isPending} className="gap-2">
          <Save className="h-4 w-4" /> Salvar formas de pagamento
        </Button>
      </CardContent>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
}
