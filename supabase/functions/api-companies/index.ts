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
    const companyId = url.searchParams.get("id");
    const cnpj = url.searchParams.get("cnpj");
    const codigoDominio = url.searchParams.get("codigo_dominio");
    const status = url.searchParams.get("status");
    const limit = parseInt(url.searchParams.get("limit") || "100");
    const offset = parseInt(url.searchParams.get("offset") || "0");

    // Build query - fetch all needed fields
    let query = supabaseAdmin
      .from("companies")
      .select(`
        id,
        codigo_dominio,
        razao_social,
        nome_fantasia,
        cnpj,
        cpf,
        tipo_pessoa,
        status,
        matriz_id,
        inscricao_estadual,
        inscricao_municipal,
        ultima_dief_protocolo,
        ultima_dief_competencia,
        diretorio_raiz,
        diretorio_notas_fiscais,
        diretorio_servicos_prestados,
        diretorio_servicos_tomados,
        diretorio_impostos,
        endereco_rua,
        endereco_numero,
        endereco_complemento,
        endereco_bairro,
        endereco_cidade,
        endereco_uf,
        endereco_cep,
        email,
        telefone,
        regime_tributario,
        cnae_principal,
        certificado_digital_vencimento,
        certificado_digital_tipo,
        configuracoes,
        plano_nome,
        valor_plano,
        created_at,
        updated_at
      `, { count: "exact" })
      .eq("tenant_id", tenantId);

    // Apply filters
    if (companyId) {
      query = query.eq("id", companyId);
    }
    if (cnpj) {
      query = query.eq("cnpj", cnpj.replace(/\D/g, ""));
    }
    if (codigoDominio) {
      query = query.eq("codigo_dominio", codigoDominio);
    }
    if (status) {
      query = query.eq("status", status);
    }

    // Apply pagination
    query = query.range(offset, offset + limit - 1).order("razao_social");

    const { data: companies, error: companiesError, count } = await query;

    if (companiesError) {
      console.error("Error fetching companies:", companiesError);
      return new Response(
        JSON.stringify({ error: "Failed to fetch companies", code: "FETCH_ERROR" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Get company IDs for fetching related data
    const companyIds = companies?.map((c: any) => c.id) || [];

    // Fetch sócios (company_members with funcao = 'socio' or similar) for these companies
    let sociosMap: Record<string, any[]> = {};
    if (companyIds.length > 0) {
      const { data: socios } = await supabaseAdmin
        .from("company_members")
        .select(`
          id,
          company_id,
          nome,
          cpf,
          email,
          telefone,
          funcao,
          endereco_rua,
          endereco_numero,
          endereco_complemento,
          endereco_bairro,
          endereco_cidade,
          endereco_uf,
          endereco_cep
        `)
        .in("company_id", companyIds)
        .eq("status", "ativo");

      if (socios) {
        socios.forEach((socio: any) => {
          if (!sociosMap[socio.company_id]) {
            sociosMap[socio.company_id] = [];
          }
          sociosMap[socio.company_id].push(socio);
        });
      }
    }

    // Count filiais for each company (to determine if it's matriz and filial number)
    let filiaisCountMap: Record<string, number> = {};
    let filialOrderMap: Record<string, number> = {};
    
    if (companyIds.length > 0) {
      // Get all companies that are filiais of the companies we're querying
      const { data: filiais } = await supabaseAdmin
        .from("companies")
        .select("id, matriz_id")
        .in("matriz_id", companyIds);

      if (filiais) {
        filiais.forEach((filial: any) => {
          if (!filiaisCountMap[filial.matriz_id]) {
            filiaisCountMap[filial.matriz_id] = 0;
          }
          filiaisCountMap[filial.matriz_id]++;
        });
      }

      // For companies that have matriz_id (are filiais), get their order
      const filiaisIds = companies?.filter((c: any) => c.matriz_id).map((c: any) => c.matriz_id) || [];
      if (filiaisIds.length > 0) {
        for (const company of companies || []) {
          if (company.matriz_id) {
            // Get all filiais of this matriz to determine the order
            const { data: siblingFiliais } = await supabaseAdmin
              .from("companies")
              .select("id, created_at")
              .eq("matriz_id", company.matriz_id)
              .order("created_at");

            if (siblingFiliais) {
              const index = siblingFiliais.findIndex((f: any) => f.id === company.id);
              filialOrderMap[company.id] = index + 2; // 2 for first filial, 3 for second, etc.
            }
          }
        }
      }
    }

    // Transform companies data with all requested fields
    const transformedCompanies = companies?.map((company: any) => {
      const configuracoes = company.configuracoes || {};
      const govAccess = configuracoes.gov_access || {};
      const socios = sociosMap[company.id] || [];
      
      // Determine tipo_unidade: 1 = Matriz, 2+ = Filial
      let tipo_unidade: number;
      if (company.matriz_id) {
        // É uma filial
        tipo_unidade = filialOrderMap[company.id] || 2;
      } else {
        // É matriz (ou empresa única)
        tipo_unidade = 1;
      }

      return {
        id: company.id,
        codigo_dominio: company.codigo_dominio,
        razao_social: company.razao_social,
        nome_fantasia: company.nome_fantasia,
        cnpj: company.cnpj,
        tipo_pessoa: company.tipo_pessoa,
        status: company.status,
        tipo_unidade: tipo_unidade, // 1 = Matriz, 2+ = Filial (ordem)
        matriz_id: company.matriz_id,
        
        // Inscrições
        inscricao_estadual: company.inscricao_estadual,
        inscricao_municipal: company.inscricao_municipal,
        
        // DIEF
        ultima_dief_protocolo: company.ultima_dief_protocolo,
        ultima_dief_competencia: company.ultima_dief_competencia,
        
        // Diretórios
        diretorio_raiz: company.diretorio_raiz,
        diretorio_notas_fiscais: company.diretorio_notas_fiscais,
        diretorio_servicos_prestados: company.diretorio_servicos_prestados,
        diretorio_servicos_tomados: company.diretorio_servicos_tomados,
        diretorio_impostos: company.diretorio_impostos,
        
        // Endereço da empresa
        endereco: {
          pais: "Brasil",
          uf: company.endereco_uf,
          municipio: company.endereco_cidade,
          bairro: company.endereco_bairro,
          rua: company.endereco_rua,
          numero: company.endereco_numero,
          complemento: company.endereco_complemento,
          cep: company.endereco_cep,
        },
        
        // Acessos governamentais
        acesso_prefeitura: {
          login: govAccess.prefeitura_login || null,
          senha: govAccess.prefeitura_senha || null,
          url: govAccess.prefeitura_url || null,
        },
        acesso_estado: {
          login: govAccess.estado_login || null,
          senha: govAccess.estado_senha || null,
          url: govAccess.estado_url || null,
        },
        acesso_receita: {
          login: govAccess.receita_login || null,
          senha: govAccess.receita_senha || null,
          codigo_acesso: govAccess.receita_codigo_acesso || null,
        },
        
        // Sócios/Membros
        socios: socios.map((socio: any) => ({
          id: socio.id,
          nome: socio.nome,
          cpf: socio.cpf,
          email: socio.email,
          telefone: socio.telefone,
          funcao: socio.funcao,
          endereco: {
            rua: socio.endereco_rua,
            numero: socio.endereco_numero,
            complemento: socio.endereco_complemento,
            bairro: socio.endereco_bairro,
            cidade: socio.endereco_cidade,
            uf: socio.endereco_uf,
            cep: socio.endereco_cep,
          },
        })),
        
        // Outros dados
        email: company.email,
        telefone: company.telefone,
        regime_tributario: company.regime_tributario,
        cnae_principal: company.cnae_principal,
        certificado_digital_vencimento: company.certificado_digital_vencimento,
        certificado_digital_tipo: company.certificado_digital_tipo,
        plano_nome: company.plano_nome,
        valor_plano: company.valor_plano,
        created_at: company.created_at,
        updated_at: company.updated_at,
      };
    });

    // Log usage
    const apiKeyId = keyValidation[0].api_key_id;
    if (apiKeyId) {
      await supabaseAdmin.from("api_key_usage_logs").insert({
        api_key_id: apiKeyId,
        endpoint: "/api-companies",
        method: "GET",
        status_code: 200,
        ip_address: req.headers.get("x-forwarded-for") || req.headers.get("x-real-ip"),
        user_agent: req.headers.get("user-agent"),
      });
    }

    return new Response(
      JSON.stringify({
        success: true,
        data: transformedCompanies,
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
