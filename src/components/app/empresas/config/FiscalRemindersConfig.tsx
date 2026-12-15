import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Bell, Loader2, Play, Save } from "lucide-react";
import { toast } from "sonner";
import { upsertOfficeSetting } from "@/lib/send-templates";

const KEY = "fiscal_reminders";
const RULES = [
  { d: 7, label: "7 dias antes" },
  { d: 3, label: "3 dias antes" },
  { d: 1, label: "1 dia antes" },
  { d: 0, label: "No dia do vencimento" },
];
const DEFAULTS = {
  enabled: false,
  rules: [7, 3, 1, 0],
  interval_min_seconds: 20,
  interval_max_seconds: 60,
  template_before:
    "Olá {{empresa}}! Lembrete: a guia {{guia}} no valor de {{valor}} vence em {{vencimento}} (faltam {{dias}} dia(s)). Segue o PDF para pagamento.",
  template_today:
    "Olá {{empresa}}! A guia {{guia}} no valor de {{valor}} vence hoje ({{vencimento}}). Segue o PDF para pagamento.",
};

interface RunResult {
  company: string; guia: string; vencimento: string; regra: string; whatsapp: string; pdf: string;
  resultado: string; detalhe?: string; wa_link?: string;
}

export function FiscalRemindersConfig() {
  const { tenant } = useTenant();
  const tenantId = tenant?.id;
  const qc = useQueryClient();
  const [s, setS] = useState(DEFAULTS);
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState<RunResult[] | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["fiscal-reminders-config", tenantId],
    enabled: !!tenantId,
    queryFn: async () => {
      const { data } = await supabase.from("office_settings").select("value").eq("tenant_id", tenantId!).eq("key", KEY).maybeSingle();
      try { return data?.value ? JSON.parse(data.value) : null; } catch { return null; }
    },
  });
  useEffect(() => { if (data) setS({ ...DEFAULTS, ...data }); }, [data]);

  const save = async () => {
    if (!tenantId) return;
    const min = Number(s.interval_min_seconds), max = Number(s.interval_max_seconds);
    if (!(min >= 5 && min <= 600) || !(max >= min && max <= 600)) {
      toast.error("Intervalo inválido: mínimo entre 5 e 600 segundos e máximo maior ou igual ao mínimo.");
      return;
    }
    setSaving(true);
    try {
      await upsertOfficeSetting(tenantId, KEY, JSON.stringify(s));
      qc.invalidateQueries({ queryKey: ["fiscal-reminders-config", tenantId] });
      toast.success("Avisos de vencimento salvos.");
    } catch (e: any) { toast.error(e?.message || "Erro ao salvar"); }
    finally { setSaving(false); }
  };

  const run = async () => {
    setRunning(true); setResults(null);
    try {
      const { data, error } = await supabase.functions.invoke("fiscal-due-reminders", { body: { mode: "manual" } });
      if (error) {
        const d = error instanceof FunctionsHttpError ? await error.context.json().catch(() => null) : null;
        throw new Error(d?.error || error.message);
      }
      setResults(data.results || []);
      if (data.continuing) toast.info("Parte dos envios continua em segundo plano, respeitando o intervalo configurado.");
      else toast.success(`Verificação concluída: ${(data.results || []).length} guia(s) analisada(s).`);
    } catch (e: any) { toast.error(e?.message || "Falha na verificação"); }
    finally { setRunning(false); }
  };

  const toggleRule = (d: number, on: boolean) =>
    setS((p) => ({ ...p, rules: on ? [...new Set([...p.rules, d])] : p.rules.filter((x) => x !== d) }));

  if (isLoading) return <Loader2 className="h-5 w-5 animate-spin" />;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Bell className="h-5 w-5" /> Avisos automáticos de vencimento</CardTitle>
        <CardDescription>
          Envia diariamente, pelo WhatsApp do escritório, a mensagem e o PDF das guias de impostos e parcelamentos em aberto.
          Cada aviso é enviado uma única vez por regra. Se o WhatsApp estiver desconectado, fica como pendente manual.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="flex items-center gap-3">
          <Switch checked={s.enabled} onCheckedChange={(v) => setS({ ...s, enabled: v })} id="fr-enabled" />
          <Label htmlFor="fr-enabled">Ativar avisos de vencimento</Label>
        </div>
        <div className="flex flex-wrap gap-4">
          {RULES.map((r) => (
            <label key={r.d} className="flex items-center gap-2 text-sm">
              <Checkbox checked={s.rules.includes(r.d)} onCheckedChange={(v) => toggleRule(r.d, !!v)} />
              {r.label}
            </label>
          ))}
        </div>
        <div className="space-y-2">
          <Label>Intervalo entre mensagens (segundos)</Label>
          <div className="flex items-center gap-2 max-w-sm">
            <Input type="number" min={5} max={600} value={s.interval_min_seconds}
              onChange={(e) => setS({ ...s, interval_min_seconds: Number(e.target.value) })} />
            <span className="text-sm text-muted-foreground">até</span>
            <Input type="number" min={5} max={600} value={s.interval_max_seconds}
              onChange={(e) => setS({ ...s, interval_max_seconds: Number(e.target.value) })} />
          </div>
          <p className="text-xs text-muted-foreground">
            Entre um envio e outro o sistema espera um tempo aleatório dentro dessa faixa, para reduzir o risco de bloqueio do WhatsApp.
            Com muitas guias, os envios continuam automaticamente em segundo plano.
          </p>
        </div>
        <div className="space-y-2">
          <Label>Mensagem antes do vencimento</Label>
          <Textarea rows={3} value={s.template_before} onChange={(e) => setS({ ...s, template_before: e.target.value })} />
        </div>
        <div className="space-y-2">
          <Label>Mensagem no dia do vencimento</Label>
          <Textarea rows={3} value={s.template_today} onChange={(e) => setS({ ...s, template_today: e.target.value })} />
          <p className="text-xs text-muted-foreground">Variáveis: {"{{empresa}} {{guia}} {{valor}} {{vencimento}} {{dias}}"}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={save} disabled={saving}>{saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}Salvar</Button>
          <Button variant="outline" onClick={run} disabled={running || !s.enabled}>
            {running ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Play className="h-4 w-4 mr-2" />}
            Executar verificação de vencimentos agora
          </Button>
        </div>

        {results && (
          <div className="space-y-2">
            {results.length === 0 && <p className="text-sm text-muted-foreground">Nenhuma guia elegível hoje.</p>}
            {results.map((r, i) => (
              <div key={i} className="rounded-md border p-3 text-sm space-y-1">
                <div className="flex items-center gap-2 font-medium">
                  <Badge variant="secondary">{r.regra}</Badge> {r.company} — {r.guia}
                </div>
                <div className="text-muted-foreground">
                  Vencimento: {r.vencimento} · WhatsApp: {r.whatsapp} · PDF: {r.pdf}
                </div>
                <div>
                  Resultado: <strong>{r.resultado}</strong>{r.detalhe ? ` — ${r.detalhe}` : ""}
                  {r.wa_link && (
                    <Button size="sm" variant="link" asChild><a href={r.wa_link} target="_blank" rel="noreferrer">Abrir WhatsApp</a></Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
