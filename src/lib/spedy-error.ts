/**
 * Utilitários para extrair o erro real retornado pelas Edge Functions da Spedy.
 *
 * Quando a Edge Function responde com status != 2xx, o supabase-js entrega um
 * `FunctionsHttpError` cuja `message` é genérica ("Edge Function returned a
 * non-2xx status code"). O detalhe real (validações da Spedy, HTTP 400, etc.)
 * está no corpo da resposta, acessível via `error.context`.
 */

export type SpedyErrorInfo = {
  message: string;
  details?: unknown;
};

const stringifySafe = (value: unknown) => {
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
};


/* ------------------------------------------------------------------ *
 * Tradução dos erros técnicos da Spedy para português claro           *
 * ------------------------------------------------------------------ */

const FIELD_LABELS: Record<string, string> = {
  "receiver": "Destinatário",
  "sender": "Emitente",
  "issuer": "Emitente",
  "address": "Endereço",
  "number": "Número",
  "street": "Logradouro",
  "district": "Bairro",
  "complement": "Complemento",
  "city": "Cidade",
  "cityname": "Cidade",
  "state": "UF",
  "zipcode": "CEP",
  "country": "País",
  "name": "Nome/Razão social",
  "tradename": "Nome fantasia",
  "email": "E-mail",
  "phone": "Telefone",
  "document": "CPF/CNPJ",
  "federaltaxnumber": "CNPJ",
  "items": "Itens",
  "item": "Item",
  "products": "Produtos",
  "product": "Produto",
  "code": "Código",
  "description": "Descrição",
  "quantity": "Quantidade",
  "unitamount": "Valor unitário",
  "totalamount": "Valor total",
  "ncm": "NCM",
  "cfop": "CFOP",
  "cest": "CEST",
  "unit": "Unidade",
  "tax": "Impostos",
  "taxes": "Impostos",
  "icms": "ICMS",
  "ipi": "IPI",
  "pis": "PIS",
  "cofins": "COFINS",
  "payment": "Pagamento",
  "payments": "Pagamentos",
  "transport": "Transporte",
  "freightmodality": "Modalidade do frete",
  "presencetype": "Tipo de presença do comprador",
  "operationtype": "Tipo de operação",
  "operationnature": "Natureza da operação",
  "serie": "Série",
  "series": "Série",
  "invoice": "Nota fiscal",
  "customer": "Cliente",
  "company": "Empresa",
};

const humanizeField = (path: string): string =>
  path
    .split(/[.\[\]]+/)
    .filter(Boolean)
    .map((seg) => {
      if (/^\d+$/.test(seg)) return `#${Number(seg) + 1}`;
      const label = FIELD_LABELS[seg.toLowerCase()];
      if (label) return label;
      // camelCase -> palavras
      return seg.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/^./, (c) => c.toUpperCase());
    })
    .join(" › ");

type Rule = { re: RegExp; msg: (m: RegExpMatchArray, field?: string) => string };

const MESSAGE_RULES: Rule[] = [
  {
    re: /must be a string with a maximum length of (\d+)/i,
    msg: (m, f) => `${f ?? "O campo"} deve ter no máximo ${m[1]} caracteres.`,
  },
  {
    re: /maximum length of (\d+)/i,
    msg: (m, f) => `${f ?? "O campo"} deve ter no máximo ${m[1]} caracteres.`,
  },
  {
    re: /minimum length of (\d+)/i,
    msg: (m, f) => `${f ?? "O campo"} deve ter no mínimo ${m[1]} caracteres.`,
  },
  {
    re: /Error converting value "?([^"]*)"?\s+to type/i,
    msg: (m, f) => `${f ?? "O campo"} tem um valor inválido ("${m[1]}"). Revise a configuração fiscal.`,
  },
  {
    re: /(field .* is required|is required|cannot be null|required field|must not be empty|is empty)/i,
    msg: (_m, f) => `${f ?? "O campo"} é obrigatório e não foi informado.`,
  },
  {
    re: /(invalid|not valid)/i,
    msg: (_m, f) => `${f ?? "O campo"} está com valor inválido.`,
  },
  {
    re: /unauthorized|401/i,
    msg: () => "Acesso não autorizado na Spedy. Verifique a chave de API configurada.",
  },
  {
    re: /forbidden|403/i,
    msg: () => "A Spedy recusou o acesso (403). Verifique as permissões da conta e a chave de API.",
  },
  {
    re: /not found|404/i,
    msg: () => "Recurso não encontrado na Spedy (404). Verifique a empresa/nota informada.",
  },
  {
    re: /timeout|timed out/i,
    msg: () => "A Spedy não respondeu a tempo. Tente novamente em alguns instantes.",
  },
  {
    re: /failed to (send a request|fetch)/i,
    msg: () => "Não foi possível se comunicar com o servidor. Verifique sua conexão e tente novamente.",
  },
];

const RAW_REPLACEMENTS: Array<[RegExp, string]> = [
  [/Edge Function returned a non-2xx status code/i, "O servidor retornou um erro ao processar a emissão."],
  [/Internal Server Error/i, "Erro interno no servidor da Spedy."],
  [/Bad Request/i, "Requisição inválida enviada à Spedy."],
  [/A Spedy não retornou o detalhe do erro\.?/i, "A Spedy não detalhou o erro."],
];

/** Traduz uma linha de erro ("campo: mensagem" ou apenas mensagem) para português. */
export function translateSpedyMessage(line: string): string {
  let text = (line || "").trim();
  if (!text) return text;

  RAW_REPLACEMENTS.forEach(([re, rep]) => { text = text.replace(re, rep); });

  // separa "path: mensagem"
  let field: string | undefined;
  let rest = text;
  const match = text.match(/^([A-Za-z0-9_.[\]]+)\s*:\s*([\s\S]+)$/);
  if (match) {
    field = humanizeField(match[1]);
    rest = match[2].trim();
  }

  for (const rule of MESSAGE_RULES) {
    const m = rest.match(rule.re);
    if (m) return rule.msg(m, field);
  }

  return field ? `${field}: ${rest}` : rest;
}

/** Traduz um bloco de erros (várias linhas). */
export function translateSpedyErrorText(text: string): string {
  return text
    .split("\n")
    .map((l) => translateSpedyMessage(l))
    .filter((l, i, arr) => l && arr.indexOf(l) === i)
    .join("\n");
}

/** Extrai mensagem legível a partir do corpo JSON devolvido pela Edge Function/Spedy. */
export function formatSpedyErrorBody(body: unknown): string | null {
  if (!body) return null;
  if (typeof body === "string") return body.trim() || null;
  const b = body as Record<string, any>;

  const parts: string[] = [];
  const push = (v: unknown) => {
    const s = typeof v === "string" ? v.trim() : "";
    if (s && !parts.includes(s)) parts.push(s);
  };

  push(typeof b.error === "string" ? b.error : null);
  push(b.message);
  push(b.processingDetail?.message);
  push(b.details?.processingDetail?.message);
  push(b.details?.message);
  push(b.title);

  const collect = (errs: any) => {
    if (Array.isArray(errs)) {
      errs.forEach((e) => {
        if (typeof e === "string") push(e);
        else if (e && typeof e === "object") {
          const path = e.path || e.field || e.property;
          push(path ? `${path}: ${e.message ?? stringifySafe(e)}` : (e.message ?? stringifySafe(e)));
        }
      });
    } else if (errs && typeof errs === "object") {
      Object.entries(errs).forEach(([field, value]) => {
        push(`${field}: ${Array.isArray(value) ? value.join("; ") : String(value)}`);
      });
    }
  };
  collect(b.errors);
  collect(b.details?.errors);

  return parts.length ? translateSpedyErrorText(parts.join("\n")) : null;
}

/** Lê o corpo da resposta de um erro do supabase.functions.invoke. */
export async function readEdgeFunctionErrorBody(error: unknown): Promise<unknown> {
  const ctx: any = (error as any)?.context;
  if (!ctx) return null;
  try {
    if (typeof ctx.json === "function") {
      const cloned = typeof ctx.clone === "function" ? ctx.clone() : ctx;
      return await cloned.json();
    }
  } catch { /* tenta texto abaixo */ }
  try {
    if (typeof ctx.text === "function") {
      const text = await ctx.text();
      try { return JSON.parse(text); } catch { return text; }
    }
  } catch { /* ignore */ }
  return null;
}

/** Converte qualquer erro de invoke em mensagem detalhada + payload técnico. */
export async function resolveSpedyInvokeError(
  error: unknown,
  fallback = "Falha na comunicação com a Spedy.",
): Promise<SpedyErrorInfo> {
  const body = await readEdgeFunctionErrorBody(error);
  const message = formatSpedyErrorBody(body)
    || ((error as any)?.message ? translateSpedyMessage(String((error as any).message)) : null)
    || fallback;
  return { message, details: body ?? undefined };
}

/** Erro retornado com HTTP 200 mas `ok: false` no corpo. */
export function resolveSpedyDataError(data: unknown, fallback = "Falha ao emitir a nota na Spedy."): SpedyErrorInfo {
  return { message: formatSpedyErrorBody(data) || fallback, details: data };
}
