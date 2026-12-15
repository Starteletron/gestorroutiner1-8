import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Package, Plus, Trash2, Search, AlertCircle, PackagePlus } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { cn } from "@/lib/utils";

export interface KitComponent {
  /** null quando é um item avulso da composição (não existe no estoque geral) */
  product_id: string | null;
  /** identificador local para itens avulsos */
  local_id?: string;
  product_name?: string;
  product_sku?: string | null;
  product_unit?: string | null;
  quantity: number;
  /** quando false, o componente aparece na composição mas não é debitado na baixa de estoque */
  deduct_stock?: boolean;
}

interface KitComponentsEditorProps {
  companyId: string;
  value: KitComponent[];
  onChange: (components: KitComponent[]) => void;
  excludeProductId?: string;
  unitLabel?: string;
}

export function KitComponentsEditor({ companyId, value, onChange, excludeProductId, unitLabel = "KIT" }: KitComponentsEditorProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [search, setSearch] = usePersistentFilter("KitComponentsEditor:search", "");
  const [createOpen, setCreateOpen] = useState(false);
  const [replaceIdx, setReplaceIdx] = useState<number | null>(null);
  const [newProduct, setNewProduct] = useState({ name: "", sku: "", unit: "UN", quantity: "1" });

  const { data: products = [] } = useQuery({
    queryKey: ["kit-editor-products", companyId],
    queryFn: async () => {
      const { data } = await supabase
        .from("products")
        .select("id, name, sku, unit, stock_quantity, is_service")
        .eq("company_id", companyId)
        .eq("active", true)
        .order("name")
        .limit(500);
      return data || [];
    },
    enabled: !!companyId,
  });

  const selectedIds = useMemo(() => new Set(value.map((c) => c.product_id).filter(Boolean) as string[]), [value]);

  const availableProducts = useMemo(
    () =>
      products.filter(
        (p: any) => p.id !== excludeProductId && !selectedIds.has(p.id) && !p.is_service
      ),
    [products, excludeProductId, selectedIds]
  );

  const addComponent = (p: any) => {
    const entry = {
      product_id: p.id,
      product_name: p.name,
      product_sku: p.sku,
      product_unit: p.unit,
      quantity: 1,
      deduct_stock: true,
    };
    if (replaceIdx !== null) {
      const next = [...value];
      next[replaceIdx] = { ...entry, quantity: next[replaceIdx]?.quantity || 1 };
      onChange(next);
      setReplaceIdx(null);
    } else {
      onChange([...value, entry]);
    }
    setPickerOpen(false);
    setSearch("");
  };

  const updateQty = (idx: number, qty: number) => {
    const next = [...value];
    next[idx] = { ...next[idx], quantity: qty };
    onChange(next);
  };

  const updateDeduct = (idx: number, deduct: boolean) => {
    const next = [...value];
    next[idx] = { ...next[idx], deduct_stock: deduct };
    onChange(next);
  };

  const deductCount = value.filter((c) => !!c.product_id && c.deduct_stock !== false).length;

  const openCreate = (prefill?: string) => {
    setNewProduct({ name: prefill || "", sku: "", unit: "UN", quantity: "1" });
    setPickerOpen(false);
    setCreateOpen(true);
  };

  const handleCreateProduct = () => {
    if (!newProduct.name.trim()) {
      toast.error("Informe o nome do item.");
      return;
    }
    const created: KitComponent = {
      product_id: null,
      local_id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      product_name: newProduct.name.trim(),
      product_sku: newProduct.sku.trim() || null,
      product_unit: newProduct.unit.trim() || "UN",
      quantity: Number(newProduct.quantity) || 1,
      deduct_stock: false,
    };
    if (replaceIdx !== null) {
      const next = [...value];
      next[replaceIdx] = created;
      onChange(next);
      setReplaceIdx(null);
    } else {
      onChange([...value, created]);
    }
    toast.success("Item avulso adicionado à composição.");
    setCreateOpen(false);
  };

  const removeAt = (idx: number) => {
    const next = [...value];
    next.splice(idx, 1);
    onChange(next);
  };

  return (
    <div className="space-y-3 rounded-lg border border-primary/30 bg-primary/5 p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <Package className="h-4 w-4 text-primary" />
          <Label className="text-sm font-semibold">
            Componentes do {unitLabel.toUpperCase()}
          </Label>
          {value.length > 0 && (
            <span className="text-xs text-muted-foreground">
              {deductCount} de {value.length} componente(s) baixam estoque
            </span>
          )}
        </div>

        <Popover
          open={pickerOpen && replaceIdx === null}
          onOpenChange={(o) => {
            setPickerOpen(o);
            if (!o) setReplaceIdx(null);
          }}
        >
          <PopoverTrigger asChild>
            <Button type="button" size="sm" variant="outline" onClick={() => setReplaceIdx(null)}>
              <Plus className="h-3.5 w-3.5 mr-1" />
              Adicionar componente
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-[360px] p-0" align="end">
            <Command>
              <CommandInput placeholder="Buscar produto por nome ou SKU..." value={search} onValueChange={setSearch} />
              <CommandList className="max-h-72">
                <CommandEmpty>
                  <div className="p-3 text-center space-y-2">
                    <p className="text-xs text-muted-foreground">Nenhum produto encontrado</p>
                    <Button type="button" size="sm" className="w-full" onClick={() => openCreate(search)}>
                      <PackagePlus className="h-3.5 w-3.5 mr-1" />
                      Criar item "{search || "avulso"}"
                    </Button>
                  </div>
                </CommandEmpty>
                {availableProducts.map((p: any) => (
                  <CommandItem
                    key={p.id}
                    value={`${p.name} ${p.sku || ""}`}
                    onSelect={() => addComponent(p)}
                    className="flex items-center justify-between gap-2"
                  >
                    <div className="flex flex-col">
                      <span className="text-sm">{p.name}</span>
                      <span className="text-xs text-muted-foreground">
                        {p.sku ? `SKU: ${p.sku}` : "Sem SKU"} · {p.unit || "un"}
                      </span>
                    </div>
                    <Plus className="h-3.5 w-3.5 opacity-60" />
                  </CommandItem>
                ))}
              </CommandList>
            </Command>
            <div className="border-t p-2">
              <Button type="button" size="sm" variant="secondary" className="w-full" onClick={() => openCreate(search)}>
                <PackagePlus className="h-3.5 w-3.5 mr-1" />
                Criar item avulso
              </Button>
            </div>
          </PopoverContent>
        </Popover>

        <Button type="button" size="sm" variant="secondary" onClick={() => openCreate()}>
          <PackagePlus className="h-3.5 w-3.5 mr-1" />
          Criar item avulso
        </Button>
      </div>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>Novo item da composição</DialogTitle>
            <DialogDescription>
              Informe um item que não existe no estoque. Ele fica registrado apenas na composição deste {unitLabel.toUpperCase()} e
              <strong> não é criado na listagem geral de produtos</strong>.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <div className="grid gap-1.5">
              <Label className="text-xs">Nome do item *</Label>
              <Input
                value={newProduct.name}
                onChange={(e) => setNewProduct((p) => ({ ...p, name: e.target.value }))}
                placeholder="Ex.: Cabo USB-C 1m"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label className="text-xs">SKU</Label>
                <Input
                  value={newProduct.sku}
                  onChange={(e) => setNewProduct((p) => ({ ...p, sku: e.target.value }))}
                  placeholder="Opcional"
                />
              </div>
              <div className="grid gap-1.5">
                <Label className="text-xs">Unidade</Label>
                <Input
                  value={newProduct.unit}
                  onChange={(e) => setNewProduct((p) => ({ ...p, unit: e.target.value }))}
                  placeholder="UN"
                />
              </div>
            </div>
            <div className="grid gap-1.5 w-40">
              <Label className="text-xs">Qtd no kit</Label>
              <Input
                type="number"
                min="0.001"
                step="0.001"
                value={newProduct.quantity}
                onChange={(e) => setNewProduct((p) => ({ ...p, quantity: e.target.value }))}
              />
            </div>

            <p className="text-xs text-muted-foreground">
              Este item é apenas informativo (composição do kit). Nenhum produto novo será criado no estoque.
            </p>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancelar
            </Button>
            <Button type="button" onClick={handleCreateProduct}>
              <PackagePlus className="h-4 w-4 mr-1" />
              {replaceIdx !== null ? "Adicionar e substituir" : "Adicionar à composição"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {value.length === 0 ? (
        <Alert>
          <AlertCircle className="h-4 w-4" />
          <AlertDescription className="text-xs">
            Este produto é do tipo composto ({unitLabel.toUpperCase()}). Adicione ao menos um componente para
            registrar quais produtos e quantidades formam este item.
          </AlertDescription>
        </Alert>
      ) : (
        <div className="space-y-2">
          {value.map((c, idx) => (
            <div
              key={`${c.product_id || c.local_id}-${idx}`}
              className="flex flex-wrap items-center gap-2 rounded-md border bg-background/70 px-3 py-2"
            >
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium truncate flex items-center gap-2">
                  <span className="truncate">{c.product_name || c.product_id}</span>
                  {!c.product_id && (
                    <span className="shrink-0 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-amber-600 dark:text-amber-400">
                      Avulso
                    </span>
                  )}
                </div>
                <div className="text-xs text-muted-foreground truncate">
                  {c.product_sku ? `SKU: ${c.product_sku}` : "Sem SKU"} · {c.product_unit || "un"}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto sm:justify-end">
                <label
                  className={cn(
                    "flex items-center gap-1.5 text-xs shrink-0",
                    c.product_id ? "cursor-pointer text-muted-foreground" : "opacity-50",
                  )}
                  title={
                    c.product_id
                      ? "Se marcado, este componente é debitado do estoque na baixa do kit"
                      : "Itens avulsos não possuem estoque para baixar"
                  }
                >
                  <input
                    type="checkbox"
                    className="h-3.5 w-3.5 accent-primary"
                    disabled={!c.product_id}
                    checked={!!c.product_id && c.deduct_stock !== false}
                    onChange={(e) => updateDeduct(idx, e.target.checked)}
                  />
                  Baixar estoque
                </label>
                <Label className="text-xs text-muted-foreground shrink-0">Qtd</Label>
                <Input
                  type="number"
                  min="0.001"
                  step="0.001"
                  value={c.quantity}
                  onChange={(e) => updateQty(idx, Number(e.target.value))}
                  className="w-24 h-8"
                />
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8 text-destructive"
                  title="Remover componente"
                  onClick={() => removeAt(idx)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Carrega componentes já cadastrados de um produto que atua como kit
 * (via product_kits vinculado por SKU do produto).
 */
export async function loadKitComponentsForProduct(
  companyId: string,
  productSku: string | null | undefined
): Promise<KitComponent[]> {
  if (!companyId || !productSku) return [];
  const { data: kit } = await supabase
    .from("product_kits")
    .select("id, product_kit_items(product_id, quantity, deduct_stock, component_name, component_sku, component_unit, products(id, name, sku, unit))")
    .eq("company_id", companyId)
    .eq("sku", productSku)
    .maybeSingle();
  if (!kit) return [];
  const items = ((kit as any).product_kit_items || []) as any[];
  return items.map((it) => ({
    product_id: it.product_id ?? null,
    local_id: it.product_id ? undefined : `local-${Math.random().toString(36).slice(2, 8)}`,
    product_name: it.products?.name ?? it.component_name,
    product_sku: it.products?.sku ?? it.component_sku,
    product_unit: it.products?.unit ?? it.component_unit,
    quantity: Number(it.quantity) || 1,
    deduct_stock: it.product_id ? it.deduct_stock !== false : false,
  }));
}

/**
 * Persiste os componentes: cria/atualiza um product_kits linkado pelo SKU do produto
 * e regrava os product_kit_items.
 */
export async function persistKitComponentsForProduct(params: {
  companyId: string;
  productId: string;
  productName: string;
  productSku: string | null;
  productPrice: number;
  components: KitComponent[];
}): Promise<{ ok: boolean; error?: string }> {
  const { companyId, productId, productName, productSku, productPrice, components } = params;
  if (!productSku) {
    return { ok: false, error: "Produtos compostos (kit) precisam de um SKU para vincular seus componentes." };
  }

  // busca kit existente para esse SKU
  const { data: existing } = await supabase
    .from("product_kits")
    .select("id")
    .eq("company_id", companyId)
    .eq("sku", productSku)
    .maybeSingle();

  let kitId = existing?.id as string | undefined;

  if (!kitId) {
    const { data: inserted, error } = await supabase
      .from("product_kits")
      .insert({
        company_id: companyId,
        name: productName,
        sku: productSku,
        price: productPrice || 0,
        active: true,
      })
      .select("id")
      .single();
    if (error) return { ok: false, error: error.message };
    kitId = inserted?.id;
  } else {
    await supabase
      .from("product_kits")
      .update({ name: productName, price: productPrice || 0, active: true })
      .eq("id", kitId);
  }

  if (!kitId) return { ok: false, error: "Falha ao criar/atualizar registro do kit." };

  // regrava itens
  await supabase.from("product_kit_items").delete().eq("kit_id", kitId);
  if (components.length > 0) {
    const { error: itemsErr } = await supabase.from("product_kit_items").insert(
      components.map((c) => ({
        kit_id: kitId!,
        product_id: c.product_id || null,
        component_name: c.product_id ? null : c.product_name || null,
        component_sku: c.product_id ? null : c.product_sku || null,
        component_unit: c.product_id ? null : c.product_unit || null,
        quantity: c.quantity,
        deduct_stock: c.product_id ? c.deduct_stock !== false : false,
      }))
    );
    if (itemsErr) return { ok: false, error: itemsErr.message };
  }

  return { ok: true };
}
