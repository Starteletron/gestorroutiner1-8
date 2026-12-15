import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Save } from "lucide-react";

interface Props { empresa: any; onSaved?: () => void; }

export function CodigosExternosForm({ empresa, onSaved }: Props) {
  const [f, setF] = useState<any>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setF({
      codigo_dominio: empresa?.codigo_dominio || "",
      ultima_dief_protocolo: empresa?.ultima_dief_protocolo || "",
      ultima_dief_competencia: empresa?.ultima_dief_competencia || "",
      google_drive_link: empresa?.google_drive_link || "",
    });
  }, [empresa]);

  const set = (k: string, v: string) => setF((s: any) => ({ ...s, [k]: v }));

  const save = async () => {
    setSaving(true);
    const { error } = await supabase.from("companies").update({
      codigo_dominio: f.codigo_dominio || null,
      ultima_dief_protocolo: f.ultima_dief_protocolo || null,
      ultima_dief_competencia: f.ultima_dief_competencia || null,
      google_drive_link: f.google_drive_link || null,
    } as any).eq("id", empresa.id);
    setSaving(false);
    if (error) return toast.error("Erro ao salvar: " + error.message);
    toast.success("Códigos atualizados");
    onSaved?.();
  };

  return (
    <form onSubmit={(e) => { e.preventDefault(); save(); }} className="space-y-3 max-w-xl">
      <div className="space-y-1.5">
        <Label>Código Domínio</Label>
        <Input value={f.codigo_dominio || ""} onChange={(e) => set("codigo_dominio", e.target.value)} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label>Última DIEF - Protocolo</Label>
          <Input value={f.ultima_dief_protocolo || ""} onChange={(e) => set("ultima_dief_protocolo", e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label>Última DIEF - Competência</Label>
          <Input placeholder="MM/AAAA" value={f.ultima_dief_competencia || ""} onChange={(e) => set("ultima_dief_competencia", e.target.value)} />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label>Link Google Drive</Label>
        <Input type="url" value={f.google_drive_link || ""} onChange={(e) => set("google_drive_link", e.target.value)} />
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
