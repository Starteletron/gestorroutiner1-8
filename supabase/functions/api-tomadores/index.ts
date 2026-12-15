import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(
        JSON.stringify({ error: "API key required", code: "UNAUTHORIZED" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const apiKey = authHeader.replace("Bearer ", "");

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Validate API key using database function
    const { data: keyValidation, error: keyError } = await supabaseAdmin
      .rpc("validate_api_key", { api_key: apiKey });

    if (keyError || !keyValidation?.[0]?.is_valid) {
      return new Response(
        JSON.stringify({ error: "Invalid API key", code: "INVALID_API_KEY" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const tenantId = keyValidation[0].tenant_id;

    // Parse query parameters
    const url = new URL(req.url);
    const companyId = url.searchParams.get("company_id");
    const companyCnpj = url.searchParams.get("company_cnpj");
    const codigoDominio = url.searchParams.get("codigo_dominio");
    const cpfCnpj = url.searchParams.get("cpf_cnpj");
    const ativoParam = url.searchParams.get("ativo");
    const limit = parseInt(url.searchParams.get("limit") || "100");
    const offset = parseInt(url.searchParams.get("offset") || "0");

    // Helper function to normalize documents (remove non-digits)
    const normalizeDoc = (doc: string | null) => doc ? doc.replace(/\D/g, "") : "";

    // First, get all companies from this tenant
    // Include both cnpj and cpf columns to support PJ and PF companies
    let companyQuery = supabaseAdmin
      .from("companies")
      .select("id, razao_social, cnpj, cpf, codigo_dominio")
      .eq("tenant_id", tenantId);

    // Apply company filters (except CNPJ/CPF which needs normalization)
    if (companyId) {
      companyQuery = companyQuery.eq("id", companyId);
    }
    if (codigoDominio) {
      companyQuery = companyQuery.eq("codigo_dominio", codigoDominio);
    }

    const { data: companiesRaw, error: companiesError } = await companyQuery;

    if (companiesError) {
      console.error("Error fetching companies:", companiesError);
      return new Response(
        JSON.stringify({ error: "Failed to fetch companies", code: "FETCH_ERROR" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Filter by CNPJ/CPF after fetching (normalize both sides for comparison)
    // The company_cnpj parameter should match either the cnpj or cpf column
    let companies = companiesRaw;
    if (companyCnpj) {
      const normalizedSearchDoc = normalizeDoc(companyCnpj);
      companies = (companiesRaw || []).filter((c: any) => {
        const normalizedCnpj = normalizeDoc(c.cnpj);
        const normalizedCpf = normalizeDoc(c.cpf);
        return normalizedCnpj === normalizedSearchDoc || normalizedCpf === normalizedSearchDoc;
      });
    }

    if (!companies || companies.length === 0) {
      return new Response(
        JSON.stringify({
          success: true,
          data: [],
          pagination: {
            total: 0,
            limit,
            offset,
            has_more: false,
          },
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const companyIds = companies.map((c: any) => c.id);
    const companiesMap: Record<string, any> = {};
    companies.forEach((c: any) => {
      companiesMap[c.id] = c;
    });

    // Build tomadores query
    let tomadoresQuery = supabaseAdmin
      .from("tomadores")
      .select(`
        id,
        company_id,
        nome,
        cpf_cnpj,
        endereco_rua,
        endereco_numero,
        endereco_bairro,
        endereco_cidade,
        endereco_uf,
        endereco_cep,
        telefone,
        email,
        descricao_servico_padrao,
        valor_servico_padrao,
        cnae_servico,
        sub_cnae_servico,
        quantidade_servicos,
        tipo_tributacao,
        tipo_recolhimento,
        observacoes,
        ativo,
        created_at,
        updated_at
      `, { count: "exact" })
      .in("company_id", companyIds);

    // Apply tomador-specific filters
    // Some databases store CPF/CNPJ with mask (e.g. 123.456.789-09) while others store digits only.
    // To be resilient, match both the normalized (digits-only) and the original input.
    if (cpfCnpj) {
      const cpfCnpjNormalized = normalizeDoc(cpfCnpj);
      const cpfCnpjRaw = cpfCnpj.trim();

      tomadoresQuery = tomadoresQuery.in("cpf_cnpj", [cpfCnpjNormalized, cpfCnpjRaw]);
    }
    if (ativoParam !== null) {
      const isAtivo = ativoParam.toLowerCase() === "true";
      tomadoresQuery = tomadoresQuery.eq("ativo", isAtivo);
    }

    // Apply pagination
    tomadoresQuery = tomadoresQuery.range(offset, offset + limit - 1).order("nome");

    const { data: tomadores, error: tomadoresError, count } = await tomadoresQuery;

    if (tomadoresError) {
      console.error("Error fetching tomadores:", tomadoresError);
      return new Response(
        JSON.stringify({ error: "Failed to fetch tomadores", code: "FETCH_ERROR" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Transform tomadores data
    const transformedTomadores = tomadores?.map((tomador: any) => {
      const empresa = companiesMap[tomador.company_id] || {};
      
      return {
        id: tomador.id,
        nome: tomador.nome,
        cpf_cnpj: tomador.cpf_cnpj,
        endereco: {
          rua: tomador.endereco_rua,
          numero: tomador.endereco_numero,
          bairro: tomador.endereco_bairro,
          cep: tomador.endereco_cep,
          municipio: tomador.endereco_cidade,
          uf: tomador.endereco_uf,
        },
        contato: {
          telefone: tomador.telefone,
          email: tomador.email,
        },
        servico: {
          descricao: tomador.descricao_servico_padrao,
          valor: tomador.valor_servico_padrao,
          cnae: tomador.cnae_servico,
          sub_cnae: tomador.sub_cnae_servico,
          quantidade: tomador.quantidade_servicos,
          tipo_tributacao: tomador.tipo_tributacao,
          tipo_recolhimento: tomador.tipo_recolhimento,
        },
        observacoes: tomador.observacoes,
        ativo: tomador.ativo,
        empresa: {
          id: empresa.id,
          razao_social: empresa.razao_social,
          cnpj: empresa.cnpj,
          codigo_dominio: empresa.codigo_dominio,
        },
        created_at: tomador.created_at,
        updated_at: tomador.updated_at,
      };
    });

    // Log usage
    const apiKeyId = keyValidation[0].api_key_id;
    if (apiKeyId) {
      await supabaseAdmin.from("api_key_usage_logs").insert({
        api_key_id: apiKeyId,
        endpoint: "/api-tomadores",
        method: "GET",
        status_code: 200,
        ip_address: req.headers.get("x-forwarded-for") || req.headers.get("x-real-ip"),
        user_agent: req.headers.get("user-agent"),
      });
    }

    return new Response(
      JSON.stringify({
        success: true,
        data: transformedTomadores,
        pagination: {
          total: count,
          limit,
          offset,
          has_more: offset + limit < (count || 0),
        },
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("Unexpected error:", error);
    return new Response(
      JSON.stringify({ error: "Internal server error", code: "INTERNAL_ERROR" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
