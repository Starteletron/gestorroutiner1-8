// Emit NF-e via Spedy (POST /v1/product-invoices) with idempotent integrationId,
// short polling, XML/PDF download and logging.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.7.1";
import { resolveSpedyAuth, resolveCompanyApiKey, clearCompanyApiKey, isSpedyAuthError, extractSpedyErrorMessage } from "../_shared/spedy-key.ts";
import { sanitizeAddressNumber, truncate, ADDRESS_LIMITS } from "../_shared/address.ts";
import { selectProductInvoiceItems } from "../_shared/product-invoice-scope.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const PAYMENT_MAP: Record<string, string> = {
  dinheiro: "money",
  cheque: "check",
  cartao_credito: "creditCard",
  cartao_debito: "debitCard",
  boleto: "billetBanking",
  pix: "pix",
  sem_pagamento: "noPayment",
  outros: "other",
};

const onlyDigits = (v?: string | null) => (v ?? "").replace(/\D/g, "");
const round2 = (n: number) => Math.round(n * 100) / 100;
const cleanText = (v?: unknown) => String(v ?? "").trim();
const isMaskedApiKey = (k?: string | null) => !!k && k.includes("*");

const toNum = (v: unknown, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

const normalizeTaxCode = (v: unknown) => onlyDigits(String(v ?? ""));

function formatIssuedOnInSaoPaulo(date = new Date()) {
  const base = new Date(Math.floor(date.getTime() / 1000) * 1000);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(base).reduce<Record<string, string>>((acc, part) => {
    if (part.type !== "literal") acc[part.type] = part.value;
    return acc;
  }, {});

  const localAsUtc = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour),
    Number(parts.minute),
    Number(parts.second),
  );
  const offsetMinutes = Math.round((localAsUtc - base.getTime()) / 60000);
  const sign = offsetMinutes >= 0 ? "+" : "-";
  const absOffset = Math.abs(offsetMinutes);
  const offsetHour = String(Math.floor(absOffset / 60)).padStart(2, "0");
  const offsetMinute = String(absOffset % 60).padStart(2, "0");

  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}${sign}${offsetHour}:${offsetMinute}`;
}

const normalizeIcmsCode = (v: unknown) => {
  const digits = normalizeTaxCode(v);
  if (!digits) return "";
  // CST ICMS is two digits. Values saved as number (0) arrive as "0";
  // without padding the code is not found in the taxable-base rules below.
  return digits.length <= 2 ? digits.padStart(2, "0") : digits;
};

// Only these ICMS/CSOSN groups generate item-level vBC in the NF-e XML.
// If the total vBC is filled for exempt / non-taxed / ST-only codes (ex.: CSOSN 400),
// SEFAZ rejects with: "Total da BC ICMS difere do somatório dos itens".
const ICMS_CODES_WITH_BASE = new Set(["00", "10", "20", "51", "70", "90", "900"]);
const ICMS_CODES_WITHOUT_BASE = new Set(["30", "40", "41", "50", "60", "101", "102", "103", "201", "202", "203", "300", "400", "500"]);
const CSOSN_CODES = new Set(["101", "102", "103", "201", "202", "203", "300", "400", "500", "900"]);

const icmsCodeHasBase = (code: string, tipoBase: string) => {
  if (["isenta", "nao_tributada"].includes(tipoBase)) return false;
  if (ICMS_CODES_WITHOUT_BASE.has(code)) return false;
  if (ICMS_CODES_WITH_BASE.has(code)) return true;
  return tipoBase === "integral" || tipoBase === "reduzida";
};

const icmsTaxCodePayload = (code: string) => {
  const normalized = code.padStart(code.length <= 2 ? 2 : code.length, "0");
  const numericCode = toNum(normalized);
  // Códigos com 3 dígitos são CSOSN (Simples Nacional). Enviar CSOSN no
  // campo CST faz a Spedy/SEFAZ montar o grupo de imposto errado e pode gerar
  // rejeição 531: Total da BC ICMS difere do somatório dos itens.
  if (CSOSN_CODES.has(normalized)) return { csosn: numericCode };
  return { cst: numericCode };
};

const normalizeNcm = (v?: string | null) => {
  const digits = onlyDigits(v);
  if (!digits) return "00000000";
  if (digits.length === 8) return digits;
  // NCMs typed as 7 digits commonly lost the final trailing zero
  // (ex.: 8806900 = 8806.90.00). Prefixing zero turns it into an
  // invalid code and causes Spedy/SEFAZ rejection "NCM inexistente".
  if (digits.length < 8) return digits.padEnd(8, "0");
  return digits.slice(0, 8);
};

const firstText = (...values: unknown[]) => {
  for (const value of values) {
    const cleaned = cleanText(value);
    if (cleaned) return cleaned;
  }
  return "";
};

function nonEmpty<T>(v: T | null | undefined | ""): T | undefined {
  if (v === null || v === undefined || v === "") return undefined;
  return v as T;
}

function mapTaxRegime(v?: string | null): string | null {
  if (!v) return null;
  const k = String(v).toLowerCase().replace(/[\s_-]/g, "");
  const map: Record<string, string> = {
    simplesnacional: "simplesNacional",
    simples: "simplesNacional",
    simplesnacionalexcessosublimite: "simplesNacionalExcessoSublimite",
    simplesexcessosublimite: "simplesNacionalExcessoSublimite",
    excessosublimite: "simplesNacionalExcessoSublimite",
    mei: "simplesNacionalMEI",
    simplesnacionalmei: "simplesNacionalMEI",
    microempreendedorindividual: "simplesNacionalMEI",
    lucropresumido: "regimeNormal",
    presumido: "regimeNormal",
    lucroreal: "regimeNormal",
    real: "regimeNormal",
    regimenormal: "regimeNormal",
    normal: "regimeNormal",
  };
  return map[k] ?? null;
}

async function lookupIbgeCodeByCep(cep?: string | null): Promise<string | null> {
  const postalCode = onlyDigits(cep);
  if (postalCode.length !== 8) return null;
  try {
    const res = await fetch(`https://viacep.com.br/ws/${postalCode}/json/`);
    if (!res.ok) return null;
    const json = await res.json();
    return onlyDigits(json?.ibge) || null;
  } catch {
    return null;
  }
}

async function lookupIbgeCode(cidade?: string | null, uf?: string | null): Promise<string | null> {
  const state = cleanText(uf).toUpperCase();
  const city = cleanText(cidade);
  if (!city || !state) return null;
  try {
    const res = await fetch(`https://servicodados.ibge.gov.br/api/v1/localidades/estados/${encodeURIComponent(state)}/municipios`);
    if (!res.ok) return null;
    const list = (await res.json()) as Array<{ id: number; nome: string }>;
    const norm = (s: string) => cleanText(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const target = norm(city);
    const hit = list.find((m) => norm(m.nome) === target) ||
      list.find((m) => norm(m.nome).startsWith(target) || target.startsWith(norm(m.nome)));
    return hit ? String(hit.id) : null;
  } catch {
    return null;
  }
}

type UnknownRecord = Record<string, unknown>;
type JsonObject = UnknownRecord;
type CompanyInput = Record<string, string | null | undefined>;
type SaleCustomer = {
  nome?: string | null;
  cpf_cnpj?: string | null;
  telefone?: string | null;
  indicador_ie?: string | null;
  inscricao_estadual?: string | null;
  endereco_rua?: string | null;
  endereco_numero?: string | null;
  endereco_bairro?: string | null;
  endereco_cidade?: string | null;
  endereco_uf?: string | null;
  endereco_cep?: string | null;
  email?: string | null;
  categoria?: string | null;
  [key: string]: unknown;
};

type SaleItem = {
  id?: string | number | null;
  product_id?: string | number | null;
  product_name?: string | null;
  quantity?: number | string | null;
  unit_price?: number | string | null;
  total?: number | string | null;
  discount?: number | string | null;
  product?: UnknownRecord | null;
  [key: string]: unknown;
};

type SaleRecord = {
  source?: string;
  id?: string | number | null;
  sale_number?: string | number | null;
  company_id?: string | number | null;
  customer_id?: string | number | null;
  customer_name?: string | null;
  customer_document?: string | null;
  payment_method?: string | null;
  subtotal?: number;
  discount?: number;
  total?: number;
  status?: string | null;
  created_at?: string | null;
  spedy_invoice_id?: string | number | null;
  spedy_invoice_status?: string | null;
  customer?: SaleCustomer | null;
  items?: SaleItem[];
  [key: string]: unknown;
};

type StoreOrderRow = {
  id?: string | number | null;
  product_id?: string | number | null;
  preco_original?: number | string | null;
  preco_unitario?: number | string | null;
  quantidade?: number | string | null;
  desconto_valor?: number | string | null;
  preco_total?: number | string | null;
  produto_nome?: string | null;
  customer?: SaleCustomer | null;
  product?: UnknownRecord | null;
  [key: string]: unknown;
};

type FoodOrderAddress = {
  rua?: string | null;
  numero?: string | null;
  bairro?: string | null;
  cidade?: string | null;
  uf?: string | null;
  cep?: string | null;
  [key: string]: unknown;
};

type FoodOrderItem = {
  id?: string | number | null;
  product_id?: string | number | null;
  nome_snapshot?: string | null;
  qtd?: number | string | null;
  preco_unit?: number | string | null;
  [key: string]: unknown;
};

type ReceiverBase = {
  name?: string | null;
  federalTaxNumber?: string;
  email?: string | null;
  icmsTaxpayer?: number;
  stateTaxNumber?: string;
  address?: UnknownRecord;
  [key: string]: unknown;
};

type InvoiceItem = {
  quantity: number;
  unit_price?: number;
  totalAmount: number;
  taxes: {
    icms: Record<string, unknown>;
  };
  _totals: {
    icmsAmount: number;
    pisAmount: number;
    cofinsAmount: number;
    ipiAmount?: number;
    discountAmount?: number;

  };
  [key: string]: unknown;
};

async function buildCompanyPayload(company: CompanyInput) {
  const legalName = firstText(company.razao_social, company.nome_fantasia);
  const name = firstText(company.nome_fantasia, legalName);
  const cnpj = onlyDigits(company.cnpj);
  const cep = onlyDigits(company.endereco_cep);
  const phone = onlyDigits(company.telefone);
  const ie = onlyDigits(company.inscricao_estadual);
  const im = cleanText(company.inscricao_municipal);
  const cnae = onlyDigits(company.cnae_principal || company.cnae);
  const street = firstText(company.endereco_rua, company.endereco_logradouro, company.endereco);
  const sanitizedNumber = sanitizeAddressNumber(firstText(company.endereco_numero));
  const number = sanitizedNumber.number;
  const district = firstText(company.endereco_bairro);
  const cityName = firstText(company.endereco_cidade);
  const uf = firstText(company.endereco_uf).toUpperCase();
  let cityCode = onlyDigits(company.endereco_codigo_ibge || company.codigo_ibge || company.ibge_municipio);
  if (!cityCode) cityCode = (await lookupIbgeCodeByCep(cep)) || "";
  if (!cityCode) cityCode = (await lookupIbgeCode(cityName, uf)) || "";
  const taxRegime = mapTaxRegime(company.regime_tributario);

  const missing: string[] = [];
  if (!name) missing.push("nome_fantasia");
  if (!legalName) missing.push("razao_social");
  if (!cnpj || cnpj.length !== 14) missing.push("cnpj");
  if (!cep || cep.length !== 8) missing.push("endereco_cep");
  if (!street) missing.push("endereco_rua");
  if (!number) missing.push("endereco_numero");
  if (!district) missing.push("endereco_bairro");
  if (!cityName) missing.push("endereco_cidade");
  if (!uf) missing.push("endereco_uf");
  if (!cityCode) missing.push("codigo_ibge_municipio");
  if (!taxRegime) missing.push("regime_tributario");
  if (!cnae) missing.push("cnae_principal");

  const payload: JsonObject = {
    name,
    legalName,
    federalTaxNumber: cnpj,
    email: cleanText(company.email) || undefined,
    phone: phone || sanitizedNumber.phone || undefined,
    taxRegime,
    address: {
      street: truncate(street, ADDRESS_LIMITS.street) || undefined,
      number: number || undefined,
      district: truncate(district, ADDRESS_LIMITS.district) || undefined,
      postalCode: cep || undefined,
      additionalInformation: nonEmpty(truncate(cleanText(company.endereco_complemento), ADDRESS_LIMITS.complement)),
      city: { code: cityCode || undefined, name: truncate(cityName, ADDRESS_LIMITS.cityName) || undefined, state: uf || undefined },
    },
    economicActivities: cnae ? [{ code: cnae, isMain: true }] : undefined,
  };
  if (ie) (payload as JsonObject).stateTaxNumber = ie;
  if (im) (payload as JsonObject).municipalTaxNumber = im;
  return { payload, missing };
}

const extractSpedyCompanyApiKey = (body: unknown): string | null => {
  if (typeof body !== "object" || body === null) return null;
  const subject = body as Record<string, unknown>;
  const apiCredentials = (subject.apiCredentials as Record<string, unknown> | undefined) ??
    ((subject.data as Record<string, unknown> | undefined)?.apiCredentials as Record<string, unknown> | undefined);
  const apiKey = apiCredentials?.apiKey;
  return typeof apiKey === "string" ? apiKey : null;
};

function buildNfceSettingsPayload(company: CompanyInput) {
  const tokenId = cleanText(company.nfce_token_id);
  const csc = cleanText(company.nfce_csc);
  const series = cleanText(company.nfce_serie) || "1";
  // Spedy exige environmentType nas settings do ConsumerInvoice.
  // production = Produção, development = Homologação. Sem isso a autorização fica como Ambiente:0.
  const environmentType = company?.spedy_environment === "production" ? "production" : "development";
  return {
    payload: {
      consumerInvoice: {
        environmentType,
        tokenId,
        csc,
        series,
      },
    },
    safePayload: {
      consumerInvoice: {
        environmentType,
        tokenId,
        csc: csc ? "[REDACTED]" : "",
        series,
      },
    },
    missing: [
      !tokenId ? "Id Token SEFAZ (cIdToken)" : null,
      !csc ? "CSC SEFAZ" : null,
    ].filter(Boolean) as string[],
  };
}

interface EmitReq {
  sale_id: string;
  fiscal_document_type?: "NFE" | "NFCE";
  overrides?: {
    receiver?: Record<string, unknown>;
    items?: Array<Record<string, unknown>>;
    operationNature?: string;
    city_code?: string; // IBGE code fallback
    [key: string]: unknown;
  };

}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
  );

  const authHeader = req.headers.get("Authorization") ?? "";
  const userClient = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_ANON_KEY") ?? "",
    { global: { headers: { Authorization: authHeader } } },
  );

  let saleIdForLog: string | null = null;
  let companyIdForLog: string | null = null;

  const log = async (
    endpoint: string,
    method: string,
    status: number | null,
    request: unknown,
    response: unknown,
    error?: string,
  ) => {
    if (!companyIdForLog) return;
    await supabase.from("spedy_integration_logs").insert({
      company_id: companyIdForLog,
      sale_id: saleIdForLog,
      endpoint,
      method,
      status_code: status,
      request: request as JsonObject,
      response: response as JsonObject,
      error: error ?? null,
    });
  };

  try {
    const { sale_id, overrides, fiscal_document_type } = (await req.json()) as EmitReq;
    const docType: "NFE" | "NFCE" = fiscal_document_type === "NFCE" ? "NFCE" : "NFE";
    if (!sale_id) {
      return new Response(JSON.stringify({ error: "sale_id is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    saleIdForLog = sale_id;

    // Fetch sale + items + customer + company
    // Suporta: PDV (sales.id), Site (store_orders.id) e Food (food_orders.id)
    const productFiscalCols = `
      id, company_id, name, sku, codigo_fiscal, ncm, cfop, cest, origem,
      cst_icms, aliquota_icms, cst_pis, aliquota_pis,
      cst_cofins, aliquota_cofins, unit,
      tipo_base_icms, modalidade_bc_icms, reducao_bc_icms,
      cst_icms_st, modalidade_bc_icms_st, mva_icms_st, reducao_bc_icms_st, aliquota_icms_st,
      percentual_fcp, percentual_fcp_st,
      pis_bc_modalidade, cofins_bc_modalidade
    `;

    let sale: SaleRecord | null = null;
    let saleErr: { message?: string } | null = null;

    // 1) Tenta como venda PDV
    const salesRes = await supabase
      .from("sales")
      .select(`
        id, sale_number, company_id, customer_id, customer_name, customer_document,
        payment_method, subtotal, discount, total, status, created_at,
        spedy_invoice_id, spedy_invoice_status,
        customer:pdv_customers(*),
        items:sale_items(
          id, product_id, product_name, quantity, unit_price, discount, total, source_company_id,
          product:products(${productFiscalCols})
        )
      `)
      .eq("id", sale_id)
      .maybeSingle();
    sale = salesRes.data;
    saleErr = salesRes.error as { message?: string } | null;
    if (sale) sale.source = "pdv";

    // Se a tela enviar o ID de um item do PDV por engano, sobe para a venda pai.
    if (!sale) {
      const { data: saleItem } = await supabase
        .from("sale_items")
        .select("sale_id")
        .eq("id", sale_id)
        .maybeSingle();
      if (saleItem?.sale_id) {
        const byItemRes = await supabase
          .from("sales")
          .select(`
            id, sale_number, company_id, customer_id, customer_name, customer_document,
            payment_method, subtotal, discount, total, status, created_at,
            spedy_invoice_id, spedy_invoice_status,
            customer:pdv_customers(*),
            items:sale_items(
              id, product_id, product_name, quantity, unit_price, discount, total, source_company_id,
              product:products(${productFiscalCols})
            )
          `)
          .eq("id", saleItem.sale_id)
          .maybeSingle();
        sale = byItemRes.data;
        if (sale) sale.source = "pdv";
      }
    }

    // 2) Fallback: pedido do site (store_orders) — agrupa por order_number
    if (!sale) {
      const { data: seed } = await supabase
        .from("store_orders")
        .select("id, company_id, order_number, customer_id, forma_pagamento, status, created_at")
        .eq("id", sale_id)
        .maybeSingle();
      if (seed) {
        const { data: rows } = await supabase
          .from("store_orders")
          .select(`
            id, product_id, produto_nome, quantidade, preco_unitario, preco_total, source_company_id,
            preco_original, desconto_valor, forma_pagamento, status, created_at,
            customer:pdv_customers!store_orders_customer_id_fkey(*),
            product:products(${productFiscalCols})
          `)
          .eq("company_id", seed.company_id)
          .eq("order_number", seed.order_number)
          .order("created_at", { ascending: true });
        const list = (rows ?? []) as StoreOrderRow[];
        const subtotal = list.reduce((s: number, r: StoreOrderRow) => s + Number(r.preco_original ?? r.preco_unitario ?? 0) * Number(r.quantidade ?? 0), 0);
        const desconto = list.reduce((s: number, r: StoreOrderRow) => s + Number(r.desconto_valor ?? 0), 0);
        const total = list.reduce((s: number, r: StoreOrderRow) => s + Number(r.preco_total ?? 0), 0);
        const first = (list[0] as StoreOrderRow | undefined) ?? (seed as UnknownRecord);
        const firstCustomer = ((first as UnknownRecord).customer as SaleCustomer | undefined) ?? null;
        sale = {
          source: "site",
          id: seed.id,
          sale_number: seed.order_number,
          company_id: seed.company_id,
          customer_id: seed.customer_id,
          customer_name: firstCustomer?.nome ?? null,
          customer_document: firstCustomer?.cpf_cnpj ?? null,
          payment_method: seed.forma_pagamento,
          subtotal, discount: desconto, total,
          status: seed.status,
          created_at: seed.created_at,
          spedy_invoice_id: null,
          spedy_invoice_status: null,
          customer: firstCustomer,
          items: list.map((r: StoreOrderRow) => ({
            id: r.id,
            product_id: r.product_id,
            product_name: r.produto_nome,
            quantity: Number(r.quantidade ?? 0),
            unit_price: Number(r.preco_unitario ?? 0),
            discount: Number(r.desconto_valor ?? 0),
            total: Number(r.preco_total ?? 0),
            source_company_id: r.source_company_id ?? r.product?.company_id ?? seed.company_id,
            product: r.product,
          })),
        };
      }
    }

    // 3) Fallback: pedido Food (food_orders)
    if (!sale) {
      let foodOrderId = sale_id;
      const { data: foodItem } = await supabase
        .from("food_order_items")
        .select("order_id")
        .eq("id", sale_id)
        .maybeSingle();
      if (foodItem?.order_id) foodOrderId = foodItem.order_id;

      const { data: food } = await supabase
        .from("food_orders")
        .select(`
          id, numero, store_id, cliente_nome, cliente_telefone, endereco,
          pagamento, total, status, created_at,
          items:food_order_items(id, product_id, qtd, nome_snapshot, preco_unit)
        `)
        .eq("id", foodOrderId)
        .maybeSingle();
      if (food) {
        const foodAddress = food.endereco as FoodOrderAddress | null;
        const { data: storeRow } = await supabase.from("food_stores").select("company_id").eq("id", food.store_id).maybeSingle();
        const productIds = (food.items || []).map((it: FoodOrderItem) => it.product_id).filter(Boolean);
        const productsMap: Record<string, UnknownRecord> = {};
        if (productIds.length) {
          const { data: prods } = await supabase.from("products").select(productFiscalCols).in("id", productIds);
          (prods || []).forEach((p: UnknownRecord) => {
            const id = String(p.id ?? "");
            if (id) productsMap[id] = p;
          });
        }
        const items = (food.items || []).map((it: FoodOrderItem) => ({
          id: it.id,
          product_id: it.product_id,
          product_name: it.nome_snapshot,
          quantity: Number(it.qtd ?? 0),
          unit_price: Number(it.preco_unit ?? 0),
          discount: 0,
          total: Number(it.preco_unit ?? 0) * Number(it.qtd ?? 0),
          product: it.product_id ? productsMap[String(it.product_id)] ?? null : null,
        }));
        const subtotal = items.reduce((s: number, r: InvoiceItem) => s + (r.unit_price ?? 0) * r.quantity, 0);
        sale = {
          source: "food",
          id: food.id,
          sale_number: String(food.numero),
          company_id: storeRow?.company_id,
          customer_id: null,
          customer_name: food.cliente_nome,
          customer_document: null,
          payment_method: food.pagamento,
          subtotal, discount: 0, total: Number(food.total ?? subtotal),
          status: food.status,
          created_at: food.created_at,
          spedy_invoice_id: null,
          spedy_invoice_status: null,
          customer: {
            nome: food.cliente_nome,
            telefone: food.cliente_telefone,
            cpf_cnpj: null,
            indicador_ie: "9",
            endereco_rua: foodAddress?.rua ?? null,
            endereco_numero: foodAddress?.numero ?? null,
            endereco_bairro: foodAddress?.bairro ?? null,
            endereco_cidade: foodAddress?.cidade ?? null,
            endereco_uf: foodAddress?.uf ?? null,
            endereco_cep: foodAddress?.cep ?? null,
          },
          items,
        };
      }
    }

    if (!sale) {
      console.error("Pedido não encontrado nas tabelas sales/sale_items/store_orders/food_orders/food_order_items:", sale_id);
      return new Response(JSON.stringify({ error: `Pedido não encontrado (id=${sale_id})`, details: saleErr?.message }), {

        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // === Faturamento parcial: escopo de itens e empresa emitente ===
    // A tela pode pedir a nota de apenas parte dos itens (ex.: itens da filial),
    // informando `overrides.item_scope` e, opcionalmente, `issuer_company_id`.
    const originalCompanyId = String(sale.company_id ?? "");
    const issuerCompanyId = (overrides as UnknownRecord | undefined)?.issuer_company_id
      ? String((overrides as UnknownRecord).issuer_company_id)
      : originalCompanyId;
    const scopeList: UnknownRecord[] = Array.isArray((overrides as UnknownRecord | undefined)?.item_scope)
      ? ((overrides as UnknownRecord).item_scope as UnknownRecord[])
      : [];
    const selectedScope = selectProductInvoiceItems({
      items: sale.items ?? [],
      scope: scopeList,
      issuerCompanyId,
      orderCompanyId: originalCompanyId,
    });
    if (!selectedScope.ok) {
      return new Response(JSON.stringify({ error: selectedScope.error }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    sale.items = selectedScope.items as SaleItem[];
    const scopeSuffix = selectedScope.suffix;
    if (selectedScope.scoped) {
      const scopedTotal = round2((sale.items ?? []).reduce((s: number, it: SaleItem) => s + toNum(it.total), 0));
      (sale as UnknownRecord).discount = 0;
      (sale as UnknownRecord).subtotal = scopedTotal;
      (sale as UnknownRecord).total = scopedTotal;
    }
    sale.company_id = issuerCompanyId;

    companyIdForLog = sale.company_id != null ? String(sale.company_id) : null;

    // === Load company-specific fiscal configuration (Área Interna da Contabilidade) ===
    const { data: company, error: companyErr } = await supabase
      .from("companies")
      .select("*")
      .eq("id", sale.company_id)
      .single();

    if (companyErr || !company) {
      return new Response(JSON.stringify({ error: "Empresa emissora não encontrada", details: companyErr?.message }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Strict validation before calling Spedy
    const missing: string[] = [];
    if (!company.spedy_company_id) missing.push("Empresa não criada na Spedy (spedy_company_id)");
    if (!company.spedy_environment) missing.push("Ambiente (spedy_environment)");
    if (company.certificate_status !== "valido") missing.push(`Certificado inválido (status=${company.certificate_status ?? "não enviado"})`);
    if (company.certificate_valid_until && new Date(company.certificate_valid_until) < new Date()) missing.push("Certificado vencido");
    // fiscal_ready_to_issue is derived from the other checks above; if all pass, auto-flip it
    if (!company.fiscal_ready_to_issue && missing.length === 0) {
      await supabase.from("companies").update({ fiscal_ready_to_issue: true }).eq("id", company.id);
    }

    if (missing.length) {
      await log("preflight", "CHECK", 400, {
        sale_id: sale.id,
        company_id: company.id,
        cnpj: company.cnpj,
        spedy_company_id: company.spedy_company_id,
        environment: company.spedy_environment,
        certificate_status: company.certificate_status,
        fiscal_ready_to_issue: company.fiscal_ready_to_issue,
      }, { missing }, `Configuração fiscal incompleta: ${missing.join("; ")}`);
      return new Response(JSON.stringify({
        ok: false,
        error: "Configuração fiscal da empresa incompleta. Complete o cadastro em Contabilidade > Empresas > Fiscal antes de emitir.",
        missing,
        company_id: company.id,
        cnpj: company.cnpj,
      }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const isProd = company.spedy_environment === "production";
    const baseUrl = company.spedy_api_url || (isProd ? "https://api.spedy.com.br/v1" : "https://sandbox-api.spedy.com.br/v1");

    // Fetch API key — emission must use the per-company key returned by Spedy.
    // Do NOT fall back to the master key for NF-e: product-invoices authenticates
    // the emitter by X-Api-Key. Using the master key emits as the master account
    // and causes SPD003 when the certificate belongs to the child company.
    let apiKey: string | null = null;
    let apiKeySource: "spedy_company_api_key" | "spedy_company_api_key_autofetched" | "spedy_company_api_key_recreated" = "spedy_company_api_key";
    let currentSpedyCompanyId: string | null = company.spedy_company_id;

    const { data: companyKey, error: companyKeyErr } = await supabase.rpc("get_company_spedy_company_api_key", { p_company_id: company.id });
    if (companyKeyErr) {
      await log("get_company_spedy_company_api_key", "RPC", 400, { company_id: company.id }, null, companyKeyErr.message);
    }
    if (companyKey) {
      if (isMaskedApiKey(companyKey as string)) {
        await supabase
          .from("companies")
          .update({ spedy_company_api_key_encrypted: null })
          .eq("id", company.id);
        await log(
          "get_company_spedy_company_api_key",
          "RPC",
          400,
          { company_id: company.id, spedy_company_id: company.spedy_company_id },
          { masked: true, sample: String(companyKey).slice(0, 6) + "…" },
          "API Key própria da empresa está mascarada e foi ignorada",
        );
      } else {
        apiKey = companyKey as string;
      }
    }

    // Fetch master key only to attempt one best-effort sync of the child company key.
    // Spedy usually returns apiCredentials.apiKey masked on GET, so this is diagnostic only.
    const { data: masterKey, error: keyErr } = await userClient.rpc("get_company_spedy_api_key", { p_company_id: company.id });
    const masterApiKey = (masterKey as string) || null;
    if (keyErr) {
      await log("get_company_spedy_api_key", "RPC", 400, { company_id: company.id }, null, keyErr.message);
    }

    if (!apiKey && masterApiKey && company.spedy_company_id) {
      // Spedy usually returns apiCredentials.apiKey masked on GET. If it happens
      // to return a full key, persist it; otherwise we attempt a safe repair below.
      try {
        const res = await fetch(`${baseUrl}/companies/${company.spedy_company_id}`, {
          headers: { "X-Api-Key": masterApiKey },
        });
        const body = await res.json().catch(() => ({}));
        const fetchedKey = extractSpedyCompanyApiKey(body);
        if (fetchedKey && !isMaskedApiKey(fetchedKey)) {
          await supabase.rpc("set_company_spedy_company_api_key", { p_company_id: company.id, p_api_key: fetchedKey });
          apiKey = fetchedKey;
          apiKeySource = "spedy_company_api_key_autofetched";
          await log("autofetch_company_api_key", `GET /companies/${company.spedy_company_id}`, res.status, null, { hasKey: true });
        } else {
          await log("autofetch_company_api_key", `GET /companies/${company.spedy_company_id}`, res.status, null,
            { masked: isMaskedApiKey(fetchedKey), sample: fetchedKey ? String(fetchedKey).slice(0, 6) + "…" : null },
            fetchedKey ? "apiCredentials.apiKey retornada mascarada pela Spedy (só disponível completa na criação)" : "apiCredentials.apiKey ausente");
        }
      } catch (e) {
        await log("autofetch_company_api_key", "GET /companies", 500, null, null, (e as Error).message);
      }
    }

    if (!apiKey && masterApiKey && company.certificate_storage_path && company.certificate_password_encrypted) {
      // Repair legacy rows created by the certificate-upload flow before we saved
      // apiCredentials.apiKey. The only safe way to recover a full company key is
      // to recreate the company in Spedy and immediately persist the returned key.
      try {
        const { payload, missing: payloadMissing } = await buildCompanyPayload(company);
        if (payloadMissing.length) {
          await log("repair_company_api_key", "POST /companies", 400, { missing: payloadMissing }, null, "Não foi possível recriar a empresa na Spedy: cadastro incompleto");
        } else {
          let createRes = await fetch(`${baseUrl}/companies`, {
            method: "POST",
            headers: { "Content-Type": "application/json", "X-Api-Key": masterApiKey },
            body: JSON.stringify(payload),
          });
          let createBody = await createRes.json().catch(() => ({}));
          const duplicateCnpj = String(createBody?.message || createBody?.errors?.[0]?.message || "")
            .toLowerCase()
            .includes("cnpj") && String(createBody?.message || createBody?.errors?.[0]?.message || "")
            .toLowerCase()
            .includes("vinculad");

          if (!createRes.ok && duplicateCnpj && currentSpedyCompanyId) {
            const deleteRes = await fetch(`${baseUrl}/companies/${currentSpedyCompanyId}`, {
              method: "DELETE",
              headers: { "X-Api-Key": masterApiKey },
            });
            const deleteBody = await deleteRes.json().catch(() => ({}));
            await log("repair_company_api_key", `DELETE /companies/${currentSpedyCompanyId}`, deleteRes.status, { company_id: company.id, spedy_company_id: currentSpedyCompanyId }, deleteBody, deleteRes.ok ? undefined : (deleteBody?.message || deleteBody?.errors?.[0]?.message || `HTTP ${deleteRes.status}`));
            if (deleteRes.ok) {
              createRes = await fetch(`${baseUrl}/companies`, {
                method: "POST",
                headers: { "Content-Type": "application/json", "X-Api-Key": masterApiKey },
                body: JSON.stringify(payload),
              });
              createBody = await createRes.json().catch(() => ({}));
            }
          }

          const newSpedyId = createBody?.id || createBody?.data?.id || createBody?.companyId || null;
          const newCompanyKey = extractSpedyCompanyApiKey(createBody);

          if (createRes.ok && newSpedyId && newCompanyKey && !isMaskedApiKey(newCompanyKey)) {
            await supabase.from("companies").update({
              spedy_company_id: String(newSpedyId),
              spedy_connected: true,
              spedy_api_url: baseUrl,
              spedy_last_sync_at: new Date().toISOString(),
            }).eq("id", company.id);
            await supabase.rpc("set_company_spedy_company_api_key", { p_company_id: company.id, p_api_key: newCompanyKey });
            apiKey = newCompanyKey;
            apiKeySource = "spedy_company_api_key_recreated";
            currentSpedyCompanyId = String(newSpedyId);
            await log("repair_company_api_key", "POST /companies", createRes.status, { company_id: company.id }, { spedy_company_id: newSpedyId, company_api_key_saved: true });

            const { data: certPassword, error: certPwdErr } = await userClient.rpc("get_company_certificate_password", { p_company_id: company.id });
            const certDownload = await supabase.storage.from("company-certificates").download(company.certificate_storage_path);
            if (certPwdErr || certDownload.error || !certPassword || !certDownload.data) {
              await log("repair_certificate_upload", "POST /companies/{id}/certificates", 400, { spedy_company_id: newSpedyId }, null, certPwdErr?.message || certDownload.error?.message || "Certificado/senha não encontrado para reenviar");
            } else {
              const form = new FormData();
              const certBlob = certDownload.data as Blob;
              const filename = String(company.certificate_storage_path).split("/").pop() || "certificado.pfx";
              form.append("certificateFile", certBlob, filename);
              form.append("password", certPassword as string);
              const certRes = await fetch(`${baseUrl}/companies/${newSpedyId}/certificates`, {
                method: "POST",
                headers: { "X-Api-Key": masterApiKey, Accept: "application/json" },
                body: form,
              });
              const certBody = await certRes.json().catch(() => ({}));
              await log("repair_certificate_upload", `POST /companies/${newSpedyId}/certificates`, certRes.status, { spedy_company_id: newSpedyId, filename }, certBody, certRes.ok ? undefined : (certBody?.message || certBody?.errors?.[0]?.message || `HTTP ${certRes.status}`));
              if (certRes.ok) {
                await supabase.from("companies").update({
                  certificate_status: "valido",
                  certificate_last_validation_at: new Date().toISOString(),
                  certificate_message: "Certificado reenviado após recriação da empresa na Spedy",
                }).eq("id", company.id);
              }
            }
          } else {
            await log("repair_company_api_key", "POST /companies", createRes.status, { company_id: company.id }, { spedy_company_id: newSpedyId, has_key: !!newCompanyKey, masked: isMaskedApiKey(newCompanyKey) }, createBody?.message || createBody?.errors?.[0]?.message || "Spedy não retornou API Key própria completa");
          }
        }
      } catch (e) {
        await log("repair_company_api_key", "POST /companies", 500, { company_id: company.id }, null, (e as Error).message);
      }
    }

    if (!apiKey) {
      await log("preflight_api_key", "CHECK", 400, {
        company_id: company.id,
        spedy_company_id: currentSpedyCompanyId,
        has_master_api_key: !!company.spedy_api_key_encrypted,
        has_company_api_key: !!company.spedy_company_api_key_encrypted,
      }, null, "API Key própria da empresa ausente ou mascarada; emissão bloqueada para evitar SPD003");
      return new Response(JSON.stringify({
        ok: false,
        error: "API Key própria da empresa não encontrada ou está mascarada. A emissão foi bloqueada para não sair pela empresa master e gerar SPD003. Recrie a empresa na Spedy pela aba Fiscal ou salve a API Key completa da empresa em Contabilidade > Empresas > Fiscal > API Key da empresa.",
      }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    if (docType === "NFCE") {
      const { payload: nfceSettingsPayload, safePayload: safeNfceSettingsPayload, missing: nfceMissing } = buildNfceSettingsPayload(company);
      if (nfceMissing.length) {
        await log("preflight_nfce_token", "CHECK", 400, {
          company_id: company.id,
          spedy_company_id: currentSpedyCompanyId,
          missing: nfceMissing,
        }, null, `Configuração NFC-e incompleta: ${nfceMissing.join("; ")}`);
        return new Response(JSON.stringify({
          ok: false,
          error: "Token NFC-e da SEFAZ não configurado. Preencha Id Token (cIdToken) e CSC em Contabilidade > Empresas > Fiscal > Token NFC-e da SEFAZ.",
          missing: nfceMissing,
        }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      if (!masterApiKey || !currentSpedyCompanyId) {
        await log("preflight_nfce_token", "CHECK", 400, {
          company_id: company.id,
          spedy_company_id: currentSpedyCompanyId,
          has_master_api_key: !!masterApiKey,
        }, null, "Não foi possível sincronizar token NFC-e na Spedy");
        return new Response(JSON.stringify({
          ok: false,
          error: "Não foi possível sincronizar o Token NFC-e na Spedy. Valide a API Key master e recrie/sincronize a empresa na aba Fiscal.",
        }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      const settingsEndpoint = `/companies/${currentSpedyCompanyId}/settings`;
      const syncRes = await fetch(`${baseUrl}${settingsEndpoint}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", "X-Api-Key": masterApiKey },
        body: JSON.stringify(nfceSettingsPayload),
      });
      const syncBody = await syncRes.json().catch(() => ({}));
      await log(
        "sync_nfce_settings",
        "PUT",
        syncRes.status,
        { company_id: company.id, spedy_company_id: currentSpedyCompanyId, payload: safeNfceSettingsPayload },
        syncBody,
        syncRes.ok ? undefined : (syncBody?.message || syncBody?.errors?.[0]?.message || `HTTP ${syncRes.status}`),
      );
      if (!syncRes.ok) {
        return new Response(JSON.stringify({
          ok: false,
          error: "Falha ao sincronizar o Token NFC-e na Spedy antes da emissão.",
          details: syncBody,
        }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
    }

    // Defaults for CFOP/CST come from tenant fiscal_settings (non-credential)
    const { data: settings } = await supabase
      .from("fiscal_settings")
      .select("default_cfop_interno, default_cfop_interestadual, default_icms_origin, default_icms_cst, default_pis_cst, default_cofins_cst, nfe_serie, nfe_proximo_numero")
      .eq("tenant_id", company.tenant_id ?? "")
      .maybeSingle();



    // Idempotent identifier per sale (Spedy limita integrationId a 36 caracteres)
    const INTEGRATION_ID_MAX = 36;
    const shortHash = (value: string) => {
      let hash = 0;
      for (let index = 0; index < value.length; index += 1) hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
      return hash.toString(36).toUpperCase().padStart(6, "0").slice(0, 6);
    };
    const capIntegrationId = (value: string) => {
      if (value.length <= INTEGRATION_ID_MAX) return value;
      const tail = `-${shortHash(value)}`;
      return `${value.slice(0, INTEGRATION_ID_MAX - tail.length)}${tail}`;
    };
    const integrationPrefix = sale.source === "food" ? "FOOD" : sale.source === "site" ? "SITE" : "PDV";
    const companyIntegrationScope = String(company.id).replace(/-/g, "").slice(0, 12);
    const legacyBaseIntegrationId = capIntegrationId(docType === "NFCE"
      ? `${integrationPrefix}-NFCE-${sale.sale_number}${scopeSuffix}`
      : `${integrationPrefix}-${sale.sale_number}${scopeSuffix}`);
    const baseIntegrationId = capIntegrationId(docType === "NFCE"
      ? `${integrationPrefix}-NFCE-${companyIntegrationScope}-${sale.sale_number}${scopeSuffix}`
      : `${integrationPrefix}-${companyIntegrationScope}-${sale.sale_number}${scopeSuffix}`);


    // Check for existing attempts. Rejected attempts must not be reused because
    // Spedy treats integrationId as idempotent and can return the old dhEmi.
    const { data: attempts } = await supabase
      .from("fiscal_invoices")
      .select("id, company_id, integration_id, spedy_invoice_id, status, invoice_number, series, pdf_url, xml_url")
      .eq("company_id", sale.company_id)
      .or(`integration_id.eq.${baseIntegrationId},integration_id.like.${baseIntegrationId}-R%,integration_id.eq.${legacyBaseIntegrationId},integration_id.like.${legacyBaseIntegrationId}-R%`)
      .order("created_at", { ascending: false })
      .limit(20);

    // Notas canceladas NÃO bloqueiam a reemissão: a numeração cancelada fica
    // livre na SEFAZ e pode ser reaproveitada (ou substituída pelo próximo
    // número da sequência, conforme escolha do usuário).
    const REEMIT_STATUSES = ["rejected", "failed", "error", "canceled", "cancelled"];
    const existing = (attempts ?? []).find((attempt: UnknownRecord) =>
      attempt.status && !REEMIT_STATUSES.includes(String(attempt.status).toLowerCase())
    );

    if (existing && existing.status && !REEMIT_STATUSES.includes(String(existing.status).toLowerCase())) {
      // Already emitted or in progress: don't duplicate; return current state
      return new Response(JSON.stringify({
        ok: true,
        duplicated: true,
        integration_id: existing.integration_id,
        spedy_invoice_id: existing.spedy_invoice_id,
        status: existing.status,
        pdf_url: existing.pdf_url,
        xml_url: existing.xml_url,
      }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Última nota cancelada deste pedido (permite reaproveitar número/série)
    const canceledAttempt = (attempts ?? []).find((attempt: UnknownRecord) =>
      ["canceled", "cancelled"].includes(String(attempt.status ?? "").toLowerCase())
      && Number(attempt.invoice_number) > 0
    );

    const reattempts = (attempts ?? []).filter((attempt: UnknownRecord) =>
      REEMIT_STATUSES.includes(String(attempt.status ?? "").toLowerCase())
    ).length;
    const reattemptSuffix = `-R${Date.now().toString(36).toUpperCase()}`;
    const integrationId = reattempts > 0
      ? `${baseIntegrationId.slice(0, INTEGRATION_ID_MAX - reattemptSuffix.length)}${reattemptSuffix}`
      : baseIntegrationId;

    // Build receiver — fallback lookup by name/document if sale is not linked to a pdv_customer
    let c: SaleCustomer = sale.customer ?? {};
    const hasAddress = c && (c.endereco_rua || c.endereco_cidade || c.endereco_cep);
    if (!hasAddress) {
      const doc = onlyDigits(sale.customer_document || c.cpf_cnpj || "");
      const name = (sale.customer_name || c.nome || "").trim();
      const q = supabase
        .from("pdv_customers")
        .select("*")
        .eq("company_id", sale.company_id)
        .limit(1);
      let fallback: UnknownRecord | null = null;
      if (doc) {
        const { data } = await q.filter("cpf_cnpj", "ilike", `%${doc.slice(0, 8)}%`);
        fallback = data?.[0];
      }
      if (!fallback && name) {
        const { data } = await supabase
          .from("pdv_customers")
          .select("*")
          .eq("company_id", sale.company_id)
          .ilike("nome", name)
          .limit(1);
        fallback = data?.[0];
      }
      if (fallback) c = { ...fallback, ...c };
    }

    // IE do destinatário: 1=Contribuinte, 2=Isento, 9=Não contribuinte
    const customerDoc = onlyDigits(c.cpf_cnpj || sale.customer_document);
    // Se o cliente do PDV não tem IE gravada, tenta puxar do cadastro fiscal
    // pelo CNPJ completo e dentro da mesma empresa. A IE pertence ao
    // estabelecimento, portanto nunca deve vir de outra filial pela raiz do CNPJ.
    if (!onlyDigits(c.inscricao_estadual) && customerDoc.length === 14) {
      const formattedCustomerDoc = customerDoc.replace(
        /^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/,
        "$1.$2.$3/$4-$5",
      );

      const { data: tomadores } = await supabase
        .from("tomadores")
        .select("cpf_cnpj, inscricao_estadual, indicador_ie, endereco_uf")
        .eq("company_id", sale.company_id)
        .in("cpf_cnpj", [customerDoc, formattedCustomerDoc])
        .limit(2);

      const match = (tomadores as UnknownRecord[] | null ?? []).find((row) =>
        onlyDigits(String(row.cpf_cnpj ?? "")) === customerDoc &&
        Boolean(onlyDigits(String(row.inscricao_estadual ?? "")))
      );

      if (match) {
        c = {
          ...c,
          inscricao_estadual: String(match.inscricao_estadual),
          indicador_ie: "1",
        };
        console.log("[Spedy] IE do destinatário recuperada do tomador pelo CNPJ exato");
      }
    }
    // Override explícito da tela de emissão (cenário fiscal) tem prioridade
    const overrideIndIe = String((overrides as UnknownRecord | undefined)?.indicador_ie ?? "").trim();
    const overrideIe = onlyDigits(String((overrides as UnknownRecord | undefined)?.inscricao_estadual ?? ""));
    if (overrideIe) c = { ...c, inscricao_estadual: overrideIe };

    const ieDigits = onlyDigits(c.inscricao_estadual);

    const indIe = ["1", "2", "9"].includes(overrideIndIe)
      ? overrideIndIe
      : ieDigits
        ? "1"
        : String(c.indicador_ie || "9");
    const isNaoContribuinte = indIe === "9";
    const isConsumidorFinal =
      String(c.categoria || "").toLowerCase().includes("final") || !customerDoc;
    // Para NFC-e ao consumidor final sem CPF, o destinatário pode ser omitido (SEFAZ aceita).
    const omitReceiver = docType === "NFCE" && (isNaoContribuinte || isConsumidorFinal) && !customerDoc;
    const receiverBase: ReceiverBase = {
      name: c.nome || sale.customer_name,
      federalTaxNumber: customerDoc || undefined,
      email: c.email || undefined,
      icmsTaxpayer: Number(indIe) || 9,
    };
    // Endereço só é enviado se tivermos dados suficientes (obrigatório em NF-e; opcional em NFC-e)
    const receiverNumber = sanitizeAddressNumber(c.endereco_numero);
    if (c.endereco_rua || c.endereco_cidade || c.endereco_cep) {
      receiverBase.address = {
        street: truncate(c.endereco_rua, ADDRESS_LIMITS.street),
        number: receiverNumber.number,
        complement: nonEmpty(truncate(c.endereco_complemento, ADDRESS_LIMITS.complement)),
        district: truncate(c.endereco_bairro, ADDRESS_LIMITS.district),
        postalCode: onlyDigits(c.endereco_cep),
        city: {
          code: overrides?.city_code || undefined,
          name: truncate(c.endereco_cidade, ADDRESS_LIMITS.cityName),
          state: String(c.endereco_uf ?? "").trim().toUpperCase(),
        },
      };
    }
    // Telefone gravado indevidamente no campo número é reaproveitado como telefone.
    const receiverPhone = onlyDigits(String((c as UnknownRecord).telefone ?? (c as UnknownRecord).celular ?? "")) || receiverNumber.phone;
    if (receiverPhone) (receiverBase as UnknownRecord).phone = receiverPhone;
    const receiver: ReceiverBase | undefined = omitReceiver ? undefined : {
      ...receiverBase,
      ...(overrides?.receiver as UnknownRecord | undefined ?? {}),
    };
    if (receiver) {
      receiver.icmsTaxpayer = Number(indIe) || 9;
      // A IE só pode ser enviada quando o destinatário é contribuinte (indIe = 1).
      // Enviar IE com indicador 2/9 gera a rejeição 209 "IE do destinatário não cadastrada".
      if (indIe === "1" && ieDigits) receiver.stateTaxNumber = ieDigits;
      else delete receiver.stateTaxNumber;
      // Garante os limites da Spedy mesmo quando o endereço vem de overrides.
      const addr = receiver.address as UnknownRecord | undefined;
      if (addr) {
        const fixed = sanitizeAddressNumber(addr.number);
        addr.number = fixed.number;
        if (addr.street) addr.street = truncate(addr.street, ADDRESS_LIMITS.street);
        if (addr.district) addr.district = truncate(addr.district, ADDRESS_LIMITS.district);
        if (addr.complement) addr.complement = truncate(addr.complement, ADDRESS_LIMITS.complement);
        const city = addr.city as UnknownRecord | undefined;
        if (city?.name) city.name = truncate(city.name, ADDRESS_LIMITS.cityName);
      }
    }

    // Build items with defaults fallback
    const itemOverrideList = Array.isArray(overrides?.items) ? overrides.items : [];
    const getItemOverride = (it: SaleItem): UnknownRecord => {
      const byId = itemOverrideList.find((ov: UnknownRecord) => String(ov?.sale_item_id || ov?.item_id || ov?.id || "") === String(it.id));
      return byId ?? {};
    };
    // --- Descontos -------------------------------------------------------
    // SEFAZ exige vProd = qCom x vUnCom; qualquer abatimento vai em vDesc.
    // 1) desconto do próprio item (coluna discount) ou diferença bruto x total gravado
    // 2) desconto geral do pedido, rateado proporcionalmente entre os itens
    const rawItems: SaleItem[] = sale.items ?? [];
    const itemMoney = rawItems.map((it: SaleItem) => {
      const qty = toNum(it.quantity);
      let unit = round2(toNum(it.unit_price));
      let gross = round2(qty * unit);
      const storedNet = round2(Number(it.total) || gross);
      if (qty > 0 && (gross < storedNet - 0.004 || unit <= 0)) {
        // Unitário não reproduz o total gravado: recalcula com mais casas.
        unit = Math.round((storedNet / qty) * 1e6) / 1e6;
        gross = round2(qty * unit);
      }
      if (qty <= 0) gross = storedNet;
      const ownDiscount = round2(Math.max(0, toNum((it as UnknownRecord).discount)));
      const discount = round2(Math.min(gross, Math.max(round2(gross - storedNet), ownDiscount)));
      return { qty, unit, gross, discount, net: round2(gross - discount) };
    });
    // Rateio do desconto geral da venda
    const saleDiscount = round2(Math.max(0, toNum((sale as UnknownRecord).discount)));
    const netSum = round2(itemMoney.reduce((s, m) => s + m.net, 0));
    if (saleDiscount > 0 && netSum > saleDiscount) {
      let allocated = 0;
      itemMoney.forEach((m, i) => {
        const share = i === itemMoney.length - 1
          ? round2(saleDiscount - allocated)
          : round2((m.net / netSum) * saleDiscount);
        const applied = Math.min(share, m.net);
        allocated = round2(allocated + applied);
        m.discount = round2(m.discount + applied);
        m.net = round2(m.gross - m.discount);
      });
    }

    const fiscalErrors = rawItems.flatMap((it: SaleItem) => {
      const override = getItemOverride(it);
      const fiscal = { ...(it.product ?? {}), ...override };
      const label = String(fiscal.name ?? it.product_name ?? "Item");
      const ncm = onlyDigits(String(fiscal.ncm ?? ""));
      const cfop = onlyDigits(String(fiscal.cfop ?? settings?.default_cfop_interno ?? ""));
      const icmsCode = normalizeIcmsCode(fiscal.cst_icms ?? settings?.default_icms_cst);
      const errors: string[] = [];
      if (ncm.length !== 8 || ncm === "00000000") errors.push(`${label}: informe um NCM válido com 8 dígitos.`);
      if (cfop.length !== 4 || cfop === "0000") errors.push(`${label}: informe um CFOP válido com 4 dígitos.`);
      if (!icmsCode || (!ICMS_CODES_WITH_BASE.has(icmsCode) && !ICMS_CODES_WITHOUT_BASE.has(icmsCode))) {
        errors.push(`${label}: informe um CST/CSOSN de ICMS válido.`);
      }
      return errors;
    });
    if (fiscalErrors.length > 0) {
      return new Response(JSON.stringify({
        ok: false,
        error: `Não é possível enviar a NF-e:\n• ${fiscalErrors.join("\n• ")}`,
        details: { validation: fiscalErrors },
      }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const items = rawItems.map((it: SaleItem, idx: number) => {

      const itemFiscalOverride = getItemOverride(it);
      // Do not let empty override values (ex.: ncm: "") clobber real product data.
      const cleanedOverride: UnknownRecord = {};
      for (const [k, v] of Object.entries(itemFiscalOverride || {})) {
        if (v !== null && v !== undefined && v !== "") cleanedOverride[k] = v;
      }
      const p = { ...(it.product ?? {}), ...cleanedOverride };
      // Impostos já resolvidos pelo cenário fiscal na tela de emissão.
      // Quando presentes, são a fonte da verdade (o DANFE precisa bater com a tela).
      const computed = (cleanedOverride.computed && typeof cleanedOverride.computed === "object")
        ? cleanedOverride.computed as UnknownRecord
        : null;
      const money = itemMoney[idx];
      const qty = money.qty;
      const unit = money.unit;
      const grossTotal = money.gross;
      const discountItem = money.discount;
      // Base dos impostos = valor líquido do item (bruto - desconto)
      const totalItem = money.net;
      const computedTotal = computed ? toNum(computed.totalItem) : 0;
      const computedScale = computed && computedTotal > 0 ? totalItem / computedTotal : 1;
      const scaledComputedMoney = (key: string) => round2(toNum(computed?.[key]) * computedScale);


      const rateIcmsRaw = toNum(p.aliquota_icms);
      const ratePis = computed ? toNum(computed.pisRate) : toNum(p.aliquota_pis);
      const rateCofins = computed ? toNum(computed.cofinsRate) : toNum(p.aliquota_cofins);
      // Tipo de base ICMS controla como a BC é montada — evita rejeição de somatório
      const tipoBase = String(p.tipo_base_icms || "integral").toLowerCase();
      const icmsCst = normalizeIcmsCode(p.cst_icms || settings?.default_icms_cst || 0) || "00";
      const hasIcmsBase = icmsCodeHasBase(icmsCst, tipoBase);
      const reducaoPct = computed
        ? (hasIcmsBase ? Math.min(100, Math.max(0, toNum(computed.icmsBaseTaxReduction))) : 0)
        : !hasIcmsBase ? 0
        : tipoBase === "integral" ? 0
        : Math.min(100, Math.max(0, toNum(p.reducao_bc_icms)));
      const rateIcms = computed
        ? (hasIcmsBase ? toNum(computed.icmsRate) : 0)
        : (hasIcmsBase ? rateIcmsRaw : 0);
      const icmsBaseTax = computed
        ? (hasIcmsBase ? scaledComputedMoney("icmsBaseTax") : 0)
        : (hasIcmsBase ? round2(totalItem * (1 - reducaoPct / 100)) : 0);
      const icmsAmount = computed
        ? (hasIcmsBase ? scaledComputedMoney("icmsAmount") : 0)
        : round2((icmsBaseTax * rateIcms) / 100);
      const pisBaseTax = computed ? scaledComputedMoney("pisBaseTax") : totalItem;
      const cofinsBaseTax = computed ? scaledComputedMoney("cofinsBaseTax") : totalItem;
      const pisAmount = computed ? scaledComputedMoney("pisAmount") : round2((totalItem * ratePis) / 100);
      const cofinsAmount = computed ? scaledComputedMoney("cofinsAmount") : round2((totalItem * rateCofins) / 100);
      const fcpRate = hasIcmsBase ? (computed ? toNum(computed.fcpRate) : toNum(p.percentual_fcp)) : 0;
      const fcpAmount = fcpRate > 0
        ? (computed ? scaledComputedMoney("fcpAmount") : round2(icmsBaseTax * fcpRate / 100))
        : 0;
      const hasSt = computed
        ? toNum(computed.icmsStRate) > 0 || toNum(computed.icmsStAmount) > 0
        : (!!p.cst_icms_st || ["10", "30", "70", "90", "201", "202", "203", "900"].includes(icmsCst));
      const stMva = toNum(p.mva_icms_st);
      const stReduction = Math.min(100, Math.max(0, toNum(p.reducao_bc_icms_st)));
      const stRate = computed ? toNum(computed.icmsStRate) : toNum(p.aliquota_icms_st);
      const stBaseTax = hasSt
        ? (computed ? scaledComputedMoney("icmsStBaseTax") : round2(totalItem * (1 + stMva / 100) * (1 - stReduction / 100)))
        : 0;
      const stAmount = hasSt
        ? (computed ? scaledComputedMoney("icmsStAmount") : round2(stBaseTax * stRate / 100))
        : 0;
      const fcpStRate = computed ? toNum(computed.fcpStRate) : toNum(p.percentual_fcp_st);
      // IPI — só é enviado quando há alíquota/CST definidos pelo cenário
      const ipiRate = computed ? toNum(computed.ipiRate) : toNum(p.aliquota_ipi);
      const ipiCst = String(p.cst_ipi ?? "").trim();
      const ipiAmount = computed ? scaledComputedMoney("ipiAmount") : round2(totalItem * ipiRate / 100);
      const hasIpi = ipiRate > 0 || !!ipiCst;

      return {
        code: p.codigo_fiscal || p.sku || String(p.id ?? "").slice(0, 8),
        description: p.name || it.product_name,
        ncm: normalizeNcm(String(p.ncm ?? null)),
        cfop: Number(p.cfop || settings?.default_cfop_interno || 5102),
        unit: p.unit || "UN",
        quantity: qty,
        unitAmount: unit,
        totalAmount: grossTotal,
        ...(discountItem > 0 ? { discountAmount: discountItem } : {}),
        unitTax: p.unit || "UN",
        quantityTax: qty,
        unitTaxAmount: unit,
        makeupTotal: true,

        taxes: {
          icms: {
            origin: toNum(p.origem ?? settings?.default_icms_origin ?? 0),
            ...icmsTaxCodePayload(icmsCst),
            ...(hasIcmsBase ? {
              baseTaxModality: toNum(p.modalidade_bc_icms ?? 3),
              baseTax: icmsBaseTax,
              baseTaxReduction: reducaoPct,
              rate: rateIcms,
              amount: icmsAmount,
            } : {
              baseTax: 0,
              rate: 0,
              amount: 0,
            }),
            ...(fcpRate > 0 ? { fcpRate, fcpAmount } : {}),
            ...(hasSt ? {
              baseTaxStModality: toNum(p.modalidade_bc_icms_st ?? 4),
              stMarginAmount: stMva,
              baseTaxStReduction: stReduction,
              stRate,
              baseTaxSt: stBaseTax,
              stAmount,
              ...(fcpStRate > 0 ? { fcpStRate } : {}),
            } : {}),
          },
          ...(hasIpi ? {
            ipi: {
              cst: ipiCst || (ipiRate > 0 ? "50" : "53"),
              baseTax: ipiRate > 0 ? totalItem : 0,
              rate: ipiRate,
              amount: ipiRate > 0 ? ipiAmount : 0,
            },
          } : {}),
          pis: {
            cst: Number(p.cst_pis || settings?.default_pis_cst || 1),
            baseTaxModality: Number(p.pis_bc_modalidade ?? 0),
            baseTax: pisBaseTax,
            rate: ratePis,
            amount: pisAmount,
          },
          cofins: {
            cst: Number(p.cst_cofins || settings?.default_cofins_cst || 1),
            baseTaxModality: Number(p.cofins_bc_modalidade ?? 0),
            baseTax: cofinsBaseTax,
            rate: rateCofins,
            amount: cofinsAmount,
          },
        },
        _totals: { icmsAmount, pisAmount, cofinsAmount, ipiAmount: hasIpi ? ipiAmount : 0, discountAmount: discountItem },
      };
    });

    if (overrides?.items?.length) {
      // Optional payload-level override by index. Raw fiscal fields above are used only
      // to calculate taxes and must not be copied to the Spedy item root.
      (sale.items ?? []).forEach((it: SaleItem, i: number) => {
        const ov = getItemOverride(it);
        if (items[i] && ov?.payload && typeof ov.payload === "object") Object.assign(items[i], ov.payload);
      });
    }

    const productAmount = round2(items.reduce((s: number, i: InvoiceItem) => s + i.totalAmount, 0));
    const icmsBase = round2(items.reduce((s: number, i: InvoiceItem) => s + toNum(i.taxes.icms.baseTax), 0));
    const icmsAmount = round2(items.reduce((s: number, i: InvoiceItem) => s + i._totals.icmsAmount, 0));
    const icmsStBase = round2(items.reduce((s: number, i: InvoiceItem) => s + toNum(i.taxes.icms.baseTaxSt), 0));
    const icmsStAmount = round2(items.reduce((s: number, i: InvoiceItem) => s + toNum(i.taxes.icms.stAmount), 0));
    const fcpAmount = round2(items.reduce((s: number, i: InvoiceItem) => s + toNum(i.taxes.icms.fcpAmount), 0));
    const fcpStAmount = round2(items.reduce((s: number, i: InvoiceItem) => s + toNum(i.taxes.icms.fcpStAmount), 0));
    const pisAmount = round2(items.reduce((s: number, i: InvoiceItem) => s + i._totals.pisAmount, 0));
    const cofinsAmount = round2(items.reduce((s: number, i: InvoiceItem) => s + i._totals.cofinsAmount, 0));
    const ipiAmount = round2(items.reduce((s: number, i: InvoiceItem) => s + toNum(i._totals.ipiAmount), 0));
    const discountTotal = round2(items.reduce((s: number, i: InvoiceItem) => s + toNum(i._totals.discountAmount), 0));
    const netProductAmount = round2(productAmount - discountTotal);
    // Outras despesas: diferença positiva entre o total gravado da venda e os itens líquidos
    const otherCostsAmount = round2(Math.max(0, round2(Number(sale.total) || 0) - netProductAmount));
    // Total da nota = produtos - desconto + outras despesas + ST + FCP-ST + IPI
    const invoiceAmount = round2(
      netProductAmount + otherCostsAmount + icmsStAmount + fcpStAmount + ipiAmount,
    );



    // Strip helper _totals before sending
    items.forEach((i: InvoiceItem) => {
      const item = i as UnknownRecord;
      delete item._totals;
    });

    // Payment amount MUST equal the invoice total that SEFAZ computes
    // (sum of items). Using sale.total can drift by cents (freight/discount
    // rounding) and triggers "Ausência de troco" when payments > total.
    const payments = [{
      method: sale.payment_method ? PAYMENT_MAP[sale.payment_method] ?? "other" : "other",
      amount: invoiceAmount, // Total final da nota (itens + impostos)
    }];

    const configuredNumber = Number(settings?.nfe_proximo_numero);
    let fiscalNumber = Number.isFinite(configuredNumber) && configuredNumber > 0
      ? Math.trunc(configuredNumber)
      : Math.max(1, Number(sale.sale_number) || 1);
    let fiscalSeries = String(settings?.nfe_serie || "1");

    const ov: UnknownRecord = (overrides as UnknownRecord) || {};

    // Reemissão após cancelamento: o usuário pode optar por reaproveitar o
    // número/série da nota cancelada (a numeração cancelada fica livre na
    // SEFAZ). Sem nota cancelada para este pedido, a opção é inválida.
    if (ov.reuse_canceled_number === true) {
      if (!canceledAttempt) {
        return new Response(JSON.stringify({
          ok: false,
          error: "Nenhuma nota cancelada encontrada para este pedido — não é possível reutilizar o número.",
        }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      fiscalNumber = Math.trunc(Number(canceledAttempt.invoice_number));
      fiscalSeries = String(canceledAttempt.series || fiscalSeries);
    }
    // Enums oficiais da Spedy (swagger v1):
    // SefazInvoicePresenceType: none | presence | internet | telephone | delivery | othersNonPresenceOperation
    // SefazInvoiceTransportFreightModality: byIssuer | byReceiver | byThirdParties | free
    const PRESENCE_VALUES = new Set(["none", "presence", "internet", "telephone", "delivery", "othersNonPresenceOperation"]);
    const FREIGHT_VALUES = new Set(["byIssuer", "byReceiver", "byThirdParties", "free"]);
    const PRESENCE_MAP: Record<string, string> = {
      "0": "none",
      "1": "presence",
      "2": "internet",
      "3": "telephone",
      "4": "delivery",
      "9": "othersNonPresenceOperation",
    };
    const FREIGHT_MAP: Record<string, string> = {
      "0": "byIssuer",
      "1": "byReceiver",
      "2": "byThirdParties",
      "3": "byIssuer",
      "4": "byReceiver",
      "9": "free",
    };
    const rawPresence = String(ov.indicador_presenca ?? "");
    const presenceCandidate = PRESENCE_MAP[rawPresence] ?? (PRESENCE_VALUES.has(rawPresence) ? rawPresence : "presence");
    const presenceType = PRESENCE_VALUES.has(presenceCandidate) ? presenceCandidate : "presence";

    const rawFreight = ov.modalidade_frete === undefined || ov.modalidade_frete === null || ov.modalidade_frete === ""
      ? null
      : String(ov.modalidade_frete);
    const freightCandidate = rawFreight === null
      ? null
      : (FREIGHT_MAP[rawFreight] ?? (FREIGHT_VALUES.has(rawFreight) ? rawFreight : null));
    const freightModality = freightCandidate && FREIGHT_VALUES.has(freightCandidate) ? freightCandidate : null;
    const carrierName = ov.transportadora_nome ? String(ov.transportadora_nome) : null;
    // Bloco transport é opcional: só é enviado quando temos uma modalidade válida
    // ou transportadora informada — nunca com valor de enum inválido.
    const transportBlock = (freightModality || carrierName)
      ? {
          transport: {
            freightModality: freightModality ?? "free",
            ...(carrierName ? { carrier: { name: carrierName } } : {}),
          },
        }
      : {};

    const extraNotes = [ov.observacoes, ov.numero_pedido_compra ? `Pedido de compra: ${ov.numero_pedido_compra}` : ""]
      .filter((s: unknown) => typeof s === "string" && s.trim().length > 0)
      .join(" | ");

    const payload: JsonObject = {
      integrationId,
      number: fiscalNumber,
      series: fiscalSeries,
      isFinalCustomer: ov.consumidor_final === "0" ? false : true,
      issuedOn: formatIssuedOnInSaoPaulo(),
      operationType: "outgoing",
      destination: "internal",
      presenceType,
      operationNature: ov.natureza_operacao || ov.operationNature || "Venda de Mercadoria",
      sendEmailToCustomer: false,
      ...(extraNotes ? { additionalInformation: String(extraNotes).slice(0, 5000) } : {}),
      ...(ov.informacoes_fisco ? { fiscoInformation: String(ov.informacoes_fisco).slice(0, 2000) } : {}),
      ...transportBlock,

      ...(receiver ? { receiver } : {}),

      items,
      payments,
      total: {
        invoiceAmount,
        productAmount,
        icmsBaseTax: icmsBase,
        icmsAmount,
        icmsStBaseTax: icmsStBase,
        icmsStAmount,
        fcpAmount,
        fcpStAmount,
        pisAmount,
        cofinsAmount,
        ...(ipiAmount > 0 ? { ipiAmount } : {}),
        ...(discountTotal > 0 ? { discountAmount: discountTotal } : {}),
        otherCostsAmount, 

      },
    };

    const invoiceResource = docType === "NFCE" ? "consumer-invoices" : "product-invoices";

    // Emission context log — full traceability
    const emissionContext = {
      sale_id: sale.id,
      sale_number: sale.sale_number,
      company_id: company.id,
      company_cnpj: company.cnpj,
      spedy_company_id: currentSpedyCompanyId,
      spedy_environment: company.spedy_environment,
      spedy_api_url: baseUrl,
      certificate_status: company.certificate_status,
      fiscal_ready_to_issue: company.fiscal_ready_to_issue,
      api_key_source: apiKeySource,
      endpoint: `${baseUrl}/${invoiceResource}`,
    };
    await log("emission_context", "INFO", 200, emissionContext, null);

    // POST /product-invoices (NF-e) or /consumer-invoices (NFC-e)
    let emitRes = await fetch(`${baseUrl}/${invoiceResource}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Api-Key": apiKey },
      body: JSON.stringify(payload),
    });
    let emitJson = await emitRes.json().catch(() => ({}));

    const spedyCode = emitJson?.processingDetail?.code || emitJson?.code || null;
    const spedyMsg = extractSpedyErrorMessage(emitJson, emitRes.status);
    const isCertificateSPD003 = String(spedyCode).toUpperCase() === "SPD003" && String(spedyMsg ?? "").toLowerCase().includes("certificado");
    const spd003Hint = isCertificateSPD003
      ? "Certificado não encontrado para o emissor usado nesta emissão. Verifique se o spedy_company_id da emissão é o mesmo da empresa onde o certificado foi enviado."
      : null;

    await log(
      `/${invoiceResource}`,
      "POST",
      emitRes.status,
      { ...emissionContext, payload },
      emitJson,
      isCertificateSPD003 ? spd003Hint! : undefined,
    );

    if (!emitRes.ok && isSpedyAuthError(emitRes.status, emitJson)) {
      await clearCompanyApiKey(supabase, company.id);
      const context = await resolveSpedyAuth(supabase, company.id);
      const retryResult = await resolveCompanyApiKey(supabase, context, {
        forceRefresh: true,
        validateSpedyCompanyCnpj: company.cnpj,
      });

      await supabase.from("spedy_integration_logs").insert({
        company_id: company.id,
        sale_id: sale.id,
        endpoint: "/api_key_refresh_after_401",
        method: "POST",
        status_code: 200,
        request: {
          action: "api_key_refresh_after_401",
          old_source: context.companyKey ? "spedy_company_api_key" : null,
          new_source: retryResult.source,
          validate_spedy_company_cnpj: company.cnpj,
        },
        response: retryResult,
        error: retryResult.error ?? null,
      });

      if (retryResult.apiKey) {
        apiKey = retryResult.apiKey;
        const retryRes = await fetch(`${baseUrl}/${invoiceResource}`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Api-Key": apiKey },
          body: JSON.stringify(payload),
        });
        emitJson = await retryRes.json().catch(() => ({}));
        emitRes = retryRes;
      } else {
        const authErrorMessage = retryResult.source === "company_id_mismatch"
          ? `A chave mestre usada pertence a outra empresa na Spedy (CNPJ ${retryResult.spedyCompanyCnpj}). Verifique o cadastro da empresa e a integração na aba Fiscal.`
          : `Erro de Autenticação (HTTP 401) na Spedy. A chave de API desta empresa é inválida no ambiente ${isProd ? "Produção" : "Homologação (Sandbox)"}. ` +
            `ISSO OCORRE QUANDO:\n` +
            `1. A chave Master na aba Fiscal está incorreta.\n` +
            `2. A empresa não foi sincronizada/criada na Spedy.\n` +
            `3. O ambiente (Sandbox/Produção) selecionado não corresponde à sua conta Spedy.\n\n` +
            `SOLUÇÃO: Vá em Contabilidade > Empresas > aba Fiscal, valide a chave Master e clique em "Sincronizar" para gerar uma nova chave para a empresa.`;

        return new Response(JSON.stringify({
          ok: false,
          status: "unauthorized",
          error: authErrorMessage,
          details: retryResult,
          original_spedy_response: emitJson,
        }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
    }

    if (!emitRes.ok) {
      await supabase.from("fiscal_invoices").upsert({
        company_id: sale.company_id,
        customer_id: sale.customer_id,
        integration_id: integrationId,
        invoice_type: docType === "NFCE" ? "NFC-e" : "NF-e",
        status: "rejected",
        amount: invoiceAmount,
        receiver_name: receiver?.name ?? (sale.customer_name || null),
        receiver_document: receiver?.federalTaxNumber ?? null,
        receiver_email: receiver?.email ?? null,
        receiver_address: receiver?.address ?? null,
        items: items as unknown,
        payments: payments as unknown,
        rejection_reason: (spd003Hint || extractSpedyErrorMessage(emitJson, emitRes.status) || `HTTP ${emitRes.status}`),
        last_error_payload: emitJson as unknown,
        processing_message: extractSpedyErrorMessage(emitJson, emitRes.status),
        processing_code: spedyCode,
      }, { onConflict: "integration_id" });

      // A numeração prevista para a tentativa não é uma NF emitida. Limpa
      // qualquer dado visual antigo da venda, preservando o diagnóstico técnico.
      if (String(sale.spedy_invoice_status || "").toLowerCase() !== "manual") {
        await supabase.from("sales").update({
          spedy_invoice_status: "rejected",
          spedy_invoice_number: null,
          spedy_invoice_model: docType === "NFCE" ? "65" : "55",
          spedy_invoice_xml_url: null,
          spedy_invoice_pdf_url: null,
        }).eq("id", sale.id);
      }

      return new Response(JSON.stringify({
        ok: false,
        status: "rejected",
        error: spd003Hint
          || extractSpedyErrorMessage(emitJson, emitRes.status)
          || (emitRes.status === 401
            ? "Erro de Autenticação (HTTP 401) na Spedy. Verifique as chaves de API na aba Fiscal da empresa."
            : `A Spedy recusou a emissão (HTTP ${emitRes.status}) sem corpo de resposta.`),
        code: spedyCode,
        hint: spd003Hint,
        emission_context: emissionContext,
        details: emitJson,
      }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }


    const spedyId: string = emitJson.id;
    let current = emitJson;

    // Save initial record
    await supabase.from("fiscal_invoices").upsert({
      company_id: sale.company_id,
      customer_id: sale.customer_id,
      integration_id: integrationId,
      spedy_invoice_id: spedyId,
      invoice_type: docType === "NFCE" ? "NFC-e" : "NF-e",
      status: current.status ?? "enqueued",
      amount: invoiceAmount,
      receiver_name: receiver?.name ?? (sale.customer_name || null),
      receiver_document: receiver?.federalTaxNumber ?? null,
      receiver_email: receiver?.email ?? null,
      receiver_address: receiver?.address ?? null,
      operation_nature: payload.operationNature,
      operation_type: payload.operationType,
      destination: payload.destination,
      presence_type: payload.presenceType,
      is_final_customer: true,
      payment_method: payments[0].method,
      icms_amount: icmsAmount,
      pis_amount: pisAmount,
      cofins_amount: cofinsAmount,
      items: items as unknown,
      payments: payments as unknown,
      invoice_number: current.number ?? null,
      series: current.series ?? null,
      access_key: current.accessKey ?? null,
      processing_message: current.processingDetail?.message ?? null,
      processing_code: current.processingDetail?.code ?? null,
    }, { onConflict: "integration_id" });

    // Poll GET /product-invoices/{id}
    const terminal = new Set(["authorized", "rejected", "cancelled", "canceled", "denied"]);
    const start = Date.now();
    while (!terminal.has(String(current.status ?? "").toLowerCase()) && Date.now() - start < 25000) {
      await new Promise((r) => setTimeout(r, 2500));
      const pollRes = await fetch(`${baseUrl}/${invoiceResource}/${spedyId}`, {
        headers: { "X-Api-Key": apiKey },
      });
      const pollJson = await pollRes.json().catch(() => ({}));
      await log(`/${invoiceResource}/${spedyId}`, "GET", pollRes.status, null, pollJson);
      if (pollRes.ok) current = pollJson;
      else break;
    }

    const finalStatus = String(current.status ?? "").toLowerCase();
    const finalNumber = finalStatus === "authorized"
      ? (current.number && Number(current.number) > 0 ? current.number : fiscalNumber)
      : null;
    const finalSeries = current.series || fiscalSeries;
    let pdf_url: string | null = null;
    let xml_url: string | null = null;

    if (finalStatus === "authorized") {
      // Download XML
      const xmlRes = await fetch(`${baseUrl}/${invoiceResource}/${spedyId}/xml`, {
        headers: { "X-Api-Key": apiKey },
      });
      if (xmlRes.ok) {
        const xml = await xmlRes.text();
        const path = `spedy/${sale.company_id}/${integrationId}.xml`;
        const up = await supabase.storage.from("fiscal-documents").upload(path, new Blob([xml], { type: "application/xml" }), { upsert: true, contentType: "application/xml" });
        if (!up.error) {
          const { data: signed } = await supabase.storage.from("fiscal-documents").createSignedUrl(path, 60 * 60 * 24 * 30);
          xml_url = signed?.signedUrl ?? null;
        }
      }
      // Download PDF
      const pdfRes = await fetch(`${baseUrl}/${invoiceResource}/${spedyId}/pdf`, {
        headers: { "X-Api-Key": apiKey },
      });
      if (pdfRes.ok) {
        const pdf = new Uint8Array(await pdfRes.arrayBuffer());
        const path = `spedy/${sale.company_id}/${integrationId}.pdf`;
        const up = await supabase.storage.from("fiscal-documents").upload(path, pdf, { upsert: true, contentType: "application/pdf" });
        if (!up.error) {
          const { data: signed } = await supabase.storage.from("fiscal-documents").createSignedUrl(path, 60 * 60 * 24 * 30);
          pdf_url = signed?.signedUrl ?? null;
        }
      }
    }

    // Update fiscal_invoices with final state
    await supabase.from("fiscal_invoices").update({
      status: current.status ?? "processing",
      invoice_number: finalNumber,
      series: finalSeries,
      access_key: current.accessKey ?? null,
      processing_message: current.processingDetail?.message ?? null,
      processing_code: current.processingDetail?.code ?? null,
      rejection_reason: finalStatus === "rejected" ? (current.processingDetail?.message ?? null) : null,
      last_error_payload: finalStatus === "rejected" ? current as unknown : null,
      authorized_at: finalStatus === "authorized" ? new Date().toISOString() : null,
      xml_url,
      pdf_url,
    }).eq("integration_id", integrationId);

    // Reflect in sales row
    if (finalStatus !== "rejected" || String(sale.spedy_invoice_status || "").toLowerCase() !== "manual") {
      await supabase.from("sales").update({
        spedy_invoice_id: spedyId,
        spedy_invoice_status: current.status ?? "processing",
        spedy_invoice_number: finalNumber,
        spedy_invoice_model: current.model ?? "55",
        spedy_invoice_xml_url: xml_url,
        spedy_invoice_pdf_url: pdf_url,
      }).eq("id", sale.id);
    }

    // Avança a sequência apenas quando o número utilizado atingiu/ultrapassou
    // o próximo configurado. Ao reutilizar um número cancelado (menor que o
    // próximo), a sequência é preservada; se o número reutilizado for maior ou
    // igual, alinhamos para não reemitir número já autorizado.
    if (finalStatus === "authorized") {
      const currentNext = Number(settings?.nfe_proximo_numero);
      if (Number.isFinite(currentNext) && fiscalNumber >= currentNext) {
        await supabase
          .from("fiscal_settings")
          .update({ nfe_proximo_numero: fiscalNumber + 1 })
          .eq("tenant_id", company.tenant_id ?? "");
      }
    }

    // === Faturamento por item (atendimento parcial matriz/filial) ===
    // Registra quais itens e quantidades entraram nesta nota, para que o pedido
    // saiba o que ainda falta faturar quando há mais de uma empresa envolvida.
    if (finalStatus === "authorized" && sale.source !== "food") {
      try {
        const { data: invoiceRow } = await supabase
          .from("fiscal_invoices")
          .select("id")
          .eq("integration_id", integrationId)
          .maybeSingle();
        const orderKind = sale.source === "pdv" ? "sale" : "store_order";
        await supabase
          .from("order_invoice_allocations")
          .delete()
          .eq("order_kind", orderKind)
          .eq("fiscal_invoice_id", invoiceRow?.id ?? "00000000-0000-0000-0000-000000000000");
        const rows = (sale.items ?? [])
          .filter((it: SaleItem) => !!it.id)
          .map((it: SaleItem) => ({
            company_id: String(company.id),
            issuer_company_id: String(company.id),
            issuer_company_name: (company as UnknownRecord).nome_fantasia
              ?? (company as UnknownRecord).razao_social
              ?? null,
            order_kind: orderKind,
            order_key: String(sale.id),
            item_id: String(it.id),
            quantity: toNum(it.quantity),
            amount: round2(toNum(it.total)),
            fiscal_invoice_id: invoiceRow?.id ?? null,
            invoice_number: finalNumber != null ? String(finalNumber) : null,
            invoice_url: pdf_url ?? null,
            invoice_status: current.status ?? "processing",
          }));
        if (rows.length > 0) {
          await supabase.from("order_invoice_allocations").insert(rows);
        }
      } catch (allocErr) {
        console.error("[Spedy] falha ao registrar faturamento por item:", (allocErr as Error).message);
      }
    }



    // Rejeições 209/233: a SEFAZ não encontrou a IE do destinatário no cadastro
    // estadual. Em homologação o cadastro é uma base de teste, então IEs reais
    // quase sempre são recusadas — explicamos isso para não confundir com erro
    // do cadastro do cliente.
    const rejectionCode = String(current.processingDetail?.code ?? "");
    const isIeCadastroRejection = ["209", "233"].includes(rejectionCode);
    const isUnknown178 = rejectionCode.toUpperCase() === "SPD003"
      && /(?:c[oó]d(?:igo)?\s*:?\s*)178\b/i.test(String(current.processingDetail?.message ?? ""));
    const rejectionHint = isIeCadastroRejection
      ? (isProd
        ? "A SEFAZ não localizou a IE do destinatário no cadastro estadual. Confira a situação da IE no SINTEGRA da UF ou emita como isento (2) / não contribuinte (9)."
        : "Em homologação a SEFAZ usa um cadastro de teste e não reconhece IEs reais. Emita como isento (2) / não contribuinte (9) para testar, ou mude a integração para produção.")
      : isUnknown178
        ? "A Spedy não detalhou o retorno 178 da SEFAZ. O sistema já validou empresa, NCM, CFOP, CST/CSOSN, quantidades e totais antes do envio; consulte o registro técnico desta tentativa se a rejeição persistir."
      : undefined;

    return new Response(JSON.stringify({
      ok: finalStatus !== "rejected",
      environment: isProd ? "production" : "development",
      rejection_hint: rejectionHint,
      integration_id: integrationId,
      spedy_invoice_id: spedyId,
      status: current.status,
      number: finalNumber,
      series: finalSeries,
      access_key: current.accessKey ?? null,
      xml_url,
      pdf_url,
      processing_message: current.processingDetail?.message ?? null,
      processing_code: current.processingDetail?.code ?? null,
      error: finalStatus === "rejected" ? (current.processingDetail?.message ?? "Spedy rejeitou a NF-e") : undefined,
    }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (err) {
    console.error("emit-spedy-product-invoice error:", err);
    await log("emit-spedy-product-invoice", "POST", 500, null, null, (err as Error).message);
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
