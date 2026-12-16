import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { deviceHash, isDeviceToken, trustedUntil } from "../_shared/trusted-device.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

async function sha256(value: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

const MAX_ATTEMPTS = 5;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const body = await req.json().catch(() => ({}));
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const code = typeof body?.code === "string" ? body.code.replace(/\D/g, "") : "";
    const rememberToken = body?.rememberDevice === true && isDeviceToken(body?.deviceToken) ? body.deviceToken : null;

    if (!email || code.length !== 6) {
      return json({ error: "Código inválido." }, 400);
    }

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: record } = await admin
      .from("login_verification_codes")
      .select("id, code_hash, expires_at, attempts, consumed_at")
      .eq("email", email)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!record) {
      return json({ error: "Código não encontrado. Solicite um novo código." }, 400);
    }

    // Idempotência: se o mesmo código foi consumido há menos de 2 minutos
    // (ex.: clique/envio duplicado), gera um novo token em vez de falhar.
    const consumedRecently =
      record.consumed_at && Date.now() - new Date(record.consumed_at).getTime() < 2 * 60 * 1000;

    if (record.consumed_at && !consumedRecently) {
      return json({ error: "Código já utilizado. Solicite um novo código." }, 400);
    }

    if (new Date(record.expires_at).getTime() < Date.now()) {
      return json({ error: "Código expirado. Solicite um novo código." }, 400);
    }

    if (record.attempts >= MAX_ATTEMPTS) {
      return json({ error: "Muitas tentativas incorretas. Solicite um novo código." }, 429);
    }

    const codeHash = await sha256(`${email}:${code}`);
    if (codeHash !== record.code_hash) {
      await admin
        .from("login_verification_codes")
        .update({ attempts: record.attempts + 1 })
        .eq("id", record.id);
      const left = MAX_ATTEMPTS - (record.attempts + 1);
      return json(
        {
          error:
            left > 0
              ? `Código incorreto. Você ainda tem ${left} tentativa(s).`
              : "Código incorreto. Solicite um novo código.",
        },
        400,
      );
    }

    await admin
      .from("login_verification_codes")
      .update({ consumed_at: new Date().toISOString() })
      .eq("id", record.id);

    const { data: link, error: linkError } = await admin.auth.admin.generateLink({
      type: "magiclink",
      email,
    });

    const tokenHash = link?.properties?.hashed_token;
    if (linkError || !tokenHash) {
      console.error("generateLink error:", linkError);
      return json({ error: "Não foi possível concluir o acesso." }, 500);
    }

    // Código conferido: autoriza esta máquina por 1 ano, se o usuário pediu.
    let deviceRemembered = false;
    if (rememberToken) {
      const now = new Date();
      const { error: rememberError } = await admin.from("user_trusted_devices").upsert(
        {
          email,
          device_hash: await deviceHash(rememberToken),
          user_agent: req.headers.get("user-agent")?.slice(0, 400) ?? null,
          last_used_at: now.toISOString(),
          expires_at: trustedUntil(now).toISOString(),
        },
        { onConflict: "email,device_hash" },
      );
      if (rememberError) console.error("remember device error:", rememberError.message);
      else deviceRemembered = true;
    }

    return json({ success: true, tokenHash, deviceRemembered });
  } catch (err) {
    console.error("login-2fa-verify error:", err);
    return json({ error: "Erro inesperado ao validar o código." }, 500);
  }
});
