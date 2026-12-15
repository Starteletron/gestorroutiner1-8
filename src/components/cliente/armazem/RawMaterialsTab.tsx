import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Search, Boxes, AlertTriangle, Loader2 } from "lucide-react";
import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { toast } from "sonner";
import { TIPO_ITEM_OPTIONS, TIPO_ITEM_LABELS } from "@/lib/purchase-classification";

const TIPOS_NAO_REVENDA = TIPO_ITEM_OPTIONS.filter((t) => t.value !== "revenda").map((t) => t.value);

const brl = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(v) || 0);

export function RawMaterialsTab() {
  const { selectedCompany } = useClient();
  const queryClient = useQueryClient();
  const [search, setSearch] = usePersistentFilter<string>("armazem-materias-primas-busca", "");
  const [tipo, setTipo] = usePersistentFilter<string>("armazem-materias-primas-tipo", "todos");
  const [savingId, setSavingId] = useState<string>("");

  const companyId = selectedCompany?.id;

  const { data: products = [], isLoading } = useQuery({
    queryKey: ["raw-materials", companyId],
    queryFn: async () => {
      if (!companyId) return [] as any[];
      const { data, error } = await supabase
        .from("products")
        .select("id, name, sku, unit, cost, stock_quantity, min_stock, tipo_item, active")
        .eq("company_id", companyId)
        .in("tipo_item", TIPOS_NAO_REVENDA)
        .order("name");
      if (error) throw error;
      return (data ?? []) as any[];
    },
    enabled: !!companyId,
  });

  const filtered = useMemo(() => {
    const term = (search || "").trim().toLowerCase();
    return products.filter((p: any) => {
      if (tipo !== "todos" && p.tipo_item !== tipo) return false;
      if (!term) return true;
      return `${p.name} ${p.sku ?? ""}`.toLowerCase().includes(term);
    });
  }, [products, search, tipo]);

  const totais = useMemo(() => {
    const valor = filtered.reduce(
      (acc: number, p: any) => acc + (Number(p.cost) || 0) * (Number(p.stock_quantity) || 0),
      0,
    );
    const abaixoMinimo = filtered.filter(
      (p: any) => p.min_stock != null && Number(p.stock_quantity ?? 0) < Number(p.min_stock),
    ).length;
    return { valor, abaixoMinimo, itens: filtered.length };
  }, [filtered]);

  const handleChangeTipo = async (id: string, novoTipo: string) => {
    setSavingId(id);
    try {
      const { error } = await supabase.from("products").update({ tipo_item: novoTipo } as any).eq("id", id);
      if (error) throw error;
      toast.success("Classificação do item atualizada.");
      queryClient.invalidateQueries({ queryKey: ["raw-materials", companyId] });
    } catch (e: any) {
      toast.error(e?.message || "Erro ao reclassificar item");
    } finally {
      setSavingId("");
    }
  };

  if (!companyId) {
    return (
      <div className="rounded-lg border bg-card p-6 text-center text-muted-foreground">
        Selecione uma empresa para visualizar as matérias-primas.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <Boxes className="h-5 w-5 text-muted-foreground" />
            <div>
              <p className="text-xs text-muted-foreground">Itens</p>
              <p className="text-lg font-semibold">{totais.itens}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <span className="text-sm font-semibold text-muted-foreground">R$</span>
            <div>
              <p className="text-xs text-muted-foreground">Valor em estoque</p>
              <p className="text-lg font-semibold">{brl(totais.valor)}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <AlertTriangle className="h-5 w-5 text-destructive" />
            <div>
              <p className="text-xs text-muted-foreground">Abaixo do mínimo</p>
              <p className="text-lg font-semibold">{totais.abaixoMinimo}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            className="pl-8"
            placeholder="Buscar por nome ou código..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select value={tipo} onValueChange={setTipo}>
          <SelectTrigger className="w-[220px]">
            <SelectValue placeholder="Tipo do item" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos os tipos</SelectItem>
            {TIPO_ITEM_OPTIONS.filter((t) => t.value !== "revenda").map((t) => (
              <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex items-center justify-center gap-2 p-8 text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Carregando...
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground">
              Nenhum item de matéria-prima, embalagem ou uso e consumo encontrado.
              Itens classificados na importação de notas de compra aparecem aqui.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Item</TableHead>
                  <TableHead>Código</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead className="text-right">Saldo</TableHead>
                  <TableHead className="text-right">Mínimo</TableHead>
                  <TableHead className="text-right">Custo unit.</TableHead>
                  <TableHead className="text-right">Valor total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((p: any) => {
                  const saldo = Number(p.stock_quantity ?? 0);
                  const baixo = p.min_stock != null && saldo < Number(p.min_stock);
                  return (
                    <TableRow key={p.id}>
                      <TableCell className="font-medium">{p.name}</TableCell>
                      <TableCell className="text-muted-foreground">{p.sku || "-"}</TableCell>
                      <TableCell>
                        <Select
                          value={p.tipo_item}
                          onValueChange={(v) => handleChangeTipo(p.id, v)}
                          disabled={savingId === p.id}
                        >
                          <SelectTrigger className="h-8 w-[190px]">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {TIPO_ITEM_OPTIONS.map((t) => (
                              <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell className="text-right">
                        <span className={baixo ? "font-semibold text-destructive" : ""}>
                          {saldo} {p.unit || "un"}
                        </span>
                        {baixo && <Badge variant="destructive" className="ml-2">Baixo</Badge>}
                      </TableCell>
                      <TableCell className="text-right text-muted-foreground">
                        {p.min_stock ?? "-"}
                      </TableCell>
                      <TableCell className="text-right">{brl(p.cost)}</TableCell>
                      <TableCell className="text-right font-medium">
                        {brl((Number(p.cost) || 0) * saldo)}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
      <p className="text-xs text-muted-foreground">
        Tipos exibidos: {TIPOS_NAO_REVENDA.map((t) => TIPO_ITEM_LABELS[t] ?? t).join(", ")}.
      </p>
    </div>
  );
}

export default RawMaterialsTab;
