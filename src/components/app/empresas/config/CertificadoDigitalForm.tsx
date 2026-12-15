import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Save } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface Props { empresa: any; onSaved?: () => void; }

export function CertificadoDigitalForm({ empresa, onSaved }: Props) {
  const [tipo, setTipo] = useState<string>("");
  const [venc, setVenc] = useState<string>("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setTipo(empresa?.certificado_digital_tipo || "");
    setVenc(empresa?.certificado_digital_vencimento ? String(empresa.certificado_digital_vencimento).slice(0, 10) : "");
  }, [empresa]);

  const save = async () => {
    setSaving(true);
    const { error } = await supabase.from("companies").update({
      certificado_digital_tipo: tipo || null,
      certificado_digital_vencimento: venc || null,
    } as any).eq("id", empresa.id);
    setSaving(false);
    if (error) return toast.error("Erro ao salvar: " + error.message);
    toast.success("Certificado atualizado");
    onSaved?.();
  };

  return (
    <form onSubmit={(e) => { e.preventDefault(); save(); }} className="space-y-4 max-w-xl">
      <div className="space-y-1.5">
        <Label>Tipo de Certificado</Label>
        <Select value={tipo} onValueChange={setTipo}>
          <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
          <SelectContent>
            <SelectItem value="A1">A1 (arquivo)</SelectItem>
            <SelectItem value="A3">A3 (token/cartão)</SelectItem>
            <SelectItem value="nao_possui">Não possui</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label>Vencimento</Label>
        <Input type="date" value={venc} onChange={(e) => setVenc(e.target.value)} />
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
