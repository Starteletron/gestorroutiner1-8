// IBPT "De Olho no Imposto" integration.
// Actions: get_config | save_config | test | query | ncm_lookup
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const IBPT_URL = "https://apidoni.ibpt.org.br/api/v1/produtos";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const digits = (v?: string | null) => String(v ?? "").replace(/\D/g, "");
const num = (v: unknown) => {
  const n = Number(String(v ?? "0").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
};
const round2 = (n: number) => Math.round(n * 100) / 100;

// Origem CST: 0,3,4,5,8 => nacional | 1,2,6,7 => importado
const isImportado = (origem?: number | null) => [1, 2, 6, 7].includes(Number(origem ?? 0));

function toDate(v: unknown): string | null {
  const s = String(v ?? "").trim();
  if (!s) return null;
  const br = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (br) return `${br[3]}-${br[2]}-${br[1]}`;
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return iso[0];
  return null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);

    const userClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } },
    );
    const { data: claimsData, error: claimsError } = await userClient.auth.getClaims(
      authHeader.replace("Bearer ", ""),
    );
    if (claimsError || !claimsData?.claims) return json({ error: "Unauthorized" }, 401);
    const userId = claimsData.claims.sub as string;

    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const body = await req.json().catch(() => ({}));
    const action = String(body?.action || "");

    // Basic authorization: user must be able to read the company via their own client (RLS).
    const assertCompanyAccess = async (companyId: string) => {
      const { data } = await userClient.from("companies").select("id").eq("id", companyId).maybeSingle();
      return !!data;
    };

    const loadConfig = async (companyId: string) => {
      const { data } = await admin
        .from("company_ibpt_integrations")
        .select("*")
        .eq("company_id", companyId)
        .maybeSingle();
      return data as any;
    };

    const publicConfig = (cfg: any) => {
      if (!cfg) return null;
      const { token, ...rest } = cfg;
      return { ...rest, token_configurado: !!token };
    };

    if (action === "get_config") {
      const companyId = String(body.company_id || "");
      if (!companyId || !(await assertCompanyAccess(companyId))) return json({ error: "Empresa não encontrada" }, 403);
      return json({ config: publicConfig(await loadConfig(companyId)) });
    }

    if (action === "save_config") {
      const companyId = String(body.company_id || "");
      if (!companyId || !(await assertCompanyAccess(companyId))) return json({ error: "Empresa não encontrada" }, 403);

      const patch: Record<string, unknown> = {
        company_id: companyId,
        ativo: !!body.ativo,
        cnpj: digits(body.cnpj) || null,
        uf: String(body.uf || "").toUpperCase().slice(0, 2) || null,
      };
      const token = typeof body.token === "string" ? body.token.trim() : "";
      if (token) patch.token = token;
      if (body.remove_token === true) patch.token = null;

      const existing = await loadConfig(companyId);
      if (existing) {
        const { error } = await admin.from("company_ibpt_integrations").update(patch).eq("company_id", companyId);
        if (error) return json({ error: error.message }, 400);
      } else {
        const { error } = await admin.from("company_ibpt_integrations").insert(patch);
        if (error) return json({ error: error.message }, 400);
      }
      return json({ config: publicConfig(await loadConfig(companyId)) });
    }

    // -- IBPT call helper -----------------------------------------------------
    const callIbpt = async (params: {
      token: string;
      cnpj: string;
      ncm: string;
      uf: string;
      ex: string;
      codigoInterno?: string;
      descricao?: string;
      unidade?: string;
      valor?: number;
      gtin?: string;
    }) => {
      const qs = new URLSearchParams({
        token: params.token,
        cnpj: params.cnpj,
        codigo: params.ncm,
        uf: params.uf,
        ex: params.ex || "0",
        descricao: (params.descricao || "").slice(0, 120),
        unidadeMedida: params.unidade || "UN",
        valor: String(params.valor ?? 0),
        gtin: params.gtin || "",
        codigoInterno: params.codigoInterno || "",
});
      const url = `${IBPT_URL}?${qs.toString()}`;
      const res = await fetch(url, { headers: { Accept: "application/json" } });
      const text = await res.text();
      let parsed: any = null;
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = null;
      }
      return { status: res.status, ok: res.ok, data: parsed, raw: text };
    };

    const describeError = (status: number, raw: string) => {
      if (status === 401 || status === 403) return "Não foi possível consultar o IBPT. Verifique o token configurado na empresa.";
      if (status === 400 && /cnpj/i.test(raw)) return "O CNPJ informado não está autorizado para este token.";
      if (status === 404) return "Não foram encontrados dados para o NCM informado.";
      if (status >= 500) return "A API do IBPT está temporariamente indisponível.";
      return `Erro na consulta ao IBPT (HTTP ${status}).`;
    };

    if (action === "test") {
      const companyId = String(body.company_id || "");
      if (!companyId || !(await assertCompanyAccess(companyId))) return json({ error: "Empresa não encontrada" }, 403);
      const cfg = await loadConfig(companyId);
      if (!cfg?.token) return json({ ok: false, status: "token_ausente", message: "A empresa não possui integração com o IBPT configurada." });
      if (!cfg?.cnpj) return json({ ok: false, status: "erro", message: "Informe o CNPJ utilizado na consulta." });
      if (!cfg?.uf) return json({ ok: false, status: "erro", message: "Informe a UF da empresa." });

      let result;
      try {
        result = await callIbpt({
          token: cfg.token,
          cnpj: digits(cfg.cnpj),
          ncm: String(body.ncm || "22021000"),
          uf: cfg.uf,
          ex: "0",
          descricao: "Teste de integracao",
          unidade: "UN",
          valor: 1,
        });
      } catch (_e) {
        return json({ ok: false, status: "indisponivel", message: "A API do IBPT está temporariamente indisponível." });
      }

      if (!result.ok || !result.data) {
        const message = describeError(result.status, result.raw);
        await admin.from("company_ibpt_integrations").update({
          status: result.status === 401 || result.status === 403 ? "token_invalido" : "erro",
          status_mensagem: message,
        }).eq("company_id", companyId);
        return json({ ok: false, status: "erro", message });
      }

      const d = result.data;
      await admin.from("company_ibpt_integrations").update({
        status: "ok",
        status_mensagem: "Integração funcionando",
        ultima_consulta_at: new Date().toISOString(),
        versao: d.Versao ?? d.versao ?? null,
        chave: d.Chave ?? d.chave ?? null,
        vigencia_inicio: toDate(d.VigenciaInicio ?? d.vigenciaInicio),
        vigencia_fim: toDate(d.VigenciaFim ?? d.vigenciaFim),
      }).eq("company_id", companyId);

      return json({
        ok: true,
        status: "ok",
        message: "Integração funcionando",
        versao: d.Versao ?? d.versao ?? null,
        vigencia_inicio: toDate(d.VigenciaInicio ?? d.vigenciaInicio),
        vigencia_fim: toDate(d.VigenciaFim ?? d.vigenciaFim),
      });
    }

    if (action === "query") {
      const productId = String(body.product_id || "");
      if (!productId) return json({ error: "Produto não informado" }, 400);

      // read product with the user's own permissions
      const { data: product } = await userClient
        .from("products")
        .select("id, company_id, name, nome_fiscal, sku, codigo_fiscal, barcode, unit, price, ncm, origem")
        .eq("id", productId)
        .maybeSingle();
      if (!product) return json({ error: "Produto não encontrado" }, 404);

      const companyId = String(body.company_id || product.company_id);
      const { data: company } = await admin
        .from("companies")
        .select("id, cnpj, endereco_uf")
        .eq("id", companyId)
        .maybeSingle();

      const cfg = await loadConfig(companyId);
      const exCode = String(body.ex_code ?? "0").trim() || "0";
      const valorUnitario = num(body.valor_unitario ?? product.price);
      const origem = Number(body.origem ?? product.origem ?? 0);
      const ncm = digits(body.ncm ?? product.ncm);
      const uf = String(cfg?.uf || (company as any)?.endereco_uf || "").toUpperCase().slice(0, 2);

      const logFailure = async (message: string, resultado: string) => {
        await admin.from("product_ibpt_query_history").insert({
          product_id: productId,
          company_id: companyId,
          user_id: userId,
          ncm,
          uf,
          ex_code: exCode,
          origem_codigo: origem,
          origem_aplicada: isImportado(origem) ? "Importado" : "Nacional",
          valor_unitario: valorUnitario,
          sucesso: false,
          resultado,
          erro_mensagem: message,
          request_payload: { ncm, uf, ex: exCode, valor: valorUnitario, origem },
        });
        return json({ ok: false, message });
      };

      if (!cfg?.ativo || !cfg?.token) return await logFailure("A empresa não possui integração com o IBPT configurada.", "sem_configuracao");
      if (!ncm) return await logFailure("O produto não possui NCM cadastrado.", "sem_ncm");
      if (!uf) return await logFailure("A UF da empresa não está configurada na integração IBPT.", "sem_uf");

      let result;
      try {
        result = await callIbpt({
          token: cfg.token,
          cnpj: digits(cfg.cnpj || (company as any)?.cnpj),
          ncm,
          uf,
          ex: exCode,
          codigoInterno: product.codigo_fiscal || product.sku || "",
          descricao: product.nome_fiscal || product.name || "",
          unidade: product.unit || "UN",
          valor: valorUnitario,
          gtin: digits(product.barcode) || "",
        });
      } catch (_e) {
        return await logFailure("A API do IBPT está temporariamente indisponível.", "indisponivel");
      }

      if (!result.ok || !result.data) {
        return await logFailure(describeError(result.status, result.raw), "erro_api");
      }

      const d = result.data;
      const nacional = num(d.Nacional ?? d.nacional);
      const importado = num(d.Importado ?? d.importado);
      const estadual = num(d.Estadual ?? d.estadual);
      const municipal = num(d.Municipal ?? d.municipal);
      const importadoFlag = isImportado(origem);
      const federal = importadoFlag ? importado : nacional;
      const total = round2(federal + estadual + municipal);

      const valorFederal = round2((valorUnitario * federal) / 100);
      const valorEstadual = round2((valorUnitario * estadual) / 100);
      const valorMunicipal = round2((valorUnitario * municipal) / 100);
      const valorAprox = round2((valorUnitario * total) / 100);

      const row = {
        product_id: productId,
        company_id: companyId,
        ncm,
        uf,
        ex_code: exCode,
        descricao: d.Descricao ?? d.descricao ?? null,
        nacional_percent: nacional,
        importado_percent: importado,
        estadual_percent: estadual,
        municipal_percent: municipal,
        federal_percent_aplicado: federal,
        total_percent: total,
        valor_unitario: valorUnitario,
        valor_aproximado: valorAprox,
        valor_federal: valorFederal,
        valor_estadual: valorEstadual,
        valor_municipal: valorMunicipal,
        origem_codigo: origem,
        origem_aplicada: importadoFlag ? "Importado" : "Nacional",
        fonte: d.Fonte ?? d.fonte ?? "IBPT",
        chave: d.Chave ?? d.chave ?? null,
        versao: d.Versao ?? d.versao ?? null,
        vigencia_inicio: toDate(d.VigenciaInicio ?? d.vigenciaInicio),
        vigencia_fim: toDate(d.VigenciaFim ?? d.vigenciaFim),
        tipo: String(d.Tipo ?? d.tipo ?? ""),
        ultima_consulta_at: new Date().toISOString(),
      };

      const { error: upsertError } = await admin
        .from("product_ibpt_data")
        .upsert(row, { onConflict: "product_id" });
      if (upsertError) return json({ ok: false, message: upsertError.message }, 400);

      await admin.from("product_ibpt_query_history").insert({
        product_id: productId,
        company_id: companyId,
        user_id: userId,
        ncm,
        uf,
        ex_code: exCode,
        origem_codigo: origem,
        origem_aplicada: row.origem_aplicada,
        valor_unitario: valorUnitario,
        nacional_percent: nacional,
        importado_percent: importado,
        estadual_percent: estadual,
        municipal_percent: municipal,
        total_percent: total,
        valor_aproximado: valorAprox,
        versao: row.versao,
        chave: row.chave,
        fonte: row.fonte,
        vigencia_inicio: row.vigencia_inicio,
        vigencia_fim: row.vigencia_fim,
        sucesso: true,
        resultado: "sucesso",
        request_payload: {
          ncm,
          uf,
          ex: exCode,
          descricao: product.nome_fiscal || product.name,
          unidadeMedida: product.unit,
          valor: valorUnitario,
          gtin: digits(product.barcode) || null,
          codigoInterno: product.codigo_fiscal || product.sku || null,
          cnpj: digits(cfg.cnpj || (company as any)?.cnpj),
        },
        response_payload: d,
      });

      await admin.from("company_ibpt_integrations").update({
        ultima_consulta_at: new Date().toISOString(),
        status: "ok",
        status_mensagem: "Integração funcionando",
        versao: row.versao,
        chave: row.chave,
        vigencia_inicio: row.vigencia_inicio,
        vigencia_fim: row.vigencia_fim,
      }).eq("company_id", companyId);

      return json({ ok: true, data: row });
    }

    return json({ error: "Ação inválida" }, 400);
  } catch (e) {
    console.error("[ibpt-integration] error", e);
    return json({ error: (e as Error).message }, 500);
  }
});
