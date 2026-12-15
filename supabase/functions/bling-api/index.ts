import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );

    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      console.error("Auth error:", userError?.message);
      return jsonResponse({ error: "Unauthorized" }, 401);
    }

    const body = await req.json();
    const { action, company_id, client_id, client_secret, auth_code, redirect_uri } = body;

    if (!action || !company_id) {
      return jsonResponse({ error: "action and company_id are required" }, 400);
    }

    const serviceClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // ── TEST: validate credentials by attempting a token request ──
    // Bling v3 uses authorization_code grant. We send a dummy code to check
    // if the Basic auth (client_id:client_secret) is accepted.
    // 401 = invalid credentials; other errors = credentials OK but no valid code.
    if (action === "test") {
      if (!client_id || !client_secret) {
        return jsonResponse({ success: false, error: "client_id and client_secret are required" }, 400);
      }

      const credentials = btoa(`${client_id}:${client_secret}`);

      try {
        const tokenResponse = await fetch("https://www.bling.com.br/Api/v3/oauth/token", {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            Authorization: `Basic ${credentials}`,
          },
          body: "grant_type=authorization_code&code=test_validation",
        });

        const status = tokenResponse.status;
        const tokenText = await tokenResponse.text();

        // 401 = invalid client credentials
        if (status === 401) {
          await serviceClient.from("bling_integrations").upsert(
            {
              company_id,
              client_id,
              client_secret,
              is_active: false,
              last_test_at: new Date().toISOString(),
              last_test_status: "error",
              updated_at: new Date().toISOString(),
            },
            { onConflict: "company_id" }
          );
          return jsonResponse({ success: false, error: "Credenciais inválidas. Verifique o Client ID e Client Secret." });
        }

        // Any other response means the credentials were accepted by Bling
        // (the request fails because the code is invalid, but auth passed)
        await serviceClient.from("bling_integrations").upsert(
          {
            company_id,
            client_id,
            client_secret,
            is_active: true,
            last_test_at: new Date().toISOString(),
            last_test_status: "success",
            updated_at: new Date().toISOString(),
          },
          { onConflict: "company_id" }
        );

        return jsonResponse({
          success: true,
          message: "Credenciais válidas! Conexão com o Bling verificada com sucesso.",
        });
      } catch (fetchError) {
        return jsonResponse(
          { success: false, error: "Não foi possível conectar à API do Bling. Verifique sua conexão." },
          500
        );
      }
    }

    // ── AUTHORIZE: exchange authorization code for tokens ──
    if (action === "authorize") {
      if (!auth_code) {
        return jsonResponse({ success: false, error: "auth_code is required" }, 400);
      }

      // Get stored credentials
      const { data: integration } = await serviceClient
        .from("bling_integrations")
        .select("client_id, client_secret")
        .eq("company_id", company_id)
        .maybeSingle();

      if (!integration?.client_id || !integration?.client_secret) {
        return jsonResponse({ success: false, error: "Credenciais não configuradas." }, 400);
      }

      const credentials = btoa(`${integration.client_id}:${integration.client_secret}`);

      const tokenResponse = await fetch("https://www.bling.com.br/Api/v3/oauth/token", {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Authorization: `Basic ${credentials}`,
        },
        body: `grant_type=authorization_code&code=${encodeURIComponent(auth_code)}`,
      });

      const tokenData = await tokenResponse.json();

      if (tokenResponse.ok && tokenData.access_token) {
        await serviceClient.from("bling_integrations").update({
          access_token: tokenData.access_token,
          refresh_token: tokenData.refresh_token || null,
          token_expires_at: tokenData.expires_in
            ? new Date(Date.now() + tokenData.expires_in * 1000).toISOString()
            : null,
          is_active: true,
          last_test_status: "success",
          updated_at: new Date().toISOString(),
        }).eq("company_id", company_id);

        return jsonResponse({ success: true, message: "Token obtido com sucesso!" });
      }

      return jsonResponse({
        success: false,
        error: tokenData.error_description || tokenData.error || "Falha ao obter token.",
      });
    }

    // ── REFRESH: renew expired token ──
    if (action === "refresh") {
      const { data: integration } = await serviceClient
        .from("bling_integrations")
        .select("client_id, client_secret, refresh_token")
        .eq("company_id", company_id)
        .maybeSingle();

      if (!integration?.refresh_token) {
        return jsonResponse({ success: false, error: "Refresh token não disponível." }, 400);
      }

      const credentials = btoa(`${integration.client_id}:${integration.client_secret}`);

      const tokenResponse = await fetch("https://www.bling.com.br/Api/v3/oauth/token", {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Authorization: `Basic ${credentials}`,
        },
        body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(integration.refresh_token)}`,
      });

      const tokenData = await tokenResponse.json();

      if (tokenResponse.ok && tokenData.access_token) {
        await serviceClient.from("bling_integrations").update({
          access_token: tokenData.access_token,
          refresh_token: tokenData.refresh_token || integration.refresh_token,
          token_expires_at: tokenData.expires_in
            ? new Date(Date.now() + tokenData.expires_in * 1000).toISOString()
            : null,
          updated_at: new Date().toISOString(),
        }).eq("company_id", company_id);

        return jsonResponse({ success: true, message: "Token renovado com sucesso!" });
      }

      return jsonResponse({
        success: false,
        error: tokenData.error_description || "Falha ao renovar token.",
      });
    }

    // ── SAVE: persist credentials without testing ──
    if (action === "save") {
      const { error } = await serviceClient.from("bling_integrations").upsert(
        {
          company_id,
          client_id: client_id || null,
          client_secret: client_secret || null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "company_id" }
      );

      if (error) {
        return jsonResponse({ success: false, error: error.message }, 500);
      }
      return jsonResponse({ success: true, message: "Credenciais salvas com sucesso." });
    }

    // ── DISCONNECT ──
    if (action === "disconnect") {
      await serviceClient.from("bling_integrations").update({
        access_token: null,
        refresh_token: null,
        token_expires_at: null,
        is_active: false,
        last_test_status: null,
        updated_at: new Date().toISOString(),
      }).eq("company_id", company_id);

      return jsonResponse({ success: true, message: "Integração desconectada." });
    }

    // ── EMIT_NFE: create NF-e in Bling and optionally send ──
    if (action === "emit_nfe") {
      const { nfe_data, auto_send } = body;
      if (!nfe_data) {
        return jsonResponse({ success: false, error: "nfe_data is required" }, 400);
      }

      // Get stored tokens
      const { data: integration } = await serviceClient
        .from("bling_integrations")
        .select("access_token, refresh_token, client_id, client_secret, token_expires_at")
        .eq("company_id", company_id)
        .maybeSingle();

      if (!integration?.access_token) {
        return jsonResponse({ success: false, error: "Token de acesso não disponível. Autorize a integração primeiro." }, 400);
      }

      // Check if token is expired and refresh if needed
      let accessToken = integration.access_token;
      if (integration.token_expires_at && new Date(integration.token_expires_at) <= new Date()) {
        if (!integration.refresh_token) {
          return jsonResponse({ success: false, error: "Token expirado e refresh token não disponível." }, 401);
        }
        const credentials = btoa(`${integration.client_id}:${integration.client_secret}`);
        const refreshResponse = await fetch("https://www.bling.com.br/Api/v3/oauth/token", {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            Authorization: `Basic ${credentials}`,
          },
          body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(integration.refresh_token)}`,
        });
        const refreshData = await refreshResponse.json();
        if (refreshResponse.ok && refreshData.access_token) {
          accessToken = refreshData.access_token;
          await serviceClient.from("bling_integrations").update({
            access_token: refreshData.access_token,
            refresh_token: refreshData.refresh_token || integration.refresh_token,
            token_expires_at: refreshData.expires_in
              ? new Date(Date.now() + refreshData.expires_in * 1000).toISOString()
              : null,
            updated_at: new Date().toISOString(),
          }).eq("company_id", company_id);
        } else {
          return jsonResponse({ success: false, error: "Falha ao renovar token. Reautorize a integração." }, 401);
        }
      }

      // Create NF-e via Bling API v3
      const createResponse = await fetch("https://api.bling.com.br/Api/v3/nfe", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify(nfe_data),
      });

      const createData = await createResponse.json();

      if (!createResponse.ok) {
        const errorMsg = createData?.error?.message || createData?.error?.description || JSON.stringify(createData?.error?.fields || createData);
        return jsonResponse({ success: false, error: `Erro Bling: ${errorMsg}` }, createResponse.status);
      }

      const nfeId = createData?.data?.id;
      const nfeNumero = createData?.data?.numero;

      // Optionally send the NF-e to SEFAZ
      if (auto_send && nfeId) {
        const sendResponse = await fetch(`https://api.bling.com.br/Api/v3/nfe/${nfeId}/enviar`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        });
        const sendData = await sendResponse.json();
        if (!sendResponse.ok) {
          return jsonResponse({
            success: true,
            nfe_id: nfeId,
            numero: nfeNumero,
            warning: "NF-e criada mas falha ao enviar para SEFAZ: " + (sendData?.error?.message || JSON.stringify(sendData)),
          });
        }
      }

      return jsonResponse({
        success: true,
        nfe_id: nfeId,
        numero: nfeNumero,
        message: auto_send ? "NF-e criada e enviada para a SEFAZ!" : "NF-e criada com sucesso no Bling!",
      });
    }

    // ── LIST_CONTACTS: fetch contacts from Bling ──
    if (action === "list_contacts") {
      const { page = 1, search } = body;

      const { data: integration } = await serviceClient
        .from("bling_integrations")
        .select("access_token, refresh_token, client_id, client_secret, token_expires_at")
        .eq("company_id", company_id)
        .maybeSingle();

      if (!integration?.access_token) {
        return jsonResponse({ success: false, error: "Token de acesso não disponível." }, 400);
      }

      let accessToken = integration.access_token;
      if (integration.token_expires_at && new Date(integration.token_expires_at) <= new Date()) {
        if (!integration.refresh_token) {
          return jsonResponse({ success: false, error: "Token expirado." }, 401);
        }
        const credentials = btoa(`${integration.client_id}:${integration.client_secret}`);
        const refreshResponse = await fetch("https://www.bling.com.br/Api/v3/oauth/token", {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            Authorization: `Basic ${credentials}`,
          },
          body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(integration.refresh_token)}`,
        });
        const refreshData = await refreshResponse.json();
        if (refreshResponse.ok && refreshData.access_token) {
          accessToken = refreshData.access_token;
          await serviceClient.from("bling_integrations").update({
            access_token: refreshData.access_token,
            refresh_token: refreshData.refresh_token || integration.refresh_token,
            token_expires_at: refreshData.expires_in
              ? new Date(Date.now() + refreshData.expires_in * 1000).toISOString()
              : null,
            updated_at: new Date().toISOString(),
          }).eq("company_id", company_id);
        } else {
          return jsonResponse({ success: false, error: "Falha ao renovar token." }, 401);
        }
      }

      let url = `https://api.bling.com.br/Api/v3/contatos?pagina=${page}&limite=100`;
      if (search) {
        url += `&pesquisa=${encodeURIComponent(search)}`;
      }

      const contactsResponse = await fetch(url, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });

      const contactsData = await contactsResponse.json();

      if (!contactsResponse.ok) {
        return jsonResponse({ success: false, error: `Erro Bling: ${JSON.stringify(contactsData)}` }, contactsResponse.status);
      }

      return jsonResponse({ success: true, contacts: contactsData?.data || [] });
    }

    return jsonResponse({ error: "Invalid action. Use: test, save, authorize, refresh, disconnect, emit_nfe, list_contacts" }, 400);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Internal server error";
    return jsonResponse({ error: message }, 500);
  }
});
