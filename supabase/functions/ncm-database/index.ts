import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const DEFAULT_SOURCE_URL =
  "https://portalunico.siscomex.gov.br/classif/api/publico/nomenclatura/download/json";
const MAX_FILE_BYTES = 60 * 1024 * 1024;
const DOWNLOAD_TIMEOUT_MS = 90_000;

const admin = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false },
});

type Normalized = {
  codigo: string;
  codigo_formatado: string;
  descricao: string;
  descricao_completa: string;
  nivel: number;
  tipo: string;
  codigo_pai: string | null;
  capitulo: string;
  posicao: string;
  subposicao: string;
  item: string;
  subitem: string;
  ato_legal: string;
  inicio_vigencia: string | null;
  fim_vigencia: string | null;
  hash_registro: string;
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

async function sha256(text: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function pick(obj: Record<string, unknown>, keys: string[]): string {
  for (const k of Object.keys(obj)) {
    const norm = k.toLowerCase().replace(/[^a-z]/g, "");
    if (keys.includes(norm)) {
      const v = obj[k];
      if (v !== null && v !== undefined && String(v).trim() !== "") return String(v).trim();
    }
  }
  return "";
}

function parseDate(v: string): string | null {
  if (!v) return null;
  const br = v.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (br) return `${br[3]}-${br[2]}-${br[1]}`;
  const iso = v.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return iso[0];
  return null;
}

function tipoPorNivel(len: number) {
  if (len <= 2) return "CAPITULO";
  if (len <= 4) return "POSICAO";
  if (len <= 6) return "SUBPOSICAO";
  if (len === 7) return "ITEM";
  return "SUBITEM";
}

function extractList(raw: unknown): Record<string, unknown>[] {
  if (Array.isArray(raw)) return raw as Record<string, unknown>[];
  if (raw && typeof raw === "object") {
    for (const v of Object.values(raw as Record<string, unknown>)) {
      if (Array.isArray(v) && v.length && typeof v[0] === "object") {
        return v as Record<string, unknown>[];
      }
    }
  }
  return [];
}

function formatCodigo(c: string) {
  if (c.length === 8) return `${c.slice(0, 4)}.${c.slice(4, 6)}.${c.slice(6, 8)}`;
  if (c.length === 6) return `${c.slice(0, 4)}.${c.slice(4, 6)}`;
  return c;
}

async function normalize(raw: unknown) {
  const list = extractList(raw);
  const records: Normalized[] = [];
  const errors: { linha: number; codigo: string; tipo_erro: string; mensagem: string; dados_recebidos: unknown }[] = [];
  const seen = new Set<string>();

  for (let i = 0; i < list.length; i++) {
    const row = list[i] as Record<string, unknown>;
    const codigoRaw = pick(row, ["codigo", "codigoncm", "ncm", "cod", "codigonomenclatura"]);
    const codigo = codigoRaw.replace(/\D/g, "");
    const descricao = pick(row, ["descricao", "descricaoncm", "nome", "texto"]);
    if (!codigo) {
      errors.push({ linha: i + 1, codigo: codigoRaw, tipo_erro: "codigo_ausente", mensagem: "Registro sem código válido", dados_recebidos: row });
      continue;
    }
    if (!descricao) {
      errors.push({ linha: i + 1, codigo, tipo_erro: "descricao_ausente", mensagem: "Registro sem descrição", dados_recebidos: row });
      continue;
    }
    if (seen.has(codigo)) {
      errors.push({ linha: i + 1, codigo, tipo_erro: "duplicidade", mensagem: "Código duplicado no arquivo", dados_recebidos: row });
      continue;
    }
    seen.add(codigo);

    const atoTipo = pick(row, ["tipoato", "tipoatolegal"]);
    const atoNum = pick(row, ["numeroato", "numeroatolegal"]);
    const atoAno = pick(row, ["anoato", "anoatolegal"]);
    const ato = [atoTipo, atoNum, atoAno].filter(Boolean).join(" ");

    records.push({
      codigo,
      codigo_formatado: formatCodigo(codigo),
      descricao,
      descricao_completa: "",
      nivel: codigo.length,
      tipo: tipoPorNivel(codigo.length),
      codigo_pai: codigo.length > 2 ? codigo.slice(0, codigo.length - (codigo.length === 8 ? 2 : codigo.length === 7 ? 1 : 2)) : null,
      capitulo: codigo.slice(0, 2),
      posicao: codigo.slice(0, 4),
      subposicao: codigo.slice(0, 6),
      item: codigo.slice(0, 7),
      subitem: codigo.slice(0, 8),
      ato_legal: ato,
      inicio_vigencia: parseDate(pick(row, ["datainicio", "datainiciovigencia", "iniciovigencia"])),
      fim_vigencia: parseDate(pick(row, ["datafim", "datafimvigencia", "fimvigencia"])),
      hash_registro: "",
    });
  }

  // descrição completa via hierarquia
  const byCode = new Map(records.map((r) => [r.codigo, r]));
  for (const r of records) {
    const parts: string[] = [];
    let cur: Normalized | undefined = r;
    let guard = 0;
    while (cur && guard++ < 8) {
      parts.unshift(cur.descricao);
      cur = cur.codigo_pai ? byCode.get(cur.codigo_pai) : undefined;
    }
    r.descricao_completa = parts.join(" > ");
    r.hash_registro = await sha256(`${r.codigo}|${r.descricao}|${r.codigo_pai ?? ""}|${r.ato_legal}`);
  }

  return { records, errors };
}

async function fetchSource(url: string) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), DOWNLOAD_TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { Accept: "application/json" } });
    if (!res.ok) {
      throw new Error(`A fonte oficial respondeu com status ${res.status}.`);
    }
    const text = await res.text();
    if (text.length > MAX_FILE_BYTES) throw new Error("Arquivo retornado excede o tamanho máximo permitido.");
    return {
      text,
      etag: res.headers.get("etag"),
      lastModified: res.headers.get("last-modified"),
    };
  } finally {
    clearTimeout(timer);
  }
}

async function loadCurrent() {
  const rows: { codigo: string; descricao: string; codigo_pai: string | null; situacao: string; hash_registro: string | null }[] = [];
  let from = 0;
  const size = 1000;
  while (true) {
    const { data, error } = await admin
      .from("ncm_official_records")
      .select("codigo,descricao,codigo_pai,situacao,hash_registro")
      .range(from, from + size - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if (!data || data.length < size) break;
    from += size;
  }
  return new Map(rows.map((r) => [r.codigo, r]));
}

function buildDiff(records: Normalized[], current: Map<string, { codigo: string; descricao: string; codigo_pai: string | null; situacao: string; hash_registro: string | null }>) {
  const novos: Normalized[] = [];
  const alterados: { codigo: string; descricao_anterior: string; descricao_nova: string }[] = [];
  const hierarquia: { codigo: string; pai_anterior: string | null; pai_novo: string | null }[] = [];
  let semAlteracao = 0;

  const incoming = new Set<string>();
  for (const r of records) {
    incoming.add(r.codigo);
    const cur = current.get(r.codigo);
    if (!cur) {
      novos.push(r);
      continue;
    }
    let changed = false;
    if (cur.descricao !== r.descricao) {
      alterados.push({ codigo: r.codigo, descricao_anterior: cur.descricao, descricao_nova: r.descricao });
      changed = true;
    }
    if ((cur.codigo_pai ?? null) !== (r.codigo_pai ?? null)) {
      hierarquia.push({ codigo: r.codigo, pai_anterior: cur.codigo_pai, pai_novo: r.codigo_pai });
      changed = true;
    }
    if (!changed) semAlteracao++;
  }

  const ausentes = [...current.values()]
    .filter((c) => !incoming.has(c.codigo) && c.situacao !== "REVOGADA")
    .map((c) => ({ codigo: c.codigo, descricao: c.descricao, situacao: c.situacao }));

  return { novos, alterados, hierarquia, ausentes, semAlteracao };
}

async function getSettings() {
  const { data } = await admin.from("ncm_source_settings").select("*").limit(1).maybeSingle();
  return data;
}

async function requireManager(req: Request) {
  const authHeader = req.headers.get("Authorization") ?? "";
  const token = authHeader.replace("Bearer ", "");
  if (!token) return { error: "Não autenticado." as const, userId: null };
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) return { error: "Não autenticado." as const, userId: null };
  const { data: allowed } = await admin.rpc("can_manage_ncm", { _user_id: data.user.id });
  if (!allowed) return { error: "Você não possui a permissão Gerenciar base oficial de NCM." as const, userId: null };
  return { error: null, userId: data.user.id };
}

async function applyImport(opts: {
  records: Normalized[];
  errors: { linha: number; codigo: string; tipo_erro: string; mensagem: string; dados_recebidos: unknown }[];
  hash: string;
  url: string | null;
  origem: string;
  tipo_execucao: string;
  userId: string | null;
  force: boolean;
  limitePercentual: number;
}) {
  const settings = await getSettings();
  if (settings?.lock_ativo) {
    return { error: "Já existe uma atualização da base de NCM em andamento." };
  }
  if (settings) {
    await admin.from("ncm_source_settings").update({ lock_ativo: true, lock_iniciado_em: new Date().toISOString() }).eq("id", settings.id);
  }

  const started = Date.now();
  try {
    const current = await loadCurrent();
    const diff = buildDiff(opts.records, current);
    const totalAtual = current.size;
    const perdaPercentual = totalAtual > 0 ? (diff.ausentes.length / totalAtual) * 100 : 0;

    const nomeVersao = `NCM-${new Date().toISOString().slice(0, 10)}-${String(Date.now()).slice(-4)}`;
    const suspeita = !opts.force && totalAtual > 0 && perdaPercentual > opts.limitePercentual;

    const { data: version, error: vErr } = await admin
      .from("ncm_database_versions")
      .insert({
        nome_versao: nomeVersao,
        origem: opts.origem,
        url_fonte: opts.url,
        hash_arquivo: opts.hash,
        quantidade_registros: opts.records.length,
        quantidade_novos: diff.novos.length,
        quantidade_alterados: diff.alterados.length + diff.hierarquia.length,
        quantidade_ausentes: diff.ausentes.length,
        quantidade_erros: opts.errors.length,
        tipo_execucao: opts.tipo_execucao,
        status: suspeita ? "suspeita" : "em_andamento",
        executado_por: opts.userId,
      })
      .select()
      .single();
    if (vErr) throw new Error(vErr.message);

    if (suspeita) {
      await admin
        .from("ncm_database_versions")
        .update({
          status: "suspeita",
          finalizado_em: new Date().toISOString(),
          mensagem: `Atualização marcada como suspeita: ${perdaPercentual.toFixed(2)}% dos registros desapareceram da fonte. Necessária revisão manual.`,
        })
        .eq("id", version.id);
      return {
        error: `Atualização suspensa: ${diff.ausentes.length} registros (${perdaPercentual.toFixed(2)}%) desapareceram da fonte oficial. É necessária revisão manual.`,
        suspeita: true,
        versao_id: version.id,
      };
    }

    const nowIso = new Date().toISOString();
    const payload = opts.records.map((r) => ({
      ...r,
      situacao: "VIGENTE",
      fonte: opts.origem,
      versao_id: version.id,
      atualizado_em: nowIso,
    }));

    for (let i = 0; i < payload.length; i += 500) {
      const chunk = payload.slice(i, i + 500);
      const { error } = await admin.from("ncm_official_records").upsert(chunk, { onConflict: "codigo" });
      if (error) throw new Error(error.message);
    }

    if (diff.ausentes.length) {
      const codes = diff.ausentes.map((a) => a.codigo);
      for (let i = 0; i < codes.length; i += 500) {
        await admin
          .from("ncm_official_records")
          .update({ situacao: "AUSENTE_NA_BASE_VIGENTE", atualizado_em: nowIso })
          .in("codigo", codes.slice(i, i + 500));
      }
    }

    const history = [
      ...diff.novos.map((n) => ({ versao_id: version.id, codigo: n.codigo, tipo_alteracao: "inclusao", valor_anterior: null, valor_novo: { descricao: n.descricao, codigo_pai: n.codigo_pai } })),
      ...diff.alterados.map((a) => ({ versao_id: version.id, codigo: a.codigo, tipo_alteracao: "descricao", valor_anterior: { descricao: a.descricao_anterior }, valor_novo: { descricao: a.descricao_nova } })),
      ...diff.hierarquia.map((h) => ({ versao_id: version.id, codigo: h.codigo, tipo_alteracao: "hierarquia", valor_anterior: { codigo_pai: h.pai_anterior }, valor_novo: { codigo_pai: h.pai_novo } })),
      ...diff.ausentes.map((a) => ({ versao_id: version.id, codigo: a.codigo, tipo_alteracao: "ausente", valor_anterior: { situacao: a.situacao }, valor_novo: { situacao: "AUSENTE_NA_BASE_VIGENTE" } })),
    ];
    for (let i = 0; i < history.length; i += 500) {
      await admin.from("ncm_change_history").insert(history.slice(i, i + 500));
    }

    if (opts.errors.length) {
      const errPayload = opts.errors.slice(0, 2000).map((e) => ({ ...e, versao_id: version.id }));
      for (let i = 0; i < errPayload.length; i += 500) {
        await admin.from("ncm_import_errors").insert(errPayload.slice(i, i + 500));
      }
    }

    await admin.from("ncm_database_versions").update({ is_ativa: false }).eq("is_ativa", true);
    await admin
      .from("ncm_database_versions")
      .update({
        status: "concluida",
        is_ativa: true,
        finalizado_em: new Date().toISOString(),
        mensagem: "A atualização foi concluída com sucesso.",
      })
      .eq("id", version.id);

    return {
      success: true,
      versao_id: version.id,
      nome_versao: nomeVersao,
      duracao_ms: Date.now() - started,
      resumo: {
        registros: opts.records.length,
        novos: diff.novos.length,
        alterados: diff.alterados.length + diff.hierarquia.length,
        ausentes: diff.ausentes.length,
        erros: opts.errors.length,
      },
    };
  } finally {
    if (settings) {
      await admin
        .from("ncm_source_settings")
        .update({
          lock_ativo: false,
          lock_iniciado_em: null,
          ultima_atualizacao: new Date().toISOString(),
          ultimo_hash: opts.hash,
          updated_at: new Date().toISOString(),
        })
        .eq("id", settings.id);
    }
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const body = await req.json().catch(() => ({}));
    const action = String(body.action ?? "");
    const isCron = body.cron === true;

    let userId: string | null = null;
    if (isCron) {
      const { data: secret } = await admin.from("ncm_cron_secrets").select("token").limit(1).maybeSingle();
      if (!secret?.token || String(body.cron_token ?? "") !== secret.token) {
        return json({ error: "Não autorizado." }, 403);
      }
    } else {
      const auth = await requireManager(req);
      if (auth.error) return json({ error: auth.error }, 403);
      userId = auth.userId;
    }

    const settings = await getSettings();
    const sourceUrl = settings?.url_fonte || DEFAULT_SOURCE_URL;
    const limite = Number(settings?.limite_reducao_percentual ?? 5);

    if (isCron) {
      if (!settings?.auto_update_enabled) {
        return json({ skipped: true, message: "Atualização automática desativada." });
      }
      const [hh, mm] = String(settings.horario ?? "03:00").split(":");
      const next = new Date();
      next.setDate(next.getDate() + 1);
      next.setHours(Number(hh), Number(mm), 0, 0);
      await admin
        .from("ncm_source_settings")
        .update({ proxima_atualizacao: next.toISOString() })
        .eq("id", settings.id);
    }

    if (action === "preview" || action === "apply" || action === "auto") {
      let text: string;
      let origem = settings?.nome_fonte || "Receita Federal - Sistema Classif";
      let url: string | null = sourceUrl;

      if (body.fileContent) {
        text = String(body.fileContent);
        if (text.length > MAX_FILE_BYTES) return json({ error: "Arquivo excede o tamanho máximo permitido." }, 400);
        origem = "Importação manual (arquivo JSON)";
        url = null;
      } else {
        try {
          const fetched = await fetchSource(sourceUrl);
          text = fetched.text;
          if (settings) {
            await admin
              .from("ncm_source_settings")
              .update({
                ultima_consulta: new Date().toISOString(),
                status_fonte: "disponivel",
                ultimo_etag: fetched.etag,
                ultimo_last_modified: fetched.lastModified,
              })
              .eq("id", settings.id);
          }
        } catch (e) {
          if (settings) {
            await admin
              .from("ncm_source_settings")
              .update({ ultima_consulta: new Date().toISOString(), status_fonte: "indisponivel" })
              .eq("id", settings.id);
          }
          return json({ error: `A fonte oficial está temporariamente indisponível. ${(e as Error).message}` }, 502);
        }
      }

      let raw: unknown;
      try {
        raw = JSON.parse(text);
      } catch {
        return json({ error: "O arquivo retornado pela fonte oficial não possui uma estrutura válida." }, 400);
      }

      const hash = await sha256(text);
      const { records, errors } = await normalize(raw);
      if (!records.length) {
        return json({ error: "O arquivo não possui registros válidos de NCM." }, 400);
      }

      if ((action === "auto" || action === "preview") && !body.fileContent && settings?.ultimo_hash === hash) {
        return json({
          unchanged: true,
          message: "Nenhuma alteração foi encontrada na fonte oficial.",
          hash,
        });
      }

      const current = await loadCurrent();
      const diff = buildDiff(records, current);

      if (action === "preview") {
        return json({
          valid: true,
          hash,
          total: records.length,
          resumo: {
            novos: diff.novos.length,
            alterados: diff.alterados.length,
            hierarquia: diff.hierarquia.length,
            ausentes: diff.ausentes.length,
            sem_alteracao: diff.semAlteracao,
            erros: errors.length,
          },
          amostras: {
            novos: diff.novos.slice(0, 200).map((n) => ({ codigo: n.codigo, codigo_formatado: n.codigo_formatado, descricao: n.descricao, hierarquia: n.descricao_completa })),
            alterados: diff.alterados.slice(0, 200),
            hierarquia: diff.hierarquia.slice(0, 200),
            ausentes: diff.ausentes.slice(0, 200),
            erros: errors.slice(0, 100),
          },
        });
      }

      const result = await applyImport({
        records,
        errors,
        hash,
        url,
        origem,
        tipo_execucao: isCron ? "automatica" : "manual",
        userId,
        force: body.force === true,
        limitePercentual: limite,
      });
      return json(result, result.error ? 409 : 200);
    }

    if (action === "impacted_products") {
      const { data: products } = await admin
        .from("products")
        .select("id,name,sku,ncm,company_id")
        .not("ncm", "is", null)
        .limit(5000);
      const current = await loadCurrent();
      const impacted = (products ?? [])
        .map((p) => {
          const codigo = String(p.ncm ?? "").replace(/\D/g, "");
          if (!codigo) return { ...p, situacao: "SEM_NCM", descricao: null };
          if (codigo.length !== 8) return { ...p, situacao: "NCM_INVALIDA", descricao: null };
          const rec = current.get(codigo);
          if (!rec) return { ...p, situacao: "NAO_ENCONTRADA", descricao: null };
          if (rec.situacao !== "VIGENTE") return { ...p, situacao: rec.situacao, descricao: rec.descricao };
          return null;
        })
        .filter(Boolean);
      return json({ impacted, total: impacted.length });
    }

    if (action === "restore") {
      const versaoId = String(body.versao_id ?? "");
      const justificativa = String(body.justificativa ?? "").trim();
      if (!versaoId) return json({ error: "Informe a versão a restaurar." }, 400);
      if (justificativa.length < 10) return json({ error: "Informe uma justificativa com pelo menos 10 caracteres." }, 400);

      const { data: target } = await admin.from("ncm_database_versions").select("*").eq("id", versaoId).maybeSingle();
      if (!target) return json({ error: "Versão não encontrada." }, 404);

      const { data: newer } = await admin
        .from("ncm_database_versions")
        .select("id,iniciado_em")
        .gt("iniciado_em", target.iniciado_em)
        .eq("status", "concluida")
        .order("iniciado_em", { ascending: false });

      let revertidos = 0;
      for (const v of newer ?? []) {
        const { data: changes } = await admin.from("ncm_change_history").select("*").eq("versao_id", v.id);
        for (const c of changes ?? []) {
          const anterior = (c.valor_anterior ?? {}) as Record<string, unknown>;
          if (c.tipo_alteracao === "inclusao") {
            await admin.from("ncm_official_records").update({ situacao: "AUSENTE_NA_BASE_VIGENTE" }).eq("codigo", c.codigo);
          } else if (Object.keys(anterior).length) {
            await admin.from("ncm_official_records").update(anterior).eq("codigo", c.codigo);
          }
          revertidos++;
        }
      }

      const nomeVersao = `RESTAURACAO-${new Date().toISOString().slice(0, 10)}-${String(Date.now()).slice(-4)}`;
      await admin.from("ncm_database_versions").update({ is_ativa: false }).eq("is_ativa", true);
      await admin.from("ncm_database_versions").insert({
        nome_versao: nomeVersao,
        origem: `Restauração da versão ${target.nome_versao}`,
        tipo_execucao: "restauracao",
        status: "concluida",
        is_ativa: true,
        quantidade_alterados: revertidos,
        executado_por: userId,
        finalizado_em: new Date().toISOString(),
        mensagem: justificativa,
      });

      return json({ success: true, revertidos });
    }

    return json({ error: "Ação inválida." }, 400);
  } catch (e) {
    console.error("ncm-database error", e);
    return json({ error: (e as Error).message ?? "Erro inesperado." }, 500);
  }
});
