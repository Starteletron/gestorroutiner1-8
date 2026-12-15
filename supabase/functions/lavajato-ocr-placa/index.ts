import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const normalize = (s: string) => (s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");

const isValidPlaca = (p: string) =>
  /^[A-Z]{3}[0-9]{4}$/.test(p) || /^[A-Z]{3}[0-9][A-Z][0-9]{2}$/.test(p);

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return json({ error: "Não autorizado" }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const jwtClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: claims, error: claimsError } = await jwtClient.auth.getClaims(
      authHeader.replace("Bearer ", ""),
    );
    if (claimsError || !claims?.claims?.sub) return json({ error: "Token inválido" }, 401);

    const body = await req.json().catch(() => ({}));
    const image = typeof body?.image === "string" ? body.image : "";
    if (!image || image.length > 12_000_000) return json({ error: "Imagem inválida" }, 400);

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) return json({ error: "LOVABLE_API_KEY não configurada" }, 500);

    const prompt = `Você é um leitor de placas de veículos brasileiros.
Extraia APENAS a placa visível na imagem.
Formatos válidos: antigo ABC1234 (3 letras + 4 números) ou Mercosul ABC1D23 (3 letras, 1 número, 1 letra, 2 números).
Responda somente em JSON, sem texto extra:
{"placa":"ABC1D23","confianca":0.0}
Se não conseguir ler com segurança, use {"placa":"","confianca":0}.`;

    const resp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "google/gemini-3.7-flash",
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: prompt },
              { type: "image_url", image_url: { url: image } },
            ],
          },
        ],
      }),
    });

    if (resp.status === 429) return json({ error: "Muitas requisições, tente novamente em instantes." }, 429);
    if (resp.status === 402) return json({ error: "Créditos de IA esgotados." }, 402);
    if (!resp.ok) {
      const t = await resp.text();
      console.error("AI gateway error", resp.status, t);
      return json({ error: "Falha ao processar a imagem" }, 500);
    }

    const data = await resp.json();
    const raw: string = data?.choices?.[0]?.message?.content ?? "";
    let placa = "";
    let confianca = 0;
    try {
      const match = raw.match(/\{[\s\S]*\}/);
      const parsed = match ? JSON.parse(match[0]) : {};
      placa = normalize(String(parsed.placa || ""));
      confianca = Number(parsed.confianca) || 0;
    } catch (_) {
      placa = normalize(raw);
    }

    if (!isValidPlaca(placa)) {
      return json({ placa: placa || null, confianca, valida: false, raw });
    }

    return json({ placa, confianca, valida: true });
  } catch (e) {
    console.error("lavajato-ocr-placa error", e);
    return json({ error: (e as Error).message || "Erro inesperado" }, 500);
  }
});
