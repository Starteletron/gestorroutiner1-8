import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Loader2, Mail, MessageCircle, Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { CompanyPicker } from "@/components/app/central/CompanyPicker";
import { useOfficeCompanies } from "@/hooks/useOfficeCompanies";
import { TONE_CLASS, dateTimeBR, norm } from "@/lib/central-rules";
import { Empty, LoadError, Loading } from "./shared";

interface Notice {
  id: string; company_id: string; mensagem: string; enviar_whatsapp: boolean; enviar_email: boolean; status: string;
  last_sent_at: string | null; last_whatsapp_status: string | null; last_email_status: string | null; envios: number | null; created_at: string;
}
interface Draft { id?: string; company_id: string; mensagem: string; enviar_whatsapp: boolean; enviar_email: boolean }
const EMPTY: Draft = { company_id: "", mensagem: "", enviar_whatsapp: true, enviar_email: true };
const KEY = ["fiscal-client-messages"];

interface Props {
  company: string; status: string; q: string; set: (p: Record<string, string | null>) => void;
  /** Tela de uma empresa só: sem seletor de empresa nem coluna Empresa. */
  lockedCompany?: boolean;
}

export function ClientNoticesTab({ company, status, q, set, lockedCompany }: Props) {
  const qc = useQueryClient();
  const { user } = useAuth();
  const { companies, nameOf } = useOfficeCompanies();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [removing, setRemoving] = useState<Notice | null>(null);

  const notices = useQuery({
    queryKey: KEY,
    queryFn: async () => {
      const { data, error } = await supabase.from("fiscal_client_messages")
        .select("id, company_id, mensagem, enviar_whatsapp, enviar_email, status, last_sent_at, last_whatsapp_status, last_email_status, envios, created_at")
        .order("status").order("created_at", { ascending: false });
      if (error) throw new Error(error.message);
      return (data ?? []) as unknown as Notice[];
    },
  });

  const rows = useMemo(() => {
    const term = norm(q).trim();
    return (notices.data ?? []).filter((n) =>
      (!company || n.company_id === company) && (!status || n.status === status) &&
      (!term || norm(`${nameOf(n.company_id)} ${n.mensagem}`).includes(term)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notices.data, company, status, q, companies]);

  const done = () => qc.invalidateQueries({ queryKey: KEY });
  const fail = (e: unknown) => toast.error((e as Error).message || "Não foi possível salvar.");

  const save = useMutation({
    mutationFn: async (d: Draft) => {
      const payload = { company_id: d.company_id, mensagem: d.mensagem.trim(), enviar_whatsapp: d.enviar_whatsapp, enviar_email: d.enviar_email };
      const { error } = d.id
        ? await supabase.from("fiscal_client_messages").update(payload as never).eq("id", d.id)
        : await supabase.from("fiscal_client_messages").insert({ ...payload, created_by: user?.id ?? null } as never);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => { toast.success("Aviso salvo."); setDraft(null); done(); },
    onError: fail,
  });
  const toggle = useMutation({
    mutationFn: async (n: Notice) => {
      const closing = n.status === "aberta";
      const { error } = await supabase.from("fiscal_client_messages").update({
        status: closing ? "concluida" : "aberta",
        concluida_em: closing ? new Date().toISOString() : null,
        concluida_por: closing ? user?.id ?? null : null,
      } as never).eq("id", n.id);
      if (error) throw new Error(error.message);
      return closing;
    },
    onSuccess: (closing) => { toast.success(closing ? "Aviso concluído. Os envios diários pararam." : "Aviso reaberto."); done(); },
    onError: fail,
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("fiscal_client_messages").delete().eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => { toast.success("Aviso excluído."); setRemoving(null); done(); },
    onError: fail,
  });

  const submit = () => {
    if (!draft) return;
    if (!draft.company_id) { toast.error("Escolha a empresa."); return; }
    const len = draft.mensagem.trim().length;
    if (len < 1 || len > 2000) { toast.error("A mensagem deve ter entre 1 e 2000 caracteres."); return; }
    if (!draft.enviar_whatsapp && !draft.enviar_email) { toast.error("Marque WhatsApp, e-mail ou os dois."); return; }
    save.mutate(draft);
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="flex flex-col gap-3 py-4 lg:flex-row lg:items-center">
          <p className="flex-1 text-sm text-muted-foreground">
            Avisos de pendência enviados ao cliente todos os dias, até você marcar como concluído.
          </p>
          {!lockedCompany && (
            <div className="lg:w-[260px]">
              <CompanyPicker companies={companies} value={company} allLabel="Todas as empresas" onChange={(id) => set({ empresa: id || null })} />
            </div>
          )}
          <Select value={status || "all"} onValueChange={(v) => set({ aviso: v === "all" ? null : v })}>
            <SelectTrigger className="lg:w-[170px]" aria-label="Situação do aviso"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos</SelectItem>
              <SelectItem value="aberta">Em aberto</SelectItem>
              <SelectItem value="concluida">Concluídos</SelectItem>
            </SelectContent>
          </Select>
          <Button onClick={() => setDraft({ ...EMPTY, company_id: company })}><Plus className="mr-2 h-4 w-4" />Novo aviso</Button>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          {notices.isLoading ? <Loading /> : notices.error ? <LoadError error={notices.error} /> : !rows.length ? (
            <Empty text="Nenhum aviso encontrado." />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    {!lockedCompany && <TableHead>Empresa</TableHead>}<TableHead>Aviso</TableHead><TableHead>Canais</TableHead>
                    <TableHead>Envios</TableHead><TableHead>Situação</TableHead><TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((n) => (
                    <TableRow key={n.id}>
                      {!lockedCompany && (
                        <TableCell className="max-w-[220px]"><span className="block truncate font-medium">{nameOf(n.company_id)}</span>
                          <span className="block text-xs text-muted-foreground">Criado em {dateTimeBR(n.created_at)}</span></TableCell>
                      )}
                      <TableCell className="min-w-[260px] max-w-[420px] whitespace-pre-wrap text-sm">{n.mensagem}
                        {lockedCompany && <span className="block text-xs text-muted-foreground">Criado em {dateTimeBR(n.created_at)}</span>}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-sm">
                        {n.enviar_whatsapp && <span className="flex items-center gap-1"><MessageCircle className="h-3.5 w-3.5" />WhatsApp{n.last_whatsapp_status ? `: ${n.last_whatsapp_status}` : ""}</span>}
                        {n.enviar_email && <span className="flex items-center gap-1"><Mail className="h-3.5 w-3.5" />E-mail{n.last_email_status ? `: ${n.last_email_status}` : ""}</span>}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-sm">
                        {n.envios ?? 0} envio(s)
                        <span className="block text-xs text-muted-foreground">{n.last_sent_at ? `Último em ${dateTimeBR(n.last_sent_at)}` : "Ainda não enviado"}</span>
                      </TableCell>
                      <TableCell><Badge className={TONE_CLASS[n.status === "aberta" ? "warning" : "success"]}>{n.status === "aberta" ? "Em aberto" : "Concluído"}</Badge></TableCell>
                      <TableCell className="whitespace-nowrap text-right">
                        <Button size="sm" variant="outline" disabled={toggle.isPending} onClick={() => toggle.mutate(n)}>
                          {n.status === "aberta" ? <><CheckCircle2 className="mr-1 h-4 w-4" />Concluir</> : <><RotateCcw className="mr-1 h-4 w-4" />Reabrir</>}
                        </Button>
                        <Button size="sm" variant="ghost" aria-label="Editar aviso"
                          onClick={() => setDraft({ id: n.id, company_id: n.company_id, mensagem: n.mensagem, enviar_whatsapp: n.enviar_whatsapp, enviar_email: n.enviar_email })}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button size="sm" variant="ghost" aria-label="Excluir aviso" onClick={() => setRemoving(n)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!draft} onOpenChange={(o) => !o && setDraft(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{draft?.id ? "Editar aviso" : "Novo aviso ao cliente"}</DialogTitle>
            <DialogDescription>O cliente recebe este aviso todos os dias até ele ser concluído.</DialogDescription>
          </DialogHeader>
          {draft && (
            <div className="space-y-4">
              {!lockedCompany && (
                <div className="space-y-1.5">
                  <Label htmlFor="aviso-empresa">Empresa</Label>
                  <CompanyPicker id="aviso-empresa" companies={companies} value={draft.company_id} onChange={(id) => setDraft({ ...draft, company_id: id })} />
                </div>
              )}
              <div className="space-y-1.5">
                <Label htmlFor="aviso-mensagem">Mensagem</Label>
                <Textarea id="aviso-mensagem" rows={5} maxLength={2000} value={draft.mensagem} onChange={(e) => setDraft({ ...draft, mensagem: e.target.value })} />
                <p className="text-right text-xs text-muted-foreground">{draft.mensagem.length}/2000</p>
              </div>
              <div className="flex flex-wrap gap-6">
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox checked={draft.enviar_whatsapp} onCheckedChange={(c) => setDraft({ ...draft, enviar_whatsapp: c === true })} />Enviar por WhatsApp
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox checked={draft.enviar_email} onCheckedChange={(c) => setDraft({ ...draft, enviar_email: c === true })} />Enviar por e-mail
                </label>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDraft(null)}>Cancelar</Button>
            <Button onClick={submit} disabled={save.isPending}>{save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Salvar aviso</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!removing} onOpenChange={(o) => !o && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir este aviso?</AlertDialogTitle>
            <AlertDialogDescription>
              O aviso de {removing ? nameOf(removing.company_id) : ""} deixa de ser enviado e sai da lista. As mensagens já enviadas continuam no histórico.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); if (removing) remove.mutate(removing.id); }}>Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
