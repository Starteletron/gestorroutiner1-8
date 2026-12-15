// UAZAPI implementation (contract: docs.uazapi.com, OpenAPI 2.4.4).
// The ONLY file in the system that knows UAZAPI endpoints/headers/payloads.
import {
  ConnectionStatus,
  InstanceCreated,
  ProviderError,
  SendResult,
  StatusResult,
  WebhookEvent,
  WhatsAppProvider,
} from "./provider.ts";

function mapStatus(s: unknown, connected?: unknown): ConnectionStatus {
  if (connected === true) return "CONNECTED";
  switch (String(s ?? "").toLowerCase()) {
    case "connected": return "CONNECTED";
    case "connecting": return "CONNECTING";
    case "disconnected":
    case "hibernated": return "DISCONNECTED";
    default: return "DISCONNECTED";
  }
}

function digits(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const d = v.split("@")[0].split(":")[0].replace(/\D/g, "");
  return d || null;
}

export class UazapiProvider implements WhatsAppProvider {
  readonly name = "uazapi";
  constructor(private baseUrl: string, private adminToken: string) {
    this.baseUrl = baseUrl.replace(/\/+$/, "");
  }

  private async call(path: string, init: { method: string; token?: string; admin?: boolean; body?: unknown }) {
    const headers: Record<string, string> = { Accept: "application/json" };
    if (init.body !== undefined) headers["Content-Type"] = "application/json";
    if (init.admin) headers["admintoken"] = this.adminToken;
    if (init.token) headers["token"] = init.token;
    const res = await fetch(`${this.baseUrl}${path}`, {
      method: init.method,
      headers,
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
    const text = await res.text();
    let json: any = null;
    try { json = text ? JSON.parse(text) : null; } catch { json = null; }
    if (!res.ok) {
      // Never echo tokens; only provider message.
      const msg = json?.error || json?.message || json?.response || `HTTP ${res.status}`;
      throw new ProviderError(res.status, `UAZAPI ${init.method} ${path}: ${String(msg).slice(0, 300)}`);
    }
    return json ?? {};
  }

  private toStatus(j: any): StatusResult {
    const inst = j?.instance ?? {};
    const st = j?.status ?? {};
    const connected = st?.connected ?? j?.connected;
    const status = mapStatus(inst.status, connected === true && (st?.loggedIn ?? j?.loggedIn) !== false ? true : undefined);
    return {
      status,
      phoneNumber: digits(inst.owner) ?? digits(st?.jid ?? j?.jid),
      qrCode: status === "CONNECTED" ? null : (inst.qrcode || null),
      pairCode: status === "CONNECTED" ? null : (inst.paircode || null),
    };
  }

  async createInstance(name: string): Promise<InstanceCreated> {
    const j = await this.call("/instance/create", { method: "POST", admin: true, body: { name, systemName: "gestor-routiner" } });
    const token = j?.token ?? j?.instance?.token;
    const id = j?.instance?.id ?? j?.name ?? name;
    if (!token) throw new ProviderError(502, "UAZAPI não retornou token da instância");
    return { instanceId: String(id), instanceToken: String(token) };
  }

  async connect(token: string, phone?: string) {
    return this.toStatus(await this.call("/instance/connect", { method: "POST", token, body: phone ? { phone } : {} }));
  }

  async getStatus(token: string) {
    return this.toStatus(await this.call("/instance/status", { method: "GET", token }));
  }

  async disconnect(token: string) {
    await this.call("/instance/disconnect", { method: "POST", token });
  }

  async deleteInstance(token: string) {
    await this.call("/instance", { method: "DELETE", token });
  }

  async setWebhook(token: string, url: string) {
    await this.call("/webhook", {
      method: "POST",
      token,
      body: { enabled: true, url, events: ["connection", "messages_update"], excludeMessages: [], addUrlEvents: false, addUrlTypesMessages: false },
    });
  }

  private sendResult(j: any): SendResult {
    return { externalMessageId: j?.messageid ?? j?.id ?? null, status: j?.status ? String(j.status) : "sent" };
  }

  async sendText(token: string, to: string, text: string, trackId?: string) {
    return this.sendResult(await this.call("/send/text", {
      method: "POST", token, body: { number: to, text, track_source: "gestor-routiner", track_id: trackId },
    }));
  }

  async sendDocument(token: string, to: string, fileUrl: string, fileName: string, caption?: string, trackId?: string) {
    return this.sendResult(await this.call("/send/media", {
      method: "POST", token,
      body: { number: to, type: "document", file: fileUrl, docName: fileName, text: caption, track_source: "gestor-routiner", track_id: trackId },
    }));
  }

  parseWebhook(p: any): WebhookEvent {
    const type = p?.EventType;
    const token = typeof p?.token === "string" ? p.token : null;
    if (type === "connection") {
      return {
        kind: "connection",
        eventKey: p?.event_id ? `conn:${p.event_id}` : null,
        instanceToken: token,
        status: mapStatus(p?.instance?.status),
        phoneNumber: digits(p?.owner),
      };
    }
    if (type === "messages_update") {
      const ids: string[] = Array.isArray(p?.event?.MessageIDs) ? p.event.MessageIDs : [];
      return {
        kind: "message_status",
        eventKey: ids.length ? `upd:${ids.join(",")}:${p?.state ?? p?.event?.Type ?? ""}:${p?.event?.Timestamp ?? ""}` : null,
        instanceToken: token,
        messageIds: ids,
        messageState: (p?.state ?? p?.event?.Type ?? null) ? String(p?.state ?? p?.event?.Type).toLowerCase() : null,
      };
    }
    return { kind: "other", eventKey: null, instanceToken: token };
  }
}
