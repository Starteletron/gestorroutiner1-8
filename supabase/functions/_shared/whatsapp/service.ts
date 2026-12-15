// WhatsAppService: business rules, server-side connection resolution and
// authorization. Depends only on the WhatsAppProvider interface.
import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2";
import { ProviderError, WhatsAppProvider } from "./provider.ts";
import { UazapiProvider } from "./uazapi.provider.ts";
import { ensurePdfName, FiscalSourceType, loadFiscalDoc, signStoredFile } from "./fiscal-docs.ts";

export type Scope = "TENANT" | "COMPANY";

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export function getProvider(): WhatsAppProvider {
  const url = Deno.env.get("UAZAPI_BASE_URL");
  const admin = Deno.env.get("UAZAPI_ADMIN_TOKEN");
  if (!url || !admin) throw new HttpError(503, "WhatsApp não configurado no servidor");
  return new UazapiProvider(url, admin);
}

export function adminClient(): SupabaseClient {
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
}

const PUBLIC_COLS = "id, tenant_id, company_id, owner_type, owner_id, name, phone_number, status, is_default, last_status_at, created_at, updated_at";

export interface Owner { scope: Scope; tenantId: string; companyId: string | null; ownerId: string; }

export class WhatsAppService {
  constructor(private db: SupabaseClient, private provider: WhatsAppProvider | null) {}

  private prov(): WhatsAppProvider {
    if (!this.provider) this.provider = getProvider();
    return this.provider;
  }

  /** Resolves the owner the user is allowed to act as. Never trusts client ids alone. */
  async resolveOwner(userId: string, scope: Scope, companyId?: string | null): Promise<Owner> {
    const { data: isMaster } = await this.db.rpc("is_super_admin", { _user_id: userId });

    const { data: profile } = await this.db.from("profiles").select("id, tenant_id, user_type").eq("id", userId).maybeSingle();
    if (!profile) throw new HttpError(403, "Perfil não encontrado");

    if (scope === "TENANT") {
      // Master may operate only its own office (tenant) line; never client companies.
      if ((!isMaster && profile.user_type !== "internal") || !profile.tenant_id) throw new HttpError(403, "Somente usuários do escritório");
      return { scope, tenantId: profile.tenant_id, companyId: null, ownerId: profile.tenant_id };
    }
    if (isMaster) throw new HttpError(403, "Master não opera conexões de WhatsApp de empresas");
    if (!companyId) throw new HttpError(400, "company_id obrigatório");
    const { data: member } = await this.db.from("company_members").select("id")
      .eq("user_id", userId).eq("company_id", companyId).eq("status", "ativo").maybeSingle();
    if (!member) throw new HttpError(403, "Sem acesso a esta empresa");
    const { data: company } = await this.db.from("companies").select("id, tenant_id").eq("id", companyId).maybeSingle();
    if (!company?.tenant_id) throw new HttpError(403, "Empresa inválida");
    return { scope, tenantId: company.tenant_id, companyId, ownerId: companyId };
  }

  async getDefault(owner: Owner, withSecret = false) {
    const q = this.db.from("whatsapp_connections").select(PUBLIC_COLS + ", instance_id")
      .eq("owner_type", owner.scope).eq("owner_id", owner.ownerId).eq("is_default", true).neq("status", "ARCHIVED");
    const { data } = await q.maybeSingle();
    if (!data) return null;
    if (!withSecret) return data;
    const { data: sec } = await this.db.from("whatsapp_connection_secrets").select("instance_token, webhook_secret").eq("connection_id", data.id).maybeSingle();
    return { ...data, _token: sec?.instance_token ?? null, _webhookSecret: sec?.webhook_secret ?? null };
  }

  /** Rejects a client-supplied connection_id that differs from the authorized one. */
  assertConnectionId(conn: { id: string } | null, requested?: string | null) {
    if (requested && (!conn || conn.id !== requested)) throw new HttpError(403, "Conexão não autorizada");
  }

  sanitize(c: any) {
    if (!c) return null;
    const { _token, _webhookSecret, instance_id, ...pub } = c;
    return pub;
  }

  async connect(owner: Owner, userId: string, requestedId?: string | null, phone?: string) {
    let conn: any = await this.getDefault(owner, true);
    this.assertConnectionId(conn, requestedId);
    if (!conn) {
      const name = owner.scope === "TENANT" ? `t-${owner.tenantId.slice(0, 8)}` : `c-${owner.companyId!.slice(0, 8)}`;
      const created = await this.prov().createInstance(`${name}-${crypto.randomUUID().slice(0, 6)}`);
      const { data: row, error } = await this.db.from("whatsapp_connections").insert({
        tenant_id: owner.tenantId, company_id: owner.companyId, owner_type: owner.scope, owner_id: owner.ownerId,
        provider: this.prov().name, instance_id: created.instanceId, name: owner.scope === "TENANT" ? "WhatsApp do escritório" : "WhatsApp da empresa",
        status: "CONNECTING", is_default: true, created_by: userId,
      }).select(PUBLIC_COLS + ", instance_id").single();
      if (error) throw new HttpError(500, error.message);
      const { data: sec, error: e2 } = await this.db.from("whatsapp_connection_secrets")
        .insert({ connection_id: row.id, instance_token: created.instanceToken }).select("webhook_secret").single();
      if (e2) throw new HttpError(500, e2.message);
      conn = { ...row, _token: created.instanceToken, _webhookSecret: sec.webhook_secret };
    }
    const hook = `${Deno.env.get("SUPABASE_URL")}/functions/v1/whatsapp-webhook?c=${conn.id}&s=${conn._webhookSecret}`;
    await this.prov().setWebhook(conn._token, hook);
    const st = await this.prov().connect(conn._token, phone);
    await this.updateStatus(conn.id, st.status, st.phoneNumber);
    return { connection: this.sanitize({ ...conn, status: st.status, phone_number: st.phoneNumber ?? conn.phone_number }), qrCode: st.qrCode, pairCode: st.pairCode };
  }

  async refresh(owner: Owner, requestedId?: string | null) {
    const conn: any = await this.getDefault(owner, true);
    this.assertConnectionId(conn, requestedId);
    if (!conn) return { connection: null, qrCode: null, pairCode: null };
    const st = await this.prov().getStatus(conn._token);
    await this.updateStatus(conn.id, st.status, st.phoneNumber);
    return { connection: this.sanitize({ ...conn, status: st.status, phone_number: st.phoneNumber ?? conn.phone_number }), qrCode: st.qrCode, pairCode: st.pairCode };
  }

  async disconnect(owner: Owner, requestedId?: string | null) {
    const conn: any = await this.getDefault(owner, true);
    this.assertConnectionId(conn, requestedId);
    if (!conn) throw new HttpError(404, "Nenhuma conexão");
    await this.prov().disconnect(conn._token);
    await this.updateStatus(conn.id, "DISCONNECTED", null);
    return { connection: this.sanitize({ ...conn, status: "DISCONNECTED" }) };
  }

  async updateStatus(id: string, status: string, phone: string | null | undefined) {
    const patch: Record<string, unknown> = { status, last_status_at: new Date().toISOString() };
    if (phone) patch.phone_number = phone;
    await this.db.from("whatsapp_connections").update(patch).eq("id", id);
  }

  async send(owner: Owner, userId: string, input: {
    requestedId?: string | null; to: string; text?: string; fileUrl?: string; fileName?: string; documentRef?: string; targetCompanyId?: string | null;
  }) {
    const conn: any = await this.getDefault(owner, true);
    this.assertConnectionId(conn, input.requestedId);
    if (!conn || !conn._token) throw new HttpError(409, "WhatsApp não conectado");
    if (conn.status !== "CONNECTED") throw new HttpError(409, "WhatsApp não está conectado");
    const to = input.to.replace(/\D/g, "");
    const type = input.fileUrl ? "document" : "text";
    const { data: msg, error } = await this.db.from("whatsapp_messages").insert({
      connection_id: conn.id, owner_type_snapshot: conn.owner_type, owner_id_snapshot: conn.owner_id,
      tenant_id: conn.tenant_id, company_id: input.targetCompanyId ?? owner.companyId, direction: "outbound",
      from_phone: conn.phone_number, to_phone: to, message_type: type,
      content: input.text ?? null, document_ref: input.documentRef ?? input.fileName ?? null,
      status: "pending", created_by: userId,
    }).select("id").single();
    if (error) throw new HttpError(500, error.message);
    try {
      const r = type === "document"
        ? await this.prov().sendDocument(conn._token, to, input.fileUrl!, input.fileName || "documento.pdf", input.text, msg.id)
        : await this.prov().sendText(conn._token, to, input.text!, msg.id);
      await this.db.from("whatsapp_messages").update({ status: "sent", external_message_id: r.externalMessageId, updated_at: new Date().toISOString() }).eq("id", msg.id);
      return { message_id: msg.id, status: "sent", from_phone: conn.phone_number, owner_type: conn.owner_type };
    } catch (e) {
      const m = e instanceof Error ? e.message : String(e);
      await this.db.from("whatsapp_messages").update({ status: "failed", error: m.slice(0, 500), updated_at: new Date().toISOString() }).eq("id", msg.id);
      throw e instanceof ProviderError ? new HttpError(502, m) : e;
    }
  }

  /**
   * Office (TENANT) line → client company. The recipient phone is resolved server-side
   * from companies.telefone; the browser never chooses the number.
   * Not connected → logs `manual_pending` and returns the validated phone for the wa.me fallback.
   */
  async sendToCompany(owner: Owner, userId: string, companyId: string, input: {
    text: string; documentRef?: string; source?: { type: FiscalSourceType; id: string };
  }) {
    if (owner.scope !== "TENANT") throw new HttpError(400, "Envio ao cliente usa o WhatsApp do escritório");
    const { data: allowed } = await this.db.rpc("can_access_company", { _user_id: userId, _company_id: companyId });
    if (!allowed) throw new HttpError(403, "Sem acesso a esta empresa");
    return this.deliverToCompany(owner, userId, companyId, input);
  }

  /**
   * Office (TENANT) line → client company, without the per-user access check
   * (callers must authorize). Phone resolved from companies.telefone; PDF resolved
   * server-side from the fiscal source and re-validated as still open.
   * Not connected → `manual_pending`, PDF never marked as sent.
   */
  async deliverToCompany(owner: Owner, userId: string | null, companyId: string, input: {
    text: string; documentRef?: string; source?: { type: FiscalSourceType; id: string };
  }) {
    const { data: company } = await this.db.from("companies").select("id, tenant_id, telefone").eq("id", companyId).maybeSingle();
    if (!company) throw new HttpError(404, "Empresa não encontrada");
    if (company.tenant_id && company.tenant_id !== owner.tenantId) throw new HttpError(403, "Empresa de outro escritório");
    const to = normalizeBrPhone(company.telefone);
    if (!to) throw new HttpError(422, company.telefone ? "Telefone do cliente inválido no cadastro" : "Cliente sem telefone cadastrado");

    let fileUrl: string | undefined; let fileName: string | undefined; let documentRef = input.documentRef;
    if (input.source) {
      const doc = await loadFiscalDoc(this.db, input.source.type, input.source.id);
      if (!doc || doc.companyId !== companyId) throw new HttpError(404, "Guia não encontrada para esta empresa");
      if (!doc.open) throw new HttpError(409, doc.closedReason || "Guia não está em aberto");
      fileUrl = (await signStoredFile(this.db, doc.filePath)) ?? undefined;
      if (!fileUrl) throw new HttpError(422, "PDF da guia não encontrado no armazenamento");
      fileName = ensurePdfName(doc.fileName || "guia");
      documentRef = documentRef ?? `${input.source.type}:${input.source.id}`;
    }

    const conn: any = await this.getDefault(owner, true);
    if (!conn || !conn._token || conn.status !== "CONNECTED") {
      const { data: msg } = await this.db.from("whatsapp_messages").insert({
        connection_id: conn?.id ?? null, owner_type_snapshot: "TENANT", owner_id_snapshot: owner.ownerId,
        tenant_id: owner.tenantId, company_id: companyId, direction: "outbound",
        from_phone: conn?.phone_number ?? null, to_phone: to, message_type: "text",
        content: input.text, document_ref: documentRef ?? null, status: "manual_pending", created_by: userId,
        error: fileUrl ? "PDF não enviado automaticamente: anexar manualmente no WhatsApp" : null,
      }).select("id").single();
      return { status: "manual_pending", message_id: msg?.id ?? null, to, pdf_attached: false, pdf_available: !!fileUrl };
    }
    const r = await this.send(owner, userId as string, { to, text: input.text, fileUrl, fileName, documentRef, targetCompanyId: companyId });
    return { ...r, to, pdf_attached: !!fileUrl, pdf_available: !!fileUrl };
  }
}

export function normalizeBrPhone(raw?: string | null): string | null {
  let d = String(raw ?? "").replace(/\D/g, "");
  if (d.startsWith("55") && (d.length === 12 || d.length === 13)) d = d.slice(2);
  if (d.startsWith("0")) d = d.replace(/^0+/, "");
  if (d.length !== 10 && d.length !== 11) return null;
  const ddd = Number(d.slice(0, 2));
  if (ddd < 11 || ddd > 99 || d.slice(0, 2).includes("0")) return null;
  if (d.length === 11 && d[2] !== "9") return null;
  if (/^(\d)\1+$/.test(d.slice(2))) return null;
  return "55" + d;
}
