import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Loader2, Save } from "lucide-react";
import { GovAccessTab } from "../GovAccessTab";

interface Props {
  empresa: any;
  companyId?: string;
  onSaved?: () => void;
}

const EMPTY = {
  prefeitura_login: "", prefeitura_senha: "", prefeitura_url: "",
  estado_login: "", estado_senha: "", estado_url: "",
  receita_login: "", receita_senha: "", receita_codigo_acesso: "",
};

export function AcessosGovForm({ empresa, companyId, onSaved }: Props) {
  const [gov, setGov] = useState({ ...EMPTY });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const g = empresa?.configuracoes?.gov_access || {};
    setGov({ ...EMPTY, ...g });
  }, [empresa]);

  const save = async () => {
    const targetId = empresa?.id || companyId;
    if (!targetId) {
      toast.error("Empresa não identificada. Recarregue a página e tente novamente.");
      return;
    }
    setSaving(true);
    const existing = empresa?.configuracoes || {};
    const { error } = await supabase.from("companies")
      .update({ configuracoes: { ...existing, gov_access: gov } } as any)
      .eq("id", targetId);
    setSaving(false);
    if (error) return toast.error("Erro ao salvar: " + error.message);
    toast.success("Acessos atualizados");
    onSaved?.();
  };

  return (
    <form onSubmit={(e) => { e.preventDefault(); save(); }} className="space-y-4">
      <GovAccessTab value={gov} onChange={setGov} />
      <div className="flex justify-end pt-2 border-t border-border">
        <Button type="submit" disabled={saving}>
          {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
          Salvar
        </Button>
      </div>
    </form>
  );
}
