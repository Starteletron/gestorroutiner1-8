import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Loader2 } from "lucide-react";

export interface ChartAccount {
  id: string;
  company_id: string;
  codigo: string;
  descricao: string;
  conta_pai_id: string | null;
  nivel: number;
  grupo: string;
  subgrupo: string | null;
  tipo: string;
  natureza: string;
  aceita_imobilizado: boolean;
  ativo: boolean;
  observacoes: string | null;
}

const GRUPOS = [
  { value: "ativo", label: "Ativo" },
  { value: "passivo", label: "Passivo" },
  { value: "patrimonio_liquido", label: "Patrimônio Líquido" },
  { value: "receita", label: "Receita" },
  { value: "custo", label: "Custo" },
  { value: "despesa", label: "Despesa" },
];

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  companyId: string;
  account: ChartAccount | null;
  parent?: ChartAccount | null;
  accounts: ChartAccount[];
  defaultDescricao?: string;
  onSaved: (createdId?: string) => void;
}

const emptyForm = {
  codigo: "",
  descricao: "",
  conta_pai_id: "none",
  grupo: "ativo",
  subgrupo: "",
  tipo: "analitica",
  natureza: "devedora",
  aceita_imobilizado: false,
  ativo: true,
  observacoes: "",
};

export default function ChartAccountDialog({
  open,
  onOpenChange,
  companyId,
  account,
  parent,
  accounts,
  defaultDescricao,
  onSaved,
}: Props) {
  const { toast } = useToast();
  const [form, setForm] = useState({ ...emptyForm });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (account) {
      setForm({
        codigo: account.codigo,
        descricao: account.descricao,
        conta_pai_id: account.conta_pai_id ?? "none",
        grupo: account.grupo,
        subgrupo: account.subgrupo ?? "",
        tipo: account.tipo,
        natureza: account.natureza,
        aceita_imobilizado: account.aceita_imobilizado,
        ativo: account.ativo,
        observacoes: account.observacoes ?? "",
      });
    } else {
      setForm({
        ...emptyForm,
        conta_pai_id: parent?.id ?? "none",
        grupo: parent?.grupo ?? "ativo",
        subgrupo: parent?.subgrupo ?? "",
        natureza: parent?.natureza ?? "devedora",
        codigo: parent ? `${parent.codigo}.` : "",
        descricao: defaultDescricao ?? "",
      });
    }
  }, [open, account, parent, defaultDescricao]);

  const parentAccount = accounts.find((a) => a.id === form.conta_pai_id) ?? null;
  const nivel = parentAccount ? parentAccount.nivel + 1 : 1;

  const handleSave = async () => {
    if (!form.codigo.trim() || !form.descricao.trim()) {
      toast({ title: "Preencha código e descrição", variant: "destructive" });
      return;
    }
    setSaving(true);
    const payload = {
      company_id: companyId,
      codigo: form.codigo.trim(),
      descricao: form.descricao.trim(),
      conta_pai_id: form.conta_pai_id === "none" ? null : form.conta_pai_id,
      nivel,
      grupo: form.grupo,
      subgrupo: form.subgrupo.trim() || null,
      tipo: form.tipo,
      natureza: form.natureza,
      aceita_imobilizado: form.aceita_imobilizado,
      ativo: form.ativo,
      observacoes: form.observacoes.trim() || null,
    };

    const { data: saved, error } = account
      ? await supabase
          .from("chart_accounts")
          .update(payload)
          .eq("id", account.id)
          .select("id")
          .maybeSingle()
      : await supabase.from("chart_accounts").insert(payload).select("id").maybeSingle();

    setSaving(false);
    if (error) {
      toast({
        title: "Erro ao salvar conta",
        description: error.message.includes("duplicate")
          ? "Já existe uma conta com este código."
          : error.message,
        variant: "destructive",
      });
      return;
    }
    toast({ title: account ? "Conta atualizada" : "Conta criada" });
    onOpenChange(false);
    onSaved(saved?.id ?? undefined);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{account ? "Editar conta contábil" : "Nova conta contábil"}</DialogTitle>
          <DialogDescription>
            Contas sintéticas agrupam; contas analíticas recebem lançamentos.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label>Código</Label>
            <Input
              value={form.codigo}
              onChange={(e) => setForm({ ...form, codigo: e.target.value })}
              placeholder="1.1.01.001"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Conta pai</Label>
            <Select
              value={form.conta_pai_id}
              onValueChange={(v) => setForm({ ...form, conta_pai_id: v })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="max-h-72">
                <SelectItem value="none">Sem conta pai (raiz)</SelectItem>
                {accounts
                  .filter((a) => a.id !== account?.id && a.tipo === "sintetica")
                  .map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      {a.codigo} — {a.descricao}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <Label>Descrição</Label>
            <Input
              value={form.descricao}
              onChange={(e) => setForm({ ...form, descricao: e.target.value })}
              placeholder="Máquinas e Equipamentos"
            />
          </div>

          <div className="space-y-1.5">
            <Label>Grupo</Label>
            <Select value={form.grupo} onValueChange={(v) => setForm({ ...form, grupo: v })}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {GRUPOS.map((g) => (
                  <SelectItem key={g.value} value={g.value}>
                    {g.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Subgrupo</Label>
            <Input
              value={form.subgrupo}
              onChange={(e) => setForm({ ...form, subgrupo: e.target.value })}
              placeholder="circulante, imobilizado..."
            />
          </div>

          <div className="space-y-1.5">
            <Label>Tipo</Label>
            <Select value={form.tipo} onValueChange={(v) => setForm({ ...form, tipo: v })}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="sintetica">Sintética (agrupadora)</SelectItem>
                <SelectItem value="analitica">Analítica (lançamentos)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Natureza</Label>
            <Select value={form.natureza} onValueChange={(v) => setForm({ ...form, natureza: v })}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="devedora">Devedora</SelectItem>
                <SelectItem value="credora">Credora</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <Label>Observações</Label>
            <Textarea
              rows={2}
              value={form.observacoes}
              onChange={(e) => setForm({ ...form, observacoes: e.target.value })}
            />
          </div>

          <div className="flex items-center justify-between rounded-md border border-border p-3">
            <div>
              <p className="text-sm font-medium">Aceita imobilizado</p>
              <p className="text-xs text-muted-foreground">Disponível para bens do ativo</p>
            </div>
            <Switch
              checked={form.aceita_imobilizado}
              onCheckedChange={(v) => setForm({ ...form, aceita_imobilizado: v })}
            />
          </div>
          <div className="flex items-center justify-between rounded-md border border-border p-3">
            <div>
              <p className="text-sm font-medium">Conta ativa</p>
              <p className="text-xs text-muted-foreground">Nível calculado: {nivel}</p>
            </div>
            <Switch checked={form.ativo} onCheckedChange={(v) => setForm({ ...form, ativo: v })} />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button onClick={handleSave} disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
