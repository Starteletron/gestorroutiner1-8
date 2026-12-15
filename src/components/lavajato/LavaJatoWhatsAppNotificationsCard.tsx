import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";

const ETAPAS = [
  { key: "aguardando", label: "Aguardando", padrao: "Olá {{cliente}}! Recebemos seu veículo {{veiculo}} ({{placa}}). Ordem {{numero}} na fila de lavagem. — {{empresa}}" },
  { key: "em_lavagem", label: "Em lavagem", padrao: "Olá {{cliente}}! A lavagem do seu veículo {{placa}} começou. Serviços: {{servicos}}. — {{empresa}}" },
  { key: "pausada", label: "Pausada", padrao: "Olá {{cliente}}, a lavagem do veículo {{placa}} foi pausada momentaneamente. Avisaremos assim que retomar. — {{empresa}}" },
  { key: "aguardando_retirada", label: "Aguardando retirada", padrao: "Olá {{cliente}}! Seu veículo {{placa}} está pronto para retirada. Total: {{valor}}. — {{empresa}}" },
];
const VARS = ["cliente", "placa", "veiculo", "numero", "servicos", "valor", "empresa"];
const EXEMPLO: Record<string, string> = {
  cliente: "João", placa: "ABC-1D23", veiculo: "Honda Civic", numero: "LAV-000123",
  servicos: "Lavagem completa", valor: "R$ 50,00", empresa: "Minha Empresa",
};
type Cfg = Record<string, { ativo: boolean; mensagem: string }>;

export default function LavaJatoWhatsAppNotificationsCard({ companyId }: { companyId: string }) {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ["lavajato-notif", companyId],
    queryFn: async () => {
      const { data } = await (supabase as any).from("lavajato_settings").select("id, notificacoes_whatsapp").eq("company_id", companyId).maybeSingle();
      return data;
    },
  });
  const [cfg, setCfg] = useState<Cfg>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const saved = (data?.notificacoes_whatsapp || {}) as Cfg;
    const next: Cfg = {};
    ETAPAS.forEach((e) => (next[e.key] = { ativo: !!saved[e.key]?.ativo, mensagem: saved[e.key]?.mensagem || e.padrao }));
    setCfg(next);
  }, [data]);

  const salvar = async () => {
    if (!data?.id) return toast.error("Configure o app do Lava-Jato antes de salvar as mensagens.");
    setSaving(true);
    const { error } = await (supabase as any).from("lavajato_settings").update({ notificacoes_whatsapp: cfg }).eq("id", data.id);
    setSaving(false);
    if (error) return toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["lavajato-notif", companyId] });
    toast.success("Mensagens salvas!");
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Mensagens automáticas no WhatsApp</CardTitle>
        <CardDescription>
          Enviadas ao cliente quando a lavagem muda de etapa. O número vem do cadastro do cliente, depois do veículo ou do motorista.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {ETAPAS.map((e) => {
          const c = cfg[e.key];
          if (!c) return null;
          const set = (p: Partial<typeof c>) => setCfg((s) => ({ ...s, [e.key]: { ...s[e.key], ...p } }));
          const preview = c.mensagem.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k) => EXEMPLO[k] ?? "");
          return (
            <div key={e.key} className="space-y-2 rounded-lg border p-3">
              <div className="flex items-center justify-between">
                <span className="font-medium text-sm">{e.label}</span>
                <Switch checked={c.ativo} onCheckedChange={(v) => set({ ativo: v })} />
              </div>
              {c.ativo && (
                <>
                  <Textarea rows={3} value={c.mensagem} onChange={(ev) => set({ mensagem: ev.target.value })} maxLength={1000} />
                  <div className="flex flex-wrap gap-1">
                    {VARS.map((v) => (
                      <Badge key={v} variant="outline" className="cursor-pointer" onClick={() => set({ mensagem: `${c.mensagem} {{${v}}}` })}>
                        {`{{${v}}}`}
                      </Badge>
                    ))}
                  </div>
                  <p className="rounded bg-muted p-2 text-xs text-muted-foreground">Prévia: {preview}</p>
                </>
              )}
            </div>
          );
        })}
        <Button onClick={salvar} disabled={saving}>{saving ? "Salvando..." : "Salvar mensagens"}</Button>
      </CardContent>
    </Card>
  );
}
