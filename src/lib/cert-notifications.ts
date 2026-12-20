/** Regras das notificações automáticas de vencimento de certificados digitais. */

export const CERT_NOTIFICATION_STAGES = [20, 10, 5, 4, 3, 2, 1, 0, -1] as const;

export type CertStage = (typeof CERT_NOTIFICATION_STAGES)[number];

export function stageLabel(stage: number): string {
  if (stage > 1) return `${stage} dias antes`;
  if (stage === 1) return "1 dia antes";
  if (stage === 0) return "No dia do vencimento";
  if (stage === -1) return "1 dia após o vencimento";
  return `${Math.abs(stage)} dias após o vencimento`;
}

export function stageTone(stage: number): "info" | "warn" | "danger" {
  if (stage < 0 || stage === 0) return "danger";
  if (stage <= 2) return "warn";
  return "info";
}

export type CertChannel = "email" | "whatsapp";

export const CHANNEL_LABEL: Record<CertChannel, string> = {
  email: "E-mail",
  whatsapp: "WhatsApp",
};

export type CertLogStatus = "pending" | "sent" | "delivered" | "failed" | "cancelled" | "skipped";

export const LOG_STATUS_LABEL: Record<CertLogStatus, string> = {
  pending: "Pendente",
  sent: "Enviado",
  delivered: "Entregue",
  failed: "Falhou",
  cancelled: "Cancelado",
  skipped: "Ignorado",
};

export type RecipientKind = "rt_principal" | "rt_secundario" | "colaborador" | "admin" | "outro";

export const RECIPIENT_KIND_LABEL: Record<RecipientKind, string> = {
  rt_principal: "Responsável técnico principal",
  rt_secundario: "Responsável técnico secundário",
  colaborador: "Colaborador responsável",
  admin: "Administrador do escritório",
  outro: "Outro contato",
};

export interface CertNotificationSettings {
  id?: string;
  tenant_id?: string;
  enabled: boolean;
  email_enabled: boolean;
  whatsapp_enabled: boolean;
  send_hour: number;
  timezone: string;
  stages: number[];
  notify_rt_principal: boolean;
  notify_rt_secundarios: boolean;
  notify_colaborador: boolean;
  notify_admin: boolean;
  notify_outros: boolean;
  templates: Record<string, { subject?: string; body?: string }>;
  last_run_at?: string | null;
}

export const DEFAULT_CERT_NOTIFICATION_SETTINGS: CertNotificationSettings = {
  enabled: true,
  email_enabled: true,
  whatsapp_enabled: true,
  send_hour: 8,
  timezone: "America/Sao_Paulo",
  stages: [...CERT_NOTIFICATION_STAGES],
  notify_rt_principal: true,
  notify_rt_secundarios: true,
  notify_colaborador: true,
  notify_admin: true,
  notify_outros: false,
  templates: {},
};

export const TEMPLATE_VARIABLES = [
  "{empresa}", "{cnpj}", "{tipo}", "{data}", "{dias}", "{atraso}", "{responsavel}", "{escritorio}",
];

/** Modelos padrão por etapa (chave = etapa em dias). */
export function defaultTemplate(stage: number): { subject: string; body: string } {
  const subjectBase = "Certificado digital de {empresa}";
  if (stage === 0) {
    return {
      subject: `[ALERTA] ${subjectBase} vence hoje ({data})`,
      body:
        "ALERTA DE VENCIMENTO!\n\n" +
        "O certificado digital da empresa {empresa}, CNPJ {cnpj}, vence hoje ({data}).\n\n" +
        "Tipo de certificado: {tipo}.\n\n" +
        "É importante providenciar a renovação imediatamente para evitar problemas nas operações fiscais.",
    };
  }
  if (stage < 0) {
    return {
      subject: `[URGENTE] ${subjectBase} venceu em {data}`,
      body:
        "ALERTA: CERTIFICADO VENCIDO!\n\n" +
        "O certificado digital da empresa {empresa}, CNPJ {cnpj}, venceu ontem, em {data}.\n\n" +
        "Tipo de certificado: {tipo}.\n\n" +
        "Solicitamos prioridade na regularização para restabelecer as operações que dependem do certificado.",
    };
  }
  if (stage <= 2) {
    return {
      subject: `[URGENTE] ${subjectBase} vence em {dias} dia(s)`,
      body:
        "ALERTA URGENTE!\n\n" +
        "O certificado digital da empresa {empresa}, CNPJ {cnpj}, vence em {dias} dia(s), no dia {data}.\n\n" +
        "Tipo de certificado: {tipo}.\n\n" +
        "Providencie a renovação com urgência para não interromper as operações fiscais e contábeis.",
    };
  }
  if (stage <= 5) {
    return {
      subject: `${subjectBase} vence em {dias} dias`,
      body:
        "Olá! O certificado digital da empresa {empresa}, CNPJ {cnpj}, vence em {dias} dias, no dia {data}.\n\n" +
        "Tipo de certificado: {tipo}.\n\n" +
        "Estamos próximos do vencimento: recomendamos iniciar a renovação o quanto antes para evitar interrupções nos serviços fiscais e contábeis.",
    };
  }
  return {
    subject: `${subjectBase} vence em {dias} dias`,
    body:
      "Olá! Informamos que o certificado digital da empresa {empresa}, CNPJ {cnpj}, vencerá em {dias} dias, no dia {data}.\n\n" +
      "Tipo de certificado: {tipo}.\n\n" +
      "Solicitamos que seja providenciada a renovação com antecedência para evitar interrupções nos serviços fiscais e contábeis.",
  };
}

export interface TemplateVars {
  empresa: string;
  cnpj: string;
  tipo: string;
  data: string;
  dias: string;
  atraso: string;
  responsavel: string;
  escritorio: string;
}

export function fillTemplate(text: string, vars: TemplateVars): string {
  return String(text || "").replace(/\{(\w+)\}/g, (m, key: string) => {
    const v = (vars as unknown as Record<string, string>)[key];
    return v !== undefined ? v : m;
  });
}

/** Chave de idempotência: um envio por certificado (validade), etapa, canal e destinatário. */
export function idempotencyKey(parts: {
  companyId: string;
  validUntil: string;
  stage: number;
  channel: string;
  recipient: string;
}): string {
  return [parts.companyId, parts.validUntil.slice(0, 10), parts.stage, parts.channel, parts.recipient].join("|");
}

export function normalizePhone(raw?: string | null): string | null {
  const digits = String(raw || "").replace(/\D/g, "");
  if (digits.length < 10) return null;
  if (digits.startsWith("55") && digits.length >= 12) return digits;
  return `55${digits}`;
}
