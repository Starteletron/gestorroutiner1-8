import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useProductsList, useWarehouses } from "@/hooks/data/useCatalog";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { toast } from "@/hooks/use-toast";
import { AlertTriangle, FileText, Package, Printer, Tag } from "lucide-react";
import { generateLabelCode } from "./labels";
import { printLabelsWithTemplate } from "./labelTemplate";
import { useDefaultLabelTemplate } from "./useLabelTemplates";

interface Props {
  onGenerated?: () => void;
}

export default function LabelGenerateTab({ onGenerated }: Props) {
  const { selectedCompany } = useClient();
  const companyId = selectedCompany?.id;
  const qc = useQueryClient();
  const { data: products = [] } = useProductsList(companyId);
  const { data: warehouses = [] } = useWarehouses(companyId);
  const resolveTemplate = useDefaultLabelTemplate("mercadoria");

  const [purchaseId, setPurchaseId] = useState("");
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [itemLocations, setItemLocations] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const [avulsoProduct, setAvulsoProduct] = useState("");
  const [avulsoQty, setAvulsoQty] = useState(1);
  const [avulsoLocation, setAvulsoLocation] = useState("");
  const [avulsoWarehouse, setAvulsoWarehouse] = useState("");
  const [productSearch, setProductSearch] = useState("");

  const { data: locations = [] } = useQuery({
    queryKey: ["stock-locations", companyId],
    enabled: !!companyId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("stock_locations")
        .select("*")
        .eq("company_id", companyId!)
        .eq("ativo", true)
        .order("codigo");
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: purchases = [] } = useQuery({
    queryKey: ["recebimento-purchases", companyId],
    enabled: !!companyId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("purchases")
        .select("id, invoice_number, supplier_name, status, created_at, data_pedido")
        .eq("company_id", companyId!)
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: items = [] } = useQuery({
    queryKey: ["recebimento-purchase-items", purchaseId],
    enabled: !!purchaseId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("purchase_items")
        .select("id, product_id, product_name, sku, quantity, unit, ncm")
        .eq("purchase_id", purchaseId);
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: existingLabels = [] } = useQuery({
    queryKey: ["recebimento-labels-by-purchase", purchaseId],
    enabled: !!purchaseId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("receiving_labels")
        .select("id, purchase_item_id, status")
        .eq("purchase_id", purchaseId);
      if (error) throw error;
      return data ?? [];
    },
  });

  const generatedByItem = useMemo(() => {
    const map: Record<string, number> = {};
    (existingLabels as any[]).forEach((l) => {
      if (l.status === "cancelada") return;
      if (l.purchase_item_id) map[l.purchase_item_id] = (map[l.purchase_item_id] || 0) + 1;
    });
    return map;
  }, [existingLabels]);

  useEffect(() => {
    const next: Record<string, number> = {};
    (items as any[]).forEach((it) => {
      const restante = Math.max(0, Math.floor(Number(it.quantity || 0)) - (generatedByItem[it.id] || 0));
      next[it.id] = restante;
    });
    setQuantities((prev) => {
      const prevKeys = Object.keys(prev);
      const nextKeys = Object.keys(next);
      const same =
        prevKeys.length === nextKeys.length && nextKeys.every((k) => prev[k] === next[k]);
      return same ? prev : next;
    });
  }, [items, generatedByItem]);

  const productById = useMemo(() => new Map((products as any[]).map((p) => [p.id, p])), [products]);

  const hasAddress = (productId?: string | null) => {
    if (!productId) return false;
    const p: any = productById.get(productId);
    if (!p) return false;
    return Boolean(p.zona || p.corredor || p.prateleira || p.nivel_prateleira || p.lado);
  };

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    const base = products as any[];
    if (!q) return base.slice(0, 50);
    return base
      .filter((p) => [p.name, p.sku, p.barcode, p.codigo_fiscal].filter(Boolean).join(" ").toLowerCase().includes(q))
      .slice(0, 50);
  }, [products, productSearch]);

  const purchase = (purchases as any[]).find((p) => p.id === purchaseId);

  const insertLabels = async (rows: any[]) => {
    const { data, error } = await supabase.from("receiving_labels").insert(rows as any).select("*");
    if (error) throw error;
    return data ?? [];
  };

  const generateFromPurchase = async () => {
    if (!companyId || !purchaseId) return;
    const rows: any[] = [];
    const missingLink: string[] = [];
    const missingLocation: string[] = [];

    for (const it of items as any[]) {
      const qty = Math.max(0, Math.floor(Number(quantities[it.id] || 0)));
      if (!qty) continue;
      if (!it.product_id) {
        missingLink.push(it.product_name || "item");
        continue;
      }
      const locId = itemLocations[it.id] || null;
      if (!hasAddress(it.product_id) && !locId) {
        missingLocation.push(it.product_name || "item");
        continue;
      }
      const p: any = productById.get(it.product_id);
      for (let i = 0; i < qty; i++) {
        rows.push({
          company_id: companyId,
          codigo: generateLabelCode(),
          purchase_id: purchaseId,
          purchase_item_id: it.id,
          product_id: it.product_id,
          product_name: it.product_name || p?.name || null,
          product_sku: it.sku || p?.sku || null,
          fornecedor: purchase?.supplier_name || null,
          quantidade: 1,
          status: "pendente",
          origem: "nota",
          warehouse_id: p?.warehouse_id || null,
          suggested_location_id: locId,
        });
      }
    }

    if (missingLink.length) {
      toast({
        title: "Itens sem produto vinculado",
        description: `Vincule ao estoque antes de gerar: ${missingLink.slice(0, 3).join(", ")}`,
        variant: "destructive",
      });
      return;
    }
    if (missingLocation.length) {
      toast({
        title: "Produto novo sem endereço",
        description: `Informe o endereço de destino: ${missingLocation.slice(0, 3).join(", ")}`,
        variant: "destructive",
      });
      return;
    }
    if (!rows.length) {
      toast({ title: "Nada a gerar", variant: "destructive" });
      return;
    }

    setBusy(true);
    try {
      const created = await insertLabels(rows);
      toast({ title: `${created.length} etiqueta(s) gerada(s)` });
      printLabels(created);
      qc.invalidateQueries({ queryKey: ["recebimento-labels", companyId] });
      qc.invalidateQueries({ queryKey: ["recebimento-labels-by-purchase", purchaseId] });
      onGenerated?.();
    } catch (e: any) {
      toast({ title: "Erro ao gerar etiquetas", description: e.message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const generateAvulso = async () => {
    if (!companyId || !avulsoProduct) {
      toast({ title: "Selecione um produto", variant: "destructive" });
      return;
    }
    const qty = Math.max(1, Math.floor(avulsoQty));
    if (!hasAddress(avulsoProduct) && !avulsoLocation) {
      toast({ title: "Produto sem endereço", description: "Informe o endereço de destino.", variant: "destructive" });
      return;
    }
    const p: any = productById.get(avulsoProduct);
    const rows = Array.from({ length: qty }, () => ({
      company_id: companyId,
      codigo: generateLabelCode(),
      product_id: avulsoProduct,
      product_name: p?.name || null,
      product_sku: p?.sku || null,
      quantidade: 1,
      status: "pendente",
      origem: "avulsa",
      warehouse_id: avulsoWarehouse || p?.warehouse_id || null,
      suggested_location_id: avulsoLocation || null,
    }));

    setBusy(true);
    try {
      const created = await insertLabels(rows);
      toast({ title: `${created.length} etiqueta(s) avulsa(s) gerada(s)` });
      printLabels(created);
      qc.invalidateQueries({ queryKey: ["recebimento-labels", companyId] });
      onGenerated?.();
    } catch (e: any) {
      toast({ title: "Erro ao gerar etiquetas", description: e.message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const locationCode = (id?: string | null) => (locations as any[]).find((l) => l.id === id)?.codigo || "";

  const printLabels = (rows: any[]) => {
    printLabelsWithTemplate(
      resolveTemplate(),
      rows.map((l) => ({
        codigo: l.codigo,
        produto: l.product_name || "Produto",
        sku: l.product_sku ? `SKU ${l.product_sku}` : "",
        fornecedor: l.fornecedor || (l.origem === "avulsa" ? "Avulsa" : ""),
        nota: purchase?.invoice_number ? `NF ${purchase.invoice_number}` : "",
        endereco: locationCode(l.suggested_location_id),
        deposito: (warehouses as any[]).find((w) => w.id === l.warehouse_id)?.nome || "",
        quantidade: "1 UN",
        data: new Date().toLocaleDateString("pt-BR"),
        empresa: (selectedCompany as any)?.nome_fantasia || (selectedCompany as any)?.razao_social || "",
      })),
    );
  };

  return (
    <Tabs defaultValue="nota" className="space-y-4">
      <TabsList>
        <TabsTrigger value="nota"><FileText className="mr-2 h-4 w-4" />A partir da nota</TabsTrigger>
        <TabsTrigger value="avulsa"><Package className="mr-2 h-4 w-4" />Avulsa (sem nota)</TabsTrigger>
      </TabsList>

      <TabsContent value="nota">
        <Card className="rounded-none border-border shadow-none">
          <CardHeader><CardTitle className="text-base">Etiquetas a partir da nota de compra</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="max-w-xl">
              <Label>Compra / Nota</Label>
              <Select value={purchaseId} onValueChange={setPurchaseId}>
                <SelectTrigger><SelectValue placeholder="Selecione a compra" /></SelectTrigger>
                <SelectContent>
                  {(purchases as any[]).map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {`NF ${p.invoice_number || "s/nº"} · ${p.supplier_name || "Fornecedor"} · ${new Date(p.created_at).toLocaleDateString("pt-BR")}`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {purchaseId && (
              <>
                {(items as any[]).some((it) => !it.product_id) && (
                  <Alert variant="destructive">
                    <AlertTriangle className="h-4 w-4" />
                    <AlertDescription>
                      Existem itens sem vínculo com produto do estoque. Vincule-os na tela de compras antes de gerar as etiquetas.
                    </AlertDescription>
                  </Alert>
                )}

                <div className="overflow-x-auto rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Produto</TableHead>
                        <TableHead>SKU</TableHead>
                        <TableHead className="text-right">Qtd. nota</TableHead>
                        <TableHead className="text-right">Já geradas</TableHead>
                        <TableHead className="w-28 text-right">Gerar</TableHead>
                        <TableHead className="w-64">Endereço destino</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(items as any[]).map((it) => {
                        const jaGeradas = generatedByItem[it.id] || 0;
                        const qtdNota = Math.floor(Number(it.quantity || 0));
                        const excedente = (quantities[it.id] || 0) + jaGeradas > qtdNota;
                        const novo = it.product_id && !hasAddress(it.product_id);
                        return (
                          <TableRow key={it.id} className={!it.product_id ? "bg-destructive/5" : undefined}>
                            <TableCell className="text-sm">
                              {it.product_name}
                              {!it.product_id && <Badge variant="destructive" className="ml-2">sem vínculo</Badge>}
                              {novo && <Badge variant="secondary" className="ml-2">produto novo</Badge>}
                            </TableCell>
                            <TableCell className="font-mono text-xs">{it.sku || "—"}</TableCell>
                            <TableCell className="text-right text-sm">{qtdNota}</TableCell>
                            <TableCell className="text-right text-sm">{jaGeradas}</TableCell>
                            <TableCell className="text-right">
                              <Input
                                type="number"
                                min={0}
                                className={excedente ? "border-destructive" : ""}
                                value={quantities[it.id] ?? 0}
                                onChange={(e) =>
                                  setQuantities({ ...quantities, [it.id]: Math.max(0, Math.min(qtdNota - jaGeradas, Number(e.target.value))) })
                                }
                              />
                            </TableCell>
                            <TableCell>
                              <Select
                                value={itemLocations[it.id] || ""}
                                onValueChange={(v) => setItemLocations({ ...itemLocations, [it.id]: v })}
                              >
                                <SelectTrigger><SelectValue placeholder={novo ? "Obrigatório" : "Opcional"} /></SelectTrigger>
                                <SelectContent>
                                  {(locations as any[]).map((l) => (
                                    <SelectItem key={l.id} value={l.id}>{l.codigo}</SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                      {!items.length && (
                        <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground">Nenhum item nessa compra.</TableCell></TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>

                <div className="flex justify-end">
                  <Button onClick={generateFromPurchase} disabled={busy}>
                    <Printer className="mr-2 h-4 w-4" /> Gerar e imprimir etiquetas
                  </Button>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </TabsContent>

      <TabsContent value="avulsa">
        <Card className="rounded-none border-border shadow-none">
          <CardHeader><CardTitle className="text-base">Etiquetas avulsas (sem nota fiscal)</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 md:grid-cols-2">
              <div className="md:col-span-2">
                <Label>Buscar produto</Label>
                <Input value={productSearch} onChange={(e) => setProductSearch(e.target.value)} placeholder="Nome, SKU ou código de barras" />
              </div>
              <div>
                <Label>Produto</Label>
                <Select value={avulsoProduct} onValueChange={setAvulsoProduct}>
                  <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                  <SelectContent>
                    {filteredProducts.map((p: any) => (
                      <SelectItem key={p.id} value={p.id}>{`${p.name}${p.sku ? ` · ${p.sku}` : ""}`}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Quantidade (1 etiqueta por unidade)</Label>
                <Input type="number" min={1} value={avulsoQty} onChange={(e) => setAvulsoQty(Number(e.target.value))} />
              </div>
              <div>
                <Label>Depósito</Label>
                <Select value={avulsoWarehouse} onValueChange={setAvulsoWarehouse}>
                  <SelectTrigger><SelectValue placeholder="Opcional" /></SelectTrigger>
                  <SelectContent>
                    {warehouses.map((w: any) => <SelectItem key={w.id} value={w.id}>{w.nome}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>
                  Endereço destino {avulsoProduct && !hasAddress(avulsoProduct) && <span className="text-destructive">(obrigatório — produto novo)</span>}
                </Label>
                <Select value={avulsoLocation} onValueChange={setAvulsoLocation}>
                  <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                  <SelectContent>
                    {(locations as any[]).map((l) => <SelectItem key={l.id} value={l.id}>{l.codigo}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="flex justify-end">
              <Button onClick={generateAvulso} disabled={busy}>
                <Tag className="mr-2 h-4 w-4" /> Gerar e imprimir
              </Button>
            </div>
          </CardContent>
        </Card>
      </TabsContent>
    </Tabs>
  );
}
