import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Loader2 } from "lucide-react";

const brl = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  costCenterId: string | null;
  costCenterNome: string;
  companyIds: string[];
  dateFrom: string;
  dateTo: string;
}

export default function CentroCustoDetalheSheet({
  open,
  onOpenChange,
  costCenterId,
  costCenterNome,
  companyIds,
  dateFrom,
  dateTo,
}: Props) {
  const itensQuery = useQuery({
    queryKey: ["cc-detalhe-itens", costCenterId, companyIds, dateFrom, dateTo],
    queryFn: async () => {
      let q = supabase
        .from("purchase_items")
        .select(
          "id, product_name, sku, quantity, unit_cost, total, cost_center_id, purchases!inner(id, invoice_number, supplier_name, data_pedido, created_at, company_id)",
        )
        .in("purchases.company_id", companyIds)
        .limit(500);
      q = costCenterId ? q.eq("cost_center_id", costCenterId) : q.is("cost_center_id", null);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []).filter((r: any) => {
        const d = r.purchases?.data_pedido || (r.purchases?.created_at || "").slice(0, 10);
        return d >= dateFrom && d <= dateTo;
      });
    },
    enabled: open && companyIds.length > 0,
  });

  const lancQuery = useQuery({
    queryKey: ["cc-detalhe-lanc", costCenterId, companyIds, dateFrom, dateTo],
    queryFn: async () => {
      let q = supabase
        .from("company_financial_transactions")
        .select("id, descricao, valor, data_vencimento, status, tipo")
        .in("company_id", companyIds)
        .eq("tipo", "despesa")
        .gte("data_vencimento", dateFrom)
        .lte("data_vencimento", dateTo)
        .order("data_vencimento", { ascending: false })
        .limit(500);
      q = costCenterId ? q.eq("cost_center_id", costCenterId) : q.is("cost_center_id", null);
      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
    enabled: open && companyIds.length > 0,
  });

  const itens = (itensQuery.data ?? []) as any[];
  const lancamentos = (lancQuery.data ?? []) as any[];

  const fornecedores = Object.values(
    itens.reduce((acc: Record<string, { nome: string; total: number; notas: Set<string> }>, r) => {
      const nome = r.purchases?.supplier_name || "Sem fornecedor";
      acc[nome] = acc[nome] || { nome, total: 0, notas: new Set() };
      acc[nome].total += Number(r.total ?? 0) || Number(r.quantity) * Number(r.unit_cost);
      if (r.purchases?.invoice_number) acc[nome].notas.add(r.purchases.invoice_number);
      return acc;
    }, {}),
  ).sort((a: any, b: any) => b.total - a.total) as { nome: string; total: number; notas: Set<string> }[];

  const loading = itensQuery.isLoading || lancQuery.isLoading;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-3xl overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{costCenterNome}</SheetTitle>
          <SheetDescription>
            Período de {dateFrom.split("-").reverse().join("/")} a {dateTo.split("-").reverse().join("/")}
          </SheetDescription>
        </SheetHeader>

        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <Tabs defaultValue="fornecedores" className="mt-4">
            <TabsList className="flex flex-wrap h-auto gap-1">
              <TabsTrigger value="fornecedores">Fornecedores</TabsTrigger>
              <TabsTrigger value="itens">Itens de compra</TabsTrigger>
              <TabsTrigger value="lancamentos">Lançamentos</TabsTrigger>
            </TabsList>

            <TabsContent value="fornecedores" className="mt-3">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Fornecedor</TableHead>
                    <TableHead className="w-24 text-right">Notas</TableHead>
                    <TableHead className="w-36 text-right">Total</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {fornecedores.map((f) => (
                    <TableRow key={f.nome}>
                      <TableCell className="font-medium">{f.nome}</TableCell>
                      <TableCell className="text-right">{f.notas.size}</TableCell>
                      <TableCell className="text-right">{brl(f.total)}</TableCell>
                    </TableRow>
                  ))}
                  {!fornecedores.length && (
                    <TableRow>
                      <TableCell colSpan={3} className="text-center text-muted-foreground py-6">
                        Nenhuma compra no período.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TabsContent>

            <TabsContent value="itens" className="mt-3">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Produto</TableHead>
                    <TableHead className="w-24">NF</TableHead>
                    <TableHead className="w-20 text-right">Qtd</TableHead>
                    <TableHead className="w-32 text-right">Total</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {itens.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell>
                        <div className="font-medium">{r.product_name}</div>
                        {r.sku && <div className="text-xs text-muted-foreground">{r.sku}</div>}
                      </TableCell>
                      <TableCell>{r.purchases?.invoice_number || "—"}</TableCell>
                      <TableCell className="text-right">{Number(r.quantity)}</TableCell>
                      <TableCell className="text-right">
                        {brl(Number(r.total ?? 0) || Number(r.quantity) * Number(r.unit_cost))}
                      </TableCell>
                    </TableRow>
                  ))}
                  {!itens.length && (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center text-muted-foreground py-6">
                        Nenhum item no período.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TabsContent>

            <TabsContent value="lancamentos" className="mt-3">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Descrição</TableHead>
                    <TableHead className="w-28">Vencimento</TableHead>
                    <TableHead className="w-24">Status</TableHead>
                    <TableHead className="w-32 text-right">Valor</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {lancamentos.map((t) => (
                    <TableRow key={t.id}>
                      <TableCell className="font-medium">{t.descricao}</TableCell>
                      <TableCell>{(t.data_vencimento || "").split("-").reverse().join("/")}</TableCell>
                      <TableCell className="capitalize">{t.status}</TableCell>
                      <TableCell className="text-right">{brl(Number(t.valor || 0))}</TableCell>
                    </TableRow>
                  ))}
                  {!lancamentos.length && (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center text-muted-foreground py-6">
                        Nenhum lançamento no período.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TabsContent>
          </Tabs>
        )}
      </SheetContent>
    </Sheet>
  );
}
