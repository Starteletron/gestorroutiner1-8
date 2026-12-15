import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useClientTheme } from "@/contexts/ClientThemeContext";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Plus, Trash2, ExternalLink, Store as StoreIcon, Copy, Check, Link2 } from "lucide-react";
import { Link } from "react-router-dom";
import { ReorderableTabsList } from "@/components/ui/reorderable-tabs-list";


const DIAS = [
  { key: "seg", label: "Seg" }, { key: "ter", label: "Ter" }, { key: "qua", label: "Qua" },
  { key: "qui", label: "Qui" }, { key: "sex", label: "Sex" }, { key: "sab", label: "Sáb" }, { key: "dom", label: "Dom" },
];
const PAG_OPTIONS = [
  { key: "dinheiro", label: "Dinheiro" },
  { key: "pix", label: "PIX" },
  { key: "cartao_maquininha", label: "Cartão na maquininha" },
];

export default function FoodConfig() {
  const { selectedCompany } = useClient();
  const { isDark } = useClientTheme();
  const qc = useQueryClient();
  const companyId = selectedCompany?.id;


  const { data: store, isLoading } = useQuery({
    queryKey: ["food-store-admin", companyId],
    queryFn: async () => {
      const { data } = await supabase.from("food_stores").select("*").eq("company_id", companyId!).maybeSingle();
      return data;
    },
    enabled: !!companyId,
  });

  const [copied, setCopied] = useState(false);
  const publicUrl = store ? `${window.location.origin}/food/${store.slug}` : "";
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      toast.success("Link copiado!");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Não foi possível copiar");
    }
  };

  if (!companyId) return <div className="p-6 text-muted-foreground">Selecione uma empresa.</div>;
  if (isLoading) return <div className="p-6 text-muted-foreground">Carregando…</div>;
  if (!store) return <CreateStore companyId={companyId} onCreated={() => qc.invalidateQueries({ queryKey: ["food-store-admin"] })} />;


  return (
    <div className={cn(isDark && "dark", "min-h-full bg-background text-foreground")}>
      <div className="p-6 max-w-6xl mx-auto space-y-5">

      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-lg bg-primary/10 border border-primary/20 grid place-items-center text-primary">
            <StoreIcon className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Cardápio Digital</h1>
            <p className="text-sm text-muted-foreground">Configure a vitrine do seu restaurante</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="hidden md:flex items-center gap-2 rounded-md border border-border bg-muted/40 px-3 py-2 text-xs">
            <Link2 className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="font-mono text-foreground/80 max-w-[280px] truncate">{publicUrl}</span>
          </div>
          <Button variant="outline" size="sm" onClick={copyLink} className="gap-2">
            {copied ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
            {copied ? "Copiado" : "Copiar link"}
          </Button>
          <Button asChild variant="default" size="sm" className="gap-2">
            <Link to={`/food/${store.slug}`} target="_blank">
              Ver vitrine <ExternalLink className="h-4 w-4" />
            </Link>
          </Button>
        </div>
      </div>
      <Tabs defaultValue="loja">
        <ReorderableTabsList groupKey="FoodConfig" className="bg-muted/50">
          <TabsTrigger value="loja">Loja</TabsTrigger>
          <TabsTrigger value="cardapio">Cardápio</TabsTrigger>
          <TabsTrigger value="adicionais">Adicionais</TabsTrigger>
          <TabsTrigger value="entrega">Entrega</TabsTrigger>
          <TabsTrigger value="pedidos">Pedidos</TabsTrigger>
          <TabsTrigger value="clientes">Clientes</TabsTrigger>
        </ReorderableTabsList>
        <TabsContent value="loja"><LojaTab store={store} /></TabsContent>
        <TabsContent value="cardapio"><CardapioTab store={store} companyId={companyId} /></TabsContent>
        <TabsContent value="adicionais"><AdicionaisTab store={store} /></TabsContent>
        <TabsContent value="entrega"><EntregaTab store={store} /></TabsContent>
        <TabsContent value="pedidos"><PedidosTab store={store} /></TabsContent>
        <TabsContent value="clientes"><ClientesTab store={store} /></TabsContent>
      </Tabs>
      </div>
    </div>
  );
}


function CreateStore({ companyId, onCreated }: { companyId: string; onCreated: () => void }) {
  const [slug, setSlug] = useState("");
  const [nome, setNome] = useState("");
  const create = async () => {
    if (!slug || !nome) return toast.error("Preencha nome e slug");
    const { error } = await supabase.from("food_stores").insert({
      company_id: companyId, slug: slug.toLowerCase().replace(/[^a-z0-9-]/g, "-"), nome,
      horarios: { seg: [{ ini: "18:00", fim: "23:00" }], ter: [{ ini: "18:00", fim: "23:00" }], qua: [{ ini: "18:00", fim: "23:00" }], qui: [{ ini: "18:00", fim: "23:00" }], sex: [{ ini: "18:00", fim: "23:00" }], sab: [{ ini: "18:00", fim: "23:00" }], dom: [] },
    });
    if (error) return toast.error(error.message);
    toast.success("Loja criada!"); onCreated();
  };
  return (
    <div className="p-6 max-w-md mx-auto">
      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><StoreIcon /> Criar vitrine Food</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div><Label>Nome do restaurante</Label><Input value={nome} onChange={(e) => setNome(e.target.value)} /></div>
          <div>
            <Label>Slug público (URL)</Label>
            <Input value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="ex: burguer-do-ze" />
            <p className="text-xs text-muted-foreground mt-1">/food/{slug || "seu-restaurante"}</p>
          </div>
          <Button onClick={create} className="w-full">Criar loja</Button>
        </CardContent>
      </Card>
    </div>
  );
}

function LojaTab({ store }: { store: any }) {
  const [form, setForm] = useState(store);
  useEffect(() => setForm(store), [store.id]);
  const qc = useQueryClient();

  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("food_stores").update({
        nome: form.nome, descricao: form.descricao, logo_url: form.logo_url, capa_url: form.capa_url,
        cor_primaria: form.cor_primaria, tempo_preparo_min: Number(form.tempo_preparo_min),
        pedido_minimo: Number(form.pedido_minimo), aceita_retirada: form.aceita_retirada,
        aceita_delivery: form.aceita_delivery, horarios: form.horarios,
        pagamentos_aceitos: form.pagamentos_aceitos, ativo: form.ativo,
        whatsapp: form.whatsapp ?? null,
      } as any).eq("id", store.id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Salvo"); qc.invalidateQueries({ queryKey: ["food-store-admin"] }); },
    onError: (e: any) => toast.error(e.message),
  });

  const setDia = (dia: string, idx: number, campo: "ini" | "fim", val: string) => {
    const janelas = [...(form.horarios?.[dia] ?? [])];
    janelas[idx] = { ...janelas[idx], [campo]: val };
    setForm({ ...form, horarios: { ...form.horarios, [dia]: janelas } });
  };
  const addJanela = (dia: string) => setForm({ ...form, horarios: { ...form.horarios, [dia]: [...(form.horarios?.[dia] ?? []), { ini: "18:00", fim: "23:00" }] } });
  const rmJanela = (dia: string, idx: number) => setForm({ ...form, horarios: { ...form.horarios, [dia]: (form.horarios?.[dia] ?? []).filter((_: any, i: number) => i !== idx) } });

  return (
    <Card className="border-border bg-card"><CardContent className="pt-6 space-y-4">
      <div className="sticky top-0 z-10 -mx-6 -mt-6 px-6 py-3 bg-card/95 backdrop-blur border-b border-border flex items-center justify-between">
        <span className="text-sm font-semibold text-foreground">Configurações da Loja</span>
        <Button onClick={() => save.mutate()} disabled={save.isPending} size="sm">
          {save.isPending ? "Salvando…" : "Salvar"}
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div><Label>Nome</Label><Input value={form.nome ?? ""} onChange={(e) => setForm({ ...form, nome: e.target.value })} /></div>
        <div><Label>Cor primária</Label><Input type="color" value={form.cor_primaria} onChange={(e) => setForm({ ...form, cor_primaria: e.target.value })} /></div>
      </div>
      <div><Label>Descrição</Label><Textarea value={form.descricao ?? ""} onChange={(e) => setForm({ ...form, descricao: e.target.value })} /></div>

      <div className="border-t pt-4">
        <Label className="font-semibold">Contatos</Label>
        <p className="text-xs text-muted-foreground mb-2">WhatsApp usado pelo botão "Falar no WhatsApp" nos pedidos do cliente.</p>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>WhatsApp (com DDD)</Label>
            <Input
              placeholder="(11) 99999-9999"
              value={form.whatsapp ?? ""}
              onChange={(e) => setForm({ ...form, whatsapp: e.target.value })}
            />
          </div>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <ImageUrlField
          label="Logo"
          value={form.logo_url}
          onChange={(v) => setForm({ ...form, logo_url: v })}
          companyId={store.company_id}
          kind="logo"
        />
        <ImageUrlField
          label="Capa"
          value={form.capa_url}
          onChange={(v) => setForm({ ...form, capa_url: v })}
          companyId={store.company_id}
          kind="capa"
        />
      </div>
      <div className="grid grid-cols-3 gap-3">
        <div><Label>Tempo de preparo (min)</Label><Input type="number" value={form.tempo_preparo_min} onChange={(e) => setForm({ ...form, tempo_preparo_min: e.target.value })} /></div>
        <div><Label>Pedido mínimo</Label><Input type="number" step="0.01" value={form.pedido_minimo} onChange={(e) => setForm({ ...form, pedido_minimo: e.target.value })} /></div>
        <div className="flex items-end gap-2">
          <Switch checked={form.ativo} onCheckedChange={(v) => setForm({ ...form, ativo: v })} />
          <Label>Loja ativa</Label>
        </div>
      </div>

      <div className="border-t pt-4">
        <Label className="font-semibold">Modos aceitos</Label>
        <div className="flex gap-4 mt-2">
          <label className="flex items-center gap-2"><Switch checked={form.aceita_retirada} onCheckedChange={(v) => setForm({ ...form, aceita_retirada: v })} />Retirada</label>
          <label className="flex items-center gap-2"><Switch checked={form.aceita_delivery} onCheckedChange={(v) => setForm({ ...form, aceita_delivery: v })} />Delivery</label>
        </div>
      </div>

      <div className="border-t pt-4">
        <Label className="font-semibold">Formas de pagamento aceitas</Label>
        <div className="flex flex-wrap gap-3 mt-2">
          {PAG_OPTIONS.map((p) => (
            <label key={p.key} className="flex items-center gap-2 text-sm">
              <Switch checked={form.pagamentos_aceitos?.includes(p.key)}
                onCheckedChange={(v) => {
                  const cur = new Set(form.pagamentos_aceitos ?? []);
                  v ? cur.add(p.key) : cur.delete(p.key);
                  setForm({ ...form, pagamentos_aceitos: [...cur] });
                }} />
              {p.label}
            </label>
          ))}
        </div>
      </div>

      <div className="border-t pt-4">
        <Label className="font-semibold">Horário de funcionamento</Label>
        <div className="space-y-2 mt-2">
          {DIAS.map((d) => (
            <div key={d.key} className="flex items-center gap-2 flex-wrap">
              <div className="w-12 text-sm font-medium">{d.label}</div>
              {(form.horarios?.[d.key] ?? []).map((j: any, idx: number) => (
                <div key={idx} className="flex items-center gap-1">
                  <Input type="time" className="w-24" value={j.ini} onChange={(e) => setDia(d.key, idx, "ini", e.target.value)} />
                  <span>—</span>
                  <Input type="time" className="w-24" value={j.fim} onChange={(e) => setDia(d.key, idx, "fim", e.target.value)} />
                  <Button size="icon" variant="ghost" onClick={() => rmJanela(d.key, idx)}><Trash2 className="h-4 w-4" /></Button>
                </div>
              ))}
              <Button size="sm" variant="outline" onClick={() => addJanela(d.key)}><Plus className="h-3 w-3 mr-1" /> Janela</Button>
              {!(form.horarios?.[d.key]?.length) && <span className="text-xs text-muted-foreground">Fechado</span>}
            </div>
          ))}
        </div>
      </div>

      <Button onClick={() => save.mutate()} disabled={save.isPending}>{save.isPending ? "Salvando…" : "Salvar"}</Button>
    </CardContent></Card>
  );
}

function CardapioTab({ store, companyId }: { store: any; companyId: string }) {
  const qc = useQueryClient();
  const [novaCat, setNovaCat] = useState("");
  const [openAddonsFor, setOpenAddonsFor] = useState<string | null>(null);

  const { data: cats } = useQuery({
    queryKey: ["product-cats-food", companyId],
    queryFn: async () => (await supabase.from("product_categories" as any).select("*").eq("company_id", companyId).order("name")).data ?? [],
  });
  const { data: prods } = useQuery({
    queryKey: ["food-prods", companyId],
    queryFn: async () => (await supabase.from("products").select("id, name, price, category_id, food_visivel, food_categoria_id, food_destaque")
      .eq("company_id", companyId).eq("active", true).order("name")).data ?? [],
  });
  const { data: addonGroups } = useQuery({
    queryKey: ["food-groups-list", store.id],
    queryFn: async () => (await supabase.from("food_addon_groups").select("id, nome, tipo, min, max").eq("store_id", store.id).order("nome")).data ?? [],
  });
  const { data: productAddons } = useQuery({
    queryKey: ["food-product-addons-all", store.id],
    queryFn: async () => (await supabase.from("food_product_addons").select("*")).data ?? [],
  });

  const addCat = async () => {
    if (!novaCat.trim()) return;
    const { error } = await (supabase.from("product_categories" as any).insert({ company_id: companyId, name: novaCat.trim() }) as any);
    if (error) return toast.error(error.message);
    setNovaCat(""); qc.invalidateQueries({ queryKey: ["product-cats-food"] });
  };
  const rmCat = async (id: string) => {
    await (supabase.from("product_categories" as any).delete().eq("id", id) as any);
    qc.invalidateQueries({ queryKey: ["product-cats-food"] });
    qc.invalidateQueries({ queryKey: ["food-prods"] });
  };
  const updateProd = async (id: string, changes: any) => {
    await supabase.from("products").update(changes).eq("id", id);
    qc.invalidateQueries({ queryKey: ["food-prods"] });
  };
  const toggleLink = async (productId: string, groupId: string, linked: boolean) => {
    if (linked) {
      const { error } = await supabase.from("food_product_addons").delete().eq("product_id", productId).eq("group_id", groupId);
      if (error) return toast.error(`Erro ao desvincular: ${error.message}`);
    } else {
      const { error } = await supabase.from("food_product_addons").insert({ product_id: productId, group_id: groupId, obrigatorio: false, ordem: 0 });
      if (error) return toast.error(`Erro ao vincular: ${error.message}`);
      toast.success("Grupo vinculado ao produto");
    }
    qc.invalidateQueries({ queryKey: ["food-product-addons-all"] });
  };
  const toggleObrig = async (productId: string, groupId: string, obrig: boolean) => {
    const { error } = await supabase.from("food_product_addons").update({ obrigatorio: obrig }).eq("product_id", productId).eq("group_id", groupId);
    if (error) return toast.error(`Erro: ${error.message}`);
    qc.invalidateQueries({ queryKey: ["food-product-addons-all"] });
  };


  return (
    <div className="space-y-4">
      <Card>
        <CardHeader><CardTitle className="text-base">Categorias do estoque</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          <div className="flex gap-2">
            <Input value={novaCat} onChange={(e) => setNovaCat(e.target.value)} placeholder="Nova categoria no estoque (ex.: Lanches)" />
            <Button onClick={addCat}><Plus className="h-4 w-4" /></Button>
          </div>
          <div className="flex flex-wrap gap-2">
            {cats?.map((c: any) => (
              <Badge key={c.id} variant="secondary" className="gap-2">
                {c.name}
                <button onClick={() => rmCat(c.id)}><Trash2 className="h-3 w-3" /></button>
              </Badge>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Produtos no cardápio</CardTitle></CardHeader>
        <CardContent>
          <p className="text-xs text-muted-foreground mb-3">Marque quais produtos aparecem na vitrine, em qual categoria, e quais grupos de adicionais aparecem para o cliente.</p>
          <div className="divide-y">
            {prods?.map((p: any) => {
              const links = (productAddons ?? []).filter((l: any) => l.product_id === p.id);
              const linkedCount = links.length;
              const isOpen = openAddonsFor === p.id;
              return (
                <div key={p.id} className="py-2">
                  <div className="flex items-center gap-3 flex-wrap">
                    <Switch checked={!!p.food_visivel} onCheckedChange={(v) => updateProd(p.id, { food_visivel: v })} />
                    <div className="flex-1 min-w-[200px]">
                      <p className="font-medium">{p.name}</p>
                      <p className="text-xs text-muted-foreground">R$ {Number(p.price).toFixed(2)}</p>
                    </div>
                    <select className="h-9 rounded border px-2 text-sm bg-background"
                      value={p.category_id ?? ""} onChange={(e) => updateProd(p.id, { category_id: e.target.value || null, food_categoria_id: null })}>
                      <option value="">Sem categoria</option>
                      {cats?.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                    <label className="flex items-center gap-1 text-xs">
                      <Switch checked={!!p.food_destaque} onCheckedChange={(v) => updateProd(p.id, { food_destaque: v })} />
                      Destaque
                    </label>
                    <Button size="sm" variant="outline" onClick={() => setOpenAddonsFor(isOpen ? null : p.id)}>
                      Adicionais {linkedCount > 0 && <Badge variant="secondary" className="ml-1">{linkedCount}</Badge>}
                    </Button>
                  </div>
                  {isOpen && (
                    <div className="mt-2 ml-14 border rounded-md p-3 bg-muted/30 space-y-2">
                      {(addonGroups ?? []).length === 0 && (
                        <p className="text-xs text-muted-foreground">Nenhum grupo criado. Crie na aba "Adicionais".</p>
                      )}
                      {(addonGroups ?? []).map((g: any) => {
                        const link = links.find((l: any) => l.group_id === g.id);
                        return (
                          <div key={g.id} className="flex items-center gap-3 flex-wrap text-sm">
                            <Switch checked={!!link} onCheckedChange={() => toggleLink(p.id, g.id, !!link)} />
                            <span className="flex-1">{g.nome} <span className="text-xs text-muted-foreground">({g.tipo === "unico" ? "Escolha 1" : `até ${g.max}`})</span></span>
                            {link && (
                              <label className="flex items-center gap-1 text-xs">
                                <Switch checked={!!link.obrigatorio} onCheckedChange={(v) => toggleObrig(p.id, g.id, v)} />
                                Obrigatório
                              </label>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}


function AdicionaisTab({ store }: { store: any }) {
  const qc = useQueryClient();
  const [novo, setNovo] = useState({ nome: "", tipo: "multiplo" as "unico" | "multiplo", min: 0, max: 3 });
  const { data: groups } = useQuery({
    queryKey: ["food-groups", store.id],
    queryFn: async () => (await supabase.from("food_addon_groups").select("*, food_addon_options(*)").eq("store_id", store.id)).data ?? [],
  });
  const addGroup = async () => {
    if (!novo.nome) return toast.error("Informe o nome do grupo");
    const { error } = await supabase.from("food_addon_groups").insert({ ...novo, store_id: store.id });
    if (error) return toast.error(`Erro ao criar grupo: ${error.message}`);
    setNovo({ nome: "", tipo: "multiplo", min: 0, max: 3 });
    qc.invalidateQueries({ queryKey: ["food-groups"] });
    qc.invalidateQueries({ queryKey: ["food-groups-list"] });
    toast.success("Grupo criado");
  };
  const rmGroup = async (id: string) => { await supabase.from("food_addon_groups").delete().eq("id", id); qc.invalidateQueries({ queryKey: ["food-groups"] }); qc.invalidateQueries({ queryKey: ["food-groups-list"] }); };
  const addOpt = async (groupId: string, nome: string, preco: string) => {
    if (!nome) return toast.error("Informe o nome da opção");
    const { error } = await supabase.from("food_addon_options").insert({ group_id: groupId, nome, preco_extra: Number(preco) || 0 });
    if (error) return toast.error(`Erro: ${error.message}`);
    qc.invalidateQueries({ queryKey: ["food-groups"] });
    toast.success("Opção adicionada");
  };
  const rmOpt = async (id: string) => { await supabase.from("food_addon_options").delete().eq("id", id); qc.invalidateQueries({ queryKey: ["food-groups"] }); };


  return (
    <div className="space-y-4">
      <Card>
        <CardHeader><CardTitle className="text-base">Novo grupo de adicionais</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-2 md:grid-cols-6 gap-2 items-end">
          <div className="col-span-2"><Label>Nome</Label><Input value={novo.nome} onChange={(e) => setNovo({ ...novo, nome: e.target.value })} placeholder="Ex.: Borda recheada" /></div>
          <div><Label>Tipo</Label>
            <select className="w-full h-9 rounded border px-2 text-sm bg-background" value={novo.tipo} onChange={(e) => setNovo({ ...novo, tipo: e.target.value as any })}>
              <option value="unico">Escolha 1</option>
              <option value="multiplo">Múltipla</option>
            </select>
          </div>
          <div><Label>Mín</Label><Input type="number" value={novo.min} onChange={(e) => setNovo({ ...novo, min: Number(e.target.value) })} /></div>
          <div><Label>Máx</Label><Input type="number" value={novo.max} onChange={(e) => setNovo({ ...novo, max: Number(e.target.value) })} /></div>
          <Button onClick={addGroup}><Plus className="h-4 w-4" /></Button>
        </CardContent>
      </Card>

      {groups?.map((g: any) => (
        <Card key={g.id}>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle className="text-base">{g.nome} <Badge variant="outline" className="ml-2">{g.tipo}</Badge></CardTitle>
            <Button size="icon" variant="ghost" onClick={() => rmGroup(g.id)}><Trash2 className="h-4 w-4" /></Button>
          </CardHeader>
          <CardContent className="space-y-2">
            {g.food_addon_options?.map((o: any) => (
              <div key={o.id} className="flex items-center gap-2">
                <span className="flex-1">{o.nome}</span>
                <span className="text-sm text-muted-foreground">+ R$ {Number(o.preco_extra).toFixed(2)}</span>
                <Button size="icon" variant="ghost" onClick={() => rmOpt(o.id)}><Trash2 className="h-4 w-4" /></Button>
              </div>
            ))}
            <NewOptRow onAdd={(nome, preco) => addOpt(g.id, nome, preco)} />
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
function NewOptRow({ onAdd }: { onAdd: (n: string, p: string) => void }) {
  const [n, setN] = useState(""); const [p, setP] = useState("0");
  return (
    <div className="flex gap-2 border-t pt-2">
      <Input value={n} onChange={(e) => setN(e.target.value)} placeholder="Nova opção" />
      <Input type="number" step="0.01" value={p} onChange={(e) => setP(e.target.value)} className="w-24" />
      <Button onClick={() => { onAdd(n, p); setN(""); setP("0"); }}><Plus className="h-4 w-4" /></Button>
    </div>
  );
}

function EntregaTab({ store }: { store: any }) {
  const qc = useQueryClient();
  const [regra, setRegra] = useState(store.regra_entrega);
  const [raio, setRaio] = useState(store.raio_km ?? "");
  const [taxaKm, setTaxaKm] = useState(store.taxa_por_km ?? "");
  const [novaZona, setNovaZona] = useState({ bairro: "", taxa: "", tempo: "30" });
  const { data: zones } = useQuery({
    queryKey: ["food-zones", store.id],
    queryFn: async () => (await supabase.from("food_delivery_zones").select("*").eq("store_id", store.id).order("bairro")).data ?? [],
  });
  const saveRegra = async () => {
    await supabase.from("food_stores").update({ regra_entrega: regra, raio_km: Number(raio) || null, taxa_por_km: Number(taxaKm) || null }).eq("id", store.id);
    toast.success("Salvo"); qc.invalidateQueries({ queryKey: ["food-store-admin"] });
  };
  const addZona = async () => {
    if (!novaZona.bairro) return;
    await supabase.from("food_delivery_zones").insert({ store_id: store.id, bairro: novaZona.bairro, taxa: Number(novaZona.taxa) || 0, tempo_min: Number(novaZona.tempo) || 30 });
    setNovaZona({ bairro: "", taxa: "", tempo: "30" });
    qc.invalidateQueries({ queryKey: ["food-zones"] });
  };
  const rmZona = async (id: string) => { await supabase.from("food_delivery_zones").delete().eq("id", id); qc.invalidateQueries({ queryKey: ["food-zones"] }); };

  return (
    <div className="space-y-4">
      <Card><CardContent className="pt-6 space-y-3">
        <Label>Regra de entrega</Label>
        <div className="flex gap-4">
          <label className="flex items-center gap-2"><input type="radio" checked={regra === "bairro"} onChange={() => setRegra("bairro")} /> Por bairro</label>
          <label className="flex items-center gap-2"><input type="radio" checked={regra === "raio"} onChange={() => setRegra("raio")} /> Por raio (km)</label>
        </div>
        {regra === "raio" && (
          <div className="grid grid-cols-2 gap-2">
            <div><Label>Raio máx (km)</Label><Input type="number" value={raio} onChange={(e) => setRaio(e.target.value)} /></div>
            <div><Label>Taxa por km</Label><Input type="number" step="0.01" value={taxaKm} onChange={(e) => setTaxaKm(e.target.value)} /></div>
          </div>
        )}
        <Button onClick={saveRegra}>Salvar</Button>
      </CardContent></Card>

      {regra === "bairro" && (
        <Card>
          <CardHeader><CardTitle className="text-base">Bairros atendidos</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            <div className="grid grid-cols-4 gap-2">
              <Input placeholder="Bairro" value={novaZona.bairro} onChange={(e) => setNovaZona({ ...novaZona, bairro: e.target.value })} />
              <Input placeholder="Taxa" type="number" step="0.01" value={novaZona.taxa} onChange={(e) => setNovaZona({ ...novaZona, taxa: e.target.value })} />
              <Input placeholder="Tempo (min)" type="number" value={novaZona.tempo} onChange={(e) => setNovaZona({ ...novaZona, tempo: e.target.value })} />
              <Button onClick={addZona}><Plus className="h-4 w-4" /></Button>
            </div>
            <div className="divide-y">
              {zones?.map((z: any) => (
                <div key={z.id} className="py-2 flex items-center gap-2">
                  <span className="flex-1">{z.bairro}</span>
                  <span>R$ {Number(z.taxa).toFixed(2)}</span>
                  <span className="text-xs text-muted-foreground">{z.tempo_min}min</span>
                  <Button size="icon" variant="ghost" onClick={() => rmZona(z.id)}><Trash2 className="h-4 w-4" /></Button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

const STATUS_LIST = ["recebido", "em_preparo", "pronto", "saiu_entrega", "concluido", "cancelado"];
function PedidosTab({ store }: { store: any }) {
  const qc = useQueryClient();
  const { data: pedidos } = useQuery({
    queryKey: ["food-orders-admin", store.id],
    queryFn: async () => (await supabase.from("food_orders").select("*").eq("store_id", store.id).order("created_at", { ascending: false }).limit(100)).data ?? [],
    refetchInterval: 8000,
  });
  useEffect(() => {
    const ch = supabase.channel(`orders_${store.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "food_orders", filter: `store_id=eq.${store.id}` },
        () => qc.invalidateQueries({ queryKey: ["food-orders-admin", store.id] }))
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [store.id, qc]);

  const setStatus = async (id: string, status: string) => {
    await supabase.from("food_orders").update({ status }).eq("id", id);
    toast.success("Status atualizado");
  };

  return (
    <div className="space-y-2">
      {pedidos?.map((p: any) => (
        <Card key={p.id}>
          <CardContent className="pt-4 flex flex-wrap items-center gap-3">
            <div>
              <p className="font-bold">#{String(p.numero).padStart(4, "0")}</p>
              <p className="text-xs text-muted-foreground">{new Date(p.created_at).toLocaleTimeString("pt-BR")}</p>
            </div>
            <div className="flex-1 min-w-[200px]">
              <p className="font-medium">{p.cliente_nome} · {p.cliente_telefone}</p>
              <p className="text-xs text-muted-foreground capitalize">{p.modo} · {p.pagamento}</p>
            </div>
            <p className="font-bold">R$ {Number(p.total).toFixed(2)}</p>
            {p.pagamento === "pix" && p.comprovante_url && (
              <a href={p.comprovante_url} target="_blank" rel="noreferrer"
                className="text-xs underline text-primary">Ver comprovante</a>
            )}
            <select className="h-9 rounded border px-2 text-sm bg-background" value={p.status} onChange={(e) => setStatus(p.id, e.target.value)}>
              {STATUS_LIST.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </CardContent>
        </Card>
      ))}
      {!pedidos?.length && <p className="text-center text-muted-foreground py-8">Nenhum pedido ainda.</p>}
    </div>
  );
}

function ClientesTab({ store }: { store: any }) {
  const { data: pedidos } = useQuery({
    queryKey: ["food-customers-admin", store.id],
    queryFn: async () => (await supabase.from("food_orders").select("cliente_nome, cliente_telefone, endereco, total, created_at").eq("store_id", store.id).order("created_at", { ascending: false })).data ?? [],
  });

  const clientes = (() => {
    const map = new Map<string, { nome: string; telefone: string; endereco: any; pedidos: number; total: number; ultimo: string }>();
    (pedidos ?? []).forEach((p: any) => {
      const key = (p.cliente_telefone || p.cliente_nome || "").trim();
      if (!key) return;
      const cur = map.get(key);
      if (cur) {
        cur.pedidos += 1;
        cur.total += Number(p.total || 0);
        if (!cur.endereco && p.endereco) cur.endereco = p.endereco;
      } else {
        map.set(key, {
          nome: p.cliente_nome || "-", telefone: p.cliente_telefone || "-",
          endereco: p.endereco, pedidos: 1, total: Number(p.total || 0), ultimo: p.created_at,
        });
      }
    });
    return Array.from(map.values()).sort((a, b) => (a.ultimo < b.ultimo ? 1 : -1));
  })();

  const fmtEnd = (e: any) => {
    if (!e) return "-";
    const parts = [e.rua, e.numero && `nº ${e.numero}`, e.bairro, e.cidade && `${e.cidade}${e.uf ? "/" + e.uf : ""}`].filter(Boolean);
    return parts.join(", ") || "-";
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold">Clientes cadastrados</h2>
          <p className="text-xs text-muted-foreground">Todos os clientes que já pediram pelo seu site.</p>
        </div>
        <Badge variant="secondary">{clientes.length} clientes</Badge>
      </div>
      <div className="rounded-md border overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
            <tr>
              <th className="text-left px-3 py-2">Nome</th>
              <th className="text-left px-3 py-2">WhatsApp</th>
              <th className="text-left px-3 py-2">Endereço</th>
              <th className="text-right px-3 py-2">Pedidos</th>
              <th className="text-right px-3 py-2">Total gasto</th>
              <th className="text-left px-3 py-2">Último pedido</th>
            </tr>
          </thead>
          <tbody>
            {clientes.map((c) => (
              <tr key={c.telefone + c.nome} className="border-t">
                <td className="px-3 py-2 font-medium">{c.nome}</td>
                <td className="px-3 py-2">{c.telefone}</td>
                <td className="px-3 py-2 text-muted-foreground max-w-[320px] truncate" title={fmtEnd(c.endereco)}>{fmtEnd(c.endereco)}</td>
                <td className="px-3 py-2 text-right">{c.pedidos}</td>
                <td className="px-3 py-2 text-right font-semibold">R$ {c.total.toFixed(2)}</td>
                <td className="px-3 py-2 text-xs text-muted-foreground">{new Date(c.ultimo).toLocaleDateString("pt-BR")}</td>
              </tr>
            ))}
            {!clientes.length && (
              <tr><td colSpan={6} className="text-center text-muted-foreground py-8">Nenhum cliente ainda.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ImageUrlField({
  label, value, onChange, companyId, kind,
}: {
  label: string;
  value: string | null | undefined;
  onChange: (v: string) => void;
  companyId: string;
  kind: "logo" | "capa";
}) {
  const [uploading, setUploading] = useState(false);
  const handleFile = async (file: File) => {
    if (!file) return;
    setUploading(true);
    try {
      const ext = file.name.split(".").pop() || "png";
      const path = `${companyId}/food/${kind}-${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from("company-documents").upload(path, file, { upsert: true, contentType: file.type });
      if (error) throw error;
      const { data } = await supabase.storage.from("company-documents").createSignedUrl(path, 60 * 60 * 24 * 365 * 10);
      if (!data?.signedUrl) throw new Error("Falha ao gerar URL");
      onChange(data.signedUrl);
      toast.success(`${label} enviado(a)`);
    } catch (e: any) {
      toast.error(e.message || "Falha no upload");
    } finally {
      setUploading(false);
    }
  };
  return (
    <div>
      <Label>{label} (URL ou upload)</Label>
      <div className="flex gap-2">
        <Input value={value ?? ""} onChange={(e) => onChange(e.target.value)} placeholder="Cole a URL ou envie um arquivo" />
        <Button type="button" variant="outline" size="sm" disabled={uploading} onClick={() => document.getElementById(`upl-${kind}`)?.click()}>
          {uploading ? "Enviando..." : "Upload"}
        </Button>
        <input
          id={`upl-${kind}`}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); e.target.value = ""; }}
        />
      </div>
      {value && (
        <img src={value} alt={label} className={cn("mt-2 rounded border object-cover", kind === "logo" ? "h-16 w-16" : "h-20 w-full")} />
      )}
    </div>
  );
}

