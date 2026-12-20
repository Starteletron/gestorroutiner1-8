import { useCallback, useEffect, useState } from "react";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { uniqueChannelTopic } from "@/lib/realtime-channel";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Loader2, MessageCircle, RefreshCw, Send, Unplug } from "lucide-react";

type Scope = "TENANT" | "COMPANY";
interface Conn { id: string; status: string; phone_number: string | null; name: string; }
interface Msg { id: string; to_phone: string; content: string | null; document_ref: string | null; status: string; created_at: string; }

const STATUS_LABEL: Record<string, string> = {
  CONNECTED: "Conectado", CONNECTING: "Aguardando leitura do QR", DISCONNECTED: "Desconectado", FAILED: "Falhou",
};

export async function callWhatsApp(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke("whatsapp-api", { body });
  if (error) {
    let msg = error.message;
    if (error instanceof FunctionsHttpError) {
      try { msg = (await error.context.json())?.error ?? msg; } catch { /* ignore */ }
    }
    throw new Error(typeof msg === "string" ? msg : "Falha no WhatsApp");
  }
  return data;
}

export default function WhatsAppConnectionCard({ scope, companyId, title }: { scope: Scope; companyId?: string | null; title?: string }) {
  const [conn, setConn] = useState<Conn | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>("load");
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [to, setTo] = useState("");
  const [text, setText] = useState("");
  const base = { scope, company_id: scope === "COMPANY" ? companyId : null };

  const run = useCallback(async (action: string, extra: Record<string, unknown> = {}) => {
    setBusy(action);
    try {
      const r = await callWhatsApp({ ...base, action, ...extra });
      if (r?.connection !== undefined) setConn(r.connection);
      if (action !== "status") setQr(r?.qrCode ?? null);
      return r;
    } catch (e) {
      toast.error((e as Error).message);
    } finally { setBusy(null); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope, companyId]);

  const loadMsgs = useCallback(async (id: string) => {
    const { data } = await supabase.from("whatsapp_messages")
      .select("id, to_phone, content, document_ref, status, created_at")
      .eq("connection_id", id).order("created_at", { ascending: false }).limit(20);
    setMsgs((data as Msg[]) ?? []);
  }, []);

  useEffect(() => { if (scope === "TENANT" || companyId) run("status"); }, [run, scope, companyId]);

  // Realtime is the primary status channel.
  useEffect(() => {
    if (!conn?.id) return;
    loadMsgs(conn.id);
    const ch = supabase.channel(uniqueChannelTopic(`wa-${conn.id}`))
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "whatsapp_connections", filter: `id=eq.${conn.id}` },
        (p) => { const n = p.new as Conn; setConn((c) => c ? { ...c, status: n.status, phone_number: n.phone_number } : c); if (n.status === "CONNECTED") setQr(null); })
      .on("postgres_changes", { event: "*", schema: "public", table: "whatsapp_messages", filter: `connection_id=eq.${conn.id}` },
        () => loadMsgs(conn.id))
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [conn?.id, loadMsgs]);

  // Fallback only: renew QR while pairing (QR codes expire).
  useEffect(() => {
    if (conn?.status !== "CONNECTING") return;
    const t = setInterval(() => run("refresh"), 25000);
    return () => clearInterval(t);
  }, [conn?.status, run]);

  const send = async () => {
    const r = await run("send", { to, text, connection_id: conn?.id });
    if (r?.status === "sent") { toast.success("Mensagem enviada"); setText(""); }
  };

  const status = conn?.status ?? "DISCONNECTED";
  const qrSrc = qr ? (qr.startsWith("data:") ? qr : `data:image/png;base64,${qr}`) : null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base"><MessageCircle className="h-5 w-5 text-primary" />{title ?? "WhatsApp"}</CardTitle>
        <CardDescription>
          {scope === "TENANT" ? "Número próprio do escritório para envio de guias e avisos." : "Número próprio da empresa para falar com seus clientes."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={status === "CONNECTED" ? "default" : "secondary"}>{STATUS_LABEL[status] ?? status}</Badge>
          {conn?.phone_number && <span className="text-sm text-muted-foreground">+{conn.phone_number}</span>}
          <div className="ml-auto flex gap-2">
            {status !== "CONNECTED" && (
              <Button size="sm" onClick={() => run("connect", { connection_id: conn?.id })} disabled={!!busy}>
                {busy === "connect" ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Conectar
              </Button>
            )}
            {conn && <Button size="sm" variant="outline" onClick={() => run("refresh", { connection_id: conn.id })} disabled={!!busy}><RefreshCw className="h-4 w-4" /></Button>}
            {status === "CONNECTED" && <Button size="sm" variant="outline" onClick={() => run("disconnect", { connection_id: conn?.id })} disabled={!!busy}><Unplug className="h-4 w-4" /> Desconectar</Button>}
          </div>
        </div>

        {qrSrc && status !== "CONNECTED" && (
          <div className="flex flex-col items-center gap-2 rounded-lg border border-border p-4">
            <img src={qrSrc} alt="QR Code do WhatsApp" className="h-56 w-56" />
            <p className="text-center text-xs text-muted-foreground">Abra o WhatsApp no celular → Aparelhos conectados → Conectar aparelho.</p>
          </div>
        )}

        {status === "CONNECTED" && (
          <div className="space-y-2 rounded-lg border border-border p-3">
            <p className="text-sm font-medium">Enviar mensagem</p>
            <Input placeholder="Telefone com DDD (ex.: 5511999999999)" value={to} onChange={(e) => setTo(e.target.value)} />
            <Textarea placeholder="Mensagem" value={text} onChange={(e) => setText(e.target.value)} rows={3} />
            <Button size="sm" onClick={send} disabled={!!busy || !to || !text}>
              {busy === "send" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Enviar
            </Button>
          </div>
        )}

        {msgs.length > 0 && (
          <div className="space-y-1">
            <p className="text-sm font-medium">Histórico recente</p>
            <ul className="divide-y divide-border rounded-lg border border-border text-sm">
              {msgs.map((m) => (
                <li key={m.id} className="flex items-start justify-between gap-2 p-2">
                  <div className="min-w-0">
                    <p className="font-medium">+{m.to_phone}</p>
                    <p className="truncate text-muted-foreground">{m.content ?? m.document_ref}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <Badge variant={m.status === "failed" ? "destructive" : "secondary"}>{m.status}</Badge>
                    <p className="text-xs text-muted-foreground">{new Date(m.created_at).toLocaleString("pt-BR")}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
