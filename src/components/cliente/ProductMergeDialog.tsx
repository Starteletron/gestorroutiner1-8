import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { ArrowRight, ArrowRightLeft, Info, Loader2, Sparkles, Wand2, X } from "lucide-react";
import { cn } from "@/lib/utils";

type FieldDef = { key: string; label: string };
type GroupDef = { id: string; label: string; fields: FieldDef[] };

const GROUPS: GroupDef[] = [
  {
    id: "identificacao",
    label: "Identificação",
    fields: [
      { key: "name", label: "Nome do produto" },
      { key: "description", label: "Descrição" },
      { key: "sku", label: "SKU / Código interno" },
      { key: "barcode", label: "Código de barras" },
      { key: "gtin", label: "GTIN" },
      { key: "codigo_fiscal", label: "Código fiscal" },
      { key: "image_url", label: "Imagem principal" },
    ],
  },
  {
    id: "classificacao",
    label: "Classificação",
    fields: [
      { key: "category_id", label: "Categoria" },
      { key: "color_id", label: "Cor" },
      { key: "unit", label: "Unidade de medida" },
      { key: "ncm", label: "NCM" },
      { key: "cest", label: "CEST" },
      { key: "cfop", label: "CFOP" },
      { key: "origem", label: "Origem" },
      { key: "is_service", label: "É serviço" },
    ],
  },
  {
    id: "precos",
    label: "Preços e estoque mínimo",
    fields: [
      { key: "cost", label: "Preço de custo" },
      { key: "price", label: "Preço de venda" },
      { key: "price_bronze", label: "Preço bronze" },
      { key: "price_prata", label: "Preço prata" },
      { key: "price_ouro", label: "Preço ouro" },
      { key: "fixed_discount_percentage", label: "Desconto fixo (%)" },
      { key: "min_stock", label: "Estoque mínimo" },
    ],
  },
  {
    id: "fiscal",
    label: "Configurações fiscais",
    fields: [
      { key: "cst_icms", label: "CST ICMS" },
      { key: "aliquota_icms", label: "Alíquota ICMS" },
      { key: "cst_icms_st", label: "CST ICMS ST" },
      { key: "aliquota_icms_st", label: "Alíquota ICMS ST" },
      { key: "mva_icms_st", label: "MVA ICMS ST" },
      { key: "reducao_bc_icms", label: "Redução BC ICMS" },
      { key: "reducao_bc_icms_st", label: "Redução BC ICMS ST" },
      { key: "modalidade_bc_icms", label: "Modalidade BC ICMS" },
      { key: "modalidade_bc_icms_st", label: "Modalidade BC ICMS ST" },
      { key: "tipo_base_icms", label: "Tipo base ICMS" },
      { key: "cst_pis", label: "CST PIS" },
      { key: "aliquota_pis", label: "Alíquota PIS" },
      { key: "pis_bc_modalidade", label: "Modalidade BC PIS" },
      { key: "cst_cofins", label: "CST COFINS" },
      { key: "aliquota_cofins", label: "Alíquota COFINS" },
      { key: "cofins_bc_modalidade", label: "Modalidade BC COFINS" },
      { key: "aliquota_ipi", label: "Alíquota IPI" },
      { key: "cst_ibs", label: "CST IBS" },
      { key: "aliquota_ibs", label: "Alíquota IBS" },
      { key: "cst_cbs", label: "CST CBS" },
      { key: "aliquota_cbs", label: "Alíquota CBS" },
      { key: "percentual_fcp", label: "% FCP" },
      { key: "percentual_fcp_st", label: "% FCP ST" },
      { key: "codigo_beneficio_fiscal", label: "Código benefício fiscal" },
    ],
  },
  {
    id: "tecnicas",
    label: "Características técnicas",
    fields: [
      { key: "peso_kg", label: "Peso (kg)" },
      { key: "peso_bruto", label: "Peso bruto" },
      { key: "peso_liquido", label: "Peso líquido" },
      { key: "altura_cm", label: "Altura (cm)" },
      { key: "largura_cm", label: "Largura (cm)" },
      { key: "profundidade_cm", label: "Profundidade (cm)" },
    ],
  },
  {
    id: "localizacao",
    label: "Localização no estoque",
    fields: [
      { key: "warehouse_id", label: "Armazém" },
      { key: "zona", label: "Zona" },
      { key: "corredor", label: "Corredor" },
      { key: "bloco_prateleira", label: "Bloco / prateleira" },
      { key: "prateleira", label: "Prateleira" },
      { key: "nivel_prateleira", label: "Nível" },
      { key: "lado", label: "Lado" },
    ],
  },
];

const ALL_FIELDS = GROUPS.flatMap((g) => g.fields);

const isEmpty = (v: any) =>
  v === null || v === undefined || (typeof v === "string" && v.trim() === "");

const fmt = (v: any) => {
  if (isEmpty(v)) return "—";
  if (typeof v === "boolean") return v ? "Sim" : "Não";
  return String(v);
};

export interface MergePlan {
  updates: Record<string, any>;
  overriddenFields: string[];
  autoFilledFields: string[];
}

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  isDark?: boolean;
  /** Produto A — o que será removido */
  sourceProductId?: string | null;
  /** Produto B — o que permanecerá */
  targetProductId?: string | null;
  loading?: boolean;
  /** Chamado após o Produto B ser atualizado. Aqui deve ocorrer a exclusão/migração. */
  onConfirm: (plan: MergePlan) => void | Promise<void>;
}

const ProductMergeDialog = ({
  open, onOpenChange, isDark, sourceProductId, targetProductId, loading, onConfirm,
}: Props) => {
  // Campos que serão SOBRESCRITOS em B com o valor de A (marcados pelo usuário)
  const [overrides, setOverrides] = useState<Record<string, boolean>>({});
  const [autoFillEmpty, setAutoFillEmpty] = useState(true);
  const [saving, setSaving] = useState(false);

  const { data: pair, isLoading } = useQuery({
    queryKey: ["product-merge-pair", sourceProductId, targetProductId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("products")
        .select("*")
        .in("id", [sourceProductId!, targetProductId!]);
      if (error) throw error;
      return {
        source: (data || []).find((p: any) => p.id === sourceProductId) as any,
        target: (data || []).find((p: any) => p.id === targetProductId) as any,
      };
    },
    enabled: open && !!sourceProductId && !!targetProductId,
  });

  useEffect(() => {
    if (!open) { setOverrides({}); setAutoFillEmpty(true); }
  }, [open]);

  const source = pair?.source;
  const target = pair?.target;

  const autoFillFields = useMemo(() => {
    if (!source || !target || !autoFillEmpty) return [] as string[];
    return ALL_FIELDS.filter((f) => isEmpty(target[f.key]) && !isEmpty(source[f.key])).map((f) => f.key);
  }, [source, target, autoFillEmpty]);

  const plan = useMemo<MergePlan>(() => {
    const updates: Record<string, any> = {};
    const overridden: string[] = [];
    if (source && target) {
      for (const f of ALL_FIELDS) {
        if (overrides[f.key] && source[f.key] !== target[f.key]) {
          updates[f.key] = source[f.key];
          overridden.push(f.key);
        }
      }
      for (const key of autoFillFields) {
        if (!(key in updates)) updates[key] = source[key];
      }
    }
    return { updates, overriddenFields: overridden, autoFilledFields: autoFillFields };
  }, [source, target, overrides, autoFillFields]);

  const toggleGroupAll = (group: GroupDef, value: boolean) => {
    setOverrides((prev) => {
      const next = { ...prev };
      group.fields.forEach((f) => { next[f.key] = value; });
      return next;
    });
  };

  const handleConfirm = async () => {
    if (!target) return;
    setSaving(true);
    try {
      if (Object.keys(plan.updates).length > 0) {
        const { error } = await supabase
          .from("products")
          .update(plan.updates as any)
          .eq("id", target.id);
        if (error) throw error;
      }
      await onConfirm(plan);
    } finally {
      setSaving(false);
    }
  };

  const busy = saving || !!loading;

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!busy) onOpenChange(o); }}>
      <DialogContent
        className={cn(
          "max-w-4xl h-[95vh] max-h-[95vh] p-0 flex flex-col overflow-hidden",
          isDark && "bg-[#0B1221] border-white/10 text-white",
        )}
      >
        <DialogHeader className="px-6 pt-6 pb-2 shrink-0">
          <DialogTitle className="flex items-center gap-2">
            <Wand2 className="h-5 w-5 text-blue-500" />
            Configurar substituição de produto
          </DialogTitle>
          <DialogDescription className={cn(isDark && "text-slate-300")}>
            Escolha quais informações do produto que será removido devem sobrescrever o produto
            que permanecerá. Por padrão, todos os dados do produto que permanece são preservados.
          </DialogDescription>
        </DialogHeader>

        {isLoading || !source || !target ? (
          <div className="flex items-center justify-center py-16 gap-2 text-sm opacity-70">
            <Loader2 className="h-4 w-4 animate-spin" /> Carregando dados dos produtos…
          </div>
        ) : (
          <div className="flex flex-col flex-1 min-h-0 px-6 pb-2 gap-3 overflow-hidden">
            <div className={cn(
              "grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-lg border p-3 text-xs shrink-0",
              isDark ? "border-white/10 bg-white/5" : "border-slate-200 bg-slate-50",
            )}>
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider opacity-60">Produto A — será removido</div>
                <div className="font-semibold truncate">{source.name}</div>
                <div className="font-mono opacity-70 truncate">{source.sku || "sem SKU"}</div>
              </div>
              <ArrowRight className="h-4 w-4 opacity-50 mx-auto hidden sm:block" />
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider opacity-60">Produto B — permanecerá</div>
                <div className="font-semibold truncate">{target.name}</div>
                <div className="font-mono opacity-70 truncate">{target.sku || "sem SKU"}</div>
              </div>
            </div>

            <label
              className={cn(
                "flex items-start gap-3 rounded-lg border p-3 cursor-pointer shrink-0",
                autoFillEmpty
                  ? "border-emerald-500/40 bg-emerald-500/10"
                  : isDark ? "border-white/10" : "border-slate-200",
              )}
            >
              <Checkbox
                checked={autoFillEmpty}
                onCheckedChange={(c) => setAutoFillEmpty(!!c)}
                className="mt-0.5"
              />
              <div className="space-y-0.5">
                <div className="text-xs font-bold flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-emerald-500" />
                  Preencher automaticamente os campos vazios do Produto B com os dados do Produto A
                </div>
                <div className="text-[11px] opacity-70">
                  Campos vazios nunca sobrescrevem informações existentes — apenas são enriquecidos.
                  {autoFillEmpty && ` ${autoFillFields.length} campo(s) serão preenchidos automaticamente.`}
                </div>
              </div>
            </label>

            <div className={cn(
              "flex-1 min-h-0 rounded-lg border overflow-hidden",
              isDark ? "border-white/10" : "border-slate-200"
            )}>
              <ScrollArea className="h-full w-full">
                <div className="p-3 space-y-5">
                  {GROUPS.map((group) => (
                    <div key={group.id} className="space-y-1">
                      <div className="flex items-center justify-between px-1">
                        <div className="text-[11px] font-bold uppercase tracking-wider opacity-70">{group.label}</div>
                        <div className="flex gap-1">
                          <Button type="button" size="sm" variant="ghost" className="h-6 px-2 text-[10px]"
                            onClick={() => toggleGroupAll(group, true)}>Usar tudo de A</Button>
                          <Button type="button" size="sm" variant="ghost" className="h-6 px-2 text-[10px]"
                            onClick={() => toggleGroupAll(group, false)}>Manter B</Button>
                        </div>
                      </div>

                      <div className="rounded-md overflow-hidden">
                        <div className={cn(
                          "grid grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,1fr)_auto] gap-2 px-2 py-1 text-[10px] font-bold uppercase tracking-wider opacity-60",
                          isDark ? "bg-white/5" : "bg-slate-100",
                        )}>
                          <span>Campo</span>
                          <span>Produto A (removido)</span>
                          <span>Produto B (permanece)</span>
                          <span className="text-right">Usar A</span>
                        </div>
                        {group.fields.map((f) => {
                          const auto = autoFillFields.includes(f.key);
                          const checked = !!overrides[f.key];
                          return (
                            <div
                              key={f.key}
                              className={cn(
                                "grid grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,1fr)_auto] gap-2 px-2 py-1.5 text-xs items-center border-t",
                                isDark ? "border-white/5" : "border-slate-100",
                                checked && "bg-blue-500/10",
                                !checked && auto && "bg-emerald-500/10",
                              )}
                            >
                              <span className="truncate font-medium">{f.label}</span>
                              <span className="truncate opacity-70" title={fmt(source[f.key])}>{fmt(source[f.key])}</span>
                              <span className="truncate flex items-center gap-1" title={fmt(target[f.key])}>
                                <span className="truncate">{fmt(target[f.key])}</span>
                                {auto && !checked && (
                                  <Badge variant="outline" className="border-emerald-500/40 text-emerald-600 text-[9px] px-1 py-0">
                                    auto
                                  </Badge>
                                )}
                              </span>
                              <span className="text-right">
                                <Checkbox
                                  checked={checked}
                                  onCheckedChange={(c) =>
                                    setOverrides((prev) => ({ ...prev, [f.key]: !!c }))
                                  }
                                />
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </ScrollArea>
            </div>

            <Alert className={cn("py-2 shrink-0", isDark && "border-white/10 bg-white/5")}>
              <Info className="h-4 w-4" />
              <AlertTitle className="text-xs">Resumo</AlertTitle>
              <AlertDescription className="text-[11px]">
                {plan.overriddenFields.length} campo(s) serão substituídos pelos dados do Produto A e{" "}
                {plan.autoFilledFields.filter((k) => !plan.overriddenFields.includes(k)).length} campo(s)
                vazios serão preenchidos automaticamente. Todos os registros vinculados (estoque, vendas,
                compras, séries) serão migrados para o Produto B e o Produto A será excluído.
              </AlertDescription>
            </Alert>
          </div>
        )}

        <DialogFooter className="px-6 py-4 border-t shrink-0 gap-2">
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => onOpenChange(false)}
            className={cn(
              "h-10 px-4 gap-2 font-medium border-border text-foreground hover:bg-muted",
              isDark && "border-white/30 bg-white/5 text-white hover:bg-white/15 hover:text-white"
            )}
          >
            <X className="h-4 w-4 shrink-0" />
            Cancelar
          </Button>
          <Button
            onClick={handleConfirm}
            disabled={busy || isLoading || !source || !target}
            className="h-10 px-4 gap-2 font-semibold"
          >
            {busy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            <ArrowRightLeft className="h-4 w-4 shrink-0" />
            Aplicar e substituir
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default ProductMergeDialog;
