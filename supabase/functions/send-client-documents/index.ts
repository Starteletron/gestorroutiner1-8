import { createClient } from "@supabase/supabase-js";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const EXPIRES = 60 * 60 * 24 * 7; // 7 dias

type Doc = {
  id?: string;
  nome: string;
  tipo: string;
  url: string | null;
  path?: string | null;
  vencimento?: string | null;
  valor?: number | null;
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const esc = (s: string) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    if (!authHeader) return json({ error: "Não autenticado." }, 401);

    const userClient = createClient(SUPABASE_URL, ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData } = await userClient.auth.getUser();
    const user = userData?.user;
    if (!user) return json({ error: "Não autenticado." }, 401);

    const body = await req.json().catch(() => null);
    const companyId = body?.companyId as string | undefined;
    const competenceId = body?.competenceId as string | undefined;
    const scope = body?.scope as "fiscal" | "dp" | "parcelamento" | "pendencias" | undefined;
    const recipients: string[] = Array.isArray(body?.recipients)
      ? body.recipients.map((r: unknown) => String(r).trim()).filter((r: string) => /.+@.+\..+/.test(r))
      : [];
    const message = typeof body?.message === "string" ? body.message.slice(0, 4000) : "";
    const customSubject = typeof body?.subject === "string" ? body.subject.trim().slice(0, 250) : "";
    const ccInput: string[] = Array.isArray(body?.cc)
      ? body.cc.map((r: unknown) => String(r).trim().toLowerCase()).filter((r: string) => /^[^s@]+@[^s@]+\.[^s@]+$/.test(r))
      : [];
    const dryRun = body?.dryRun === true;

    // Lista opcional de documentos selecionados pelo cliente para envio parcial
    const selectedDocIds: string[] = Array.isArray(body?.selectedDocIds)
      ? body.selectedDocIds.map((id: unknown) => String(id).trim()).filter(Boolean)
      : [];
    const selectedDocPaths: string[] = Array.isArray(body?.selectedDocPaths)
      ? body.selectedDocPaths.map((p: unknown) => String(p).trim()).filter(Boolean)
      : [];

    if (!companyId || !["fiscal", "dp", "parcelamento", "pendencias"].includes(scope as string) || (scope !== "pendencias" && !competenceId)) {
      return json({ error: "Parâmetros inválidos." }, 400);
    }

    const { data: canAccess, error: accessError } = await userClient.rpc("can_access_company", {
      _user_id: user.id,
      _company_id: companyId,
    });
    if (accessError || !canAccess) return json({ error: "Sem acesso a esta empresa." }, 403);

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE);

    const [{ data: company }, { data: competence }] = await Promise.all([
      admin.from("companies").select("razao_social, nome_fantasia, email, tenant_id").eq("id", companyId).maybeSingle(),
      competenceId ? admin.from("competences").select("ano_mes").eq("id", competenceId).maybeSingle() : Promise.resolve({ data: null }),
    ]);

    const signIn = async (buckets: string[], path: string): Promise<string | null> => {
      if (!path) return null;
      if (/^https?:\/\//i.test(path)) return path;
      const clean = path.replace(/^\/+/, "");
      for (const bucket of buckets) {
        const key = clean.startsWith(`${bucket}/`) ? clean.slice(bucket.length + 1) : clean;
        const { data } = await admin.storage.from(bucket).createSignedUrl(key, EXPIRES);
        if (data?.signedUrl) return data.signedUrl;
      }
      return null;
    };

    let docs: Doc[] = [];

    if (scope === "fiscal") {
      const { data: taxDocs } = await admin
        .from("company_tax_documents")
        .select("id, tax_id, guia_url, guia_nome, data_vencimento, valor_apurado, sem_imposto")
        .eq("company_id", companyId)
        .eq("competence_id", competenceId);

      const rows = (taxDocs || []).filter((d) => d.guia_url && !d.sem_imposto);
      const taxIds = [...new Set(rows.map((r) => r.tax_id).filter(Boolean))];
      const { data: catalog } = taxIds.length
        ? await admin.from("tax_catalog").select("id, nome").in("id", taxIds)
        : { data: [] as any[] };

      for (const row of rows) {
        const url = await signIn(["fiscal-documents", "company-documents", "dp-documents"], row.guia_url as string);
        if (!url) continue;
        docs.push({
          id: row.id,
          nome: (catalog || []).find((c: any) => c.id === row.tax_id)?.nome || row.guia_nome || "Guia",
          tipo: "Guia de imposto",
          url,
          path: row.guia_url as string,
          vencimento: row.data_vencimento,
          valor: row.valor_apurado,
        });
      }
    } else if (scope === "parcelamento") {
      const { data: insts } = await admin
        .from("company_installments")
        .select("id, descricao")
        .eq("company_id", companyId);
      const ids = (insts || []).map((i: any) => i.id);
      if (ids.length) {
        const am = (competence as any)?.ano_mes as string | undefined;
        let q = admin
          .from("installment_documents")
          .select("id, installment_id, nome, arquivo_url, data_vencimento, valor, tipo, competence_id, competencia_ref")
          .in("installment_id", ids)
          .eq("tipo", "guia");
        q = am ? q.or(`competence_id.eq.${competenceId},competencia_ref.eq.${am}`) : q.eq("competence_id", competenceId);
        const { data: instDocs } = await q;
        for (const row of instDocs || []) {
          if (!row.arquivo_url) continue;
          const url = await signIn(["installment-files", "fiscal-documents", "company-documents"], row.arquivo_url as string);
          if (!url) continue;
          const desc = (insts || []).find((i: any) => i.id === row.installment_id)?.descricao;
          docs.push({
            id: row.id,
            nome: desc ? `Parcelamento ${desc}` : (row.nome as string) || "Guia de parcelamento",
            tipo: "Guia de parcelamento",
            url,
            path: row.arquivo_url as string,
            vencimento: row.data_vencimento,
            valor: row.valor,
          });
        }
      }
    } else if (scope === "pendencias") {
      const { data: pends } = await admin
        .from("fiscal_pendencies")
        .select("id, tributo, orgao, competencia, valor, data_vencimento, arquivo_url, situacao")
        .eq("company_id", companyId)
        .neq("situacao", "pago")
        .order("competencia", { ascending: true });
      for (const row of pends || []) {
        const url = row.arquivo_url
          ? await signIn(["fiscal-documents", "company-documents"], row.arquivo_url as string)
          : null;
        docs.push({
          id: row.id,
          nome: `${row.tributo} • ${String(row.orgao || "").toUpperCase()} • ${row.competencia}`,
          tipo: "Pendência fiscal",
          url,
          path: (row.arquivo_url as string) || null,
          vencimento: row.data_vencimento,
          valor: row.valor,
        });
      }
    } else {
      const { data: tasks } = await admin
        .from("competence_tasks")
        .select("id, titulo, observacao")
        .eq("company_id", companyId)
        .eq("competence_id", competenceId)
        .eq("departamento", "dp");

      for (const task of tasks || []) {
        let info: any = null;
        try {
          info = task.observacao ? JSON.parse(task.observacao as string) : null;
        } catch {
          info = null;
        }
        if (!info?.fileUrl) continue;
        const url = await signIn(["dp-documents", "company-documents"], info.fileUrl);
        if (!url) continue;
        docs.push({
          id: task.id,
          nome: info.fileName || (task.titulo as string),
          tipo: (task.titulo as string) || "Documento",
          url,
          path: info.fileUrl,
        });
      }
    }

    // Filtra apenas documentos explicitamente selecionados quando o cliente envia a seleção
    if (selectedDocIds.length > 0 || selectedDocPaths.length > 0) {
      const idSet = new Set(selectedDocIds);
      const pathSet = new Set(selectedDocPaths);
      docs = docs.filter((d) => (d.id && idSet.has(d.id)) || (d.path && pathSet.has(d.path)));
    }

    if (dryRun) {
      return json({
        documents: docs.map((d) => ({
          id: d.id ?? null,
          nome: d.nome,
          tipo: d.tipo,
          path: d.path ?? null,
          vencimento: d.vencimento ?? null,
          valor: d.valor ?? null,
          hasFile: !!d.url,
        })),
      });
    }

    if (docs.length === 0) return json({ error: scope === "pendencias" ? "Nenhuma pendência em aberto para esta empresa." : "Nenhum documento anexado nesta competência." }, 400);

    let to = recipients;
    if (to.length === 0) {
      const fallback: string[] = [];
      if (company?.email) fallback.push(company.email);
      const { data: members } = await admin
        .from("company_members")
        .select("email")
        .eq("company_id", companyId);
      (members || []).forEach((m: any) => m?.email && fallback.push(m.email));
      to = [...new Set(fallback.filter((e) => /.+@.+\..+/.test(e)))];
    }
    if (to.length === 0) return json({ error: "Nenhum e-mail de destino cadastrado para o cliente." }, 400);

    const resendKey = Deno.env.get("RESEND_API_KEY");
    if (!resendKey) return json({ error: "RESEND_API_KEY não configurada." }, 500);

    const companyName = company?.nome_fantasia || company?.razao_social || "Cliente";
    const comp = competence?.ano_mes
      ? `${competence.ano_mes.split("-")[1]}/${competence.ano_mes.split("-")[0]}`
      : "";
    const areaLabel = scope === "fiscal" ? "Impostos (Fiscal)" : scope === "parcelamento" ? "Parcelamentos" : scope === "pendencias" ? "Pendências Fiscais" : "Departamento Pessoal";

    // Office branding + default CC
    let officeName = "";
    let officeLogo = "";
    let cc = ccInput;
    if ((company as any)?.tenant_id) {
      const { data: settings } = await admin
        .from("office_settings")
        .select("key, value")
        .eq("tenant_id", (company as any).tenant_id)
        .in("key", ["office_name", "office_logo_url", "office_email_cc"]);
      const m = new Map((settings || []).map((s: any) => [s.key, s.value]));
      officeName = (m.get("office_name") as string) || "";
      officeLogo = (m.get("office_logo_url") as string) || "";
      if (!Array.isArray(body?.cc)) {
        cc = String(m.has("office_email_cc") ? m.get("office_email_cc") || "" : "gestaodecontabilidad3@gmail.com")
          .split(/[,;\s]+/).map((e) => e.trim().toLowerCase()).filter(Boolean);
      }
    } else if (!Array.isArray(body?.cc)) {
      cc = ["gestaodecontabilidad3@gmail.com"];
    }
    const toSet = new Set(to.map((e) => e.toLowerCase()));
    cc = [...new Set(cc)].filter((e) => !toSet.has(e));

    const subject = customSubject || `${areaLabel} - ${companyName}${comp ? ` - Competência ${comp}` : ""}`;

    const rowsHtml = docs
      .map((d) => {
        const venc = d.vencimento
          ? `<div style="font-size:12px;color:#666">Vencimento: ${esc(
              d.vencimento.split("-").reverse().join("/")
            )}${d.valor ? ` • Valor: R$ ${Number(d.valor).toFixed(2).replace(".", ",")}` : ""}</div>`
          : "";
        return `<tr><td style="padding:10px 0;border-bottom:1px solid #eee">
          <div style="font-weight:600;color:#111">${esc(d.nome)}</div>
          <div style="font-size:12px;color:#666">${esc(d.tipo)}</div>
          ${venc}
          ${d.url ? `<a href="${d.url}" style="display:inline-block;margin-top:6px;font-size:13px;color:#1a56db">Baixar documento</a>` : ""}
        </td></tr>`;
      })
      .join("");

    const usedNames = new Set<string>();
    const attachments = docs
      .filter((d) => d.url)
      .map((d) => {
        const ext = (String(d.path || d.url).split("?")[0].match(/\.([a-z0-9]{2,5})$/i)?.[1] || "pdf").toLowerCase();
        let base = d.nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w\- ]+/g, "").trim().slice(0, 80) || "documento";
        let name = `${base}.${ext}`;
        let i = 2;
        while (usedNames.has(name)) name = `${base} (${i++}).${ext}`;
        usedNames.add(name);
        return { filename: name, path: d.url as string };
      });

    const header = officeLogo && /^https:\/\//i.test(officeLogo)
      ? `<img src="${esc(officeLogo)}" alt="${esc(officeName)}" style="max-height:56px;margin-bottom:8px"/>`
      : officeName ? `<div style="font-size:18px;font-weight:700;margin-bottom:8px">${esc(officeName)}</div>` : "";

    const html = `<div style="font-family:Arial,Helvetica,sans-serif;max-width:620px;margin:0 auto;color:#111">
      ${header}
      <h2 style="margin:0 0 4px">${esc(areaLabel)}</h2>
      <p style="margin:0 0 16px;color:#555">${esc(companyName)}${comp ? ` • Competência ${esc(comp)}` : ""}</p>
      ${message ? `<p style="white-space:pre-wrap;line-height:1.5">${esc(message)}</p>` : ""}
      <p style="color:#555">${attachments.length ? "Os arquivos seguem anexados a este e-mail. " : ""}${docs.some((d) => d.url) ? "Links para download válidos por 7 dias:" : "Itens:"}</p>
      <table style="width:100%;border-collapse:collapse">${rowsHtml}</table>
      <p style="margin-top:20px;font-size:12px;color:#888">${officeName ? `Comunicação enviada por ${esc(officeName)}, por meio do Gestor Routiner.` : "Enviado pelo Gestor Routiner."}</p>
    </div>`;

    const resendResponse = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${resendKey}` },
      body: JSON.stringify({
        from: `${(officeName || "Gestor Routiner").replace(/[<>",;:]/g, "")} <noreply@gestorroutiner.com>`,
        to,
        cc: cc.length ? cc : undefined,
        subject,
        html,
        attachments: attachments.length ? attachments : undefined,
      }),
    });
    const resendData = await resendResponse.json();
    if (!resendResponse.ok) {
      console.error("Resend error:", resendData);
      return json({ error: resendData?.message || "Falha ao enviar e-mail." }, resendResponse.status);
    }

    await admin.from("client_document_emails").insert({
      company_id: companyId,
      competence_id: competenceId || null,
      escopo: scope,
      destinatarios: [...to, ...cc.map((e) => `cc:${e}`)],
      quantidade: docs.length,
      enviado_por: user.id,
    });

    return json({ success: true, sent: docs.length, attached: attachments.length, recipients: to });
  } catch (err) {
    console.error("send-client-documents error:", err);
    return json({ error: err instanceof Error ? err.message : "Erro interno" }, 500);
  }
});
