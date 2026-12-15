import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Save } from "lucide-react";

interface Props { empresa: any; onSaved?: () => void; }

export function HonorariosForm({ empresa, onSaved }: Props) {
  const [valor, setValor] = useState<string>("");
  const [dia, setDia] = useState<string>("");
  const [plano, setPlano] = useState<string>("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setValor(empresa?.valor_plano != null ? String(empresa.valor_plano) : "");
    setDia(empresa?.dia_vencimento_honorario != null ? String(empresa.dia_vencimento_honorario) : "");
    setPlano(empresa?.plano_nome || "");
  }, [empresa]);

  const save = async () => {
    setSaving(true);
    const { error } = await supabase.from("companies").update({
      valor_plano: valor ? parseFloat(valor) : null,
      dia_vencimento_honorario: dia ? parseInt(dia) : null,
      plano_nome: plano || null,
    } as any).eq("id", empresa.id);
    setSaving(false);
    if (error) return toast.error("Erro ao salvar: " + error.message);
    toast.success("Honorários atualizados");
    onSaved?.();
  };

  return (
    <form onSubmit={(e) => { e.preventDefault(); save(); }} className="space-y-4 max-w-xl">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label>Plano</Label>
          <Input value={plano} onChange={(e) => setPlano(e.target.value)} placeholder="mei, essencial..." />
        </div>
        <div className="space-y-1.5">
          <Label>Valor Mensal (R$)</Label>
          <Input type="number" step="0.01" value={valor} onChange={(e) => setValor(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label>Dia de Vencimento</Label>
          <Input type="number" min={1} max={31} value={dia} onChange={(e) => setDia(e.target.value)} />
        </div>
      </div>
      <div className="flex justify-end pt-2 border-t border-border">
        <Button type="submit" disabled={saving}>
          {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
          Salvar
        </Button>
      </div>
    </form>
  );
}
