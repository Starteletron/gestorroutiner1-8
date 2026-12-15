import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

interface OrderItemIn {
  product_id: string;
  qtd: number;
  observacoes?: string;
  addons?: { group_id: string; option_id: string }[];
}
interface Payload {
  store_id: string;
  cliente_nome: string;
  cliente_telefone: string;
  modo: "retirada" | "delivery";
  endereco?: {
    cep?: string; rua?: string; numero?: string; bairro?: string;
    cidade?: string; uf?: string; complemento?: string; referencia?: string;
  };
  pagamento: "dinheiro" | "pix" | "cartao_maquininha";
  troco_para?: number;
  observacoes?: string;
  items: OrderItemIn[];
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const body = (await req.json()) as Payload;
    if (!body?.store_id || !body?.cliente_nome || !body?.cliente_telefone
      || !body?.modo || !body?.pagamento || !Array.isArray(body.items) || body.items.length === 0) {
      return json({ error: "Dados obrigatórios ausentes" }, 400);
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false } }
    );

    // Load store
    const { data: store, error: storeErr } = await supabase
      .from("food_stores").select("*").eq("id", body.store_id).eq("ativo", true).maybeSingle();
    if (storeErr || !store) return json({ error: "Loja não encontrada" }, 404);

    if (body.modo === "retirada" && !store.aceita_retirada) return json({ error: "Retirada não disponível" }, 400);
    if (body.modo === "delivery" && !store.aceita_delivery) return json({ error: "Delivery não disponível" }, 400);
    if (!store.pagamentos_aceitos?.includes(body.pagamento)) return json({ error: "Pagamento não aceito" }, 400);

    // Load products
    const productIds = [...new Set(body.items.map((i) => i.product_id))];
    const { data: products } = await supabase
      .from("products").select("id, name, price, food_visivel").in("id", productIds);
    const prodMap = new Map((products ?? []).map((p) => [p.id, p]));

    // Load addon options for pricing
    const addonOptionIds = body.items.flatMap((i) => i.addons?.map((a) => a.option_id) ?? []);
    const { data: opts } = addonOptionIds.length
      ? await supabase.from("food_addon_options").select("id, nome, preco_extra, group_id").in("id", addonOptionIds)
      : { data: [] as any[] };
    const optMap = new Map((opts ?? []).map((o) => [o.id, o]));

    // Compute totals
    let subtotal = 0;
    const itemsToInsert = body.items.map((i) => {
      const p = prodMap.get(i.product_id);
      if (!p || !p.food_visivel) throw new Error(`Produto indisponível`);
      const addons = (i.addons ?? []).map((a) => {
        const o = optMap.get(a.option_id);
        if (!o) throw new Error("Adicional inválido");
        return { group_id: a.group_id, option_id: a.option_id, nome: o.nome, preco: Number(o.preco_extra) || 0 };
      });
      const addonsTotal = addons.reduce((s, a) => s + a.preco, 0);
      const unit = Number(p.price) + addonsTotal;
      const qtd = Math.max(1, Number(i.qtd) || 1);
      subtotal += unit * qtd;
      return {
        product_id: p.id,
        nome_snapshot: p.name,
        preco_unit: unit,
        qtd,
        observacoes: i.observacoes ?? null,
        addons,
      };
    });

    // Delivery fee
    let taxa_entrega = 0;
    if (body.modo === "delivery") {
      if (!body.endereco?.bairro && store.regra_entrega === "bairro") {
        return json({ error: "Bairro obrigatório para delivery" }, 400);
      }
      if (store.regra_entrega === "bairro") {
        const { data: zone } = await supabase
          .from("food_delivery_zones").select("taxa").eq("store_id", store.id)
          .eq("ativo", true).ilike("bairro", body.endereco!.bairro!).maybeSingle();
        if (!zone) return json({ error: "Não entregamos nesse bairro" }, 400);
        taxa_entrega = Number(zone.taxa);
      } else if (store.regra_entrega === "raio") {
        taxa_entrega = Number(store.taxa_por_km || 0) * 2; // simplificação: distância indisponível sem geocoding
      }
    }

    if (Number(store.pedido_minimo || 0) > subtotal) {
      return json({ error: `Pedido mínimo de R$ ${Number(store.pedido_minimo).toFixed(2)}` }, 400);
    }

    const total = subtotal + taxa_entrega;

    const { data: order, error: orderErr } = await supabase
      .from("food_orders").insert({
        store_id: store.id,
        cliente_nome: body.cliente_nome,
        cliente_telefone: String(body.cliente_telefone || "").replace(/\D/g, ""),
        modo: body.modo,
        endereco: body.modo === "delivery" ? body.endereco : null,
        taxa_entrega,
        subtotal,
        total,
        pagamento: body.pagamento,
        troco_para: body.troco_para ?? null,
        observacoes: body.observacoes ?? null,
        status: "recebido",
      }).select("id, numero").single();
    if (orderErr || !order) return json({ error: orderErr?.message || "Erro ao criar pedido" }, 500);

    const { error: itemsErr } = await supabase
      .from("food_order_items").insert(itemsToInsert.map((i) => ({ ...i, order_id: order.id })));
    if (itemsErr) {
      await supabase.from("food_orders").delete().eq("id", order.id);
      return json({ error: itemsErr.message }, 500);
    }

    return json({ order_id: order.id, numero: order.numero, total, taxa_entrega, subtotal });
  } catch (e: any) {
    return json({ error: e?.message || "Erro inesperado" }, 500);
  }
});

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status, headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
