import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Landmark,
  Plus,
  Pencil,
  Trash2,
  Wallet,
  Plug,
  CheckCircle2,
  XCircle,
  Save,
} from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

interface Props {
  companyId: string;
}

interface BankAccount {
  id: string;
  company_id: string;
  banco: string;
  agencia: string | null;
  conta: string;
  tipo_conta: string | null;
  saldo_inicial: number | null;
  ativo: boolean | null;
}

const TIPOS_CONTA = [
  { value: "corrente", label: "Conta corrente" },
  { value: "poupanca", label: "Poupança" },
  { value: "pagamento", label: "Conta de pagamento / digital" },
  { value: "investimento", label: "Investimento" },
  { value: "caixa", label: "Caixa (dinheiro)" },
];

const emptyForm = {
  banco: "",
  agencia: "",
  conta: "",
  tipo_conta: "corrente",
  saldo_inicial: "0",
  ativo: true,
};

const formatPrice = (v: number) =>
  (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const ConfiguracoesContasTab = ({ companyId }: Props) => {
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<BankAccount | null>(null);
  const [form, setForm] = useState({ ...emptyForm });
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<BankAccount | null>(null);

  const { data: accounts = [], isLoading } = useQuery({
    queryKey: ["company-bank-accounts-config", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_bank_accounts")
        .select("*")
        .eq("company_id", companyId)
        .order("banco");
      if (error) throw error;
      return (data || []) as BankAccount[];
    },
    enabled: !!companyId,
  });




  const totals = useMemo(() => {
    const ativos = accounts.filter((a) => a.ativo !== false);
    return {
      total: accounts.length,
      ativos: ativos.length,
      saldoInicial: ativos.reduce((s, a) => s + Number(a.saldo_inicial || 0), 0),
    };
  }, [accounts]);

  const openNew = () => {
    setEditing(null);
    setForm({ ...emptyForm });
    setDialogOpen(true);
  };

  const openEdit = (acc: BankAccount) => {
    setEditing(acc);
    setForm({
      banco: acc.banco || "",
      agencia: acc.agencia || "",
      conta: acc.conta || "",
      tipo_conta: acc.tipo_conta || "corrente",
      saldo_inicial: String(acc.saldo_inicial ?? 0),
      ativo: acc.ativo !== false,
    });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!form.banco.trim() || !form.conta.trim()) {
      toast({
        title: "Campos obrigatórios",
        description: "Informe o banco e o número da conta.",
        variant: "destructive",
      });
      return;
    }
    setSaving(true);
    const payload = {
      company_id: companyId,
      banco: form.banco.trim(),
      agencia: form.agencia.trim() || null,
      conta: form.conta.trim(),
      tipo_conta: form.tipo_conta,
      saldo_inicial: Number(String(form.saldo_inicial).replace(",", ".")) || 0,
      ativo: form.ativo,
    };

    const { error } = editing
      ? await supabase.from("company_bank_accounts").update(payload).eq("id", editing.id)
      : await supabase.from("company_bank_accounts").insert(payload);

    setSaving(false);
    if (error) {
      toast({ title: "Erro ao salvar", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: editing ? "Conta atualizada" : "Conta cadastrada" });
    setDialogOpen(false);
    queryClient.invalidateQueries({ queryKey: ["company-bank-accounts-config", companyId] });
    queryClient.invalidateQueries({ queryKey: ["company-bank-accounts"] });
    queryClient.invalidateQueries({ queryKey: ["company-bank-accounts-select", companyId] });
  };

  const toggleAtivo = async (acc: BankAccount, value: boolean) => {
    const { error } = await supabase
      .from("company_bank_accounts")
      .update({ ativo: value })
      .eq("id", acc.id);
    if (error) {
      toast({ title: "Erro", description: error.message, variant: "destructive" });
      return;
    }
    queryClient.invalidateQueries({ queryKey: ["company-bank-accounts-config", companyId] });
    queryClient.invalidateQueries({ queryKey: ["company-bank-accounts-select", companyId] });
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const { error } = await supabase
      .from("company_bank_accounts")
      .delete()
      .eq("id", deleteTarget.id);
    if (error) {
      toast({ title: "Erro ao excluir", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Conta excluída" });
      queryClient.invalidateQueries({ queryKey: ["company-bank-accounts-config", companyId] });
      queryClient.invalidateQueries({ queryKey: ["company-bank-accounts-select", companyId] });
    }
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-4">
      {/* Resumo */}
      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <Landmark className="h-5 w-5 text-muted-foreground" />
            <div>
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Contas cadastradas</p>
              <p className="text-xl font-bold">{totals.total}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <CheckCircle2 className="h-5 w-5 text-muted-foreground" />
            <div>
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Contas ativas</p>
              <p className="text-xl font-bold">{totals.ativos}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <Wallet className="h-5 w-5 text-muted-foreground" />
            <div>
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Saldo inicial total</p>
              <p className="text-xl font-bold">{formatPrice(totals.saldoInicial)}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Contas bancárias */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Landmark className="h-4 w-4" /> Contas bancárias
          </CardTitle>
          <Button size="sm" onClick={openNew}>
            <Plus className="mr-1 h-4 w-4" /> Nova conta
          </Button>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Carregando...</p>
          ) : accounts.length === 0 ? (
            <div className="py-10 text-center">
              <Landmark className="mx-auto mb-2 h-8 w-8 text-muted-foreground/50" />
              <p className="text-sm text-muted-foreground">
                Nenhuma conta bancária cadastrada para esta empresa.
              </p>
              <Button size="sm" variant="outline" className="mt-3" onClick={openNew}>
                <Plus className="mr-1 h-4 w-4" /> Cadastrar primeira conta
              </Button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Banco</TableHead>
                    <TableHead>Agência</TableHead>
                    <TableHead>Conta</TableHead>
                    <TableHead>Tipo</TableHead>
                    <TableHead className="text-right">Saldo inicial</TableHead>
                    <TableHead className="text-center">Ativa</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {accounts.map((acc) => (
                    <TableRow key={acc.id} className={cn(acc.ativo === false && "opacity-60")}>
                      <TableCell className="font-medium">{acc.banco}</TableCell>
                      <TableCell>{acc.agencia || "—"}</TableCell>
                      <TableCell>{acc.conta}</TableCell>
                      <TableCell>
                        <Badge variant="secondary" className="font-normal">
                          {TIPOS_CONTA.find((t) => t.value === acc.tipo_conta)?.label ||
                            acc.tipo_conta ||
                            "—"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatPrice(Number(acc.saldo_inicial || 0))}
                      </TableCell>
                      <TableCell className="text-center">
                        <Switch
                          checked={acc.ativo !== false}
                          onCheckedChange={(v) => toggleAtivo(acc, v)}
                        />
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => openEdit(acc)}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8 text-destructive hover:text-destructive"
                            onClick={() => setDeleteTarget(acc)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>


      {/* Dialog conta */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? "Editar conta" : "Nova conta bancária"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Banco *</Label>
              <Input
                value={form.banco}
                onChange={(e) => setForm({ ...form, banco: e.target.value })}
                placeholder="Ex.: Banco do Brasil, Nubank, Itaú"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Agência</Label>
                <Input
                  value={form.agencia}
                  onChange={(e) => setForm({ ...form, agencia: e.target.value })}
                  placeholder="0001"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Conta *</Label>
                <Input
                  value={form.conta}
                  onChange={(e) => setForm({ ...form, conta: e.target.value })}
                  placeholder="12345-6"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Tipo de conta</Label>
                <Select
                  value={form.tipo_conta}
                  onValueChange={(v) => setForm({ ...form, tipo_conta: v })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TIPOS_CONTA.map((t) => (
                      <SelectItem key={t.value} value={t.value}>
                        {t.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Saldo inicial</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={form.saldo_inicial}
                  onChange={(e) => setForm({ ...form, saldo_inicial: e.target.value })}
                />
              </div>
            </div>
            <div className="flex items-center justify-between rounded-md border p-3">
              <div>
                <p className="text-sm font-medium">Conta ativa</p>
                <p className="text-xs text-muted-foreground">
                  Contas inativas não aparecem nos lançamentos.
                </p>
              </div>
              <Switch
                checked={form.ativo}
                onCheckedChange={(v) => setForm({ ...form, ativo: v })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={handleSave} disabled={saving}>
              <Save className="mr-1 h-4 w-4" />
              {saving ? "Salvando..." : "Salvar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir conta bancária?</AlertDialogTitle>
            <AlertDialogDescription>
              A conta {deleteTarget?.banco} — {deleteTarget?.conta} será removida. Lançamentos já
              vinculados podem perder a referência.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={handleDelete}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default ConfiguracoesContasTab;
