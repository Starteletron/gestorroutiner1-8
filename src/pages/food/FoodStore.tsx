import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState, useMemo, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetFooter } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { toast } from "sonner";
import { ShoppingBag, Plus, Minus, Clock, MapPin, ChevronRight, Trash2, Store as StoreIcon, Search, Bike, Utensils, Star, Info, CreditCard, User, LogIn, MessageCircle } from "lucide-react";
import { cn } from "@/lib/utils";

interface Store {
  id: string; company_id: string; slug: string; nome: string; descricao: string | null;
  logo_url: string | null; capa_url: string | null; cor_primaria: string;
  tempo_preparo_min: number; pedido_minimo: number;
  aceita_retirada: boolean; aceita_delivery: boolean;
  regra_entrega: "bairro" | "raio"; raio_km: number | null; taxa_por_km: number | null;
  horarios: Record<string, { ini: string; fim: string }[]>;
  pagamentos_aceitos: string[];
}
interface Category { id: string; name: string; color: string | null; }
interface Product {
  id: string; name: string; description: string | null; price: number;
  image_url: string | null; category_id: string | null; food_categoria_id: string | null; food_destaque: boolean;
}
interface AddonOption { id: string; nome: string; preco_extra: number; group_id: string; ordem: number; }
interface AddonGroup { id: string; nome: string; tipo: "unico" | "multiplo"; min: number; max: number; }
interface ProductAddon { product_id: string; group_id: string; obrigatorio: boolean; ordem: number; }
interface Zone { id: string; bairro: string; taxa: number; tempo_min: number; }

interface CartItem {
  key: string;
  product: Product;
  qtd: number;
  observacoes?: string;
  addons: { group_id: string; option_id: string; nome: string; preco: number }[];
}

const DIAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sab"];

function isOpen(horarios: Store["horarios"]) {
  if (!horarios) return true;
  const now = new Date();
  const key = DIAS[now.getDay()];
  const janelas = horarios?.[key] ?? [];
  if (!janelas.length) return false;
  const cur = now.getHours() * 60 + now.getMinutes();
  return janelas.some((j) => {
    const [h1, m1] = (j.ini || "0:0").split(":").map(Number);
    const [h2, m2] = (j.fim || "0:0").split(":").map(Number);
    return cur >= h1 * 60 + m1 && cur <= h2 * 60 + m2;
  });
}

const money = (n: number) => `R$ ${Number(n || 0).toFixed(2).replace(".", ",")}`;
const PAG_LABELS: Record<string, string> = {
  dinheiro: "Dinheiro", pix: "PIX", cartao_maquininha: "Cartão na maquininha",
};
interface CustomerProfile {
  nome?: string;
  tel?: string;
  endereco?: { cep: string; rua: string; numero: string; bairro: string; complemento: string; referencia: string; cidade: string; uf: string };
  pag?: string;
  modo?: "retirada" | "delivery";
}

export default function FoodStore() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [search, setSearch] = usePersistentFilter("FoodStore:search", "");
  const [activeCat, setActiveCat] = useState<string | null>(null);
  const [infoOpen, setInfoOpen] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setUserEmail(data.session?.user?.email ?? null));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setUserEmail(s?.user?.email ?? null));
    return () => sub.subscription.unsubscribe();
  }, []);

  const logout = async () => { await supabase.auth.signOut(); toast.success("Você saiu"); };

  const { data: store, isLoading } = useQuery({
    queryKey: ["food-store", slug],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("food_stores").select("*").eq("slug", slug!).eq("ativo", true).maybeSingle();
      if (error) throw error;
      return data as unknown as Store | null;
    },
    enabled: !!slug,
  });

  const { data: menu } = useQuery({
    queryKey: ["food-menu", store?.id],
    queryFn: async () => {
      const cats = await supabase.from("product_categories" as any).select("id, name, color")
        .eq("company_id", store!.company_id).order("name");
      const prods = await supabase.from("products")
        .select("id, name, description, price, image_url, category_id, food_categoria_id, food_destaque")
        .eq("company_id", store!.company_id).eq("food_visivel", true).eq("active", true);
      const zones = await supabase.from("food_delivery_zones").select("*")
        .eq("store_id", store!.id).eq("ativo", true).order("bairro");
      return {
        categorias: (cats.data ?? []) as unknown as Category[],
        produtos: (prods.data ?? []) as unknown as Product[],
        zonas: (zones.data ?? []) as unknown as Zone[],
      };
    },
    enabled: !!store?.id,
  });

  const opened = store ? isOpen(store.horarios) : false;
  const primary = store?.cor_primaria || "#EA1D2C";

  const grouped = useMemo(() => {
    const map = new Map<string, Product[]>();
    (menu?.categorias ?? []).forEach((c) => map.set(c.id, []));
    (menu?.produtos ?? []).forEach((p) => {
      if (p.category_id && map.has(p.category_id)) map.get(p.category_id)!.push(p);
    });
    return map;
  }, [menu]);

  const uncategorizedProducts = useMemo(() => {
    const categoryIds = new Set((menu?.categorias ?? []).map((c) => c.id));
    return (menu?.produtos ?? []).filter((p) => !p.category_id || !categoryIds.has(p.category_id));
  }, [menu]);

  const hasMenuItems = (menu?.produtos?.length ?? 0) > 0;

  const subtotal = cart.reduce((s, i) => s + i.qtd * (Number(i.product.price) + i.addons.reduce((a, x) => a + x.preco, 0)), 0);

  const addToCart = (item: CartItem) => {
    setCart((prev) => [...prev, item]);
    setSelectedProduct(null);
    setCartOpen(true);
    toast.success(`${item.qtd}x ${item.product.name} adicionado`);
  };

  if (isLoading) return <div className="min-h-screen grid place-items-center text-muted-foreground">Carregando…</div>;
  if (!store) return <div className="min-h-screen grid place-items-center text-muted-foreground">Loja não encontrada</div>;

  const q = search.trim().toLowerCase();
  const matches = (p: Product) => !q || p.name.toLowerCase().includes(q) || (p.description ?? "").toLowerCase().includes(q);
  const destaques = (menu?.produtos ?? []).filter((p) => p.food_destaque && matches(p));
  const scrollToCat = (id: string) => {
    const el = document.getElementById(`cat-${id}`);
    if (!el) return;
    const y = el.getBoundingClientRect().top + window.scrollY - 120;
    window.scrollTo({ top: y, behavior: "smooth" });
    setActiveCat(id);
  };
  const visibleCats = (menu?.categorias ?? []).filter((c) => (grouped.get(c.id) ?? []).some(matches));
  const hasUncat = uncategorizedProducts.filter(matches).length > 0;

  return (
    <div className="min-h-screen bg-neutral-50 pb-28">
      {/* Cover */}
      <div className="h-36 sm:h-52 w-full relative overflow-hidden" style={{ background: `linear-gradient(135deg, ${primary}, #111)` }}>
        {store.capa_url && <img src={store.capa_url} alt="" className="h-full w-full object-cover" />}
        <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" />
        {/* Login top-right */}
        <div className="absolute top-3 right-3 z-10">
          {userEmail ? (
            <button onClick={() => setAccountOpen(true)}
              className="flex items-center gap-2 bg-white/95 hover:bg-white backdrop-blur rounded-full pl-3 pr-4 py-2 shadow-md text-sm font-medium">
              <User className="h-4 w-4" />
              Minha conta
            </button>
          ) : (
            <button onClick={() => setAuthOpen(true)}
              className="flex items-center gap-2 bg-white hover:bg-neutral-50 rounded-full pl-3 pr-4 py-2 shadow-md text-sm font-medium">
              <LogIn className="h-4 w-4" />
              Entrar
            </button>
          )}
        </div>
      </div>


      {/* Header card */}
      <div className="max-w-5xl mx-auto px-4 -mt-14 relative">
        <div className="rounded-2xl bg-white shadow-xl border p-4 sm:p-5">
          <div className="flex gap-4 items-start">
            <div className="h-20 w-20 sm:h-24 sm:w-24 rounded-2xl overflow-hidden border-4 border-white bg-neutral-100 shrink-0 grid place-items-center shadow-md -mt-10 sm:-mt-12">
              {store.logo_url ? <img src={store.logo_url} className="h-full w-full object-cover" /> : <StoreIcon className="h-9 w-9 text-neutral-400" />}
            </div>
            <div className="flex-1 min-w-0">
              <h1 className="text-xl sm:text-2xl font-bold truncate text-neutral-900">{store.nome}</h1>
              {store.descricao && <p className="text-sm text-neutral-600 line-clamp-1">{store.descricao}</p>}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5 text-xs">
                <span className={cn("inline-flex items-center gap-1 font-semibold", opened ? "text-emerald-600" : "text-red-600")}>
                  <span className={cn("h-1.5 w-1.5 rounded-full", opened ? "bg-emerald-500" : "bg-red-500")} />
                  {opened ? "Aberto agora" : "Fechado"}
                </span>
                <span className="inline-flex items-center gap-1 text-amber-500 font-semibold"><Star className="h-3.5 w-3.5 fill-current" />Novo</span>
                <button onClick={() => setInfoOpen(true)} className="inline-flex items-center gap-1 text-neutral-600 hover:text-neutral-900 underline-offset-2 hover:underline">
                  <Info className="h-3.5 w-3.5" />Mais informações
                </button>
              </div>
            </div>
          </div>

          {/* Delivery info row */}
          <div className="grid grid-cols-3 gap-2 mt-4 pt-4 border-t text-center">
            <div className="flex flex-col items-center gap-0.5">
              <Clock className="h-4 w-4 text-neutral-500" />
              <span className="text-[11px] text-neutral-500">Entrega</span>
              <span className="text-xs font-semibold">{store.tempo_preparo_min}-{store.tempo_preparo_min + 15} min</span>
            </div>
            <div className="flex flex-col items-center gap-0.5 border-x">
              <Bike className="h-4 w-4 text-neutral-500" />
              <span className="text-[11px] text-neutral-500">Taxa</span>
              <span className="text-xs font-semibold">
                {store.aceita_delivery ? (store.regra_entrega === "raio" ? "Por km" : "Ver bairro") : "Só retirada"}
              </span>
            </div>
            <div className="flex flex-col items-center gap-0.5">
              <ShoppingBag className="h-4 w-4 text-neutral-500" />
              <span className="text-[11px] text-neutral-500">Pedido mín.</span>
              <span className="text-xs font-semibold">{store.pedido_minimo > 0 ? money(store.pedido_minimo) : "Sem mínimo"}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Sticky search + categories */}
      <div className="sticky top-0 z-30 bg-neutral-50/95 backdrop-blur border-b mt-6">
        <div className="max-w-5xl mx-auto px-4 py-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar no cardápio…" className="pl-9 h-10 bg-white rounded-full border" />
          </div>
          {visibleCats.length > 0 && (
            <div className="flex gap-2 overflow-x-auto scrollbar-none mt-3 -mx-1 px-1">
              {visibleCats.map((c) => (
                <button key={c.id} onClick={() => scrollToCat(c.id)}
                  className={cn("shrink-0 px-3 py-1.5 rounded-full text-sm font-medium border transition whitespace-nowrap",
                    activeCat === c.id ? "text-white border-transparent" : "bg-white text-neutral-700 hover:border-neutral-400")}
                  style={activeCat === c.id ? { background: primary } : {}}>
                  {c.name}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Menu */}
      <div className="max-w-5xl mx-auto px-4 mt-6 space-y-8">
        {destaques.length > 0 && !q && (
          <section>
            <h2 className="text-lg font-bold mb-3 text-neutral-900 flex items-center gap-2"><Star className="h-5 w-5 text-amber-500 fill-amber-500" />Mais pedidos</h2>
            <div className="flex gap-3 overflow-x-auto -mx-4 px-4 pb-2 scrollbar-none">
              {destaques.slice(0, 10).map((p) => (
                <button key={p.id} onClick={() => setSelectedProduct(p)}
                  className="shrink-0 w-56 rounded-xl bg-white border overflow-hidden text-left hover:shadow-md transition">
                  <div className="h-32 w-full bg-neutral-100 grid place-items-center">
                    {p.image_url ? <img src={p.image_url} className="h-full w-full object-cover" /> : <Utensils className="h-8 w-8 text-neutral-300" />}
                  </div>
                  <div className="p-3">
                    <p className="font-semibold text-sm text-neutral-900 line-clamp-1">{p.name}</p>
                    {p.description && <p className="text-xs text-neutral-500 line-clamp-2 mt-0.5 h-8">{p.description}</p>}
                    <p className="font-bold text-sm mt-1.5" style={{ color: primary }}>{money(p.price)}</p>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {visibleCats.map((cat) => {
          const items = (grouped.get(cat.id) ?? []).filter(matches);
          if (!items.length) return null;
          return (
            <section key={cat.id} id={`cat-${cat.id}`} className="scroll-mt-32">
              <h2 className="text-lg font-bold mb-3 text-neutral-900">{cat.name}</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {items.map((p) => (
                  <button key={p.id} onClick={() => setSelectedProduct(p)}
                    className="flex gap-3 rounded-xl bg-white border p-3 text-left hover:shadow-md hover:border-neutral-300 transition">
                    <div className="flex-1 min-w-0">
                      {p.food_destaque && (
                        <div className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded mb-1" style={{ background: `${primary}15`, color: primary }}>
                          <Star className="h-2.5 w-2.5 fill-current" />MAIS PEDIDO
                        </div>
                      )}
                      <p className="font-semibold text-neutral-900 line-clamp-1">{p.name}</p>
                      {p.description && <p className="text-xs text-neutral-500 line-clamp-2 mt-0.5">{p.description}</p>}
                      <p className="font-bold mt-2" style={{ color: primary }}>{money(p.price)}</p>
                    </div>
                    <div className="h-24 w-24 rounded-lg bg-neutral-100 shrink-0 grid place-items-center overflow-hidden">
                      {p.image_url ? <img src={p.image_url} alt="" className="h-full w-full object-cover" /> : <Utensils className="h-6 w-6 text-neutral-300" />}
                    </div>
                  </button>
                ))}
              </div>
            </section>
          );
        })}
        {hasUncat && (
          <section>
            <h2 className="text-lg font-bold mb-3 text-neutral-900">Outros</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {uncategorizedProducts.filter(matches).map((p) => (
                <button key={p.id} onClick={() => setSelectedProduct(p)}
                  className="flex gap-3 rounded-xl bg-white border p-3 text-left hover:shadow-md transition">
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-neutral-900 line-clamp-1">{p.name}</p>
                    {p.description && <p className="text-xs text-neutral-500 line-clamp-2 mt-0.5">{p.description}</p>}
                    <p className="font-bold mt-2" style={{ color: primary }}>{money(p.price)}</p>
                  </div>
                  <div className="h-24 w-24 rounded-lg bg-neutral-100 shrink-0 grid place-items-center overflow-hidden">
                    {p.image_url ? <img src={p.image_url} alt="" className="h-full w-full object-cover" /> : <Utensils className="h-6 w-6 text-neutral-300" />}
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}
        {!hasMenuItems && (
          <div className="text-center text-neutral-500 py-16">Cardápio ainda não configurado.</div>
        )}
        {hasMenuItems && q && visibleCats.length === 0 && !hasUncat && (
          <div className="text-center text-neutral-500 py-16">Nenhum item encontrado para "{search}".</div>
        )}
      </div>

      {/* Info drawer */}
      <Sheet open={infoOpen} onOpenChange={setInfoOpen}>
        <SheetContent side="right" className="w-full sm:max-w-md overflow-y-auto">
          <SheetHeader><SheetTitle>Informações da loja</SheetTitle></SheetHeader>
          <div className="mt-4 space-y-4 text-sm">
            {store.descricao && <p className="text-neutral-600">{store.descricao}</p>}
            <div>
              <p className="font-semibold mb-1 flex items-center gap-2"><Clock className="h-4 w-4" />Horários</p>
              <div className="space-y-0.5 text-neutral-600">
                {DIAS.map((d) => {
                  const janelas = store.horarios?.[d] ?? [];
                  const label = { dom: "Domingo", seg: "Segunda", ter: "Terça", qua: "Quarta", qui: "Quinta", sex: "Sexta", sab: "Sábado" }[d];
                  return (
                    <div key={d} className="flex justify-between">
                      <span>{label}</span>
                      <span>{janelas.length ? janelas.map((j) => `${j.ini}–${j.fim}`).join(", ") : "Fechado"}</span>
                    </div>
                  );
                })}
              </div>
            </div>
            <div>
              <p className="font-semibold mb-1 flex items-center gap-2"><CreditCard className="h-4 w-4" />Formas de pagamento</p>
              <div className="flex flex-wrap gap-1.5">
                {store.pagamentos_aceitos.map((p) => (
                  <span key={p} className="text-xs bg-neutral-100 rounded-full px-2 py-1">{PAG_LABELS[p] ?? p}</span>
                ))}
              </div>
            </div>
            <div>
              <p className="font-semibold mb-1 flex items-center gap-2"><Bike className="h-4 w-4" />Entrega</p>
              <p className="text-neutral-600">
                {store.aceita_delivery && `Delivery (${store.regra_entrega === "raio" ? `${store.raio_km ?? 0} km` : "por bairro"})`}
                {store.aceita_delivery && store.aceita_retirada && " · "}
                {store.aceita_retirada && "Retirada no local"}
              </p>
            </div>
          </div>
        </SheetContent>
      </Sheet>

      {/* Floating cart button */}
      {cart.length > 0 && !cartOpen && (
        <button onClick={() => setCartOpen(true)}
          className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:w-96 rounded-full shadow-2xl py-3.5 px-5 text-white font-semibold flex items-center justify-between z-40 hover:opacity-95 transition"
          style={{ background: primary }}>
          <span className="inline-flex items-center gap-2">
            <span className="bg-white/25 rounded-full h-6 w-6 grid place-items-center text-xs">{cart.reduce((s, i) => s + i.qtd, 0)}</span>
            Ver sacola
          </span>
          <span>{money(subtotal)}</span>
        </button>
      )}

      {/* Cart drawer */}
      <Sheet open={cartOpen} onOpenChange={setCartOpen}>
        <SheetContent side="right" className="w-full sm:max-w-md flex flex-col">
          <SheetHeader><SheetTitle>Seu pedido</SheetTitle></SheetHeader>
          <ScrollArea className="flex-1 -mx-6 px-6">
            {cart.length === 0 ? (
              <p className="text-neutral-500 text-sm py-8 text-center">Carrinho vazio</p>
            ) : (
              <div className="divide-y">
                {cart.map((i, idx) => (
                  <div key={i.key} className="py-3 flex gap-3">
                    <div className="flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-semibold text-sm">{i.qtd}x {i.product.name}</p>
                        <button onClick={() => setCart((c) => c.filter((_, k) => k !== idx))}>
                          <Trash2 className="h-4 w-4 text-neutral-400" />
                        </button>
                      </div>
                      {i.addons.map((a, k) => (
                        <p key={k} className="text-xs text-neutral-500">+ {a.nome} ({money(a.preco)})</p>
                      ))}
                      {i.observacoes && <p className="text-xs italic text-neutral-500 mt-1">"{i.observacoes}"</p>}
                      <p className="text-sm font-semibold mt-1" style={{ color: primary }}>
                        {money(i.qtd * (Number(i.product.price) + i.addons.reduce((a, x) => a + x.preco, 0)))}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </ScrollArea>
          <SheetFooter className="flex-col gap-2 sm:flex-col">
            <div className="flex justify-between text-lg font-bold w-full">
              <span>Subtotal</span><span>{money(subtotal)}</span>
            </div>
            <Button className="w-full h-12 text-base" style={{ background: primary }}
              disabled={!cart.length || !opened}
              onClick={() => { setCartOpen(false); setCheckoutOpen(true); }}>
              {opened ? "Continuar" : "Loja fechada"} <ChevronRight className="h-4 w-4 ml-1" />
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      {selectedProduct && store && (
        <ProductDialog store={store} product={selectedProduct}
          onClose={() => setSelectedProduct(null)} onAdd={addToCart} primary={primary} />
      )}

      {checkoutOpen && (
        <CheckoutDialog store={store} zones={menu?.zonas ?? []} cart={cart} subtotal={subtotal}
          primary={primary}
          onClose={() => setCheckoutOpen(false)}
          onDone={(orderId) => { setCart([]); navigate(`/food/${slug}/pedido/${orderId}`); }}
        />
      )}

      <AuthDialog open={authOpen} onClose={() => setAuthOpen(false)} primary={primary} store={store} />
      <CustomerAccountSheet open={accountOpen} onClose={() => setAccountOpen(false)} store={store} primary={primary} />
    </div>
  );
}

function ProductDialog({ store, product, onClose, onAdd, primary }: {
  store: Store; product: Product; onClose: () => void; onAdd: (i: CartItem) => void; primary: string;
}) {
  const [qtd, setQtd] = useState(1);
  const [obs, setObs] = useState("");
  const [selected, setSelected] = useState<Record<string, Record<string, number>>>({});

  const { data: addons } = useQuery({
    queryKey: ["food-product-addons", product.id],
    queryFn: async () => {
      const { data: links } = await supabase.from("food_product_addons").select("*").eq("product_id", product.id);
      const groupIds = (links ?? []).map((l) => l.group_id);
      if (!groupIds.length) return { groups: [] as (AddonGroup & { obrigatorio: boolean; options: AddonOption[] })[] };
      const { data: groups } = await supabase.from("food_addon_groups").select("*").in("id", groupIds);
      const { data: opts } = await supabase.from("food_addon_options").select("*").in("group_id", groupIds).eq("ativo", true).order("ordem");
      return {
        groups: (groups ?? []).map((g) => ({
          ...(g as AddonGroup),
          obrigatorio: !!links!.find((l) => l.group_id === g.id)?.obrigatorio,
          options: (opts ?? []).filter((o) => o.group_id === g.id) as AddonOption[],
        })),
      };
    },
  });

  const totalSelected = (gid: string) =>
    Object.values(selected[gid] ?? {}).reduce((a, b) => a + b, 0);

  const changeQty = (g: AddonGroup, optId: string, delta: number) => {
    setSelected((prev) => {
      const cur = { ...(prev[g.id] ?? {}) };
      const next = Math.max(0, (cur[optId] ?? 0) + delta);
      if (delta > 0) {
        if (g.tipo === "unico") {
          return { ...prev, [g.id]: { [optId]: 1 } };
        }
        const total = Object.entries(cur).reduce((a, [, v]) => a + v, 0);
        if (g.max && total >= g.max) {
          toast.error(`Máximo ${g.max} em ${g.nome}`);
          return prev;
        }
      }
      if (next === 0) delete cur[optId]; else cur[optId] = next;
      return { ...prev, [g.id]: cur };
    });
  };

  const extra = useMemo(() => {
    let sum = 0;
    (addons?.groups ?? []).forEach((g) =>
      Object.entries(selected[g.id] ?? {}).forEach(([oid, q]) => {
        sum += Number(g.options.find((o) => o.id === oid)?.preco_extra ?? 0) * q;
      })
    );
    return sum;
  }, [selected, addons]);

  const handleAdd = () => {
    for (const g of addons?.groups ?? []) {
      const total = totalSelected(g.id);
      if (g.obrigatorio && total < Math.max(1, g.min)) {
        toast.error(`Escolha em: ${g.nome}`); return;
      }
      if (g.min && total < g.min) {
        toast.error(`Mínimo ${g.min} em ${g.nome}`); return;
      }
    }
    const flat = (addons?.groups ?? []).flatMap((g) =>
      Object.entries(selected[g.id] ?? {}).flatMap(([oid, q]) => {
        const o = g.options.find((x) => x.id === oid)!;
        return Array.from({ length: q }, () => ({
          group_id: g.id, option_id: oid, nome: `${g.nome}: ${o.nome}`, preco: Number(o.preco_extra),
        }));
      })
    );
    onAdd({
      key: `${product.id}-${Date.now()}`,
      product, qtd, observacoes: obs || undefined, addons: flat,
    });
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{product.name}</DialogTitle>
        </DialogHeader>
        {product.image_url && <img src={product.image_url} className="w-full h-48 object-cover rounded-lg" />}
        {product.description && <p className="text-sm text-neutral-600">{product.description}</p>}
        <p className="font-bold text-lg" style={{ color: primary }}>{money(product.price)}</p>

        {(addons?.groups ?? []).map((g) => {
          const total = totalSelected(g.id);
          return (
            <div key={g.id} className="border-t pt-3">
              <div className="flex items-center justify-between mb-1">
                <p className="font-semibold text-sm">
                  {g.obrigatorio ? "Deseja " : ""}{g.nome}
                  {g.obrigatorio && <span className="text-red-500 ml-1">*</span>}
                </p>
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-neutral-100 text-neutral-600">
                  {g.tipo === "unico" ? "Escolha 1" : `Até ${g.max} opções`}
                </span>
              </div>
              <p className="text-xs text-neutral-500 mb-2">Selecione as opções e quantidades abaixo. ({total}/{g.max || "-"})</p>
              <div className="space-y-1.5">
                {g.options.map((o) => {
                  const q = selected[g.id]?.[o.id] ?? 0;
                  const active = q > 0;
                  return (
                    <div key={o.id}
                      className={cn("flex items-center gap-2 p-2 rounded border text-sm",
                        active ? "border-2" : "border-neutral-200")}
                      style={active ? { borderColor: primary } : {}}>
                      <div className="flex items-center gap-1 rounded-full border p-0.5 shrink-0">
                        <button type="button" onClick={() => changeQty(g, o.id, -1)}
                          className="h-6 w-6 grid place-items-center rounded-full hover:bg-neutral-100 disabled:opacity-40"
                          disabled={q === 0}>
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="w-5 text-center text-xs font-semibold">{q}</span>
                        <button type="button" onClick={() => changeQty(g, o.id, 1)}
                          className="h-6 w-6 grid place-items-center rounded-full hover:bg-neutral-100">
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                      <span className="flex-1">{o.nome}</span>
                      {Number(o.preco_extra) > 0 && (
                        <span className="text-xs text-neutral-500 shrink-0">+ R$ {Number(o.preco_extra).toFixed(2)}</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}


        <div>
          <Label className="text-xs">Observações</Label>
          <Textarea value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Ex.: sem cebola" rows={2} />
        </div>

        <DialogFooter className="flex-row items-center justify-between gap-2 sm:justify-between">
          <div className="flex items-center gap-2 rounded-full border p-1">
            <button onClick={() => setQtd((q) => Math.max(1, q - 1))} className="h-8 w-8 grid place-items-center rounded-full hover:bg-neutral-100">
              <Minus className="h-4 w-4" />
            </button>
            <span className="w-6 text-center font-semibold">{qtd}</span>
            <button onClick={() => setQtd((q) => q + 1)} className="h-8 w-8 grid place-items-center rounded-full hover:bg-neutral-100">
              <Plus className="h-4 w-4" />
            </button>
          </div>
          <Button className="flex-1 h-11" style={{ background: primary }} onClick={handleAdd}>
            Adicionar · {money(qtd * (Number(product.price) + extra))}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CheckoutDialog({ store, zones, cart, subtotal, primary, onClose, onDone }: {
  store: Store; zones: Zone[]; cart: CartItem[]; subtotal: number; primary: string;
  onClose: () => void; onDone: (orderId: string) => void;
}) {
  const storageKey = `food-customer-${store.slug}`;
  const saved = (() => {
    try { return JSON.parse(localStorage.getItem(storageKey) || "{}"); } catch { return {}; }
  })();
  const defaultModo: "retirada" | "delivery" = store.aceita_delivery ? "delivery" : "retirada";
  const [modo, setModo] = useState<"retirada" | "delivery">(saved.modo ?? defaultModo);
  const [nome, setNome] = useState(saved.nome ?? "");
  const [tel, setTel] = useState(saved.tel ?? "");
  const [endereco, setEndereco] = useState(saved.endereco ?? { cep: "", rua: "", numero: "", bairro: "", complemento: "", referencia: "", cidade: "", uf: "" });
  const [pag, setPag] = useState<string>(saved.pag && store.pagamentos_aceitos.includes(saved.pag) ? saved.pag : (store.pagamentos_aceitos[0] ?? "dinheiro"));
  const [troco, setTroco] = useState("");
  const [obs, setObs] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [authOpen, setAuthOpen] = useState(false);

  const applyProfile = (p: CustomerProfile | undefined | null) => {
    if (!p) return;
    if (p.nome) setNome((prev) => prev || p.nome!);
    if (p.tel) setTel((prev) => prev || p.tel!);
    if (p.endereco) setEndereco((prev: any) => {
      const empty = !prev?.rua && !prev?.numero && !prev?.bairro;
      if (!empty) return prev;
      const next = { ...p.endereco! };
      if (next.bairro && store.regra_entrega === "bairro") {
        const match = zones.find((z) => z.bairro.toLowerCase() === next.bairro.trim().toLowerCase());
        if (match) next.bairro = match.bairro;
      }
      return next;
    });
    if (p.pag && store.pagamentos_aceitos.includes(p.pag)) setPag((prev) => prev || p.pag!);
    if (p.modo) setModo((prev) => prev || p.modo!);
  };

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      const u = data.session?.user;
      if (u) {
        setUserEmail(u.email ?? null);
        applyProfile((u.user_metadata as any)?.food_profile as CustomerProfile);
      }
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      const u = session?.user;
      setUserEmail(u?.email ?? null);
      if (u) applyProfile((u.user_metadata as any)?.food_profile as CustomerProfile);
    });
    return () => sub.subscription.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const logout = async () => { await supabase.auth.signOut(); setUserEmail(null); };

  const zone = zones.find((z) => z.bairro.toLowerCase() === endereco.bairro.trim().toLowerCase());
  const taxa = modo === "delivery"
    ? (store.regra_entrega === "bairro" ? (zone?.taxa ?? 0) : Number(store.taxa_por_km || 0) * 2)
    : 0;
  const total = subtotal + taxa;

  const submit = async () => {
    if (!nome.trim() || !tel.trim()) return toast.error("Informe nome e telefone");
    if (modo === "delivery") {
      if (!endereco.rua || !endereco.numero || !endereco.bairro) return toast.error("Endereço incompleto");
      if (store.regra_entrega === "bairro" && !zone) return toast.error("Não entregamos nesse bairro");
    }
    if (pag === "dinheiro" && troco && Number(troco) < total) return toast.error("Troco menor que o total");

    setSubmitting(true);
    try {
      const { data, error } = await supabase.functions.invoke("food-create-order", {
        body: {
          store_id: store.id, cliente_nome: nome, cliente_telefone: tel,
          modo, endereco: modo === "delivery" ? endereco : undefined,
          pagamento: pag, troco_para: troco ? Number(troco) : undefined,
          observacoes: obs || undefined,
          items: cart.map((i) => ({
            product_id: i.product.id, qtd: i.qtd, observacoes: i.observacoes,
            addons: i.addons.map((a) => ({ group_id: a.group_id, option_id: a.option_id })),
          })),
        },
      });
      if (error || (data as any)?.error) throw new Error((data as any)?.error || error?.message);
      const profile: CustomerProfile = { nome, tel, endereco, modo, pag };
      try { localStorage.setItem(storageKey, JSON.stringify(profile)); } catch {}
      if (userEmail) {
        try { await supabase.auth.updateUser({ data: { food_profile: profile } }); } catch {}
      }
      toast.success(`Pedido #${(data as any).numero} recebido!`);
      onDone((data as any).order_id);
    } catch (e: any) {
      toast.error(e.message || "Erro ao enviar pedido");
    } finally { setSubmitting(false); }
  };


  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-md max-h-[92vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Finalizar pedido</DialogTitle></DialogHeader>

        <div className="space-y-4">
          {userEmail ? (
            <div className="flex items-center justify-between rounded-lg border bg-emerald-50 border-emerald-200 px-3 py-2 text-xs">
              <span className="text-emerald-800 truncate">Conectado como <b>{userEmail}</b></span>
              <button type="button" onClick={logout} className="text-emerald-700 hover:underline">Sair</button>
            </div>
          ) : (
            <button type="button" onClick={() => setAuthOpen(true)}
              className="w-full flex items-center justify-center gap-2 h-10 rounded-lg border bg-white hover:bg-neutral-50 text-sm font-medium">
              <User className="h-4 w-4" />
              Entrar / criar conta para salvar meus dados
            </button>
          )}

          <div>
            <Label className="text-xs">Nome *</Label>
            <Input value={nome} onChange={(e) => setNome(e.target.value)} />
          </div>
          <div>
            <Label className="text-xs">Telefone / WhatsApp *</Label>
            <Input value={tel} onChange={(e) => setTel(e.target.value)} placeholder="(11) 99999-9999" />
          </div>

          {store.aceita_retirada && store.aceita_delivery && (
            <div>
              <Label className="text-xs mb-1 block">Como deseja receber?</Label>
              <RadioGroup value={modo} onValueChange={(v: any) => setModo(v)} className="grid grid-cols-2 gap-2">
                <label className={cn("border rounded p-2 flex items-center gap-2 cursor-pointer", modo === "retirada" && "border-2")}
                  style={modo === "retirada" ? { borderColor: primary } : {}}>
                  <RadioGroupItem value="retirada" />
                  <span className="text-sm"><StoreIcon className="inline h-4 w-4 mr-1" />Retirar</span>
                </label>
                <label className={cn("border rounded p-2 flex items-center gap-2 cursor-pointer", modo === "delivery" && "border-2")}
                  style={modo === "delivery" ? { borderColor: primary } : {}}>
                  <RadioGroupItem value="delivery" />
                  <span className="text-sm"><MapPin className="inline h-4 w-4 mr-1" />Entrega</span>
                </label>
              </RadioGroup>
            </div>
          )}

          {modo === "delivery" && (
            <div className="space-y-2 border-t pt-3">
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2"><Label className="text-xs">Rua *</Label><Input value={endereco.rua} onChange={(e) => setEndereco({ ...endereco, rua: e.target.value })} /></div>
                <div><Label className="text-xs">Nº *</Label><Input value={endereco.numero} onChange={(e) => setEndereco({ ...endereco, numero: e.target.value })} /></div>
              </div>
              <div>
                <Label className="text-xs">Bairro *</Label>
                {store.regra_entrega === "bairro" ? (() => {
                  const inZone = zones.some((z) => z.bairro.toLowerCase() === (endereco.bairro || "").trim().toLowerCase());
                  return (
                    <>
                      <select className="w-full h-9 rounded border px-2 text-sm bg-background"
                        value={inZone ? endereco.bairro : ""} onChange={(e) => setEndereco({ ...endereco, bairro: e.target.value })}>
                        <option value="">Selecione…</option>
                        {zones.map((z) => <option key={z.id} value={z.bairro}>{z.bairro} — {money(z.taxa)}</option>)}
                      </select>
                      {endereco.bairro && !inZone && (
                        <p className="text-[11px] text-amber-600 mt-1">
                          Bairro do cadastro ("{endereco.bairro}") não está na lista de entrega. Selecione um bairro disponível.
                        </p>
                      )}
                    </>
                  );
                })() : (
                  <Input value={endereco.bairro} onChange={(e) => setEndereco({ ...endereco, bairro: e.target.value })} />
                )}
              </div>
              <div><Label className="text-xs">Complemento</Label><Input value={endereco.complemento} onChange={(e) => setEndereco({ ...endereco, complemento: e.target.value })} /></div>
              <div><Label className="text-xs">Referência</Label><Input value={endereco.referencia} onChange={(e) => setEndereco({ ...endereco, referencia: e.target.value })} /></div>
            </div>
          )}

          <div className="border-t pt-3">
            <Label className="text-xs mb-1 block">Pagamento na {modo === "retirada" ? "retirada" : "entrega"}</Label>
            <RadioGroup value={pag} onValueChange={setPag} className="space-y-1">
              {store.pagamentos_aceitos.map((p) => (
                <label key={p} className="flex items-center gap-2 border rounded p-2 cursor-pointer text-sm">
                  <RadioGroupItem value={p} />{PAG_LABELS[p]}
                </label>
              ))}
            </RadioGroup>
            {pag === "dinheiro" && (
              <div className="mt-2"><Label className="text-xs">Troco para</Label>
                <Input type="number" value={troco} onChange={(e) => setTroco(e.target.value)} placeholder="Ex.: 100" /></div>
            )}
          </div>

          <div>
            <Label className="text-xs">Observações</Label>
            <Textarea rows={2} value={obs} onChange={(e) => setObs(e.target.value)} />
          </div>

          <div className="border-t pt-3 text-sm space-y-1">
            <div className="flex justify-between"><span>Subtotal</span><span>{money(subtotal)}</span></div>
            <div className="flex justify-between"><span>Taxa de entrega</span><span>{modo === "retirada" ? "—" : money(taxa)}</span></div>
            <div className="flex justify-between font-bold text-base pt-1"><span>Total</span><span>{money(total)}</span></div>
          </div>
        </div>

        <DialogFooter>
          <Button className="w-full h-12" style={{ background: primary }} onClick={submit} disabled={submitting}>
            {submitting ? "Enviando…" : "Confirmar pedido"}
          </Button>
        </DialogFooter>
      </DialogContent>
      <AuthDialog open={authOpen} onClose={() => setAuthOpen(false)} primary={primary} store={store} />
    </Dialog>
  );
}

function AuthDialog({ open, onClose, primary, store }: { open: boolean; onClose: () => void; primary: string; store: Store }) {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [nome, setNome] = useState("");
  const [tel, setTel] = useState("");
  const [endereco, setEndereco] = useState({ cep: "", rua: "", numero: "", bairro: "", complemento: "", referencia: "", cidade: "", uf: "" });
  const [loading, setLoading] = useState(false);

  const { data: zones } = useQuery({
    queryKey: ["food-zones-signup", store.id],
    queryFn: async () => (await supabase.from("food_delivery_zones").select("*").eq("store_id", store.id).eq("ativo", true).order("bairro")).data ?? [],
    enabled: open && store.regra_entrega === "bairro",
  });
  const useZoneSelect = store.regra_entrega === "bairro";

  const submit = async () => {
    if (!email.trim() || password.length < 6) return toast.error("Informe email e senha (mín. 6 caracteres)");
    if (mode === "signup") {
      if (!nome.trim()) return toast.error("Informe seu nome");
      if (!tel.trim()) return toast.error("Informe seu WhatsApp");
      if (!endereco.rua || !endereco.numero || !endereco.bairro || !endereco.cidade) {
        return toast.error("Preencha o endereço completo");
      }
    }
    setLoading(true);
    try {
      if (mode === "signup") {
        const profile: CustomerProfile = { nome, tel, endereco };
        const { error } = await supabase.auth.signUp({
          email: email.trim(), password,
          options: {
            emailRedirectTo: `${window.location.origin}${window.location.pathname}`,
            data: { full_name: nome, phone: tel, food_profile: profile },
          },
        });
        if (error) throw error;
        try {
          await supabase.functions.invoke("food-upsert-customer", {
            body: { store_id: store.id, email: email.trim(), nome, tel, endereco },
          });
        } catch {}
        toast.success("Conta criada! Seus dados foram salvos.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
        toast.success("Bem-vindo de volta!");
      }
      onClose();
    } catch (e: any) {
      toast.error(e.message || "Falha ao autenticar");
    } finally { setLoading(false); }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{mode === "login" ? "Entrar" : "Criar conta"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label className="text-xs">Email *</Label>
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
          </div>
          <div>
            <Label className="text-xs">Senha *</Label>
            <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === "signup" ? "new-password" : "current-password"} />
          </div>

          {mode === "signup" && (
            <>
              <div className="border-t pt-3">
                <Label className="text-xs">Nome completo *</Label>
                <Input value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="name" />
              </div>
              <div>
                <Label className="text-xs">WhatsApp para contato *</Label>
                <Input value={tel} onChange={(e) => setTel(e.target.value)} placeholder="(11) 99999-9999" autoComplete="tel" />
              </div>
              <div className="border-t pt-3 space-y-2">
                <p className="text-xs font-semibold text-neutral-700">Endereço de entrega</p>
                <div className="grid grid-cols-3 gap-2">
                  <div><Label className="text-xs">CEP</Label><Input value={endereco.cep} onChange={(e) => setEndereco({ ...endereco, cep: e.target.value })} /></div>
                  <div className="col-span-2"><Label className="text-xs">Rua *</Label><Input value={endereco.rua} onChange={(e) => setEndereco({ ...endereco, rua: e.target.value })} /></div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div><Label className="text-xs">Nº *</Label><Input value={endereco.numero} onChange={(e) => setEndereco({ ...endereco, numero: e.target.value })} /></div>
                  <div className="col-span-2">
                    <Label className="text-xs">Bairro *</Label>
                    {useZoneSelect ? (
                      <select className="w-full h-9 rounded border px-2 text-sm bg-background"
                        value={endereco.bairro} onChange={(e) => setEndereco({ ...endereco, bairro: e.target.value })}>
                        <option value="">Selecione…</option>
                        {(zones ?? []).map((z: any) => <option key={z.id} value={z.bairro}>{z.bairro}</option>)}
                      </select>
                    ) : (
                      <Input value={endereco.bairro} onChange={(e) => setEndereco({ ...endereco, bairro: e.target.value })} />
                    )}
                    {useZoneSelect && !zones?.length && (
                      <p className="text-[11px] text-amber-600 mt-1">Nenhum bairro cadastrado para entrega ainda.</p>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2"><Label className="text-xs">Cidade *</Label><Input value={endereco.cidade} onChange={(e) => setEndereco({ ...endereco, cidade: e.target.value })} /></div>
                  <div><Label className="text-xs">UF</Label><Input value={endereco.uf} maxLength={2} onChange={(e) => setEndereco({ ...endereco, uf: e.target.value.toUpperCase() })} /></div>
                </div>
                <div><Label className="text-xs">Complemento</Label><Input value={endereco.complemento} onChange={(e) => setEndereco({ ...endereco, complemento: e.target.value })} /></div>
                <div><Label className="text-xs">Ponto de referência</Label><Input value={endereco.referencia} onChange={(e) => setEndereco({ ...endereco, referencia: e.target.value })} /></div>
              </div>
            </>
          )}

          <p className="text-xs text-neutral-500">
            {mode === "login"
              ? "Ao entrar, seus dados de entrega e pagamento serão preenchidos automaticamente."
              : "Seus dados ficam salvos com segurança e serão preenchidos automaticamente nos próximos pedidos."}
          </p>
        </div>
        <DialogFooter className="flex-col gap-2 sm:flex-col">
          <Button className="w-full h-11" style={{ background: primary }} onClick={submit} disabled={loading}>
            {loading ? "Aguarde…" : mode === "login" ? "Entrar" : "Criar conta"}
          </Button>
          <button type="button" onClick={() => setMode(mode === "login" ? "signup" : "login")}
            className="text-xs text-neutral-600 hover:underline">
            {mode === "login" ? "Não tem conta? Criar agora" : "Já tem conta? Entrar"}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CustomerAccountSheet({ open, onClose, store, primary }: {
  open: boolean; onClose: () => void; store: Store; primary: string;
}) {
  const navigate = useNavigate();
  const [tab, setTab] = useState<"dados" | "pedidos">("dados");
  const [user, setUser] = useState<any>(null);
  const [nome, setNome] = useState("");
  const [tel, setTel] = useState("");
  const [endereco, setEndereco] = useState({ cep: "", rua: "", numero: "", bairro: "", complemento: "", referencia: "", cidade: "", uf: "" });
  const [saving, setSaving] = useState(false);

  const { data: zones } = useQuery({
    queryKey: ["food-zones-account", store.id],
    queryFn: async () => (await supabase.from("food_delivery_zones").select("*").eq("store_id", store.id).eq("ativo", true).order("bairro")).data ?? [],
    enabled: open && store.regra_entrega === "bairro",
  });
  const useZoneSelect = store.regra_entrega === "bairro";

  useEffect(() => {
    if (!open) return;
    supabase.auth.getUser().then(({ data }) => {
      const u = data.user;
      setUser(u);
      const p = (u?.user_metadata as any)?.food_profile as CustomerProfile | undefined;
      if (p) {
        setNome(p.nome ?? "");
        setTel(p.tel ?? "");
        setEndereco({ cep: "", rua: "", numero: "", bairro: "", complemento: "", referencia: "", cidade: "", uf: "", ...(p.endereco ?? {}) });
      }
    });
  }, [open]);

  const { data: pedidos } = useQuery({
    queryKey: ["food-my-orders", store.id, tel],
    queryFn: async () => {
      const digits = tel.replace(/\D/g, "");
      if (!digits) return [];
      const { data } = await supabase.from("food_orders")
        .select("id, numero, status, total, created_at, modo, pagamento, endereco, observacoes, food_order_items(qtd, nome_snapshot, observacoes)")
        .eq("store_id", store.id).eq("cliente_telefone", digits)
        .order("created_at", { ascending: false }).limit(50);
      return data ?? [];
    },
    enabled: open && !!tel,
  });

  const { data: storePhone } = useQuery({
    queryKey: ["food-store-phone", store.id, store.company_id],
    queryFn: async () => {
      const wa = (store as any)?.whatsapp;
      if (wa && String(wa).replace(/\D/g, "").length >= 10) return wa as string;
      const { data } = await supabase.from("companies").select("telefone").eq("id", store.company_id).maybeSingle();
      return (data?.telefone as string) || "";
    },
    enabled: open,
  });

  const STATUS_LBL: Record<string, string> = {
    recebido: "Recebido", aceito: "Confirmado pelo restaurante",
    em_preparo: "Em preparação", pronto: "Pronto",
    saiu_entrega: "Saiu para entrega", entregue: "Entregue", cancelado: "Cancelado",
  };
  const sendWhats = (p: any) => {
    const digits = String(storePhone || "").replace(/\D/g, "");
    if (!digits) return toast.error("Estabelecimento sem WhatsApp cadastrado");
    const itens = (p.food_order_items || []).map((i: any) =>
      `• ${i.qtd}x ${i.nome_snapshot}${i.observacoes ? ` _(${i.observacoes})_` : ""}`
    ).join("\n") || "—";
    const end = p.endereco || {};
    const endStr = p.modo === "retirada"
      ? "Retirada no local"
      : [end.rua, end.numero, end.bairro, end.cidade, end.uf].filter(Boolean).join(", ");
    const previsao = p.modo === "retirada" ? "20 a 30 minutos" : "35 a 45 minutos";
    const msg =
      `*Pedido #${String(p.numero).padStart(4, "0")}* — ${store.nome}\n\n` +
      `✅ *Status:* Confirmado pelo restaurante\n` +
      `🍽️ *Itens:*\n${itens}\n\n` +
      `💰 *Total:* ${money(Number(p.total))}\n` +
      `💳 *Pagamento:* ${p.pagamento}\n` +
      `📍 *${p.modo === "retirada" ? "Retirada" : "Entrega"}:* ${endStr || "a confirmar"}\n` +
      `🕒 *Feito em:* ${new Date(p.created_at).toLocaleString("pt-BR")}\n` +
      `⏱️ *Previsão:* ${previsao}\n` +
      `👨‍🍳 *Status atual:* ${STATUS_LBL[p.status] || p.status}`;
    window.open(`https://wa.me/55${digits}?text=${encodeURIComponent(msg)}`, "_blank");
  };

  const save = async () => {
    if (!nome.trim() || !tel.trim()) return toast.error("Informe nome e WhatsApp");
    setSaving(true);
    try {
      const profile: CustomerProfile = { nome, tel, endereco };
      const { error } = await supabase.auth.updateUser({ data: { full_name: nome, phone: tel, food_profile: profile } });
      if (error) throw error;
      try {
        await supabase.functions.invoke("food-upsert-customer", {
          body: { store_id: store.id, email: user?.email, nome, tel, endereco },
        });
      } catch {}
      toast.success("Dados atualizados");
    } catch (e: any) {
      toast.error(e.message || "Falha ao salvar");
    } finally { setSaving(false); }
  };

  const logout = async () => { await supabase.auth.signOut(); onClose(); toast.success("Você saiu"); };

  const menu = [
    { key: "dados" as const, label: "Meus dados", icon: User },
    { key: "pedidos" as const, label: "Meus pedidos", icon: ShoppingBag },
  ];

  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
      <SheetContent side="right" className="w-full sm:max-w-2xl p-0 flex flex-col sm:flex-row">
        <aside className="hidden sm:flex w-52 border-r bg-neutral-50 p-3 flex-col shrink-0">
          <div className="px-2 py-3 border-b mb-2">
            <p className="text-xs text-neutral-500">Conectado</p>
            <p className="text-sm font-semibold truncate">{user?.email ?? "-"}</p>
          </div>
          {menu.map((m) => (
            <button key={m.key} onClick={() => setTab(m.key)}
              className={cn("flex items-center gap-2 px-3 py-2 rounded-md text-sm text-left transition",
                tab === m.key ? "font-semibold text-white" : "hover:bg-neutral-200 text-neutral-700")}
              style={tab === m.key ? { background: primary } : {}}>
              <m.icon className="h-4 w-4" />
              {m.label}
            </button>
          ))}
          <div className="mt-auto pt-3 border-t">
            <button onClick={logout} className="w-full text-left px-3 py-2 rounded-md text-sm text-red-600 hover:bg-red-50">
              Sair da conta
            </button>
          </div>
        </aside>

        {/* Mobile top bar */}
        <div className="sm:hidden border-b bg-neutral-50 px-3 pt-3 pb-2 shrink-0">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] text-neutral-500">Conectado como</p>
              <p className="text-sm font-semibold truncate">{user?.email ?? "-"}</p>
            </div>
            <button onClick={logout} className="text-xs text-red-600 font-medium shrink-0 px-2 py-1">
              Sair
            </button>
          </div>

          <div className="mt-2 flex gap-2">
            {menu.map((m) => (
              <button key={m.key} onClick={() => setTab(m.key)}
                className={cn("flex-1 flex items-center justify-center gap-1.5 px-2 py-2 rounded-md text-xs transition",
                  tab === m.key ? "font-semibold text-white" : "bg-white border text-neutral-700")}
                style={tab === m.key ? { background: primary } : {}}>
                <m.icon className="h-3.5 w-3.5" />
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          <SheetHeader className="mb-4">
            <SheetTitle className="text-base sm:text-lg">{tab === "dados" ? "Meus dados" : "Meus pedidos"}</SheetTitle>
          </SheetHeader>


          {tab === "dados" && (
            <div className="space-y-3">
              <div><Label className="text-xs">Nome completo *</Label><Input value={nome} onChange={(e) => setNome(e.target.value)} /></div>
              <div><Label className="text-xs">WhatsApp *</Label><Input value={tel} onChange={(e) => setTel(e.target.value)} /></div>
              <div className="border-t pt-3 space-y-2">
                <p className="text-xs font-semibold text-neutral-700">Endereço</p>
                <div className="grid grid-cols-3 gap-2">
                  <div><Label className="text-xs">CEP</Label><Input value={endereco.cep} onChange={(e) => setEndereco({ ...endereco, cep: e.target.value })} /></div>
                  <div className="col-span-2"><Label className="text-xs">Rua</Label><Input value={endereco.rua} onChange={(e) => setEndereco({ ...endereco, rua: e.target.value })} /></div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div><Label className="text-xs">Nº</Label><Input value={endereco.numero} onChange={(e) => setEndereco({ ...endereco, numero: e.target.value })} /></div>
                  <div className="col-span-2">
                    <Label className="text-xs">Bairro</Label>
                    {useZoneSelect ? (
                      <select className="w-full h-9 rounded border px-2 text-sm bg-background"
                        value={(zones ?? []).some((z: any) => z.bairro === endereco.bairro) ? endereco.bairro : ""}
                        onChange={(e) => setEndereco({ ...endereco, bairro: e.target.value })}>
                        <option value="">Selecione…</option>
                        {(zones ?? []).map((z: any) => <option key={z.id} value={z.bairro}>{z.bairro}</option>)}
                      </select>
                    ) : (
                      <Input value={endereco.bairro} onChange={(e) => setEndereco({ ...endereco, bairro: e.target.value })} />
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2"><Label className="text-xs">Cidade</Label><Input value={endereco.cidade} onChange={(e) => setEndereco({ ...endereco, cidade: e.target.value })} /></div>
                  <div><Label className="text-xs">UF</Label><Input value={endereco.uf} maxLength={2} onChange={(e) => setEndereco({ ...endereco, uf: e.target.value.toUpperCase() })} /></div>
                </div>
                <div><Label className="text-xs">Complemento</Label><Input value={endereco.complemento} onChange={(e) => setEndereco({ ...endereco, complemento: e.target.value })} /></div>
                <div><Label className="text-xs">Referência</Label><Input value={endereco.referencia} onChange={(e) => setEndereco({ ...endereco, referencia: e.target.value })} /></div>
              </div>
              <Button className="w-full h-11" style={{ background: primary }} onClick={save} disabled={saving}>
                {saving ? "Salvando…" : "Salvar alterações"}
              </Button>
            </div>
          )}

          {tab === "pedidos" && (
            <div className="space-y-2">
              {!tel && <p className="text-sm text-neutral-500">Preencha seu WhatsApp em "Meus dados" para ver seu histórico.</p>}
              {tel && !pedidos?.length && <p className="text-sm text-neutral-500 py-8 text-center">Você ainda não fez pedidos.</p>}
              {pedidos?.map((p: any) => (
                <div key={p.id} className="rounded-lg border bg-white p-3 hover:shadow-md transition">
                  <button onClick={() => { onClose(); navigate(`/food/${store.slug}/pedido/${p.id}`); }}
                    className="w-full text-left flex items-center justify-between">
                    <div>
                      <p className="font-semibold text-sm">Pedido #{String(p.numero).padStart(4, "0")}</p>
                      <p className="text-xs text-neutral-500">
                        {new Date(p.created_at).toLocaleString("pt-BR")} · <span className="capitalize">{p.modo}</span>
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold" style={{ color: primary }}>{money(Number(p.total))}</p>
                      <Badge variant="secondary" className="text-[10px] capitalize">{p.status?.replace("_", " ")}</Badge>
                    </div>
                  </button>
                  {p.status !== "cancelado" && (
                    <button
                      type="button"
                      onClick={() => sendWhats(p)}
                      className="mt-2 w-full h-9 rounded-md inline-flex items-center justify-center gap-2 text-white text-xs font-medium"
                      style={{ background: "#25D366" }}
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      Falar no WhatsApp sobre este pedido
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
