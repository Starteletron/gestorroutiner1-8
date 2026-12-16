import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useTenant } from "@/contexts/TenantContext";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { TEMPLATE_CATEGORIES, templateCategoryLabel, templateVariables } from "@/lib/central-rules";
import { Empty, LoadError, Loading, TEMPLATES_KEY, type WhatsAppTemplate } from "./shared";

interface Draft { id?: string; name: string; category: string; content: string }

export function TemplatesTab() {
  const qc = useQueryClient();
  const { profile } = useAuth();
  const { tenant } = useTenant();
  const tenantId = tenant?.id ?? ((profile as any)?.tenant_id as string | undefined) ?? null;
  const [draft, setDraft] = useState<Draft | null>(null);
  const [removing, setRemoving] = useState<WhatsAppTemplate | null>(null);

  const templates = useQuery({
    queryKey: TEMPLATES_KEY,
    queryFn: async () => {
      const { data, error } = await supabase.from("whatsapp_templates").select("*").order("is_default", { ascending: false }).order("name");
      if (error) throw new Error(error.message);
      return (data ?? []) as unknown as WhatsAppTemplate[];
    },
  });

  const done = () => qc.invalidateQueries({ queryKey: TEMPLATES_KEY });
  const save = useMutation({
    mutationFn: async (d: Draft) => {
      const payload = { name: d.name.trim(), category: d.category, content: d.content.trim(), variables: templateVariables(d.content) };
      const { error } = d.id
        ? await supabase.from("whatsapp_templates").update(payload as never).eq("id", d.id)
        : await supabase.from("whatsapp_templates").insert({ ...payload, tenant_id: tenantId, is_default: false } as never);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => { toast.success("Modelo salvo."); setDraft(null); done(); },
    onError: (e) => toast.error((e as Error).message || "Não foi possível salvar o modelo."),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("whatsapp_templates").delete().eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => { toast.success("Modelo excluído."); setRemoving(null); done(); },
    onError: (e) => toast.error((e as Error).message || "Não foi possível excluir o modelo."),
  });

  const submit = () => {
    if (!draft) return;
    if (!tenantId && !draft.id) { toast.error("Seu usuário não está ligado a um escritório para salvar modelos."); return; }
    if (draft.name.trim().length < 3) { toast.error("Dê um nome ao modelo."); return; }
    if (draft.content.trim().length < 5) { toast.error("Escreva o texto do modelo."); return; }
    save.mutate(draft);
  };
  const draftVars = draft ? templateVariables(draft.content) : [];

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted-foreground">
            Textos prontos para usar em “Nova mensagem”. Escreva {"{{nome}}"}, {"{{valor}}"} ou outra palavra entre chaves duplas para criar um campo a preencher.
          </p>
          <Button onClick={() => setDraft({ name: "", category: "outro", content: "" })}><Plus className="mr-2 h-4 w-4" />Novo modelo</Button>
        </CardContent>
      </Card>

      {templates.isLoading ? <Loading /> : templates.error ? <LoadError error={templates.error} /> : !templates.data?.length ? (
        <Empty text="Nenhum modelo cadastrado." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {templates.data.map((t) => (
            <Card key={t.id}>
              <CardContent className="flex h-full flex-col gap-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-medium">{t.name}</p>
                    <p className="text-xs text-muted-foreground">{templateCategoryLabel(t.category)}</p>
                  </div>
                  {t.is_default && <Badge variant="secondary">Padrão</Badge>}
                </div>
                <p className="flex-1 whitespace-pre-wrap text-sm text-muted-foreground">{t.content}</p>
                <div className="flex flex-wrap gap-1">
                  {templateVariables(t.content).map((v) => <Badge key={v} variant="outline" className="font-mono text-[11px]">{`{{${v}}}`}</Badge>)}
                </div>
                <div className="flex justify-end gap-1">
                  {t.is_default ? (
                    <Button size="sm" variant="outline" onClick={() => setDraft({ name: `${t.name} (cópia)`, category: t.category, content: t.content })}>
                      <Copy className="mr-1 h-4 w-4" />Duplicar para editar
                    </Button>
                  ) : (
                    <>
                      <Button size="sm" variant="outline" onClick={() => setDraft({ id: t.id, name: t.name, category: t.category, content: t.content })}>
                        <Pencil className="mr-1 h-4 w-4" />Editar
                      </Button>
                      <Button size="sm" variant="ghost" aria-label={`Excluir modelo ${t.name}`} onClick={() => setRemoving(t)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                    </>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={!!draft} onOpenChange={(o) => !o && setDraft(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{draft?.id ? "Editar modelo" : "Novo modelo"}</DialogTitle>
            <DialogDescription>Use palavras entre chaves duplas, como {"{{nome}}"}, para os campos que mudam a cada envio.</DialogDescription>
          </DialogHeader>
          {draft && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="tpl-name">Nome do modelo</Label>
                <Input id="tpl-name" maxLength={120} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="tpl-category">Tipo</Label>
                <Select value={draft.category} onValueChange={(v) => setDraft({ ...draft, category: v })}>
                  <SelectTrigger id="tpl-category"><SelectValue /></SelectTrigger>
                  <SelectContent>{TEMPLATE_CATEGORIES.map((c) => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="tpl-content">Texto</Label>
                <Textarea id="tpl-content" rows={6} maxLength={4000} value={draft.content} onChange={(e) => setDraft({ ...draft, content: e.target.value })} />
              </div>
              <div className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                Campos a preencher:
                {draftVars.length ? draftVars.map((v) => <Badge key={v} variant="outline" className="font-mono text-[11px]">{`{{${v}}}`}</Badge>) : " nenhum"}
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDraft(null)}>Cancelar</Button>
            <Button onClick={submit} disabled={save.isPending}>{save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Salvar modelo</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!removing} onOpenChange={(o) => !o && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir o modelo “{removing?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>As mensagens já enviadas com ele continuam no histórico.</AlertDialogDescription>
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
