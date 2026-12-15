// Provider-agnostic WhatsApp contract. Nothing outside the provider
// implementation may know endpoints, headers or payloads of a vendor.

export type ConnectionStatus = "DISCONNECTED" | "CONNECTING" | "CONNECTED" | "FAILED";

export interface InstanceCreated {
  instanceId: string;
  instanceToken: string;
}

export interface StatusResult {
  status: ConnectionStatus;
  phoneNumber: string | null;
  qrCode: string | null;
  pairCode: string | null;
}

export interface SendResult {
  externalMessageId: string | null;
  status: string;
}

export interface WebhookEvent {
  kind: "connection" | "message_status" | "other";
  eventKey: string | null;
  instanceToken: string | null;
  status?: ConnectionStatus;
  phoneNumber?: string | null;
  messageIds?: string[];
  messageState?: string | null;
}

export interface WhatsAppProvider {
  readonly name: string;
  createInstance(name: string): Promise<InstanceCreated>;
  connect(token: string, phone?: string): Promise<StatusResult>;
  getStatus(token: string): Promise<StatusResult>;
  disconnect(token: string): Promise<void>;
  deleteInstance(token: string): Promise<void>;
  setWebhook(token: string, url: string): Promise<void>;
  sendText(token: string, to: string, text: string, trackId?: string): Promise<SendResult>;
  sendDocument(token: string, to: string, fileUrl: string, fileName: string, caption?: string, trackId?: string): Promise<SendResult>;
  parseWebhook(payload: unknown): WebhookEvent;
}

export class ProviderError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}
