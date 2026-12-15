import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.7.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    const { tenant_id } = await req.json();
    if (!tenant_id) {
      return new Response(JSON.stringify({ error: "tenant_id required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: settings } = await supabase
      .from("fiscal_settings")
      .select("spedy_api_key, spedy_api_key_sandbox, spedy_api_key_production, environment, webhook_id_spedy")
      .eq("tenant_id", tenant_id)
      .single();
    const isProd = settings?.environment === "production";
    const apiKey = (isProd ? settings?.spedy_api_key_production : settings?.spedy_api_key_sandbox) || settings?.spedy_api_key;
    if (!apiKey) {
      return new Response(JSON.stringify({ error: `Spedy API key (${isProd ? "produção" : "sandbox"}) não configurada` }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const baseUrl = isProd
      ? "https://api.spedy.com.br/v1" : "https://sandbox-api.spedy.com.br/v1";

    const webhookUrl = `${Deno.env.get("SUPABASE_URL")}/functions/v1/spedy-webhook`;

    // If we already have a webhook id, just try to enable it
    if (settings!.webhook_id_spedy) {
      const enableRes = await fetch(`${baseUrl}/webhooks/${settings!.webhook_id_spedy}/enable`, {
        method: "PUT",
        headers: { "X-Api-Key": apiKey },
      });
      if (enableRes.ok) {
        return new Response(JSON.stringify({ webhook_id: settings!.webhook_id_spedy, action: "enabled" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // Create new webhook
    const createRes = await fetch(`${baseUrl}/webhooks`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Api-Key": apiKey },

      body: JSON.stringify({ event: "invoice.status_changed", url: webhookUrl }),
    });
    const createData = await createRes.json();
    if (!createRes.ok) {
      return new Response(JSON.stringify({ error: "Spedy webhook create failed", details: createData }), {
        status: createRes.status, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    await supabase.from("fiscal_settings")
      .update({ webhook_id_spedy: createData.id, webhook_url: webhookUrl })
      .eq("tenant_id", tenant_id);

    return new Response(JSON.stringify({ webhook_id: createData.id, action: "created" }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
