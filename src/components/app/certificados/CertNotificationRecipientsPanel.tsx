import { useMemo, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Plus, Trash2, Pencil, Users, Building2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  useCertRecipients, useSaveCertRecipient, useDeleteCertRecipient,
  useCertCompanyNotifSettings, useSaveCertCompanyNotifSetting,
  type CertRecipientRow,
} from "@/hooks/useCertNotifications";
import { RECIPIENT_KIND_LABEL, type RecipientKind } from "@/lib/cert-notifications";

interface CompanyOpt { id: string; name: string }

const EMPTY: Partial<CertRecipientRow> & { name: string } = {
  name: "", email: "", phone: "", kind: "outro", channels: ["email", "whatsapp"], active: true, company_id: null,
};

export function CertNotificationRecipientsPanel({
  companies,
  companySettings,
}: {
  companies: CompanyOpt[];
  companySettings: { company_id: string; alerts_enabled: boolean; email_enabled: boolean; whatsapp_enabled: boolean }[];
}) {
  const { data: recipients = [], isLoading } = useCertRecipients();
  const save = useSaveCertRecipient();
  const del = useDeleteCertRecipient();
  const saveCompany = useSaveCertCompanyNotifSetting();
  const { data: companyRows = [] } = useCertCompanyNotifSettings();

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [companyFilter, setCompanyFilter] = useState("todos");

  const csMap = useMemo(() => {
    const m = new Map<string, { alerts_enabled: boolean; email_enabled: boolean; whatsapp_enabled: boolean }>();
    for (const r of companyRows) m.set(r.company_id, r);
    for (const r of companySettings) if (!m.has(r.company_id)) m.set(r.company_id, r);
    return m;
  }, [companyRows, companySettings]);

  const companyName = (id: string | null) => {
    if (!id) return "Todos os escritórios";
    return companies.find((c) => c.id === id)?.name || "Empresa";
  };

  const filtered = useMemo(
    () => recipients.filter((r) => companyFilter === "todos" || (companyFilter === "geral" ? !r.company_id : r.company_id === companyFilter)),
    [recipients, companyFilter],
  );

  const openNew = () => { setForm({ ...EMPTY }); setOpen(true); };
  const openEdit = (r: CertRecipientRow) => { setForm({ ...r }); setOpen(true); };

  const submit = async () => {
    if (!form.name.trim()) return toast.error("Informe o nome do destinatário");
    if (!form.email?.trim() && !form.phone?.trim()) return toast.error("Informe e-mail e/ou telefone");
    try {
      await save.mutateAsync({ ...form, name: form.name.trim() });
      toast.success("Destinatário salvo");
      setOpen(false);
    } catch (e) {
      toast.error("Erro ao salvar: " + (e as Error).message);
    }
  };

  const remove = async (id: string) => {
    try {
      await del.mutateAsync(id);
      toast.success("Destinatário removido");
    } catch (e) {
      toast.error("Erro ao remover: " + (e as Error).message);
    }
  };

  const toggleCompany = async (companyId: string, patch: Partial<{ alerts_enabled: boolean; email_enabled: boolean; whatsapp_enabled: boolean }>) => {
    const cur = csMap.get(companyId) || { alerts_enabled: true, email_enabled: true, whatsapp_enabled: true };
    try {
      await saveCompany.mutateAsync({ company_id: companyId, ...cur, ...patch });
    } catch (e) {
      toast.error("Erro ao atualizar empresa: " + (e as Error).message);
    }
  };

  const toggleChannel = (ch: string) => {
    const cur = form.channels || [];
    setForm({ ...form, channels: cur.includes(ch) ? cur.filter((c) => c !== ch) : [...cur, ch] });
  };

  return (
    <div className="space-y-4">
      <Card className="shadow-sm">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <Users className="h-4 w-4 text-primary" /> Outros contatos autorizados
              </CardTitle>
              <CardDescription>Contatos extras que recebem alertas quando a opção "Outros contatos" estiver ativa.</CardDescription>
            </div>
            <Button size="sm" className="gap-1.5" onClick={openNew}><Plus className="h-4 w-4" /> Novo contato</Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="max-w-xs">
            <Select value={companyFilter} onValueChange={setCompanyFilter}>
              <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos</SelectItem>
                <SelectItem value="geral">Contatos gerais do escritório</SelectItem>
                {companies.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="rounded-lg border border-border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nome</TableHead>
                  <TableHead>Empresa</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>E-mail</TableHead>
                  <TableHead>WhatsApp</TableHead>
                  <TableHead>Canais</TableHead>
                  <TableHead>Ativo</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow><TableCell colSpan={8} className="py-8 text-center text-sm text-muted-foreground">Carregando...</TableCell></TableRow>
                ) : filtered.length === 0 ? (
                  <TableRow><TableCell colSpan={8} className="py-8 text-center text-sm text-muted-foreground">Nenhum contato extra cadastrado.</TableCell></TableRow>
                ) : filtered.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="text-sm font-medium">{r.name}</TableCell>
                    <TableCell className="max-w-[180px] truncate text-sm">{companyName(r.company_id)}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{RECIPIENT_KIND_LABEL[r.kind as RecipientKind] || r.kind}</TableCell>
                    <TableCell className="text-sm">{r.email || "—"}</TableCell>
                    <TableCell className="text-sm">{r.phone || "—"}</TableCell>
                    <TableCell>
                      <div className="flex gap-1">
                        {(r.channels || []).map((c) => (
                          <Badge key={c} variant="outline" className="text-[10px]">{c === "email" ? "E-mail" : "WhatsApp"}</Badge>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Switch checked={r.active} onCheckedChange={(v) => save.mutate({ ...r, active: v })} />
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => openEdit(r)}><Pencil className="h-3.5 w-3.5" /></Button>
                        <Button size="icon" variant="ghost" className="h-7 w-7 text-red-600" onClick={() => remove(r.id)}><Trash2 className="h-3.5 w-3.5" /></Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Card className="shadow-sm">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-sm font-semibold">
            <Building2 className="h-4 w-4 text-primary" /> Ativação dos alertas por empresa
          </CardTitle>
          <CardDescription>Suspenda os alertas de uma empresa específica sem alterar a configuração geral.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="rounded-lg border border-border overflow-x-auto max-h-[420px] overflow-y-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Empresa</TableHead>
                  <TableHead className="text-center">Alertas</TableHead>
                  <TableHead className="text-center">E-mail</TableHead>
                  <TableHead className="text-center">WhatsApp</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {companies.length === 0 ? (
                  <TableRow><TableCell colSpan={4} className="py-8 text-center text-sm text-muted-foreground">Nenhuma empresa cadastrada.</TableCell></TableRow>
                ) : companies.map((c) => {
                  const s = csMap.get(c.id) || { alerts_enabled: true, email_enabled: true, whatsapp_enabled: true };
                  return (
                    <TableRow key={c.id}>
                      <TableCell className="max-w-[320px] truncate text-sm font-medium">{c.name}</TableCell>
                      <TableCell className="text-center">
                        <Switch checked={s.alerts_enabled} onCheckedChange={(v) => toggleCompany(c.id, { alerts_enabled: v })} />
                      </TableCell>
                      <TableCell className="text-center">
                        <Switch checked={s.email_enabled} disabled={!s.alerts_enabled} onCheckedChange={(v) => toggleCompany(c.id, { email_enabled: v })} />
                      </TableCell>
                      <TableCell className="text-center">
                        <Switch checked={s.whatsapp_enabled} disabled={!s.alerts_enabled} onCheckedChange={(v) => toggleCompany(c.id, { whatsapp_enabled: v })} />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{form.id ? "Editar contato" : "Novo contato"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Nome *</Label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Empresa (opcional)</Label>
              <Select value={form.company_id || "geral"} onValueChange={(v) => setForm({ ...form, company_id: v === "geral" ? null : v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="geral">Todos os escritórios</SelectItem>
                  {companies.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>E-mail</Label>
                <Input type="email" value={form.email || ""} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>WhatsApp</Label>
                <Input placeholder="98 98888-7777" value={form.phone || ""} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Tipo</Label>
              <Select value={form.kind || "outro"} onValueChange={(v) => setForm({ ...form, kind: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(Object.keys(RECIPIENT_KIND_LABEL) as RecipientKind[]).map((k) => (
                    <SelectItem key={k} value={k}>{RECIPIENT_KIND_LABEL[k]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Canais</Label>
              <div className="flex gap-4">
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox checked={(form.channels || []).includes("email")} onCheckedChange={() => toggleChannel("email")} /> E-mail
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox checked={(form.channels || []).includes("whatsapp")} onCheckedChange={() => toggleChannel("whatsapp")} /> WhatsApp
                </label>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button onClick={submit} disabled={save.isPending} className="gap-2">
              {save.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
