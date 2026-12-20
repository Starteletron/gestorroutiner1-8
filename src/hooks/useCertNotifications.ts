import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import {
  DEFAULT_CERT_NOTIFICATION_SETTINGS,
  type CertNotificationSettings,
} from "@/lib/cert-notifications";

const db = supabase as any;

export interface CertRecipientRow {
  id: string;
  tenant_id: string;
  company_id: string | null;
  name: string;
  email: string | null;
  phone: string | null;
  kind: string;
  channels: string[];
  active: boolean;
  created_at: string;
}

export interface CertCompanyNotifSetting {
  company_id: string;
  tenant_id: string;
  alerts_enabled: boolean;
  email_enabled: boolean;
  whatsapp_enabled: boolean;
  notes: string | null;
}

export interface CertNotificationLogRow {
  id: string;
  tenant_id: string | null;
  company_id: string | null;
  certificate_valid_until: string | null;
  certificate_type: string | null;
  stage_days: number;
  channel: string;
  recipient_kind: string | null;
  recipient_name: string | null;
  recipient_email: string | null;
  recipient_phone: string | null;
  status: string;
  provider_message_id: string | null;
  error: string | null;
  idempotency_key: string;
  trigger_source: string | null;
  created_at: string;
}

function isMissingTable(error: any): boolean {
  return /does not exist|schema cache/i.test(String(error?.message || ""));
}

export function useCertNotificationSettings() {
  const { profile } = useAuth();
  const tenantId = profile?.tenant_id;
  return useQuery({
    queryKey: ["cert-notif-settings", tenantId],
    enabled: !!tenantId,
    queryFn: async (): Promise<CertNotificationSettings> => {
      const { data, error } = await db
        .from("certificate_notification_settings")
        .select("*")
        .eq("tenant_id", tenantId)
        .maybeSingle();
      if (error) {
        if (isMissingTable(error)) return { ...DEFAULT_CERT_NOTIFICATION_SETTINGS };
        throw error;
      }
      if (!data) return { ...DEFAULT_CERT_NOTIFICATION_SETTINGS };
      return {
        ...DEFAULT_CERT_NOTIFICATION_SETTINGS,
        ...data,
        stages: Array.isArray(data.stages) ? data.stages : DEFAULT_CERT_NOTIFICATION_SETTINGS.stages,
        templates: data.templates && typeof data.templates === "object" ? data.templates : {},
      };
    },
  });
}

export function useSaveCertNotificationSettings() {
  const qc = useQueryClient();
  const { profile } = useAuth();
  const tenantId = profile?.tenant_id;
  return useMutation({
    mutationFn: async (settings: CertNotificationSettings) => {
      if (!tenantId) throw new Error("Escritório não identificado");
      const payload = {
        tenant_id: tenantId,
        enabled: settings.enabled,
        email_enabled: settings.email_enabled,
        whatsapp_enabled: settings.whatsapp_enabled,
        send_hour: settings.send_hour,
        timezone: settings.timezone,
        stages: settings.stages,
        notify_rt_principal: settings.notify_rt_principal,
        notify_rt_secundarios: settings.notify_rt_secundarios,
        notify_colaborador: settings.notify_colaborador,
        notify_admin: settings.notify_admin,
        notify_outros: settings.notify_outros,
        templates: settings.templates || {},
      };
      const { error } = await db
        .from("certificate_notification_settings")
        .upsert(payload, { onConflict: "tenant_id" });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["cert-notif-settings"] }),
  });
}

export function useCertRecipients() {
  const { profile } = useAuth();
  const tenantId = profile?.tenant_id;
  return useQuery({
    queryKey: ["cert-notif-recipients", tenantId],
    enabled: !!tenantId,
    queryFn: async (): Promise<CertRecipientRow[]> => {
      const { data, error } = await db
        .from("certificate_notification_recipients")
        .select("id, tenant_id, company_id, name, email, phone, kind, channels, active, created_at")
        .eq("tenant_id", tenantId)
        .order("name");
      if (error) {
        if (isMissingTable(error)) return [];
        throw error;
      }
      return (data || []) as CertRecipientRow[];
    },
  });
}

export function useSaveCertRecipient() {
  const qc = useQueryClient();
  const { profile } = useAuth();
  const tenantId = profile?.tenant_id;
  return useMutation({
    mutationFn: async (row: Partial<CertRecipientRow> & { name: string }) => {
      if (!tenantId) throw new Error("Escritório não identificado");
      const payload = {
        tenant_id: tenantId,
        company_id: row.company_id ?? null,
        name: row.name,
        email: row.email || null,
        phone: row.phone || null,
        kind: row.kind || "outro",
        channels: row.channels && row.channels.length ? row.channels : ["email", "whatsapp"],
        active: row.active ?? true,
      };
      const q = row.id
        ? db.from("certificate_notification_recipients").update(payload).eq("id", row.id)
        : db.from("certificate_notification_recipients").insert(payload);
      const { error } = await q;
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["cert-notif-recipients"] }),
  });
}

export function useDeleteCertRecipient() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await db.from("certificate_notification_recipients").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["cert-notif-recipients"] }),
  });
}

export function useCertCompanyNotifSettings() {
  const { profile } = useAuth();
  const tenantId = profile?.tenant_id;
  return useQuery({
    queryKey: ["cert-notif-company-settings", tenantId],
    enabled: !!tenantId,
    queryFn: async (): Promise<CertCompanyNotifSetting[]> => {
      const { data, error } = await db
        .from("certificate_notification_company_settings")
        .select("company_id, tenant_id, alerts_enabled, email_enabled, whatsapp_enabled, notes")
        .eq("tenant_id", tenantId);
      if (error) {
        if (isMissingTable(error)) return [];
        throw error;
      }
      return (data || []) as CertCompanyNotifSetting[];
    },
  });
}

export function useSaveCertCompanyNotifSetting() {
  const qc = useQueryClient();
  const { profile } = useAuth();
  const tenantId = profile?.tenant_id;
  return useMutation({
    mutationFn: async (row: Partial<CertCompanyNotifSetting> & { company_id: string }) => {
      if (!tenantId) throw new Error("Escritório não identificado");
      const { error } = await db.from("certificate_notification_company_settings").upsert(
        {
          company_id: row.company_id,
          tenant_id: tenantId,
          alerts_enabled: row.alerts_enabled ?? true,
          email_enabled: row.email_enabled ?? true,
          whatsapp_enabled: row.whatsapp_enabled ?? true,
          notes: row.notes ?? null,
        },
        { onConflict: "company_id" },
      );
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["cert-notif-company-settings"] }),
  });
}

export function useCertNotificationLog(limit = 500) {
  const { profile } = useAuth();
  const tenantId = profile?.tenant_id;
  return useQuery({
    queryKey: ["cert-notif-log", tenantId, limit],
    enabled: !!tenantId,
    queryFn: async (): Promise<CertNotificationLogRow[]> => {
      const { data, error } = await db
        .from("certificate_notification_log")
        .select(
          "id, tenant_id, company_id, certificate_valid_until, certificate_type, stage_days, channel, recipient_kind, recipient_name, recipient_email, recipient_phone, status, provider_message_id, error, idempotency_key, trigger_source, created_at",
        )
        .eq("tenant_id", tenantId)
        .order("created_at", { ascending: false })
        .limit(limit);
      if (error) {
        if (isMissingTable(error)) return [];
        throw error;
      }
      return (data || []) as CertNotificationLogRow[];
    },
  });
}

async function invokeCertNotifications(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke("certificate-due-notifications", { body });
  if (error) {
    let msg = error.message;
    if (error instanceof FunctionsHttpError) {
      try {
        const j = await error.context.json();
        msg = j?.error || msg;
      } catch { /* ignore */ }
    }
    throw new Error(msg);
  }
  return data as {
    processed?: number;
    sent?: number;
    failed?: number;
    skipped?: number;
    results?: { company: string; stage: string; channel: string; recipient: string; status: string; detail?: string }[];
  };
}

export function useRunCertNotifications() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (mode: "manual" | "test") => invokeCertNotifications({ mode }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["cert-notif-log"] });
      qc.invalidateQueries({ queryKey: ["cert-notif-settings"] });
    },
  });
}

export function useTestCertNotification() {
  return useMutation({
    mutationFn: (payload: { channel: "email" | "whatsapp"; email?: string; phone?: string; text?: string }) =>
      invokeCertNotifications({ mode: "test", ...payload }),
  });
}
