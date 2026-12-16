import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { deviceHash, isDeviceToken, isStillTrusted } from "../_shared/trusted-device.ts";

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

function buildEmailHtml(code: string) {
  return `<!DOCTYPE html>
<html lang="pt-BR">
  <body style="margin:0;padding:0;background:#f4f6f8;font-family:Arial,Helvetica,sans-serif;">
    <div style="max-width:520px;margin:0 auto;padding:32px 24px;background:#ffffff;">
      <div style="border-bottom:1px solid #e5e7eb;padding-bottom:16px;margin-bottom:24px;">
        <span style="font-size:18px;font-weight:700;color:#0a1628;">Gestor </span>
        <span style="font-size:18px;font-weight:700;color:#0ea5e9;">Routiner</span>
      </div>
      <h1 style="font-size:18px;color:#0a1628;margin:0 0 8px;">Código de verificação</h1>
      <p style="font-size:14px;color:#4b5563;line-height:22px;margin:0 0 20px;">
        Use o código abaixo para concluir seu acesso ao sistema.
      </p>
      <div style="text-align:center;background:#0a1628;padding:20px;margin-bottom:20px;">
        <span style="font-size:34px;letter-spacing:10px;color:#ffffff;font-weight:700;">${code}</span>
      </div>
      <p style="font-size:13px;color:#6b7280;line-height:20px;margin:0 0 8px;">
        O código é válido por 10 minutos e só pode ser usado uma vez.
      </p>
      <p style="font-size:13px;color:#6b7280;line-height:20px;margin:0;">
        Se você não tentou entrar no Gestor Routiner, ignore este e-mail e mantenha sua senha em segurança.
      </p>
      <p style="font-size:11px;color:#9ca3af;margin-top:28px;">© ${new Date().getFullYear()} Gestor Routiner</p>
    </div>
  </body>
</html>`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const resendKey = Deno.env.get("RESEND_API_KEY");

    if (!resendKey) {
      return json({ error: "Serviço de e-mail não configurado." }, 500);
    }

    const body = await req.json().catch(() => ({}));
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body?.password === "string" ? body.password : "";
    const deviceToken = isDeviceToken(body?.deviceToken) ? body.deviceToken : null;

    if (!email || !email.includes("@") || email.length > 255 || !password) {
      return json({ error: "E-mail ou senha inválidos." }, 400);
    }

    // 1) Valida credenciais sem manter sessão
    const anonClient = createClient(supabaseUrl, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: signIn, error: signInError } = await anonClient.auth.signInWithPassword({
      email,
      password,
    });

    if (signInError || !signIn?.user) {
      return json({ error: "E-mail ou senha incorretos." }, 401);
    }
    await anonClient.auth.signOut();

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: profile } = await admin
      .from("profiles")
      .select("company_id, user_type")
      .eq("id", signIn.user.id)
      .maybeSingle();

    const { data: membershipsByUser, error: membershipsByUserError } = await admin
      .from("company_members")
      .select("id, company_id, login_2fa_required, login_2fa_copy_admin, login_2fa_admin_email")
      .eq("user_id", signIn.user.id)
      .eq("status", "ativo");

    const { data: membershipsByEmail, error: membershipsByEmailError } = await admin
      .from("company_members")
      .select("id, company_id, login_2fa_required, login_2fa_copy_admin, login_2fa_admin_email")
      .ilike("email", email)
      .eq("status", "ativo");

    if (membershipsByUserError || membershipsByEmailError) {
      console.error("2fa membership lookup error:", membershipsByUserError || membershipsByEmailError);
      return json({ error: "Não foi possível verificar a segurança deste acesso." }, 500);
    }

    // Unifica vínculos atuais e legados. Uma configuração explicitamente desativada
    // deve ser respeitada mesmo quando existir uma linha antiga duplicada por e-mail.
    const membershipsById = new Map<string, NonNullable<typeof membershipsByUser>[number]>();
    for (const membership of [...(membershipsByEmail ?? []), ...(membershipsByUser ?? [])]) {
      membershipsById.set(membership.id, membership);
    }
    const activeMemberships = Array.from(membershipsById.values());

    const canSkipTwoFactor =
      profile?.user_type === "external" &&
      !!activeMemberships?.length &&
      activeMemberships.some((membership) => membership.login_2fa_required === false);

    if (canSkipTwoFactor) {
      const { data: link, error: linkError } = await admin.auth.admin.generateLink({ type: "magiclink", email });
      const tokenHash = link?.properties?.hashed_token;
      if (linkError || !tokenHash) {
        console.error("generate direct login link error:", linkError);
        return json({ error: "Não foi possível concluir o acesso." }, 500);
      }
      return json({ success: true, requiresTwoFactor: false, tokenHash });
    }

    // Máquina já autorizada por este usuário: a senha foi conferida acima, então dispensa o código.
    if (deviceToken) {
      const hash = await deviceHash(deviceToken);
      const { data: trusted, error: trustedError } = await admin
        .from("user_trusted_devices")
        .select("id, expires_at")
        .eq("email", email)
        .eq("device_hash", hash)
        .maybeSingle();
      if (trustedError) console.error("trusted device lookup error:", trustedError.message);
      if (trusted && isStillTrusted(trusted.expires_at)) {
        const { data: link, error: linkError } = await admin.auth.admin.generateLink({ type: "magiclink", email });
        const tokenHash = link?.properties?.hashed_token;
        if (linkError || !tokenHash) {
          console.error("generate trusted login link error:", linkError);
          return json({ error: "Não foi possível concluir o acesso." }, 500);
        }
        await admin
          .from("user_trusted_devices")
          .update({ last_used_at: new Date().toISOString(), user_agent: req.headers.get("user-agent")?.slice(0, 400) ?? null })
          .eq("id", trusted.id);
        return json({ success: true, requiresTwoFactor: false, trustedDevice: true, tokenHash });
      }
    }

    // 2) Rate limit simples: 1 código por minuto por e-mail
    const { data: recent } = await admin
      .from("login_verification_codes")
      .select("created_at")
      .eq("email", email)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (recent?.created_at) {
      const elapsed = (Date.now() - new Date(recent.created_at).getTime()) / 1000;
      if (elapsed < 30) {
        return json(
          { error: "Aguarde alguns segundos antes de solicitar um novo código.", retryAfter: Math.ceil(30 - elapsed) },

          429,
        );
      }
    }

    // 3) Gera e grava o código
    const code = String(Math.floor(100000 + Math.random() * 900000));
    const codeHash = await sha256(`${email}:${code}`);

    await admin.from("login_verification_codes").delete().eq("email", email);

    const { error: insertError } = await admin.from("login_verification_codes").insert({
      email,
      code_hash: codeHash,
      expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
    });

    if (insertError) {
      console.error("insert code error:", insertError);
      return json({ error: "Não foi possível gerar o código." }, 500);
    }

    // 4) Descobre se a empresa do usuário pede cópia do código para o admin
    const recipients = [email];
    try {
      const companyIds = new Set<string>();

      if (profile?.company_id) companyIds.add(profile.company_id);

      const addRecipient = (value: unknown) => {
        const target = String(value ?? "").trim().toLowerCase();
        if (!target || !target.includes("@")) return false;
        if (recipients.some((r) => r.toLowerCase() === target)) return false;
        recipients.push(target);
        return true;
      };

      const copyCompanyIds = new Set<string>();
      for (const m of activeMemberships ?? []) {
        if (m?.company_id) companyIds.add(m.company_id);
        if (m?.login_2fa_copy_admin) {
          // Sem e-mail configurado, a cópia cai no e-mail da empresa.
          if (!addRecipient(m?.login_2fa_admin_email) && m?.company_id) {
            copyCompanyIds.add(m.company_id);
          }
        }
      }

      if (companyIds.size > 0) {
        const { data: companies } = await admin
          .from("companies")
          .select("id, email, login_2fa_copy_admin, login_2fa_admin_email")
          .in("id", Array.from(companyIds));

        for (const c of companies ?? []) {
          const wantsCopy = !!c?.login_2fa_copy_admin || copyCompanyIds.has(c?.id);
          if (!wantsCopy) continue;
          if (!addRecipient(c?.login_2fa_admin_email)) addRecipient(c?.email);
        }
      }

      console.log("2fa recipients:", recipients.length);
    } catch (copyErr) {
      console.error("2fa admin copy lookup error:", copyErr);
    }

    // 5) Envia pelo Resend
    const resendResponse = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${resendKey}`,
      },
      body: JSON.stringify({
        from: "Gestor Routiner <noreply@gestorroutiner.com>",
        to: recipients,
        subject: `${code} é o seu código de acesso`,
        html: buildEmailHtml(code),
      }),
    });


    if (!resendResponse.ok) {
      const details = await resendResponse.text();
      console.error("Resend error:", resendResponse.status, details);
      return json({ error: "Não foi possível enviar o e-mail com o código." }, 502);
    }

    return json({ success: true, requiresTwoFactor: true, expiresInSeconds: 600 });
  } catch (err) {
    console.error("login-2fa-request error:", err);
    return json({ error: "Erro inesperado ao solicitar o código." }, 500);
  }
});
