import { useState, useEffect } from "react";
import { useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useModuleWriteAccess } from "@/hooks/useModuleWriteAccess";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Bell, Save, ShoppingCart, FileText, Mail, CheckCircle, ClipboardCheck, Package } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

interface EmailEventConfig {
  enabled: boolean;
  notify_company: boolean;
  notify_client: boolean;
  emails_destinatarios: string[];
}

interface EmailNotificationsSettings {
  pedidos_site: EmailEventConfig;
  confirmacao_venda_site: EmailEventConfig;
  emissao_nota_fiscal: EmailEventConfig;
  termo_autorizacao: EmailEventConfig;
  retirada_mercadoria: EmailEventConfig;
  email_destinatario: string;
}

const createDefaultEvent = (): EmailEventConfig => ({
  enabled: false,
  notify_company: true,
  notify_client: false,
  emails_destinatarios: [],
});

const DEFAULT_SETTINGS: EmailNotificationsSettings = {
  pedidos_site: createDefaultEvent(),
  confirmacao_venda_site: createDefaultEvent(),
  emissao_nota_fiscal: createDefaultEvent(),
  termo_autorizacao: createDefaultEvent(),
  retirada_mercadoria: createDefaultEvent(),
  email_destinatario: "",
};

type EventKey = keyof Omit<EmailNotificationsSettings, "email_destinatario">;

const EVENT_CONFIGS: { key: EventKey; icon: typeof ShoppingCart; title: string; description: string }[] = [
  {
    key: "pedidos_site",
    icon: ShoppingCart,
    title: "Pedidos do Site",
    description: "Envia e-mail quando um novo pedido é realizado no site da loja.",
  },
  {
    key: "confirmacao_venda_site",
    icon: CheckCircle,
    title: "Confirmação de Venda do Site",
    description: "Envia e-mail quando uma venda do site é confirmada/aprovada.",
  },
  {
    key: "emissao_nota_fiscal",
    icon: FileText,
    title: "Emissão de Nota Fiscal",
    description: "Envia e-mail quando a nota fiscal é emitida no setor financeiro.",
  },
  {
    key: "termo_autorizacao",
    icon: ClipboardCheck,
    title: "Termo de Autorização",
    description: "Envia e-mail quando um termo de autorização é gerado ou aprovado.",
  },
  {
    key: "retirada_mercadoria",
    icon: Package,
    title: "Retirada de Mercadoria",
    description: "Envia e-mail quando uma mercadoria é autorizada para retirada.",
  },
];

const migrateOldSettings = (saved: any): EmailNotificationsSettings => {
  const result = { ...DEFAULT_SETTINGS };
  if (saved?.email_destinatario) result.email_destinatario = saved.email_destinatario;

  // Migrate old confirmacao_pedido_site → pedidos_site
  if (saved?.confirmacao_pedido_site) {
    result.pedidos_site = { ...createDefaultEvent(), ...saved.confirmacao_pedido_site };
  }
  if (saved?.pedidos_site) {
    result.pedidos_site = { ...createDefaultEvent(), ...saved.pedidos_site };
  }

  for (const key of Object.keys(DEFAULT_SETTINGS) as (keyof EmailNotificationsSettings)[]) {
    if (key === "email_destinatario") continue;
    if (saved?.[key] && key !== "pedidos_site") {
      (result as any)[key] = { ...createDefaultEvent(), ...saved[key] };
    }
  }
  return result;
};

const EmailNotificationsConfig = () => {
  const { selectedCompany, setSelectedCompany } = useClient();
  const { isDark, theme } = useClientThemeClasses();
  const { canWrite } = useModuleWriteAccess();
  const canManageConfig = canWrite("pdv_configuracoes") || canWrite("pdv");

  const config = selectedCompany?.configuracoes as Record<string, any> | null;

  const [settings, setSettings] = useState<EmailNotificationsSettings>(() => {
    const saved = config?.email_notifications;
    return saved ? migrateOldSettings(saved) : { ...DEFAULT_SETTINGS };
  });

  const [newEmailInputs, setNewEmailInputs] = useState<Record<string, string>>({});

  useEffect(() => {
    const cfg = selectedCompany?.configuracoes as Record<string, any> | null;
    const saved = cfg?.email_notifications;
    setSettings(saved ? migrateOldSettings(saved) : { ...DEFAULT_SETTINGS });
  }, [selectedCompany?.id, selectedCompany?.configuracoes]);

  const updateEvent = (key: EventKey, field: keyof EmailEventConfig, value: boolean) => {
    setSettings(prev => ({
      ...prev,
      [key]: { ...prev[key], [field]: value },
    }));
  };

  const addEmailToEvent = (key: EventKey) => {
    const email = (newEmailInputs[key] || "").trim();
    if (!email || !email.includes("@")) {
      toast.error("Informe um e-mail válido");
      return;
    }
    setSettings(prev => {
      const current = prev[key].emails_destinatarios || [];
      if (current.includes(email)) {
        toast.error("Este e-mail já foi adicionado");
        return prev;
      }
      return {
        ...prev,
        [key]: { ...prev[key], emails_destinatarios: [...current, email] },
      };
    });
    setNewEmailInputs(prev => ({ ...prev, [key]: "" }));
  };

  const removeEmailFromEvent = (key: EventKey, email: string) => {
    setSettings(prev => ({
      ...prev,
      [key]: {
        ...prev[key],
        emails_destinatarios: (prev[key].emails_destinatarios || []).filter(e => e !== email),
      },
    }));
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!selectedCompany?.id) throw new Error("Empresa não selecionada");
      const currentConfig = (selectedCompany.configuracoes as Record<string, any>) || {};
      const updatedConfig = { ...currentConfig, email_notifications: settings as any };
      const { error } = await supabase
        .from("companies")
        .update({ configuracoes: updatedConfig as any })
        .eq("id", selectedCompany.id);
      if (error) throw error;
      return { ...selectedCompany, configuracoes: updatedConfig } as any;
    },
    onSuccess: (updated: any) => {
      if (updated) setSelectedCompany(updated);
      toast.success("Configurações de e-mail salvas com sucesso!");
    },
    onError: (err: any) => toast.error(err.message),
  });

  return (
    <Card className={cn(
      "rounded-2xl",
      isDark ? "bg-[#0a0a0a] border-white/10" : "bg-white border-slate-200"
    )}>
      <CardHeader>
        <CardTitle className={cn("flex items-center gap-2 text-lg", theme.textPrimary)}>
          <Bell className="h-5 w-5" />
          Notificações por E-mail
        </CardTitle>
        <CardDescription className={theme.textSecondary}>
          Configure quais eventos disparam notificações e quem receberá cada tipo de e-mail.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {/* Email padrão da empresa */}
        <div className={cn(
          "p-4 rounded-xl border space-y-3",
          isDark ? "bg-[#111111]/70 border-white/10" : "bg-slate-50 border-slate-200"
        )}>
          <div className="flex items-center gap-3">
            <div className={cn(
              "w-10 h-10 rounded-xl flex items-center justify-center shrink-0",
              isDark ? "bg-[#1e3a5f]/40" : "bg-[#1e3a5f]/10"
            )}>
              <Mail className={cn("h-5 w-5", isDark ? "text-[#5b9bd5]" : "text-[#1e3a5f]")} />
            </div>
            <div className="flex-1">
              <Label className={cn("text-sm font-semibold", theme.textPrimary)}>
                E-mail Padrão da Empresa
              </Label>
              <p className={cn("text-xs mt-0.5", theme.textSecondary)}>
                E-mail principal usado quando nenhum destinatário específico for configurado no evento.
              </p>
            </div>
          </div>
          <Input
            type="email"
            placeholder="contato@suaempresa.com"
            value={settings.email_destinatario}
            onChange={(e) => setSettings(prev => ({ ...prev, email_destinatario: e.target.value }))}
            className={cn("h-9 text-sm", theme.inputBg, theme.border, theme.textPrimary)}
          />
        </div>

        {/* Event toggles */}
        {EVENT_CONFIGS.map(({ key, icon: Icon, title, description }) => {
          const event = settings[key];
          const emails = event.emails_destinatarios || [];
          return (
            <div
              key={key}
              className={cn(
                "p-4 rounded-xl border space-y-4",
                isDark ? "bg-[#111111]/70 border-white/10" : "bg-slate-50 border-slate-200",
                !event.enabled && "opacity-60"
              )}
            >
              {/* Main toggle */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className={cn(
                    "w-10 h-10 rounded-xl flex items-center justify-center shrink-0",
                    isDark ? "bg-[#1e3a5f]/40" : "bg-[#1e3a5f]/10"
                  )}>
                    <Icon className={cn("h-5 w-5", isDark ? "text-[#5b9bd5]" : "text-[#1e3a5f]")} />
                  </div>
                  <div>
                    <Label className={cn("text-sm font-semibold", theme.textPrimary)}>{title}</Label>
                    <p className={cn("text-xs mt-0.5", theme.textSecondary)}>{description}</p>
                  </div>
                </div>
                <Switch
                  checked={event.enabled}
                  onCheckedChange={(v) => updateEvent(key, "enabled", v)}
                />
              </div>

              {/* Expanded config when enabled */}
              {event.enabled && (
                <div className={cn(
                  "ml-[52px] space-y-4 pt-3 border-t",
                  isDark ? "border-white/5" : "border-slate-200"
                )}>
                  {/* Toggles */}
                  <div className="space-y-3">
                    <p className={cn("text-[10px] font-semibold uppercase tracking-wider", theme.textSecondary)}>
                      Destinatários Padrão
                    </p>
                    <div className="flex items-center justify-between">
                      <Label className={cn("text-sm", theme.textPrimary)}>Notificar empresa</Label>
                      <Switch
                        checked={event.notify_company}
                        onCheckedChange={(v) => updateEvent(key, "notify_company", v)}
                      />
                    </div>
                    <div className="flex items-center justify-between">
                      <Label className={cn("text-sm", theme.textPrimary)}>Notificar cliente</Label>
                      <Switch
                        checked={event.notify_client}
                        onCheckedChange={(v) => updateEvent(key, "notify_client", v)}
                      />
                    </div>
                  </div>

                  {/* Specific email recipients */}
                  <div className="space-y-3">
                    <p className={cn("text-[10px] font-semibold uppercase tracking-wider", theme.textSecondary)}>
                      E-mails Específicos
                    </p>
                    <p className={cn("text-[11px]", theme.textSecondary)}>
                      Adicione e-mails adicionais que devem receber esta notificação.
                    </p>

                    {/* Added emails */}
                    {emails.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {emails.map(email => (
                          <span
                            key={email}
                            className={cn(
                              "inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full",
                              isDark ? "bg-[#1e3a5f]/50 text-[#8bb8e8]" : "bg-[#1e3a5f]/10 text-[#1e3a5f]"
                            )}
                          >
                            <Mail className="h-3 w-3" />
                            {email}
                            <button
                              onClick={() => removeEmailFromEvent(key, email)}
                              className={cn(
                                "ml-0.5 rounded-full p-0.5 hover:bg-red-500/20 transition-colors",
                                "text-current hover:text-red-400"
                              )}
                            >
                              ×
                            </button>
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Add email input */}
                    <div className="flex gap-2">
                      <Input
                        type="email"
                        placeholder="novo@email.com"
                        value={newEmailInputs[key] || ""}
                        onChange={e => setNewEmailInputs(prev => ({ ...prev, [key]: e.target.value }))}
                        onKeyDown={e => e.key === "Enter" && (e.preventDefault(), addEmailToEvent(key))}
                        className={cn("h-8 text-xs flex-1", theme.inputBg, theme.border, theme.textPrimary)}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => addEmailToEvent(key)}
                        className="h-8 px-3 text-xs shrink-0"
                      >
                        Adicionar
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {canManageConfig && (
          <Button
            onClick={() => saveMutation.mutate()}
            disabled={saveMutation.isPending}
            className={cn(
              "gap-2",
              "bg-gradient-to-r from-[#1e3a5f] to-[#2a4f7f] text-white",
              "hover:from-[#1a3355] hover:to-[#254570]"
            )}
          >
            <Save className="h-4 w-4" />
            {saveMutation.isPending ? "Salvando..." : "Salvar Notificações"}
          </Button>
        )}
      </CardContent>
    </Card>
  );
};

export default EmailNotificationsConfig;
