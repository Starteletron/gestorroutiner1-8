import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Link2, Loader2, Search, CheckCircle2, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { buildProductIndex, matchItems, fetchAllProducts, type MatchBy } from "@/lib/product-matching";


const MATCH_LABEL: Record<MatchBy, string> = {
  codigo_fiscal: "Código fiscal",
  sku: "SKU",
  barcode: "EAN",
  nome: "Descrição",
  nome_palavras: "Palavras",
  manual: "Manual",
};

const MATCH_COLOR: Record<MatchBy, string> = {
  codigo_fiscal: "bg-emerald-500/15 text-emerald-600 border-emerald-500/30",
  sku: "bg-sky-500/15 text-sky-600 border-sky-500/30",
  barcode: "bg-indigo-500/15 text-indigo-600 border-indigo-500/30",
  nome: "bg-amber-500/15 text-amber-600 border-amber-500/30",
  nome_palavras: "bg-violet-500/15 text-violet-600 border-violet-500/30",
  manual: "bg-muted text-muted-foreground border-border",
};




interface Row {
  id: string;
  expedition_id: string;
  numero_nota: string;
  product_code: string | null;
  product_description: string | null;
  quantity: number;
  unit_price: number | null;
  ncm: string | null;
  cfop: string | null;
  productId: string | null;
  productName: string | null;
  matchBy: MatchBy | null;
  include: boolean;
}

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  companyId?: string | null;
  expeditionIds: string[];
  expeditionNumberMap: Record<string, string>;
}

const BulkAutoLinkDialog = ({ open, onOpenChange, companyId, expeditionIds, expeditionNumberMap }: Props) => {
  const queryClient = useQueryClient();
  const [rows, setRows] = useState<Row[]>([]);
  const [saving, setSaving] = useState(false);

  const { data: products = [], isLoading: loadingProducts } = useQuery({
    queryKey: ["bulk-link-products", companyId],
    enabled: open && !!companyId,
    queryFn: async () => (await fetchAllProducts(supabase, [companyId!])) as any[],
  });

  const { data: unlinked = [], isLoading: loadingItems } = useQuery({
    queryKey: ["bulk-link-unlinked", expeditionIds.join(",")],
    enabled: open && expeditionIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("warehouse_expedition_unlinked_items")
        .select("*")
        .in("expedition_id", expeditionIds);
      if (error) throw error;
      return (data || []) as any[];
    },
  });

  const loading = loadingProducts || loadingItems;

  const productIndex = useMemo(() => buildProductIndex(products as any[]), [products]);

  // Auto-match: 1) código fiscal, 2) SKU, 3) EAN, 4) descrição — sempre exato,
  // ignorando chaves vazias/genéricas, descartando chaves ambíguas (mais de um
  // produto com o mesmo código) e sem repetir o mesmo produto dentro da nota.
  useEffect(() => {
    if (!open || loading) return;

    const byExpedition = new Map<string, any[]>();
    for (const it of unlinked as any[]) {
      const arr = byExpedition.get(it.expedition_id);
      if (arr) arr.push(it);
      else byExpedition.set(it.expedition_id, [it]);
    }

    const next: Row[] = [];
    for (const [expId, items] of byExpedition) {
      const results = matchItems(
        items.map((it) => ({ codigo: it.product_code, descricao: it.product_description })),
        productIndex,
      );
      items.forEach((it, i) => {
        const match = results[i]?.product ?? null;
        next.push({
          id: it.id,
          expedition_id: expId,
          numero_nota: expeditionNumberMap[expId] || "s/n",
          product_code: it.product_code,
          product_description: it.product_description,
          quantity: Number(it.quantity) || 1,
          unit_price: it.unit_price != null ? Number(it.unit_price) : null,
          ncm: it.ncm ?? null,
          cfop: it.cfop ?? null,
          productId: match?.id ?? null,
          productName: match?.name ?? null,
          matchBy: (results[i]?.matchBy as MatchBy) ?? null,
          include: !!match,
        });
      });
    }
    setRows(next);
  }, [open, loading, unlinked, productIndex, expeditionNumberMap]);


  const stats = useMemo(() => {
    const matched = rows.filter((r) => r.productId).length;
    return { total: rows.length, matched, pending: rows.length - matched, selected: rows.filter((r) => r.include && r.productId).length };
  }, [rows]);

  const setRow = (id: string, patch: Partial<Row>) =>
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  const toggleAll = (checked: boolean) =>
    setRows((prev) => prev.map((r) => (r.productId ? { ...r, include: checked } : r)));

  const handleApply = async () => {
    const toApply = rows.filter((r) => r.include && r.productId);
    if (toApply.length === 0) {
      toast.error("Nenhuma linha conferida para vincular");
      return;
    }
    setSaving(true);
    try {
      const { error: insErr } = await supabase.from("warehouse_expedition_items").insert(
        toApply.map((r) => ({
          expedition_id: r.expedition_id,
          product_id: r.productId,
          product_name: r.productName,
          quantity: r.quantity,
          valor_unitario: r.unit_price,
          sku: r.product_code,
          ncm: r.ncm,
          cfop: r.cfop,
        })) as any,
      );
      if (insErr) throw insErr;

      const { error: delErr } = await supabase
        .from("warehouse_expedition_unlinked_items")
        .delete()
        .in("id", toApply.map((r) => r.id));
      if (delErr) throw delErr;

      toast.success(`${toApply.length} produto(s) vinculado(s) com sucesso`);
      queryClient.invalidateQueries({ queryKey: ["warehouse-expedition-items"] });
      queryClient.invalidateQueries({ queryKey: ["warehouse-expedition-unlinked-items"] });
      queryClient.invalidateQueries({ queryKey: ["bulk-link-unlinked"] });
      onOpenChange(false);
    } catch (e: any) {
      toast.error(`Erro ao vincular: ${e.message}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-6xl max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Link2 className="h-5 w-5" /> Vinculação em massa de produtos
          </DialogTitle>
          <DialogDescription>
            O sistema tenta vincular automaticamente os itens das notas selecionadas (código fiscal, SKU, EAN e descrição).
            Confira e ajuste antes de aplicar.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-16 gap-2 text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" /> Analisando itens...
          </div>
        ) : rows.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center gap-2">
            <CheckCircle2 className="h-10 w-10 text-emerald-500" />
            <p className="font-medium">Nenhum item pendente de vínculo</p>
            <p className="text-sm text-muted-foreground">As notas selecionadas já estão com todos os produtos vinculados.</p>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <Badge variant="outline">{stats.total} itens</Badge>
              <Badge className="bg-emerald-500/15 text-emerald-600 border-emerald-500/30">{stats.matched} sugeridos</Badge>
              {stats.pending > 0 && (
                <Badge className="bg-amber-500/15 text-amber-600 border-amber-500/30">
                  <AlertTriangle className="h-3 w-3 mr-1" /> {stats.pending} sem correspondência
                </Badge>
              )}
              <div className="ml-auto flex gap-2">
                <Button size="sm" variant="outline" onClick={() => toggleAll(true)}>Conferir todos</Button>
                <Button size="sm" variant="outline" onClick={() => toggleAll(false)}>Limpar seleção</Button>
              </div>
            </div>

            <div className="flex-1 overflow-auto rounded-md border">
              <Table>
                <TableHeader className="sticky top-0 bg-background z-10">
                  <TableRow>
                    <TableHead className="w-10"></TableHead>
                    <TableHead className="w-24">NF</TableHead>
                    <TableHead className="w-28">Código</TableHead>
                    <TableHead>Descrição na nota</TableHead>
                    <TableHead className="w-16 text-right">Qtd</TableHead>
                    <TableHead className="w-[280px]">Produto do estoque</TableHead>
                    <TableHead className="w-28">Origem</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r) => (
                    <TableRow key={r.id} className={cn(!r.productId && "bg-amber-500/5")}>
                      <TableCell>
                        <Checkbox
                          checked={r.include}
                          disabled={!r.productId}
                          onCheckedChange={(v) => setRow(r.id, { include: !!v })}
                        />
                      </TableCell>
                      <TableCell className="text-xs">{r.numero_nota}</TableCell>
                      <TableCell className="text-xs font-mono">{r.product_code || "—"}</TableCell>
                      <TableCell className="text-xs">{r.product_description || "—"}</TableCell>
                      <TableCell className="text-right text-xs">{r.quantity}</TableCell>
                      <TableCell>
                        <ProductPicker
                          products={products}
                          value={r.productId}
                          label={r.productName}
                          onSelect={(p) =>
                            setRow(r.id, {
                              productId: p?.id ?? null,
                              productName: p?.name ?? null,
                              matchBy: p ? "manual" : null,
                              include: !!p,
                            })
                          }
                        />
                      </TableCell>
                      <TableCell>
                        {r.matchBy ? (
                          <Badge variant="outline" className={cn("text-[10px]", MATCH_COLOR[r.matchBy])}>
                            {MATCH_LABEL[r.matchBy]}
                          </Badge>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Fechar</Button>
          <Button onClick={handleApply} disabled={saving || stats.selected === 0} className="gap-2">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}
            Aplicar {stats.selected > 0 ? `(${stats.selected})` : ""}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

const ProductPicker = ({
  products, value, label, onSelect,
}: {
  products: any[];
  value: string | null;
  label: string | null;
  onSelect: (p: any | null) => void;
}) => {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="w-full justify-start text-xs font-normal truncate">
          <Search className="h-3 w-3 mr-2 shrink-0 opacity-60" />
          <span className="truncate">{label || (value ? "Produto" : "Selecionar produto...")}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[360px] p-0" align="start">
        <Command
          filter={(itemValue, search) => (itemValue.toLowerCase().includes(search.toLowerCase()) ? 1 : 0)}
        >
          <CommandInput placeholder="Buscar produto..." />
          <CommandList>
            <CommandEmpty>Nenhum produto encontrado</CommandEmpty>
            <CommandGroup>
              {value && (
                <CommandItem value="remover-vinculo" onSelect={() => { onSelect(null); setOpen(false); }}>
                  <span className="text-xs text-muted-foreground">Remover vínculo</span>
                </CommandItem>
              )}
              {products.map((p) => (
                <CommandItem
                  key={p.id}
                  value={`${p.name} ${p.nome_fiscal ?? ""} ${p.codigo_fiscal ?? ""} ${p.sku ?? ""} ${p.barcode ?? ""}`}
                  onSelect={() => { onSelect(p); setOpen(false); }}
                >
                  <div className="flex flex-col">
                    <span className="text-xs">{p.name}</span>
                    <span className="text-[10px] text-muted-foreground">
                      {p.codigo_fiscal ? `Cód. fiscal ${p.codigo_fiscal}` : ""}
                      {p.sku ? `${p.codigo_fiscal ? " · " : ""}SKU ${p.sku}` : ""}
                      {p.barcode ? ` · EAN ${p.barcode}` : ""}
                    </span>
                  </div>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
};

export default BulkAutoLinkDialog;
