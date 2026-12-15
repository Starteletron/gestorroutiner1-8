import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Helper functions for parsing NFS-e message

/**
 * Extracts a field value from the message text.
 * Stops at the NEXT field (line starting with • followed by a known label)
 * or at a blank line / section emoji.
 */
function extractField(text: string, fieldName: string): string | null {
  // Normalise line breaks
  const norm = text.replace(/\r\n/g, "\n");

  // Build a simple regex that captures from "FieldName:" to end of line
  // We'll handle multi-line by looking for a stopping pattern afterwards
  const escaped = fieldName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  // Pattern: optional bullet/emoji, field name, colon/dash, then value
  const startRe = new RegExp(
    `(?:^|\\n)\\s*(?:[•\\-\\*]\\s*)?(?:📍\\s*)?${escaped}\\s*[:\\-]\\s*`,
    "i"
  );

  const startMatch = startRe.exec(norm);
  if (!startMatch) return null;

  const valueStart = startMatch.index + startMatch[0].length;
  const rest = norm.slice(valueStart);

  // Stop at:
  // 1. Next bullet line that starts a new field (• FieldName:)
  // 2. Blank line (two consecutive newlines)
  // 3. Section emoji (💼, 📋, 📝)
  // 4. End of string
  // Next field starts with a bullet and then any label up to ':' or '-'
  // e.g. "• CPF/CNPJ: ...", "• Nome/Razão Social: ..."
  const stopRe = /(?:\n\s*[•\-\*]\s*[^\n:—-]+\s*[:\-]|\n\s*\n|[💼📋📝]|$)/;
  const stopMatch = stopRe.exec(rest);
  const endIdx = stopMatch ? stopMatch.index : rest.length;

  let value = rest.slice(0, endIdx).trim();

  // Remove trailing emojis/section markers that may have slipped in
  value = value.replace(/[📋💼📝🏢👤✉️📞📍].*$/s, "").trim();

  return value.length > 0 ? value : null;
}

function parseValor(text: string): number {
  // Extract value from text like "R$ 4000" or "R$ 4.000,00" or just "4000"
  const match = text.match(/R?\$?\s*([\d.,]+)/i);
  if (!match) return 0;
  
  let valorStr = match[1].trim();
  
  // Handle Brazilian format: 4.000,00 -> 4000.00
  if (valorStr.includes(',')) {
    // Has comma - Brazilian format
    valorStr = valorStr.replace(/\./g, '').replace(',', '.');
  } else {
    // No comma - might be 4000 or 4.000
    // If has dots and more than 2 digits after last dot, it's thousand separator
    const parts = valorStr.split('.');
    if (parts.length > 1 && parts[parts.length - 1].length === 3) {
      // It's thousand separator (e.g., 4.000)
      valorStr = valorStr.replace(/\./g, '');
    }
  }
  
  return parseFloat(valorStr) || 0;
}

function extractEndereco(message: string): string | null {
  const norm = message.replace(/\r\n/g, "\n").replace(/\r/g, "\n");

  // Capture address until the next known field/section or blank line.
  // Works with labels like "• Endereço: ..." and allows multiline values.
  const re = /(?:^|\n)\s*(?:[•\-\*]\s*)?(?:📍\s*)?Endere[cç]o\s*[:\-]\s*([\s\S]*?)(?=\n\s*(?:[•\-\*]\s*)?(?:E-?mail|Email|Telefone|Tel|💼|📋|📝)\b|\n\s*\n|$)/i;
  const m = norm.match(re);
  if (!m?.[1]) return null;

  const value = m[1]
    .trim()
    // collapse internal newlines/spaces
    .replace(/\s*\n\s*/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();

  return value.length > 0 ? value : null;
}

function extractObservacoes(text: string): string | null {
  // Match everything after "OBSERVAÇÕES:" until the end or next section
  const patterns = [
    /OBSERVAÇÕES?:\s*\n?([\s\S]*?)(?:===|$)/i,
    /📝\s*OBSERVAÇÕES?:\s*\n?([\s\S]*?)(?:===|$)/i,
  ];
  
  for (const regex of patterns) {
    const match = text.match(regex);
    if (match && match[1]) {
      const obs = match[1].trim();
      if (obs && obs.length > 0) {
        return obs;
      }
    }
  }
  return null;
}

function parseNfseMessage(message: string) {
  // Extract prestador (provider) data
  const prestador_razao_social = extractField(message, 'Razão Social');
  const prestador_nome_fantasia = extractField(message, 'Nome Fantasia');
  const prestador_cnpj = extractField(message, 'CNPJ');
  const prestador_cpf = extractField(message, 'CPF');
  const prestador_inscricao_municipal = extractField(message, 'Inscrição Municipal');
  const prestador_inscricao_estadual = extractField(message, 'Inscrição Estadual');
  const prestador_endereco = extractEndereco(message.split('DADOS DO TOMADOR')[0] || '') || 
                             extractField(message.split('DADOS DO TOMADOR')[0] || '', 'Endereço');
  const prestador_telefone = extractField(message.split('DADOS DO TOMADOR')[0] || '', 'Telefone');
  const prestador_email = extractField(message.split('DADOS DO TOMADOR')[0] || '', 'E-mail') || 
                          extractField(message.split('DADOS DO TOMADOR')[0] || '', 'Email');
  const prestador_regime_tributario = extractField(message, 'Regime Tributário do Prestador') ||
                                      extractField(message, 'Regime Tributário');
  const prestador_cnae_principal = extractField(message, 'CNAE Principal');
  
  // Check if prestador is Simples Nacional
  const prestador_simples_nacional_raw = extractField(message, 'Prestador Simples Nacional');
  const prestador_simples_nacional = prestador_simples_nacional_raw 
    ? prestador_simples_nacional_raw.toLowerCase().includes('sim') 
    : null;

  // Extract tomador data - specifically from TOMADOR section
  const tomadorSection = message.split('DADOS DO TOMADOR')[1]?.split('DADOS DO SERVIÇO')[0] || message;
  
  const nome = extractField(tomadorSection, 'Nome/Razão Social') || 
               extractField(tomadorSection, 'Nome') || 
               extractField(tomadorSection, 'Razão Social');
  
  const cpf_cnpj = extractField(tomadorSection, 'CPF/CNPJ') || 
                   extractField(tomadorSection, 'CNPJ') || 
                   extractField(tomadorSection, 'CPF');
  
  // Extract address components individually
  const rua = extractField(tomadorSection, 'Rua');
  const numero = extractField(tomadorSection, 'Número') || extractField(tomadorSection, 'Numero');
  const bairro = extractField(tomadorSection, 'Bairro');
  const cidade = extractField(tomadorSection, 'Cidade');
  const uf = extractField(tomadorSection, 'UF');
  const cep = extractField(tomadorSection, 'CEP');
  
  const email = extractField(tomadorSection, 'E-mail') || extractField(tomadorSection, 'Email');
  const telefone = extractField(tomadorSection, 'Telefone') || extractField(tomadorSection, 'Tel');
  
  // Tomador location/service location
  const localizacao = extractField(message, 'Localização do Tomador') || 
                      extractField(message, 'Localização');
  const municipio_prestacao = extractField(message, 'Município Prestação');
  const uf_prestacao = extractField(message, 'UF Prestação');
  const pais = extractField(message, 'País');
  
  // Extract serviço data - specifically from SERVIÇO section
  const servicoSection = message.split('DADOS DO SERVIÇO')[1]?.split('TRIBUTAÇÃO')[0] || message;
  
  const descricao = extractField(servicoSection, 'Descrição') || extractField(message, 'Descrição');
  
  // Extract valor specifically
  const valorMatch = message.match(/Valor(?:\s+do\s+Serviço)?:\s*(R?\$?\s*[\d.,]+)/i);
  const valor = valorMatch ? parseValor(valorMatch[1]) : 0;
  
  // Extract service/taxation fields
  const cnae_servico = extractField(servicoSection, 'CNAE do Serviço') || 
                       extractField(servicoSection, 'CNAE');
  const sub_cnae = extractField(servicoSection, 'SubCNAE');
  const nbs = extractField(servicoSection, 'NBS') || extractField(message, 'NBS');
  const quantidadeStr = extractField(servicoSection, 'Quantidade de Serviços') || 
                        extractField(servicoSection, 'Quantidade');
  const quantidade = quantidadeStr ? parseInt(quantidadeStr, 10) || null : null;
  
  // Extract tributação section
  const tributacaoSection = message.split('TRIBUTAÇÃO')[1] || message;
  
  const tipoTributacaoRaw = extractField(tributacaoSection, 'Tipo de Tributação');
  let tipo_tributacao: string | null = null;
  let tipo_tributacao_label: string | null = tipoTributacaoRaw;
  if (tipoTributacaoRaw) {
    const lower = tipoTributacaoRaw.toLowerCase();
    if (lower.includes('tributável s.n') || lower.includes('simples nacional')) tipo_tributacao = 'tributavel_sn';
    else if (lower.includes('tribut')) tipo_tributacao = 'tributavel';
    else if (lower.includes('isent')) tipo_tributacao = 'isento';
    else if (lower.includes('imune')) tipo_tributacao = 'imune';
    else if (lower.includes('não incidência') || lower.includes('nao incidencia')) tipo_tributacao = 'nao_incidencia';
    else if (lower.includes('exportação') || lower.includes('exportacao')) tipo_tributacao = 'exportacao';
  }
  
  const tipoRecolhimentoRaw = extractField(tributacaoSection, 'Tipo de Recolhimento');
  let tipo_recolhimento: string | null = null;
  let tipo_recolhimento_label: string | null = tipoRecolhimentoRaw;
  if (tipoRecolhimentoRaw) {
    const lower = tipoRecolhimentoRaw.toLowerCase();
    if (lower.includes('pr') && lower.includes('prio')) tipo_recolhimento = 'proprio';
    else if (lower.includes('retid')) tipo_recolhimento = 'retido';
  }

  // Extract aliquotas and additional tax info
  const aliquota_iss = extractField(tributacaoSection, 'Alíquota ISS');
  const aliquota_pis = extractField(tributacaoSection, 'Alíquota PIS');
  const aliquota_cofins = extractField(tributacaoSection, 'Alíquota COFINS');
  const aliquota_csll = extractField(tributacaoSection, 'Alíquota CSLL');
  
  // Tributação Federal (PIS/COFINS/CSLL)
  const tributacao_federal_raw = extractField(tributacaoSection, 'Tributação Federal (PIS/COFINS/CSLL)') ||
                                 extractField(tributacaoSection, 'Tributação Federal');
  
  const reducao_base = extractField(tributacaoSection, 'Redução de Base');
  
  // ISSQN flags
  const lowerMessage = message.toLowerCase();
  const issqn_suspenso = lowerMessage.includes('issqn suspenso: sim') || 
                         lowerMessage.includes('suspensão issqn: sim');
  const issqn_retido_tomador = lowerMessage.includes('issqn retido pelo tomador: sim') || 
                               lowerMessage.includes('retenção issqn pelo tomador: sim');
  const issqn_beneficio_municipal = lowerMessage.includes('benefício municipal issqn: sim') ||
                                    lowerMessage.includes('beneficio municipal issqn: sim');
  
  return {
    prestador: {
      razao_social: prestador_razao_social,
      nome_fantasia: prestador_nome_fantasia,
      cnpj: prestador_cnpj,
      cpf: prestador_cpf,
      inscricao_municipal: prestador_inscricao_municipal,
      inscricao_estadual: prestador_inscricao_estadual,
      endereco: prestador_endereco,
      telefone: prestador_telefone,
      email: prestador_email,
      regime_tributario: prestador_regime_tributario,
      cnae_principal: prestador_cnae_principal,
      simples_nacional: prestador_simples_nacional,
    },
    tomador: {
      nome,
      cpf_cnpj,
      rua,
      numero,
      bairro,
      cidade,
      uf,
      cep,
      email,
      telefone,
      localizacao,
      municipio_prestacao,
      uf_prestacao,
      pais,
    },
    servico: {
      descricao,
      valor,
      cnae: cnae_servico,
      sub_cnae,
      nbs,
      quantidade,
      tipo_tributacao,
      tipo_tributacao_label,
      tipo_recolhimento,
      tipo_recolhimento_label,
    },
    tributacao: {
      aliquota_iss,
      aliquota_pis,
      aliquota_cofins,
      aliquota_csll,
      tributacao_federal: tributacao_federal_raw,
      reducao_base,
      issqn_suspenso,
      issqn_retido_tomador,
      issqn_beneficio_municipal,
    },
    observacoes: extractObservacoes(message),
  };
}

function debugParseSummary(parsed: ReturnType<typeof parseNfseMessage>) {
  // Minimal logs to avoid leaking the full message content
  console.log("[api-nfse-requests] parse summary", {
    has_prestador_razao_social: Boolean(parsed.prestador?.razao_social),
    has_prestador_cnpj: Boolean(parsed.prestador?.cnpj),
    has_prestador_simples_nacional: parsed.prestador?.simples_nacional,
    has_nome: Boolean(parsed.tomador?.nome),
    has_cpf_cnpj: Boolean(parsed.tomador?.cpf_cnpj),
    has_rua: Boolean(parsed.tomador?.rua),
    has_numero: Boolean(parsed.tomador?.numero),
    has_localizacao: Boolean(parsed.tomador?.localizacao),
    has_municipio_prestacao: Boolean(parsed.tomador?.municipio_prestacao),
    has_uf_prestacao: Boolean(parsed.tomador?.uf_prestacao),
    has_descricao: Boolean(parsed.servico?.descricao),
    valor: parsed.servico?.valor ?? 0,
    has_nbs: Boolean(parsed.servico?.nbs),
    tipo_tributacao: parsed.servico?.tipo_tributacao,
    tipo_recolhimento: parsed.servico?.tipo_recolhimento,
    has_tributacao_federal: Boolean(parsed.tributacao?.tributacao_federal),
  });
}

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
    const status = url.searchParams.get("status") || "aberta";
    const limit = parseInt(url.searchParams.get("limit") || "100");
    const offset = parseInt(url.searchParams.get("offset") || "0");

    // First, get companies for this tenant (with optional filters)
    let companiesQuery = supabaseAdmin
      .from("companies")
      .select("id, razao_social, cnpj, cpf, codigo_dominio")
      .eq("tenant_id", tenantId);

    if (companyId) {
      companiesQuery = companiesQuery.eq("id", companyId);
    }
    if (companyCnpj) {
      const normalizedCnpj = companyCnpj.replace(/\D/g, "");
      companiesQuery = companiesQuery.or(`cnpj.eq.${normalizedCnpj},cpf.eq.${normalizedCnpj}`);
    }
    if (codigoDominio) {
      companiesQuery = companiesQuery.eq("codigo_dominio", codigoDominio);
    }

    const { data: companies, error: companiesError } = await companiesQuery;

    if (companiesError) {
      console.error("Error fetching companies:", companiesError);
      return new Response(
        JSON.stringify({ error: "Failed to fetch companies", code: "FETCH_ERROR" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (!companies || companies.length === 0) {
      return new Response(
        JSON.stringify({
          success: true,
          data: [],
          pagination: { total: 0, limit, offset, has_more: false },
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const companyIds = companies.map((c: any) => c.id);
    const companiesMap = new Map(companies.map((c: any) => [c.id, c]));

    // Fetch NFS-e requests (category = nota_fiscal_servico)
    let requestsQuery = supabaseAdmin
      .from("client_requests")
      .select("*", { count: "exact" })
      .in("company_id", companyIds)
      .eq("category", "nota_fiscal_servico")
      .eq("status", status)
      .order("created_at", { ascending: false })
      .range(offset, offset + limit - 1);

    const { data: requests, error: requestsError, count } = await requestsQuery;

    if (requestsError) {
      console.error("Error fetching requests:", requestsError);
      return new Response(
        JSON.stringify({ error: "Failed to fetch requests", code: "FETCH_ERROR" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Transform requests with parsed message data
      const transformedRequests = (requests || []).map((request: any) => {
      const company = companiesMap.get(request.company_id);
      const parsedData = parseNfseMessage(request.message || "");

        // Log only when address is missing to help diagnose formatting variants
        if (!parsedData.tomador?.rua) {
          console.log("[api-nfse-requests] rua not found", {
            request_id: request.id,
            protocol: request.protocol,
            message_length: (request.message || "").length,
            has_rua_label: (request.message || "").includes("Rua:"),
          });
          debugParseSummary(parsedData);
        }

      return {
        id: request.id,
        protocol: request.protocol,
        status: request.status,
        empresa: {
          id: request.company_id,
          razao_social: company?.razao_social || "N/A",
          cnpj: company?.cnpj || null,
          cpf: company?.cpf || null,
          codigo_dominio: company?.codigo_dominio || null,
        },
        prestador: parsedData.prestador,
        tomador: parsedData.tomador,
        servico: parsedData.servico,
        tributacao: parsedData.tributacao,
        observacoes: parsedData.observacoes,
        created_at: request.created_at,
        updated_at: request.updated_at,
      };
    });

    // Log usage
    const apiKeyId = keyValidation[0].api_key_id;
    if (apiKeyId) {
      await supabaseAdmin.from("api_key_usage_logs").insert({
        api_key_id: apiKeyId,
        endpoint: "/api-nfse-requests",
        method: "GET",
        status_code: 200,
        ip_address: req.headers.get("x-forwarded-for") || req.headers.get("x-real-ip"),
        user_agent: req.headers.get("user-agent"),
      });
    }

    return new Response(
      JSON.stringify({
        success: true,
        data: transformedRequests,
        pagination: {
          total: count || 0,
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
