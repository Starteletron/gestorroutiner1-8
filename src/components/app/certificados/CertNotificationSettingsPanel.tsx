import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Settings2, Save, Send, Loader2, Mail, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import {
  CERT_NOTIFICATION_STAGES, DEFAULT_CERT_NOTIFICATION_SETTINGS, TEMPLATE_VARIABLES,
  defaultTemplate, stageLabel, type CertNotificationSettings,
} from "@/lib/cert-notifications";
import {
  useCertNotificationSettings, useSaveCertNotificationSettings, useTestCertNotification,
} from "@/hooks/useCertNotifications";

const HOURS = Array.from({ length: 24 }, (_, i) => i);

export function CertNotificationSettingsPanel() {
  const { data, isLoading } = useCertNotificationSettings();
  const save = useSaveCertNotificationSettings();
  const test = useTestCertNotification();
  const [form, setForm] = useState<CertNotificationSettings>(DEFAULT_CERT_NOTIFICATION_SETTINGS);
  const [stage, setStage] = useState<number>(20);
  const [testEmail, setTestEmail] = useState("");
  const [testPhone, setTestPhone] = useState("");

  useEffect(() => {
    if (data) setForm({ ...DEFAULT_CERT_NOTIFICATION_SETTINGS, ...data });
  }, [data]);

  const patch = (p: Partial<CertNotificationSettings>) => setForm((f) => ({ ...f, ...p }));
  const tpl = form.templates?.[String(stage)] || defaultTemplate(stage);
  const setTpl = (p: { subject?: string; body?: string }) =>
    patch({ templates: { ...(form.templates || {}), [String(stage)]: { ...tpl, ...p } } });

  const toggleStage = (d: number) => {
    const has = form.stages.includes(d);
    patch({ stages: has ? form.stages.filter((s) => s !== d) : [...form.stages, d].sort((a, b) => b - a) });
  };

  const handleSave = async () => {
    try {
      await save.mutateAsync(form);
      toast.success("Configurações de notificação salvas");
    } catch (e) {
      toast.error("Erro ao salvar: " + (e as Error).message);
    }
  };

  const runTest = async (channel: "email" | "whatsapp") => {
    try {
      if (channel === "email") {
        if (!testEmail.trim()) return toast.error("Informe o e-mail para o teste");
        await test.mutateAsync({ channel, email: testEmail.trim() });
      } else {
        if (!testPhone.trim()) return toast.error("Informe o telefone com DDD para o teste");
        await test.mutateAsync({ channel, phone: testPhone.trim() });
      }
      toast.success(`Teste de ${channel === "email" ? "e-mail" : "WhatsApp"} enviado`);
    } catch (e) {
      toast.error("Falha no teste: " + (e as Error).message);
    }
  };

  if (isLoading) {
    return <div className="py-10 text-center text-sm text-muted-foreground">Carregando configurações...</div>;
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="shadow-sm">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-sm font-semibold">
            <Settings2 className="h-4 w-4 text-primary" /> Configurações dos alertas
          </CardTitle>
          <CardDescription>Prazos padrão: 20, 10, 5, 4, 3, 2 e 1 dia antes, no dia e 1 dia após o vencimento.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between rounded-lg border border-border p-3">
            <div>
              <p className="text-sm font-medium">Notificações automáticas ativas</p>
              <p className="text-xs text-muted-foreground">Rotina diária no horário configurado abaixo</p>
            </div>
            <Switch checked={form.enabled} onCheckedChange={(v) => patch({ enabled: v })} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex items-center justify-between rounded-lg border border-border p-3">
              <span className="flex items-center gap-2 text-sm"><Mail className="h-4 w-4 text-blue-500" /> E-mail</span>
              <Switch checked={form.email_enabled} onCheckedChange={(v) => patch({ email_enabled: v })} />
            </div>
            <div className="flex items-center justify-between rounded-lg border border-border p-3">
              <span className="flex items-center gap-2 text-sm"><MessageCircle className="h-4 w-4 text-emerald-500" /> WhatsApp</span>
              <Switch checked={form.whatsapp_enabled} onCheckedChange={(v) => patch({ whatsapp_enabled: v })} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Horário dos disparos</Label>
              <Select value={String(form.send_hour)} onValueChange={(v) => patch({ send_hour: Number(v) })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {HOURS.map((h) => (
                    <SelectItem key={h} value={String(h)}>{String(h).padStart(2, "0")}:00</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Fuso horário</Label>
              <Select value={form.timezone} onValueChange={(v) => patch({ timezone: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="America/Sao_Paulo">Brasília (America/Sao_Paulo)</SelectItem>
                  <SelectItem value="America/Manaus">Manaus (America/Manaus)</SelectItem>
                  <SelectItem value="America/Belem">Belém (America/Belem)</SelectItem>
                  <SelectItem value="America/Cuiaba">Cuiabá (America/Cuiaba)</SelectItem>
                  <SelectItem value="America/Recife">Recife (America/Recife)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label>Etapas de alerta ativas</Label>
            <div className="flex flex-wrap gap-1.5">
              {CERT_NOTIFICATION_STAGES.map((d) => {
                const on = form.stages.includes(d);
                return (
                  <Button
                    key={d}
                    type="button"
                    size="sm"
                    variant={on ? "default" : "outline"}
                    className="h-7 text-[11px]"
                    onClick={() => toggleStage(d)}
                  >
                    {stageLabel(d)}
                  </Button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <Label>Quem recebe os alertas</Label>
            {[
              { key: "notify_rt_principal", label: "Responsável técnico principal da empresa" },
              { key: "notify_rt_secundarios", label: "Responsáveis técnicos secundários" },
              { key: "notify_colaborador", label: "Colaborador responsável pelo atendimento" },
              { key: "notify_admin", label: "Administrador do escritório" },
              { key: "notify_outros", label: "Outros contatos cadastrados (aba Destinatários)" },
            ].map((o) => (
              <div key={o.key} className="flex items-center justify-between rounded-lg border border-border px-3 py-2">
                <span className="text-sm">{o.label}</span>
                <Switch
                  checked={Boolean((form as unknown as Record<string, boolean>)[o.key])}
                  onCheckedChange={(v) => patch({ [o.key]: v } as Partial<CertNotificationSettings>)}
                />
              </div>
            ))}
          </div>

          <Button onClick={handleSave} disabled={save.isPending} className="w-full gap-2">
            {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Salvar configurações
          </Button>
        </CardContent>
      </Card>

      <div className="space-y-4">
        <Card className="shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold">Modelos das mensagens</CardTitle>
            <CardDescription>
              Variáveis disponíveis: {TEMPLATE_VARIABLES.join(", ")}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {CERT_NOTIFICATION_STAGES.map((d) => (
                <Button
                  key={d}
                  type="button"
                  size="sm"
                  variant={stage === d ? "default" : "outline"}
                  className="h-7 text-[11px]"
                  onClick={() => setStage(d)}
                >
                  {stageLabel(d)}
                </Button>
              ))}
            </div>
            <div className="space-y-1.5">
              <Label>Assunto do e-mail</Label>
              <Input value={tpl.subject} onChange={(e) => setTpl({ subject: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Mensagem (e-mail e WhatsApp)</Label>
              <Textarea rows={7} value={tpl.body} onChange={(e) => setTpl({ body: e.target.value })} />
            </div>
            <div className="flex items-center justify-between">
              <Badge variant="outline" className="text-[11px]">Etapa: {stageLabel(stage)}</Badge>
              <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => setTpl(defaultTemplate(stage))}>
                Restaurar modelo padrão
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold">Teste de envio</CardTitle>
            <CardDescription>Envia uma mensagem de teste real pelo canal escolhido.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex gap-2">
              <Input placeholder="E-mail para teste" value={testEmail} onChange={(e) => setTestEmail(e.target.value)} />
              <Button variant="outline" className="gap-1.5 shrink-0" onClick={() => runTest("email")} disabled={test.isPending}>
                <Send className="h-3.5 w-3.5" /> Testar e-mail
              </Button>
            </div>
            <div className="flex gap-2">
              <Input placeholder="WhatsApp com DDD (ex.: 98 98888-7777)" value={testPhone} onChange={(e) => setTestPhone(e.target.value)} />
              <Button variant="outline" className="gap-1.5 shrink-0" onClick={() => runTest("whatsapp")} disabled={test.isPending}>
                <Send className="h-3.5 w-3.5" /> Testar WhatsApp
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
