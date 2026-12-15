import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, Save } from "lucide-react";

interface Props { empresa: any; onSaved?: () => void; }

export function ObservacoesForm({ empresa, onSaved }: Props) {
  const [obs, setObs] = useState("");
  const [status, setStatus] = useState("ativo");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setObs(empresa?.observacoes || "");
    setStatus(empresa?.status || "ativo");
  }, [empresa]);

  const save = async () => {
    setSaving(true);
    const { error } = await supabase.from("companies").update({
      observacoes: obs || null,
      status,
    } as any).eq("id", empresa.id);
    setSaving(false);
    if (error) return toast.error("Erro ao salvar: " + error.message);
    toast.success("Salvo");
    onSaved?.();
  };

  return (
    <form onSubmit={(e) => { e.preventDefault(); save(); }} className="space-y-4 max-w-xl">
      <div className="space-y-1.5">
        <Label>Situação</Label>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="ativo">Ativo</SelectItem>
            <SelectItem value="inativo">Inativo</SelectItem>
            <SelectItem value="suspenso">Suspenso</SelectItem>
            <SelectItem value="baixado">Baixado</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label>Observações Internas</Label>
        <Textarea rows={8} value={obs} onChange={(e) => setObs(e.target.value)} />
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
