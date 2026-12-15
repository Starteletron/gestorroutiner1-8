import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const { store_id, email, nome, tel, endereco } = await req.json();
    if (!store_id || !email || !nome) return json({ error: "Dados obrigatórios ausentes" }, 400);

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false } }
    );

    const { data: store, error: storeErr } = await supabase
      .from("food_stores").select("company_id").eq("id", store_id).maybeSingle();
    if (storeErr || !store) return json({ error: "Loja não encontrada" }, 404);

    const payload: Record<string, unknown> = {
      company_id: store.company_id,
      nome,
      email,
      telefone: tel ?? null,
      categoria: "cliente final",
      endereco_cep: endereco?.cep ?? null,
      endereco_rua: endereco?.rua ?? null,
      endereco_numero: endereco?.numero ?? null,
      endereco_complemento: endereco?.complemento ?? null,
      endereco_bairro: endereco?.bairro ?? null,
      endereco_cidade: endereco?.cidade ?? null,
      endereco_uf: endereco?.uf ?? null,
      ativo: true,
    };

    const { data: existing } = await supabase
      .from("pdv_customers").select("id")
      .eq("company_id", store.company_id).eq("email", email).maybeSingle();

    if (existing?.id) {
      const { error } = await supabase.from("pdv_customers").update(payload).eq("id", existing.id);
      if (error) return json({ error: error.message }, 500);
      return json({ ok: true, id: existing.id, updated: true });
    }
    const { data: inserted, error } = await supabase
      .from("pdv_customers").insert(payload).select("id").maybeSingle();
    if (error) return json({ error: error.message }, 500);
    return json({ ok: true, id: inserted?.id, created: true });
  } catch (e: any) {
    return json({ error: e?.message || "Erro inesperado" }, 500);
  }
});

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status, headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
