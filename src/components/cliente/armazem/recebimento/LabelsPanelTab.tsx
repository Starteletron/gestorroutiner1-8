import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Table as TableIcon, Printer, Trash2, XCircle } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { LABEL_STATUS, type LabelStatus } from "./labels";
import { printLabelsWithTemplate } from "./labelTemplate";
import { useDefaultLabelTemplate } from "./useLabelTemplates";

export default function LabelsPanelTab() {
  const { selectedCompany } = useClient();
  const companyId = selectedCompany?.id;
  const qc = useQueryClient();

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<string>("todas");
  const [selected, setSelected] = useState<string[]>([]);
  const resolveTemplate = useDefaultLabelTemplate("mercadoria");

  const { data: labels = [], isLoading } = useQuery({
    queryKey: ["recebimento-labels", companyId],
    enabled: !!companyId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("receiving_labels")
        .select("*, stock_locations:location_id(codigo), sugerido:suggested_location_id(codigo)")
        .eq("company_id", companyId!)
        .order("created_at", { ascending: false })
        .limit(2000);
      if (error) throw error;
      return data ?? [];
    },
  });

  const counts = useMemo(() => {
    const c: Record<string, number> = { pendente: 0, recebida: 0, armazenada: 0, cancelada: 0 };
    (labels as any[]).forEach((l) => { c[l.status] = (c[l.status] || 0) + 1; });
    return c;
  }, [labels]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (labels as any[]).filter((l) => {
      if (status !== "todas" && l.status !== status) return false;
      if (!q) return true;
      return [l.codigo, l.product_name, l.product_sku, l.fornecedor, l.stock_locations?.codigo, l.sugerido?.codigo]
        .filter(Boolean).join(" ").toLowerCase().includes(q);
    });
  }, [labels, search, status]);

  const cancelSelected = async () => {
    if (!selected.length) return;
    const { data: userData } = await supabase.auth.getUser();
    const { error } = await supabase
      .from("receiving_labels")
      .update({
        status: "cancelada",
        cancelled_at: new Date().toISOString(),
        cancelled_by: userData.user?.id ?? null,
        cancelled_reason: "Cancelada no painel de etiquetas",
      } as any)
      .in("id", selected);
    if (error) {
      toast({ title: "Erro ao cancelar", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: `${selected.length} etiqueta(s) cancelada(s)` });
    setSelected([]);
    qc.invalidateQueries({ queryKey: ["recebimento-labels", companyId] });
  };

  const deleteSelected = async () => {
    if (!selected.length) return;
    const rows = (labels as any[]).filter((l) => selected.includes(l.id));
    if (rows.some((l) => l.status === "armazenada")) {
      toast({ title: "Etiquetas armazenadas não podem ser excluídas", variant: "destructive" });
      return;
    }
    await supabase.from("receiving_label_events").delete().in("label_id", selected);
    const { error } = await supabase.from("receiving_labels").delete().in("id", selected);
    if (error) {
      toast({ title: "Erro ao excluir", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: `${selected.length} etiqueta(s) excluída(s) — códigos liberados` });
    setSelected([]);
    qc.invalidateQueries({ queryKey: ["recebimento-labels", companyId] });
  };

  const reprint = () => {
    const rows = (labels as any[]).filter((l) => selected.includes(l.id));
    if (!rows.length) return;
    printLabelsWithTemplate(
      resolveTemplate(),
      rows.map((l) => ({
        codigo: l.codigo,
        produto: l.product_name || "Produto",
        sku: l.product_sku ? `SKU ${l.product_sku}` : "",
        fornecedor: l.fornecedor || (l.origem === "avulsa" ? "Avulsa" : ""),
        endereco: l.stock_locations?.codigo || l.sugerido?.codigo || "",
        quantidade: "1 UN",
        data: new Date(l.created_at).toLocaleDateString("pt-BR"),
        empresa: (selectedCompany as any)?.nome_fantasia || (selectedCompany as any)?.razao_social || "",
      })),
    );
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-4">
        {(["pendente", "recebida", "armazenada", "cancelada"] as LabelStatus[]).map((s) => (
          <Card key={s} className="cursor-pointer rounded-none border-border shadow-none" onClick={() => setStatus(status === s ? "todas" : s)}>
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">{LABEL_STATUS[s].label}</p>
              <p className="text-2xl font-semibold">{counts[s] || 0}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="rounded-none border-border shadow-none">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <TableIcon className="h-4 w-4" /> Painel de etiquetas
            <Badge variant="secondary">{filtered.length}</Badge>
          </CardTitle>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={reprint} disabled={!selected.length}>
              <Printer className="mr-2 h-4 w-4" /> Reimprimir
            </Button>
            <Button variant="outline" size="sm" onClick={cancelSelected} disabled={!selected.length}>
              <XCircle className="mr-2 h-4 w-4" /> Cancelar
            </Button>
            <Button variant="destructive" size="sm" onClick={deleteSelected} disabled={!selected.length}>
              <Trash2 className="mr-2 h-4 w-4" /> Excluir código
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Input
              className="max-w-sm"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por código, produto, SKU, fornecedor..."
            />
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="todas">Todas as situações</SelectItem>
                <SelectItem value="pendente">Pendentes</SelectItem>
                <SelectItem value="recebida">Recebidas</SelectItem>
                <SelectItem value="armazenada">Armazenadas</SelectItem>
                <SelectItem value="cancelada">Canceladas</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="overflow-x-auto rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">
                    <Checkbox
                      checked={filtered.length > 0 && selected.length === filtered.length}
                      onCheckedChange={(c) => setSelected(c ? filtered.map((l: any) => l.id) : [])}
                    />
                  </TableHead>
                  <TableHead>Código</TableHead>
                  <TableHead>Produto</TableHead>
                  <TableHead>Origem</TableHead>
                  <TableHead>Fornecedor</TableHead>
                  <TableHead>Endereço</TableHead>
                  <TableHead>Situação</TableHead>
                  <TableHead>Criada</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading && <TableRow><TableCell colSpan={8} className="text-center text-muted-foreground">Carregando...</TableCell></TableRow>}
                {!isLoading && !filtered.length && (
                  <TableRow><TableCell colSpan={8} className="text-center text-muted-foreground">Nenhuma etiqueta encontrada.</TableCell></TableRow>
                )}
                {filtered.map((l: any) => (
                  <TableRow key={l.id}>
                    <TableCell>
                      <Checkbox
                        checked={selected.includes(l.id)}
                        onCheckedChange={(c) => setSelected((prev) => (c ? [...prev, l.id] : prev.filter((id) => id !== l.id)))}
                      />
                    </TableCell>
                    <TableCell className="font-mono text-xs">{l.codigo}</TableCell>
                    <TableCell className="text-sm">
                      {l.product_name}
                      {l.product_sku && <span className="block text-xs text-muted-foreground">{l.product_sku}</span>}
                    </TableCell>
                    <TableCell className="text-sm">{l.origem === "nota" ? "Nota" : "Avulsa"}</TableCell>
                    <TableCell className="text-sm">{l.fornecedor || "—"}</TableCell>
                    <TableCell className="font-mono text-xs">{l.stock_locations?.codigo || l.sugerido?.codigo || "—"}</TableCell>
                    <TableCell>
                      <Badge className={LABEL_STATUS[l.status as LabelStatus]?.className}>
                        {LABEL_STATUS[l.status as LabelStatus]?.label || l.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {new Date(l.created_at).toLocaleString("pt-BR")}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
