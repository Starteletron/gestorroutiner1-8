import { useEffect, useMemo, useState } from "react";
import { Minus, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LavaJatoOrder, useUpdateLavaJatoOrderAddons } from "@/hooks/useLavaJato";

const brl = (value: number) => Number(value || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

type EditableAddon = {
  addon_id: string;
  product_id: string | null;
  nome: string;
  quantidade: number;
  preco_unitario: number;
};

interface Props {
  companyId: string;
  order: LavaJatoOrder | null;
  addons: any[];
  onClose: () => void;
}

export default function LavaJatoOrderAddonsDialog({ companyId, order, addons, onClose }: Props) {
  const [items, setItems] = useState<EditableAddon[]>([]);
  const updateAddons = useUpdateLavaJatoOrderAddons(companyId);

  useEffect(() => {
    setItems(
      (order?.lavajato_order_items || [])
        .filter((item: any) => item.tipo === "adicional" && item.addon_id)
        .map((item: any) => ({
          addon_id: item.addon_id,
          product_id: item.product_id || null,
          nome: item.nome,
          quantidade: Number(item.quantidade || 1),
          preco_unitario: Number(item.preco_unitario || 0),
        })),
    );
  }, [order]);

  const available = useMemo(
    () => addons.filter((addon) => addon.ativo && !items.some((item) => item.addon_id === addon.id)),
    [addons, items],
  );
  const total = items.reduce((sum, item) => sum + item.quantidade * item.preco_unitario, 0);

  const changeItem = (index: number, patch: Partial<EditableAddon>) =>
    setItems((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item));

  return (
    <Dialog open={!!order} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Adicionais da lavagem</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <p className="text-sm font-medium text-foreground/80">
            {order ? `${order.placa} · ${brl(order.total)}` : ""}
          </p>

          <div className="space-y-2">
            <Label>Adicionar serviço adicional</Label>
            {available.length === 0 ? (
              <p className="rounded-md border border-dashed p-3 text-sm text-foreground/70">
                Todos os adicionais ativos já estão nesta lavagem.
              </p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {available.map((addon) => (
                  <Button
                    key={addon.id}
                    type="button"
                    variant="outline"
                    className="h-auto min-h-11 justify-between gap-2 px-3 py-2 text-left"
                    onClick={() => setItems((current) => [...current, {
                      addon_id: addon.id,
                      product_id: addon.product_id || null,
                      nome: addon.nome,
                      quantidade: 1,
                      preco_unitario: Number(addon.preco || 0),
                    }])}
                  >
                    <span className="min-w-0 truncate">{addon.nome}</span>
                    <span className="shrink-0 text-xs text-foreground/70">{brl(addon.preco)}</span>
                  </Button>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <Label>Adicionais incluídos</Label>
            {items.length === 0 && (
              <p className="rounded-md border border-dashed p-3 text-sm text-foreground/70">Nenhum adicional incluído.</p>
            )}
            {items.map((item, index) => (
              <div key={item.addon_id} className="space-y-2 rounded-md border bg-secondary/40 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate text-sm font-semibold text-foreground">{item.nome}</span>
                  <Button type="button" size="icon" variant="ghost" aria-label={`Remover ${item.nome}`} onClick={() => setItems((current) => current.filter((_, itemIndex) => itemIndex !== index))}>
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
                <div className="grid grid-cols-[auto_1fr] gap-3">
                  <div>
                    <Label className="text-xs">Quantidade</Label>
                    <div className="mt-1 flex items-center gap-1">
                      <Button type="button" size="icon" variant="outline" className="h-9 w-9" aria-label="Diminuir quantidade" onClick={() => changeItem(index, { quantidade: Math.max(1, item.quantidade - 1) })}>
                        <Minus className="h-4 w-4" />
                      </Button>
                      <Input className="h-9 w-14 text-center" type="number" min="1" step="1" value={item.quantidade} onChange={(event) => changeItem(index, { quantidade: Math.max(1, Number(event.target.value) || 1) })} />
                      <Button type="button" size="icon" variant="outline" className="h-9 w-9" aria-label="Aumentar quantidade" onClick={() => changeItem(index, { quantidade: item.quantidade + 1 })}>
                        <Plus className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                  <div>
                    <Label className="text-xs">Valor unitário</Label>
                    <Input className="mt-1 h-9" type="number" min="0" step="0.01" value={item.preco_unitario} onChange={(event) => changeItem(index, { preco_unitario: Math.max(0, Number(event.target.value) || 0) })} />
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between border-t pt-3 text-sm">
            <span className="font-medium text-foreground/80">Total dos adicionais</span>
            <span className="font-bold text-foreground">{brl(total)}</span>
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>Cancelar</Button>
          <Button
            type="button"
            disabled={!order || updateAddons.isPending}
            onClick={async () => {
              if (!order) return;
              await updateAddons.mutateAsync({ orderId: order.id, addons: items });
              onClose();
            }}
          >
            {updateAddons.isPending ? "Salvando..." : "Salvar adicionais"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}