import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLavaJatoSettings } from "@/hooks/useLavaJatoApp";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

export default function LavaJatoStagesCard({ companyId }: { companyId: string }) {
  const { data: settings, isLoading, isError } = useLavaJatoSettings(companyId);
  const qc = useQueryClient();
  const save = useMutation({
    mutationFn: async (enabled: boolean) => {
      if (!settings?.id) throw new Error("Salve primeiro o endereço do aplicativo.");
      const { error } = await supabase.from("lavajato_settings").update({ etapas_por_lavador: enabled }).eq("company_id", companyId).eq("id", settings.id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["lavajato-settings", companyId] }); toast.success("Execução por etapas atualizada"); },
    onError: (e: any) => toast.error(e?.message || "Não foi possível salvar"),
  });
  return <Card><CardHeader><CardTitle className="text-base">Execução por lavador</CardTitle></CardHeader><CardContent className="space-y-3">
    <div className="flex items-center justify-between gap-3"><Label htmlFor="stages-enabled">Controlar cada serviço por etapas</Label><Switch id="stages-enabled" checked={settings?.etapas_por_lavador === true} disabled={isLoading || isError || !settings?.id || save.isPending} onCheckedChange={(v) => save.mutate(v)} /></div>
    <p className="text-xs text-muted-foreground">Cada serviço terá seu lavador, horário de início e conclusão. Ao iniciar outra etapa, a anterior é concluída. Sem etapas, selecione o lavador e quem faz os adicionais ao iniciar.</p>
    {isError && <p className="text-xs text-destructive">Não foi possível carregar a configuração.</p>}
  </CardContent></Card>;
}
