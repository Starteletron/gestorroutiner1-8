import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loader2, RotateCcw, Save } from "lucide-react";
import { toast } from "sonner";
import {
  DEFAULT_OFFICE_CC,
  DEFAULT_SEND_TEMPLATES,
  OFFICE_CC_KEY,
  SEND_TEMPLATE_LABELS,
  SendTemplate,
  SendTemplateType,
  TEMPLATE_VARIABLES,
  companyCcKey,
  companyTemplateKey,
  isValidEmail,
  officeTemplateKey,
  parseTemplate,
  splitEmails,
  upsertOfficeSetting,
} from "@/lib/send-templates";

interface Props {
  /** When omitted, edits the office-wide defaults. */
  companyId?: string;
}

const TYPES = Object.keys(SEND_TEMPLATE_LABELS) as SendTemplateType[];

export function EnvioConfigForm({ companyId }: Props) {
  const { tenant } = useTenant();
  const tenantId = tenant?.id;
  const qc = useQueryClient();
  const isCompany = !!companyId;

  const { data, isLoading } = useQuery({
    queryKey: ["send-config", tenantId, companyId ?? "office"],
    enabled: !!tenantId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("office_settings")
        .select("key, value")
        .eq("tenant_id", tenantId!)
        .or(`key.like.send_template:%,key.like.send_cc:%,key.eq.${OFFICE_CC_KEY}`);
      if (error) throw error;
      return new Map<string, string | null>((data || []).map((r: any) => [r.key, r.value]));
    },
  });

  const [cc, setCc] = useState("");
  const [tpls, setTpls] = useState<Record<SendTemplateType, SendTemplate & { custom: boolean }>>(
    () => Object.fromEntries(TYPES.map((t) => [t, { ...DEFAULT_SEND_TEMPLATES[t], custom: false }])) as any,
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!data) return;
    const officeTpl = (t: SendTemplateType) => parseTemplate(data.get(officeTemplateKey(t))) || DEFAULT_SEND_TEMPLATES[t];
    const next: any = {};
    TYPES.forEach((t) => {
      const own = parseTemplate(data.get(isCompany ? companyTemplateKey(companyId!, t) : officeTemplateKey(t)));
      next[t] = own ? { ...own, custom: true } : { ...officeTpl(t), custom: false };
    });
    setTpls(next);
    setCc(
      isCompany
        ? data.get(companyCcKey(companyId!)) || ""
        : data.has(OFFICE_CC_KEY)
          ? data.get(OFFICE_CC_KEY) || ""
          : DEFAULT_OFFICE_CC,
    );
  }, [data, companyId, isCompany]);

  const update = (t: SendTemplateType, patch: Partial<SendTemplate>) =>
    setTpls((p) => ({ ...p, [t]: { ...p[t], ...patch, custom: true } }));

  const reset = (t: SendTemplateType) => {
    const base = isCompany
      ? parseTemplate(data?.get(officeTemplateKey(t))) || DEFAULT_SEND_TEMPLATES[t]
      : DEFAULT_SEND_TEMPLATES[t];
    setTpls((p) => ({ ...p, [t]: { ...base, custom: false } }));
  };

  const save = async () => {
    if (!tenantId) return;
    const emails = splitEmails(cc);
    const bad = emails.filter((e) => !isValidEmail(e));
    if (bad.length) {
      toast.error(`E-mail inválido: ${bad.join(", ")}`);
      return;
    }
    setSaving(true);
    try {
      await upsertOfficeSetting(tenantId, isCompany ? companyCcKey(companyId!) : OFFICE_CC_KEY, emails.join(", "));
      for (const t of TYPES) {
        const key = isCompany ? companyTemplateKey(companyId!, t) : officeTemplateKey(t);
        const v = tpls[t];
        await upsertOfficeSetting(tenantId, key, v.custom ? JSON.stringify({ subject: v.subject, message: v.message }) : null);
      }
      qc.invalidateQueries({ queryKey: ["send-config"] });
      toast.success("Configuração de envio salva.");
    } catch (e: any) {
      toast.error(e?.message || "Erro ao salvar.");
    } finally {
      setSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 text-muted-foreground p-6">
        <Loader2 className="h-4 w-4 animate-spin" /> Carregando...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">E-mails em cópia (CC)</CardTitle>
          <CardDescription>
            {isCompany
              ? "E-mails adicionais deste cliente que sempre recebem cópia, além do e-mail do escritório."
              : "E-mail do escritório incluído automaticamente em cópia em todos os envios aos clientes."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Input value={cc} onChange={(e) => setCc(e.target.value)} placeholder="email@escritorio.com, outro@email.com" />
          <p className="text-xs text-muted-foreground mt-1">Separe múltiplos e-mails por vírgula.</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Modelos de envio</CardTitle>
          <CardDescription>
            {isCompany
              ? "Por padrão o cliente usa os modelos do escritório. Edite para personalizar apenas este cliente."
              : "Modelos padrão usados para todos os clientes."}{" "}
            Variáveis: {TEMPLATE_VARIABLES.map((v) => (
              <code key={v} className="mx-0.5 rounded bg-muted px-1 text-xs">{v}</code>
            ))}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {TYPES.map((t) => (
            <div key={t} className="space-y-2 rounded-md border p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-medium">{SEND_TEMPLATE_LABELS[t]}</span>
                  {tpls[t].custom ? (
                    <Badge variant="secondary">Personalizado</Badge>
                  ) : (
                    <Badge variant="outline">{isCompany ? "Padrão do escritório" : "Padrão do sistema"}</Badge>
                  )}
                </div>
                {tpls[t].custom && (
                  <Button variant="ghost" size="sm" onClick={() => reset(t)}>
                    <RotateCcw className="h-3.5 w-3.5 mr-1" /> Restaurar padrão
                  </Button>
                )}
              </div>
              <Label className="text-xs">Assunto</Label>
              <Input value={tpls[t].subject} onChange={(e) => update(t, { subject: e.target.value })} />
              <Label className="text-xs">Mensagem</Label>
              <Textarea rows={5} value={tpls[t].message} onChange={(e) => update(t, { message: e.target.value })} />
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button onClick={save} disabled={saving}>
          {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
          Salvar configuração
        </Button>
      </div>
    </div>
  );
}
