import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    const now = new Date();
    const anoMes = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

    // Try to insert; unique constraint on ano_mes prevents duplicates
    const { data, error } = await supabase
      .from("competences")
      .upsert({ ano_mes: anoMes, status: "aberta" }, { onConflict: "ano_mes", ignoreDuplicates: true })
      .select("id, ano_mes")
      .maybeSingle();

    return new Response(
      JSON.stringify({ success: true, competence: anoMes, data }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return new Response(
      JSON.stringify({ success: false, error: message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
