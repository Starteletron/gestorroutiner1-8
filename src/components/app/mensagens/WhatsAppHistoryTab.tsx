import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText, Loader2, RotateCw, Search, Send } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { callWhatsApp } from "@/components/whatsapp/WhatsAppConnectionCard";
import { CompanyPicker } from "@/components/app/central/CompanyPicker";
import { fetchAllPages, useOfficeCompanies } from "@/hooks/useOfficeCompanies";
import {
  ORIGIN_LABEL, TONE_CLASS, canResend, dateTimeBR, dayEndUtc, dayStartUtc, fillTemplate, messageOrigin, messageStatusInfo,
  messageTotals, norm, phoneBR, templateVariables, type MessageOrigin,
} from "@/lib/central-rules";
import { Empty, LoadError, Loading, TEMPLATES_KEY, type WhatsAppTemplate } from "./shared";

interface Msg {
  id: string; company_id: string | null; to_phone: string | null; message_type: string | null; content: string | null;
  document_ref: string | null; status: string | null; error: string | null; created_at: string; updated_at: string | null;
}

interface Props {
  from: string; to: string; company: string; status: string; origin: string; q: string; page: number;
  set: (patch: Record<string, string | null>) => void;
}
const PAGE_SIZE = 50;

export function WhatsAppHistoryTab({ from, to, company, status, origin, q, page, set }: Props) {
  const qc = useQueryClient();
  const { companies, nameOf } = useOfficeCompanies();
  const [detail, setDetail] = useState<Msg | null>(null);
  const [resending, setResending] = useState<string | null>(null);
  const [composeOpen, setComposeOpen] = useState(false);
  const [phone, setPhone] = useState("");
  const [text, setText] = useState("");
  const [templateId, setTemplateId] = useState("");
  const [vars, setVars] = useState<Record<string, string>>({});
  const [sending, setSending] = useState(false);

  const key = ["whatsapp-history", from, to, company];
  const messages = useQuery({
    queryKey: key,
    queryFn: () => fetchAllPages<Msg>((a, b) => {
      let qb = supabase.from("whatsapp_messages")
        .select("id, company_id, to_phone, message_type, content, document_ref, status, error, created_at, updated_at")
        .eq("direction", "outbound").gte("created_at", dayStartUtc(from)).lte("created_at", dayEndUtc(to));
      if (company) qb = qb.eq("company_id", company);
      return qb.order("created_at", { ascending: false }).order("id").range(a, b);
    }),
  });
  const templates = useQuery({
    queryKey: TEMPLATES_KEY,
    queryFn: async () => {
      const { data, error } = await supabase.from("whatsapp_templates").select("*").order("is_default", { ascending: false }).order("name");
      if (error) throw new Error(error.message);
      return (data ?? []) as unknown as WhatsAppTemplate[];
    },
  });

  const filtered = useMemo(() => {
    const term = norm(q).trim();
    const digits = term.replace(/\D/g, "");
    return (messages.data ?? []).filter((m) => {
      if (status === "entregues" ? !(m.status === "delivered" || m.status === "read") : status && m.status !== status) return false;
      if (origin && messageOrigin(m.document_ref, m.content) !== origin) return false;
      if (!term) return true;
      if (digits.length >= 4 && (m.to_phone ?? "").includes(digits)) return true;
      return norm(`${m.content} ${nameOf(m.company_id)}`).includes(term);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages.data, status, origin, q, companies]);
  const totals = useMemo(() => messageTotals(filtered), [filtered]);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const visible = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  const template = templates.data?.find((t) => t.id === templateId);
  const templateVars = template ? templateVariables(template.content) : [];
  const applyTemplate = (id: string) => {
    setTemplateId(id);
    setVars({});
    const t = templates.data?.find((x) => x.id === id);
    if (t) setText(t.content);
  };
  const setVar = (k: string, v: string) => {
    const next = { ...vars, [k]: v };
    setVars(next);
    if (template) setText(fillTemplate(template.content, next));
  };

  const resend = async (m: Msg) => {
    if (!m.to_phone || !m.content) return;
    setResending(m.id);
    try {
      const r = await callWhatsApp({ scope: "TENANT", action: "send", to: m.to_phone, text: m.content, document_ref: m.document_ref ?? undefined });
      if (r?.status === "sent") toast.success("Mensagem reenviada."); else toast.error("A mensagem não foi enviada.");
      setDetail(null);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setResending(null);
      qc.invalidateQueries({ queryKey: ["whatsapp-history"] });
    }
  };

  const sendNew = async () => {
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 10) { toast.error("Informe o telefone com DDD."); return; }
    if (!text.trim()) { toast.error("Escreva a mensagem."); return; }
    const missing = templateVariables(text);
    if (missing.length) { toast.error(`Preencha: ${missing.join(", ")}.`); return; }
    setSending(true);
    try {
      const r = await callWhatsApp({ scope: "TENANT", action: "send", to: digits.length <= 11 ? `55${digits}` : digits, text: text.trim() });
      if (r?.status === "sent") {
        toast.success("Mensagem enviada.");
        setComposeOpen(false); setPhone(""); setText(""); setTemplateId(""); setVars({});
      } else toast.error("A mensagem não foi enviada.");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSending(false);
      qc.invalidateQueries({ queryKey: ["whatsapp-history"] });
    }
  };

  const cards: { label: string; value: number; testid: string }[] = [
    { label: "Mensagens no período", value: totals.total, testid: "wa-total" },
    { label: "Entregues", value: totals.delivered, testid: "wa-entregues" },
    { label: "Lidas", value: totals.read, testid: "wa-lidas" },
    { label: "Com falha", value: totals.failed, testid: "wa-falhas" },
    { label: "Aguardando", value: totals.waiting, testid: "wa-aguardando" },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {cards.map((c) => (
          <Card key={c.label}><CardContent className="p-4">
            <p className="text-sm text-muted-foreground">{c.label}</p>
            <p className="text-2xl font-bold" data-testid={c.testid}>{c.value}</p>
          </CardContent></Card>
        ))}
      </div>

      <Card>
        <CardContent className="grid gap-3 py-4 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative sm:col-span-2">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input aria-label="Buscar mensagem" placeholder="Buscar por telefone, empresa ou texto..." className="pl-9"
              value={q} onChange={(e) => set({ q: e.target.value || null, pg: null })} />
          </div>
          <CompanyPicker companies={companies} value={company} allLabel="Todas as empresas" onChange={(id) => set({ empresa: id || null, pg: null })} />
          <Select value={status || "all"} onValueChange={(v) => set({ sit: v === "all" ? null : v, pg: null })}>
            <SelectTrigger aria-label="Situação da mensagem"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas as situações</SelectItem>
              <SelectItem value="entregues">Entregues e lidas</SelectItem>
              <SelectItem value="read">Só lidas</SelectItem>
              <SelectItem value="sent">Enviadas</SelectItem>
              <SelectItem value="failed">Com falha</SelectItem>
              <SelectItem value="manual_pending">Envio manual pendente</SelectItem>
            </SelectContent>
          </Select>
          <Select value={origin || "all"} onValueChange={(v) => set({ origem: v === "all" ? null : v, pg: null })}>
            <SelectTrigger aria-label="Tipo de mensagem"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os tipos</SelectItem>
              {(Object.keys(ORIGIN_LABEL) as MessageOrigin[]).map((o) => <SelectItem key={o} value={o}>{ORIGIN_LABEL[o]}</SelectItem>)}
            </SelectContent>
          </Select>
          <Button onClick={() => setComposeOpen(true)}><Send className="mr-2 h-4 w-4" />Nova mensagem</Button>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          {messages.isLoading ? <Loading /> : messages.error ? <LoadError error={messages.error} /> : !filtered.length ? (
            <Empty text="Nenhuma mensagem encontrada para esses filtros." />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Enviada em</TableHead><TableHead>Empresa / telefone</TableHead><TableHead>Tipo</TableHead>
                    <TableHead>Mensagem</TableHead><TableHead>Situação</TableHead><TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visible.map((m) => {
                    const st = messageStatusInfo(m.status);
                    return (
                      <TableRow key={m.id} className="cursor-pointer" onClick={() => setDetail(m)}>
                        <TableCell className="whitespace-nowrap">{dateTimeBR(m.created_at)}</TableCell>
                        <TableCell>
                          <span className="block max-w-[220px] truncate font-medium">{m.company_id ? nameOf(m.company_id) : "Sem empresa vinculada"}</span>
                          <span className="block text-xs text-muted-foreground">{phoneBR(m.to_phone)}</span>
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {ORIGIN_LABEL[messageOrigin(m.document_ref, m.content)]}
                          {m.message_type === "document" && <span className="flex items-center gap-1 text-xs text-muted-foreground"><FileText className="h-3 w-3" />com PDF</span>}
                        </TableCell>
                        <TableCell className="max-w-[360px]"><span className="line-clamp-2 text-sm text-muted-foreground">{m.content || "—"}</span></TableCell>
                        <TableCell><Badge className={TONE_CLASS[st.tone]}>{st.label}</Badge></TableCell>
                        <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                          {canResend(m) && (
                            <Button size="sm" variant="outline" disabled={resending === m.id} onClick={() => resend(m)}>
                              {resending === m.id ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <RotateCw className="mr-1 h-4 w-4" />}Reenviar
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
      {pages > 1 && (
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>Página {current} de {pages}</span>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={current <= 1} onClick={() => set({ pg: String(current - 1) })}>Anterior</Button>
            <Button variant="outline" size="sm" disabled={current >= pages} onClick={() => set({ pg: String(current + 1) })}>Próxima</Button>
          </div>
        </div>
      )}

      <Sheet open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          {detail && (
            <>
              <SheetHeader>
                <SheetTitle>{detail.company_id ? nameOf(detail.company_id) : phoneBR(detail.to_phone)}</SheetTitle>
                <SheetDescription>{ORIGIN_LABEL[messageOrigin(detail.document_ref, detail.content)]} · enviada em {dateTimeBR(detail.created_at)}</SheetDescription>
              </SheetHeader>
              <div className="mt-6 space-y-4 text-sm">
                <div className="grid grid-cols-2 gap-4">
                  <div><p className="text-xs text-muted-foreground">Telefone</p><p>{phoneBR(detail.to_phone)}</p></div>
                  <div><p className="text-xs text-muted-foreground">Situação</p>
                    <Badge className={TONE_CLASS[messageStatusInfo(detail.status).tone]}>{messageStatusInfo(detail.status).label}</Badge></div>
                  <div><p className="text-xs text-muted-foreground">Formato</p><p>{detail.message_type === "document" ? "Texto com PDF" : "Texto"}</p></div>
                  <div><p className="text-xs text-muted-foreground">Última atualização</p><p>{dateTimeBR(detail.updated_at)}</p></div>
                </div>
                <div>
                  <p className="mb-1 text-xs text-muted-foreground">Mensagem</p>
                  <p className="whitespace-pre-wrap rounded-md border bg-muted/40 p-3">{detail.content || "—"}</p>
                </div>
                {detail.error && (
                  <div><p className="mb-1 text-xs text-muted-foreground">Motivo da falha</p><p className="text-destructive">{detail.error}</p></div>
                )}
                {canResend(detail) ? (
                  <Button disabled={resending === detail.id} onClick={() => resend(detail)}>
                    {resending === detail.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RotateCw className="mr-2 h-4 w-4" />}Reenviar mensagem
                  </Button>
                ) : detail.message_type === "document" && (detail.status === "failed" || detail.status === "manual_pending") ? (
                  <p className="text-muted-foreground">Mensagens com PDF são reenviadas pela própria guia, para o arquivo ir junto.</p>
                ) : null}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      <Dialog open={composeOpen} onOpenChange={setComposeOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Nova mensagem pelo WhatsApp</DialogTitle>
            <DialogDescription>Enviada pelo número do escritório.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="wa-new-phone">Telefone com DDD</Label>
              <Input id="wa-new-phone" inputMode="tel" placeholder="(98) 99999-9999" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="wa-new-template">Modelo (opcional)</Label>
              <Select value={templateId || "none"} onValueChange={(v) => (v === "none" ? (setTemplateId(""), setVars({})) : applyTemplate(v))}>
                <SelectTrigger id="wa-new-template"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Sem modelo</SelectItem>
                  {templates.data?.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            {templateVars.length > 0 && (
              <div className="grid gap-3 sm:grid-cols-2">
                {templateVars.map((v) => (
                  <div key={v} className="space-y-1.5">
                    <Label htmlFor={`wa-var-${v}`}>{v}</Label>
                    <Input id={`wa-var-${v}`} value={vars[v] ?? ""} onChange={(e) => setVar(v, e.target.value)} />
                  </div>
                ))}
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="wa-new-text">Mensagem</Label>
              <Textarea id="wa-new-text" rows={6} maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setComposeOpen(false)}>Cancelar</Button>
            <Button onClick={sendNew} disabled={sending}>
              {sending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}Enviar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
