import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useWarehouses } from "@/hooks/data/useCatalog";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "@/hooks/use-toast";
import { Plus, Printer, Trash2, Layers, MapPin, DownloadCloud } from "lucide-react";
import { buildLocationCode } from "./labels";
import { printLabelsWithTemplate } from "./labelTemplate";
import { useDefaultLabelTemplate } from "./useLabelTemplates";

const CUSTOM = "__novo__";

/** Campo que usa as opções já cadastradas em Estoque → Endereçamento, com opção de digitar um valor novo. */
function OptionField({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (v: string) => void;
}) {
  const [custom, setCustom] = useState(false);
  const isKnown = !value || options.includes(value);

  return (
    <div className="space-y-1">
      <Label className="text-xs">{label}</Label>
      {custom || (!isKnown && value) || !options.length ? (
        <div className="flex gap-1">
          <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder={`Novo ${label.toLowerCase()}`} />
          {options.length > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="shrink-0 text-xs"
              onClick={() => {
                setCustom(false);
                onChange("");
              }}
            >
              Lista
            </Button>
          )}
        </div>
      ) : (
        <Select
          value={value || undefined}
          onValueChange={(v) => {
            if (v === CUSTOM) {
              setCustom(true);
              onChange("");
            } else {
              onChange(v);
            }
          }}
        >
          <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
          <SelectContent className="max-h-64">
            {options.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
            <SelectItem value={CUSTOM}>Outro (digitar)…</SelectItem>
          </SelectContent>
        </Select>
      )}
    </div>
  );
}

/** Lista de seleção múltipla usada na geração em massa. */
function MultiOptions({
  label,
  options,
  selected,
  onToggle,
}: {
  label: string;
  options: string[];
  selected: string[];
  onToggle: (v: string) => void;
}) {
  return (
    <div className="space-y-1">
      <Label className="text-xs">{label}</Label>
      <div className="max-h-32 overflow-y-auto border border-border p-2">
        {!options.length && <p className="text-xs text-muted-foreground">Nenhuma opção cadastrada.</p>}
        <div className="flex flex-wrap gap-2">
          {options.map((o) => (
            <button
              type="button"
              key={o}
              onClick={() => onToggle(o)}
              className={`border px-2 py-0.5 text-xs ${
                selected.includes(o) ? "border-primary bg-primary/10 text-foreground" : "border-border text-muted-foreground"
              }`}
            >
              {o}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function StockLocationsTab() {
  const { selectedCompany } = useClient();
  const companyId = selectedCompany?.id;
  const resolveTemplate = useDefaultLabelTemplate("posicao");
  const qc = useQueryClient();
  const { data: warehouses = [] } = useWarehouses(companyId);

  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [openSingle, setOpenSingle] = useState(false);
  const [openBulk, setOpenBulk] = useState(false);
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const autoImported = useRef<string | null>(null);

  const [form, setForm] = useState({
    warehouse_id: "",
    zona: "",
    corredor: "",
    prateleira: "",
    nivel: "",
    lado: "",
    capacidade: "",
    descricao: "",
  });

  const [bulk, setBulk] = useState({
    warehouse_id: "",
    zonas: [] as string[],
    corredores: [] as string[],
    prateleiras: [] as string[],
    niveis: [] as string[],
    lados: [] as string[],
  });

  const { data: locations = [], isLoading } = useQuery({
    queryKey: ["stock-locations", companyId],
    enabled: !!companyId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("stock_locations")
        .select("*")
        .eq("company_id", companyId!)
        .order("codigo");
      if (error) throw error;
      return data ?? [];
    },
  });

  /** Opções de endereçamento já cadastradas pela empresa (Estoque → Endereçamento). */
  const { data: optionRows = [] } = useQuery({
    queryKey: ["stock-location-options", companyId],
    enabled: !!companyId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("stock_location_options" as any)
        .select("tipo, valor")
        .eq("company_id", companyId!)
        .order("valor");
      if (error) throw error;
      return (data as any[]) ?? [];
    },
  });

  const options = useMemo(() => {
    const map: Record<string, string[]> = { zona: [], corredor: [], prateleira: [], nivel: [], bloco: [] };
    (optionRows as any[]).forEach((o) => {
      if (!map[o.tipo]) map[o.tipo] = [];
      if (o.valor && !map[o.tipo].includes(o.valor)) map[o.tipo].push(o.valor);
    });
    return map;
  }, [optionRows]);

  /** Endereços já usados nos produtos cadastrados. */
  const { data: productAddresses = [] } = useQuery({
    queryKey: ["stock-locations-from-products", companyId],
    enabled: !!companyId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("products")
        .select("zona, corredor, prateleira, nivel_prateleira, lado, warehouse_id")
        .eq("company_id", companyId!)
        .limit(20000);
      if (error) throw error;
      const map = new Map<string, any>();
      (data ?? []).forEach((p: any) => {
        const parts = {
          zona: p.zona || "",
          corredor: p.corredor || "",
          prateleira: p.prateleira || "",
          nivel: p.nivel_prateleira || "",
          lado: p.lado || "",
        };
        const codigo = buildLocationCode(parts);
        if (!codigo) return;
        const prev = map.get(codigo);
        if (prev) prev.produtos += 1;
        else map.set(codigo, { codigo, ...parts, warehouse_id: p.warehouse_id || null, produtos: 1 });
      });
      return Array.from(map.values());
    },
  });

  const productCountByCode = useMemo(() => {
    const m: Record<string, number> = {};
    (productAddresses as any[]).forEach((p) => { m[p.codigo] = p.produtos; });
    return m;
  }, [productAddresses]);

  const missingFromProducts = useMemo(() => {
    const existing = new Set((locations as any[]).map((l) => l.codigo));
    return (productAddresses as any[]).filter((p) => !existing.has(p.codigo));
  }, [productAddresses, locations]);

  const importFromProducts = async (silent = false) => {
    if (!companyId || !missingFromProducts.length) {
      if (!silent) toast({ title: "Nenhum endereço novo para importar" });
      return;
    }
    setImporting(true);
    const rows = missingFromProducts.map((p: any) => ({
      company_id: companyId,
      warehouse_id: p.warehouse_id || null,
      codigo: p.codigo,
      barcode: p.codigo,
      zona: p.zona || null,
      corredor: p.corredor || null,
      prateleira: p.prateleira || null,
      nivel: p.nivel || null,
      lado: p.lado || null,
      descricao: "Importado do cadastro de produtos",
    }));
    const { error } = await supabase.from("stock_locations").insert(rows as any);
    setImporting(false);
    if (error) {
      if (!silent) toast({ title: "Erro ao importar endereços", description: error.message, variant: "destructive" });
      return;
    }
    if (!silent) toast({ title: `${rows.length} endereço(s) importado(s)` });
    qc.invalidateQueries({ queryKey: ["stock-locations", companyId] });
  };

  // Primeira abertura sem nenhum endereço: importa automaticamente os já usados.
  useEffect(() => {
    if (!companyId || isLoading || importing) return;
    if (locations.length || !missingFromProducts.length) return;
    if (autoImported.current === companyId) return;
    autoImported.current = companyId;
    void importFromProducts(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId, isLoading, locations.length, missingFromProducts.length]);

  const { data: occupancy = {} } = useQuery({
    queryKey: ["stock-locations-occupancy", companyId],
    enabled: !!companyId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("receiving_labels")
        .select("location_id")
        .eq("company_id", companyId!)
        .eq("status", "armazenada");
      if (error) throw error;
      const map: Record<string, number> = {};
      (data ?? []).forEach((r: any) => {
        if (r.location_id) map[r.location_id] = (map[r.location_id] || 0) + 1;
      });
      return map;
    },
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return locations;
    return (locations as any[]).filter((l) =>
      [l.codigo, l.zona, l.corredor, l.prateleira, l.nivel, l.lado, l.descricao]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }, [locations, search]);

  const warehouseName = (id: string | null) => warehouses.find((w: any) => w.id === id)?.nome || "—";

  const createSingle = async () => {
    const codigo = buildLocationCode(form);
    if (!companyId || !codigo) {
      toast({ title: "Informe ao menos um campo do endereço", variant: "destructive" });
      return;
    }
    setSaving(true);
    const { error } = await supabase.from("stock_locations").insert({
      company_id: companyId,
      warehouse_id: form.warehouse_id || null,
      codigo,
      barcode: codigo,
      zona: form.zona || null,
      corredor: form.corredor || null,
      prateleira: form.prateleira || null,
      nivel: form.nivel || null,
      lado: form.lado || null,
      capacidade: form.capacidade ? Number(form.capacidade) : null,
      descricao: form.descricao || null,
    } as any);
    setSaving(false);
    if (error) {
      toast({ title: "Erro ao criar endereço", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: `Endereço ${codigo} criado` });
    setOpenSingle(false);
    setForm({ warehouse_id: "", zona: "", corredor: "", prateleira: "", nivel: "", lado: "", capacidade: "", descricao: "" });
    qc.invalidateQueries({ queryKey: ["stock-locations", companyId] });
  };

  const toggleBulk = (key: "zonas" | "corredores" | "prateleiras" | "niveis" | "lados", value: string) =>
    setBulk((prev) => ({
      ...prev,
      [key]: prev[key].includes(value) ? prev[key].filter((v) => v !== value) : [...prev[key], value],
    }));

  const createBulk = async () => {
    if (!companyId) return;
    const zonas = bulk.zonas.length ? bulk.zonas : [""];
    const corredores = bulk.corredores.length ? bulk.corredores : [""];
    const prateleiras = bulk.prateleiras.length ? bulk.prateleiras : [""];
    const niveis = bulk.niveis.length ? bulk.niveis : [""];
    const lados = bulk.lados.length ? bulk.lados : [""];

    const rows: any[] = [];
    for (const zona of zonas) {
      for (const corredor of corredores) {
        for (const prateleira of prateleiras) {
          for (const nivel of niveis) {
            for (const lado of lados) {
              const parts = { zona, corredor, prateleira, nivel, lado };
              const codigo = buildLocationCode(parts);
              if (!codigo) continue;
              rows.push({
                company_id: companyId,
                warehouse_id: bulk.warehouse_id || null,
                codigo,
                barcode: codigo,
                zona: zona || null,
                corredor: corredor || null,
                prateleira: prateleira || null,
                nivel: nivel || null,
                lado: lado || null,
              });
            }
          }
        }
      }
    }

    if (!rows.length) {
      toast({ title: "Selecione ao menos uma opção", variant: "destructive" });
      return;
    }
    if (rows.length > 2000) {
      toast({ title: "Combinação muito grande (máx. 2000 posições)", variant: "destructive" });
      return;
    }
    setSaving(true);
    const existing = new Set((locations as any[]).map((l) => l.codigo));
    const toInsert = rows.filter((r) => !existing.has(r.codigo));
    const { error } = toInsert.length
      ? await supabase.from("stock_locations").insert(toInsert as any)
      : { error: null as any };
    setSaving(false);
    if (error) {
      toast({ title: "Erro ao gerar posições", description: error.message, variant: "destructive" });
      return;
    }
    toast({
      title: `${toInsert.length} posições criadas`,
      description: rows.length - toInsert.length ? `${rows.length - toInsert.length} já existiam` : undefined,
    });
    setOpenBulk(false);
    qc.invalidateQueries({ queryKey: ["stock-locations", companyId] });
  };

  const removeSelected = async () => {
    if (!selected.length) return;
    const { error } = await supabase.from("stock_locations").delete().in("id", selected);
    if (error) {
      toast({ title: "Erro ao excluir", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: `${selected.length} endereço(s) excluído(s)` });
    setSelected([]);
    qc.invalidateQueries({ queryKey: ["stock-locations", companyId] });
  };

  const printSelected = () => {
    const rows = (locations as any[]).filter((l) => selected.includes(l.id));
    const list = rows.length ? rows : (filtered as any[]);
    printLabelsWithTemplate(
      resolveTemplate(),
      list.map((l) => ({
        codigo: l.codigo,
        codigo_posicao: l.codigo,
        deposito: warehouseName(l.warehouse_id),
        zona: l.zona ? `Zona ${l.zona}` : "",
        corredor: l.corredor ? `Corredor ${l.corredor}` : "",
        prateleira: l.prateleira ? `Prateleira ${l.prateleira}` : "",
        nivel: l.nivel ? `Nível ${l.nivel}` : "",
        lado: l.lado ? `Lado ${l.lado}` : "",
      })),
    );
  };

  return (
    <div className="space-y-4">
      <Card className="rounded-none border-border shadow-none">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <MapPin className="h-4 w-4" /> Endereços de estoque
            <Badge variant="secondary" className="rounded-none">{locations.length}</Badge>
          </CardTitle>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              className="rounded-none"
              onClick={() => importFromProducts()}
              disabled={importing || !missingFromProducts.length}
            >
              <DownloadCloud className="mr-2 h-4 w-4" />
              Importar endereços já usados{missingFromProducts.length ? ` (${missingFromProducts.length})` : ""}
            </Button>
            <Button variant="outline" size="sm" className="rounded-none" onClick={() => setOpenBulk(true)}>
              <Layers className="mr-2 h-4 w-4" /> Gerar em massa
            </Button>
            <Button size="sm" className="rounded-none" onClick={() => setOpenSingle(true)}>
              <Plus className="mr-2 h-4 w-4" /> Nova posição
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-xs text-muted-foreground">
            Os endereços vêm do que já está cadastrado: posições usadas nos produtos e as opções de
            Estoque → Endereçamento. Só crie posições novas quando o endereço ainda não existir.
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por código, zona, corredor..."
              className="max-w-sm"
            />
            <Button variant="outline" size="sm" className="rounded-none" onClick={printSelected} disabled={!filtered.length}>
              <Printer className="mr-2 h-4 w-4" /> Imprimir {selected.length ? `(${selected.length})` : "tudo"}
            </Button>
            {selected.length > 0 && (
              <Button variant="destructive" size="sm" className="rounded-none" onClick={removeSelected}>
                <Trash2 className="mr-2 h-4 w-4" /> Excluir ({selected.length})
              </Button>
            )}
          </div>

          <div className="overflow-x-auto border border-border">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40 hover:bg-muted/40">
                  <TableHead className="w-10">
                    <Checkbox
                      checked={filtered.length > 0 && selected.length === filtered.length}
                      onCheckedChange={(c) => setSelected(c ? (filtered as any[]).map((l) => l.id) : [])}
                    />
                  </TableHead>
                  <TableHead>Código</TableHead>
                  <TableHead>Depósito</TableHead>
                  <TableHead>Zona</TableHead>
                  <TableHead>Corredor</TableHead>
                  <TableHead>Prateleira</TableHead>
                  <TableHead>Nível</TableHead>
                  <TableHead>Lado</TableHead>
                  <TableHead className="text-right">Produtos</TableHead>
                  <TableHead className="text-right">Ocupação</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading && (
                  <TableRow><TableCell colSpan={10} className="text-center text-muted-foreground">Carregando...</TableCell></TableRow>
                )}
                {!isLoading && !filtered.length && (
                  <TableRow><TableCell colSpan={10} className="text-center text-muted-foreground">Nenhum endereço cadastrado.</TableCell></TableRow>
                )}
                {(filtered as any[]).map((l) => (
                  <TableRow key={l.id}>
                    <TableCell>
                      <Checkbox
                        checked={selected.includes(l.id)}
                        onCheckedChange={(c) =>
                          setSelected((prev) => (c ? [...prev, l.id] : prev.filter((id) => id !== l.id)))
                        }
                      />
                    </TableCell>
                    <TableCell className="font-mono text-xs">{l.codigo}</TableCell>
                    <TableCell className="text-sm">{warehouseName(l.warehouse_id)}</TableCell>
                    <TableCell className="text-sm">{l.zona || "—"}</TableCell>
                    <TableCell className="text-sm">{l.corredor || "—"}</TableCell>
                    <TableCell className="text-sm">{l.prateleira || "—"}</TableCell>
                    <TableCell className="text-sm">{l.nivel || "—"}</TableCell>
                    <TableCell className="text-sm">{l.lado || "—"}</TableCell>
                    <TableCell className="text-right text-sm">{productCountByCode[l.codigo] || 0}</TableCell>
                    <TableCell className="text-right text-sm">
                      {(occupancy as any)[l.id] || 0}
                      {l.capacidade ? ` / ${Number(l.capacidade)}` : ""}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Nova posição */}
      <Dialog open={openSingle} onOpenChange={setOpenSingle}>
        <DialogContent>
          <DialogHeader><DialogTitle>Nova posição de estoque</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <Label className="text-xs">Depósito</Label>
              <Select value={form.warehouse_id} onValueChange={(v) => setForm({ ...form, warehouse_id: v })}>
                <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                <SelectContent>
                  {warehouses.map((w: any) => <SelectItem key={w.id} value={w.id}>{w.nome}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <OptionField label="Zona" value={form.zona} options={options.zona} onChange={(v) => setForm({ ...form, zona: v })} />
            <OptionField label="Corredor" value={form.corredor} options={options.corredor} onChange={(v) => setForm({ ...form, corredor: v })} />
            <OptionField label="Prateleira" value={form.prateleira} options={options.prateleira} onChange={(v) => setForm({ ...form, prateleira: v })} />
            <OptionField label="Nível" value={form.nivel} options={options.nivel} onChange={(v) => setForm({ ...form, nivel: v })} />
            <OptionField label="Bloco / Lado" value={form.lado} options={options.bloco} onChange={(v) => setForm({ ...form, lado: v })} />
            <div className="space-y-1">
              <Label className="text-xs">Capacidade</Label>
              <Input type="number" value={form.capacidade} onChange={(e) => setForm({ ...form, capacidade: e.target.value })} />
            </div>
            <div className="col-span-2 space-y-1">
              <Label className="text-xs">Descrição</Label>
              <Input value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} />
            </div>
            <p className="col-span-2 text-xs text-muted-foreground">
              Código gerado: <span className="font-mono">{buildLocationCode(form) || "—"}</span>
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpenSingle(false)}>Cancelar</Button>
            <Button onClick={createSingle} disabled={saving}>Criar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Geração em massa a partir das opções cadastradas */}
      <Dialog open={openBulk} onOpenChange={setOpenBulk}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>Gerar posições a partir do endereçamento cadastrado</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <Label className="text-xs">Depósito</Label>
              <Select value={bulk.warehouse_id} onValueChange={(v) => setBulk({ ...bulk, warehouse_id: v })}>
                <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                <SelectContent>
                  {warehouses.map((w: any) => <SelectItem key={w.id} value={w.id}>{w.nome}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <MultiOptions label="Zonas" options={options.zona} selected={bulk.zonas} onToggle={(v) => toggleBulk("zonas", v)} />
            <MultiOptions label="Corredores" options={options.corredor} selected={bulk.corredores} onToggle={(v) => toggleBulk("corredores", v)} />
            <MultiOptions label="Prateleiras" options={options.prateleira} selected={bulk.prateleiras} onToggle={(v) => toggleBulk("prateleiras", v)} />
            <MultiOptions label="Níveis" options={options.nivel} selected={bulk.niveis} onToggle={(v) => toggleBulk("niveis", v)} />
            <div className="col-span-2">
              <MultiOptions label="Blocos / Lados" options={options.bloco} selected={bulk.lados} onToggle={(v) => toggleBulk("lados", v)} />
            </div>
            <p className="col-span-2 text-xs text-muted-foreground">
              Serão combinadas apenas as opções selecionadas. Posições já existentes são ignoradas.
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpenBulk(false)}>Cancelar</Button>
            <Button onClick={createBulk} disabled={saving}>Gerar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
