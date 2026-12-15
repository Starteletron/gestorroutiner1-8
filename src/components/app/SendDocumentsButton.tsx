import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Send, Loader2, FileText, CheckCircle2 } from "lucide-react";
import { Checkbox } from "@radix-ui/react-checkbox";
import { toast } from "sonner";
import {
  ResolvedSendConfig,
  SEND_TEMPLATE_LABELS,
  SendTemplateType,
  isValidEmail,
  loadSendConfig,
  renderTemplate,
  splitEmails,
} from "@/lib/send-templates";

export type SendScope = "fiscal" | "dp" | "parcelamento" | "pendencias";

interface Props {
  companyId: string;
  competenceId?: string | null;
  scope: SendScope;
  size?: "sm" | "default";
  variant?: "outline" | "default" | "ghost";
  targetDocName?: string;
  label?: string;
}

interface DocPreview {
  nome: string;
  tipo: string;
  vencimento?: string | null;
}

const fmtDate = (d?: string | null) => (d ? d.slice(0, 10).split("-").reverse().join("/") : "");

/** Histórico de envios por e-mail (empresa + competência + escopo). */
export function useSendHistory(companyId?: string, competenceId?: string | null, scope?: SendScope) {
  return useQuery({
    queryKey: ["client-document-emails", companyId, competenceId, scope ?? "all"],
    enabled: !!companyId && (!!competenceId || scope === "pendencias"),
    queryFn: async () => {
      let q = supabase
        .from("client_document_emails")
        .select("id, escopo, enviado_em, destinatarios, quantidade")
        .eq("company_id", companyId!)
        .order("enviado_em", { ascending: false });
      if (competenceId) q = q.eq("competence_id", competenceId);
      if (scope) q = q.eq("escopo", scope);
      const { data, error } = await q;
      if (error) throw error;
      return data || [];
    },
  });
}

export function SendDocumentsButton({ companyId, competenceId, scope, size = "sm", variant = "outline", targetDocName, label }: Props) {
  const { tenant } = useTenant();
  const queryClient = useQueryClient();
  const { data: history = [] } = useSendHistory(companyId, competenceId, scope);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [docs, setDocs] = useState<DocPreview[]>([]);
  const [selectedDocNames, setSelectedDocNames] = useState<string[]>([]);
  const [recipients, setRecipients] = useState("");
  const [cc, setCc] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [tplType, setTplType] = useState<SendTemplateType>(
    scope === "dp" ? "dp" : scope === "parcelamento" ? "parcelamento" : scope === "pendencias" ? "pendencias" : "impostos",
  );
  const [config, setConfig] = useState<ResolvedSendConfig | null>(null);
  const [vars, setVars] = useState<Record<string, string>>({});

  const applyTemplate = (t: SendTemplateType, cfg = config, v = vars) => {
    if (!cfg) return;
    setTplType(t);
    setSubject(renderTemplate(cfg.templates[t].subject, v));
    setMessage(renderTemplate(cfg.templates[t].message, v));
  };

  const openDialog = async () => {
    if (!companyId || (!competenceId && scope !== "pendencias")) {
      toast.error("Selecione a empresa e a competência.");
      return;
    }
    setOpen(true);
    setLoading(true);
    try {
      const [{ data: company }, { data: members }, { data: comp }, { data, error }] = await Promise.all([
        supabase.from("companies").select("email, razao_social, nome_fantasia, tenant_id").eq("id", companyId).maybeSingle(),
        supabase.from("company_members").select("email").eq("company_id", companyId),
        competenceId
          ? supabase.from("competences").select("ano_mes").eq("id", competenceId).maybeSingle()
          : Promise.resolve({ data: null } as any),
        supabase.functions.invoke("send-client-documents", {
          body: { companyId, competenceId, scope, dryRun: true },
        }),
      ]);
      if (error) throw error;
      const list: DocPreview[] = (data as any)?.documents || [];
      setDocs(list);
      if (targetDocName) {
        const matched = list.filter((d) => d.nome.toLowerCase().includes(targetDocName.toLowerCase()) || targetDocName.toLowerCase().includes(d.nome.toLowerCase()));
        setSelectedDocNames(matched.length > 0 ? matched.map((d) => d.nome) : list.map((d) => d.nome));
      } else {
        setSelectedDocNames(list.map((d) => d.nome));
      }

      const to = new Set<string>();
      if (company?.email) to.add(company.email.toLowerCase());
      (members || []).forEach((m: any) => m?.email && to.add(String(m.email).toLowerCase()));
      setRecipients(Array.from(to).join(", "));

      const cfg = await loadSendConfig((company as any)?.tenant_id || tenant?.id, companyId);
      setConfig(cfg);
      const ccList = [...cfg.officeCc, ...cfg.companyCc].filter((e) => !to.has(e));
      setCc(splitEmails(ccList.join(",")).join(", "));

      const am = (comp as any)?.ano_mes as string | undefined;
      const v = {
        empresa: company?.nome_fantasia || company?.razao_social || "",
        competencia: am ? `${am.split("-")[1]}/${am.split("-")[0]}` : "",
        vencimento: list.map((d) => fmtDate(d.vencimento)).filter(Boolean)[0] || "",
        documento: list.map((d) => d.nome).join(", "),
        escritorio: cfg.officeName || "",
      };
      setVars(v);
      const isSimples = list.some((d) => /simples|\bdas\b/i.test(d.nome));
      const isParc = list.some((d) => /parcel/i.test(d.nome));
      const t: SendTemplateType = scope === "pendencias" ? "pendencias" : scope === "dp" ? "dp" : scope === "parcelamento" || isParc ? "parcelamento" : isSimples ? "simples" : "impostos";
      applyTemplate(t, cfg, v);
    } catch (err: any) {
      toast.error(err?.message || "Não foi possível carregar os documentos.");
    } finally {
      setLoading(false);
    }
  };

  const handleSend = async () => {
    const toList = splitEmails(recipients);
    const ccList = splitEmails(cc).filter((e) => !toList.includes(e));
    const invalid = [...toList, ...ccList].filter((e) => !isValidEmail(e));
    if (invalid.length) {
      toast.error(`E-mail inválido: ${invalid.join(", ")}`);
      return;
    }
    if (toList.length === 0) {
      toast.error("Informe pelo menos um e-mail no campo Para.");
      return;
    }
    if (docs.length === 0) {
      toast.error(scope === "pendencias" ? "Nenhuma pendência em aberto." : "Nenhum documento anexado nesta competência.");
      return;
    }
    if (selectedDocNames.length === 0) {
      toast.error("Selecione pelo menos um documento para enviar.");
      return;
    }

    setSending(true);
    try {
      const { data, error } = await supabase.functions.invoke("send-client-documents", {
        body: {
          companyId,
          competenceId,
          scope,
          recipients: toList,
          cc: ccList,
          subject,
          message,
          selectedDocNames,
        },
      });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);
      const attached = (data as any)?.attached ?? 0;
      toast.success(`E-mail enviado com ${(data as any)?.sent ?? docs.length} item(ns)${attached ? `, ${attached} arquivo(s) anexado(s)` : ""}.`);
      setOpen(false);
      queryClient.invalidateQueries({ queryKey: ["client-document-emails"] });
    } catch (err: any) {
      toast.error(err?.message || "Falha ao enviar o e-mail.");
    } finally {
      setSending(false);
    }
  };

  const sentCount = history.length;
  const last = history[0];
  const lastTitle = last
    ? `Último envio: ${new Date(last.enviado_em).toLocaleString("pt-BR")}\nPara: ${(last.destinatarios || []).join(", ")}`
    : "Enviar documentos por e-mail ao cliente";

  return (
    <>
      <Button
        variant={sentCount ? "outline" : variant}
        size={size}
        onClick={openDialog}
        title={lastTitle}
        className={sentCount ? "border-green-600 text-green-700 bg-green-500/10 hover:bg-green-500/20 dark:text-green-400" : undefined}
      >
        {sentCount ? <CheckCircle2 className="h-4 w-4 mr-2" /> : <Send className="h-4 w-4 mr-2" />}
        {label ? label : sentCount ? "Enviado" : "Enviar por e-mail"}
        {sentCount > 0 && (
          <span className="ml-2 rounded-full bg-green-600 px-1.5 text-[10px] font-semibold leading-4 text-white">
            {sentCount}x
          </span>
        )}
      </Button>


      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Enviar documentos ao cliente</DialogTitle>
            <DialogDescription>
              {scope === "fiscal"
                ? "Serão enviadas as guias de impostos anexadas nesta competência."
                : scope === "parcelamento"
                ? "Serão enviadas as guias de parcelamentos anexadas nesta competência."
                : scope === "pendencias"
                ? "Será enviado o resumo das pendências fiscais em aberto, com os arquivos anexados quando houver."
                : "Serão enviados os documentos do DP anexados nesta competência."}
              {history.length > 0 && ` Já enviado ${history.length}x.`}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-1">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Documentos ({selectedDocNames.length}/{docs.length} selecionados)</Label>
                {docs.length > 1 && (
                  <div className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      className="text-primary hover:underline"
                      onClick={() => setSelectedDocNames(docs.map((d) => d.nome))}
                    >
                      Marcar todos
                    </button>
                    <span>•</span>
                    <button
                      type="button"
                      className="text-muted-foreground hover:underline"
                      onClick={() => setSelectedDocNames([])}
                    >
                      Desmarcar todos
                    </button>
                  </div>
                )}
              </div>
              <div className="max-h-44 overflow-y-auto rounded-md border p-2 text-sm space-y-1">
                {loading ? (
                  <div className="flex items-center gap-2 text-muted-foreground py-2">
                    <Loader2 className="h-4 w-4 animate-spin" /> Carregando...
                  </div>
                ) : docs.length === 0 ? (
                  <p className="text-muted-foreground py-2">Nenhum documento anexado nesta competência.</p>
                ) : (
                  docs.map((d, i) => {
                    const checked = selectedDocNames.includes(d.nome);
                    return (
                      <label
                        key={i}
                        className={`flex items-start gap-2.5 p-1.5 rounded cursor-pointer transition-colors ${
                          checked ? "bg-primary/5 border border-primary/20" : "hover:bg-muted/50 border border-transparent"
                        }`}
                      >
                        <input
                          type="checkbox"
                          className="mt-1 h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
                          checked={checked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedDocNames((prev) => [...prev, d.nome]);
                            } else {
                              setSelectedDocNames((prev) => prev.filter((name) => name !== d.nome));
                            }
                          }}
                        />
                        <FileText className="h-4 w-4 mt-0.5 text-muted-foreground shrink-0" />
                        <div className="min-w-0 flex-1">
                          <div className="font-medium leading-tight truncate">{d.nome}</div>
                          <div className="text-xs text-muted-foreground">
                            {d.tipo}
                            {d.vencimento ? ` • Venc. ${fmtDate(d.vencimento)}` : ""}
                          </div>
                        </div>
                      </label>
                    );
                  })
                )}
              </div>
              <p className="text-[11px] text-muted-foreground">Apenas os documentos marcados acima serão enviados por e-mail.</p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="recipients">Para</Label>
                <Input id="recipients" value={recipients} onChange={(e) => setRecipients(e.target.value)} placeholder="cliente@email.com" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="cc">CC (cópia)</Label>
                <Input id="cc" value={cc} onChange={(e) => setCc(e.target.value)} placeholder="escritorio@email.com" />
              </div>
            </div>
            <p className="text-xs text-muted-foreground -mt-2">Separe múltiplos e-mails por vírgula. Duplicados são removidos no envio.</p>

            <div className="space-y-2">
              <Label>Modelo</Label>
              <Select value={tplType} onValueChange={(v) => applyTemplate(v as SendTemplateType)} disabled={!config}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(Object.keys(SEND_TEMPLATE_LABELS) as SendTemplateType[]).map((t) => (
                    <SelectItem key={t} value={t}>{SEND_TEMPLATE_LABELS[t]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="subject">Assunto</Label>
              <Input id="subject" value={subject} onChange={(e) => setSubject(e.target.value)} />
            </div>

            <div className="space-y-2">
              <Label htmlFor="message">Mensagem</Label>
              <Textarea id="message" value={message} onChange={(e) => setMessage(e.target.value)} rows={7} />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={sending}>
              Cancelar
            </Button>
            <Button onClick={handleSend} disabled={sending || loading || docs.length === 0 || selectedDocNames.length === 0}>
              {sending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Send className="h-4 w-4 mr-2" />}
              Enviar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
