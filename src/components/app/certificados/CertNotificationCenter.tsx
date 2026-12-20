import { useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { BellRing, CheckCircle2, Clock, Mail, MessageCircle, RefreshCw, XCircle, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatDateBr } from "@/lib/certificados";
import {
  CHANNEL_LABEL, LOG_STATUS_LABEL, stageLabel, stageTone,
  type CertChannel, type CertLogStatus,
} from "@/lib/cert-notifications";
import type { CertNotificationLogRow } from "@/hooks/useCertNotifications";

const STATUS_STYLE: Record<string, string> = {
  pending: "bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-500/30",
  sent: "bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/30",
  delivered: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30",
  failed: "bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/30",
  cancelled: "bg-muted text-muted-foreground border-border",
  skipped: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30",
};

const STAGE_STYLE: Record<string, string> = {
  info: "bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/30",
  warn: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30",
  danger: "bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/30",
};

export function CertNotificationCenter({
  rows,
  companyName,
  loading,
  onRun,
  running,
}: {
  rows: CertNotificationLogRow[];
  companyName: (id: string | null) => string;
  loading?: boolean;
  onRun?: () => void;
  running?: boolean;
}) {
  const [status, setStatus] = useState("todos");
  const [channel, setChannel] = useState("todos");
  const [stage, setStage] = useState("todos");
  const [search, setSearch] = useState("");

  const stats = useMemo(() => {
    const s = { sent: 0, pending: 0, failed: 0, delivered: 0, cancelled: 0 };
    for (const r of rows) {
      if (r.status === "sent") s.sent++;
      else if (r.status === "pending") s.pending++;
      else if (r.status === "failed") s.failed++;
      else if (r.status === "delivered") s.delivered++;
      else if (r.status === "cancelled") s.cancelled++;
    }
    return s;
  }, [rows]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (status !== "todos" && r.status !== status) return false;
      if (channel !== "todos" && r.channel !== channel) return false;
      if (stage !== "todos" && String(r.stage_days) !== stage) return false;
      if (q) {
        const hay = `${companyName(r.company_id)} ${r.recipient_name || ""} ${r.recipient_email || ""} ${r.recipient_phone || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rows, status, channel, stage, search, companyName]);

  const cards = [
    { key: "sent", label: "Enviadas", value: stats.sent + stats.delivered, icon: CheckCircle2, cls: "text-blue-600 dark:text-blue-400" },
    { key: "pending", label: "Pendentes", value: stats.pending, icon: Clock, cls: "text-slate-600 dark:text-slate-300" },
    { key: "failed", label: "Falhas de envio", value: stats.failed, icon: XCircle, cls: "text-red-600 dark:text-red-400" },
    { key: "cancelled", label: "Canceladas (renovação)", value: stats.cancelled, icon: RefreshCw, cls: "text-muted-foreground" },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <Card key={c.key} className="shadow-sm">
              <CardContent className="flex items-center gap-3 p-4">
                <span className={cn("inline-flex h-9 w-9 items-center justify-center rounded-lg bg-muted", c.cls)}>
                  <Icon className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">{c.label}</p>
                  <p className={cn("text-xl font-bold tabular-nums", c.cls)}>{c.value}</p>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card className="shadow-sm">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <BellRing className="h-4 w-4 text-primary" /> Central de Notificações
              <Badge variant="outline" className="ml-1">{filtered.length}</Badge>
            </CardTitle>
            {onRun && (
              <Button size="sm" variant="outline" className="h-8 gap-1.5 text-xs" onClick={onRun} disabled={running}>
                <RefreshCw className={cn("h-3.5 w-3.5", running && "animate-spin")} />
                {running ? "Processando..." : "Executar verificação agora"}
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Empresa, destinatário, e-mail ou telefone..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 h-9"
              />
            </div>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger className="h-9"><SelectValue placeholder="Status" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos os status</SelectItem>
                <SelectItem value="pending">Pendente</SelectItem>
                <SelectItem value="sent">Enviado</SelectItem>
                <SelectItem value="delivered">Entregue</SelectItem>
                <SelectItem value="failed">Falhou</SelectItem>
                <SelectItem value="cancelled">Cancelado</SelectItem>
              </SelectContent>
            </Select>
            <Select value={channel} onValueChange={setChannel}>
              <SelectTrigger className="h-9"><SelectValue placeholder="Canal" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos os canais</SelectItem>
                <SelectItem value="email">E-mail</SelectItem>
                <SelectItem value="whatsapp">WhatsApp</SelectItem>
              </SelectContent>
            </Select>
            <Select value={stage} onValueChange={setStage}>
              <SelectTrigger className="h-9"><SelectValue placeholder="Etapa do alerta" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todas as etapas</SelectItem>
                {[20, 10, 5, 4, 3, 2, 1, 0, -1].map((d) => (
                  <SelectItem key={d} value={String(d)}>{stageLabel(d)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="rounded-lg border border-border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Empresa</TableHead>
                  <TableHead>Destinatário</TableHead>
                  <TableHead>Canal</TableHead>
                  <TableHead>Etapa</TableHead>
                  <TableHead>Vencimento</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Data e hora</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={7} className="py-10 text-center text-sm text-muted-foreground">Carregando notificações...</TableCell>
                  </TableRow>
                ) : filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="py-10 text-center text-sm text-muted-foreground">
                      Nenhuma notificação registrada para os filtros selecionados.
                    </TableCell>
                  </TableRow>
                ) : (
                  filtered.map((r) => {
                    const tone = stageTone(r.stage_days);
                    return (
                      <TableRow key={r.id}>
                        <TableCell className="max-w-[220px] truncate text-sm font-medium">{companyName(r.company_id)}</TableCell>
                        <TableCell className="max-w-[220px]">
                          <p className="truncate text-sm">{r.recipient_name || "—"}</p>
                          <p className="truncate text-xs text-muted-foreground">{r.recipient_email || r.recipient_phone || ""}</p>
                        </TableCell>
                        <TableCell>
                          <span className="inline-flex items-center gap-1.5 text-xs">
                            {r.channel === "email"
                              ? <Mail className="h-3.5 w-3.5 text-blue-500" />
                              : <MessageCircle className="h-3.5 w-3.5 text-emerald-500" />}
                            {CHANNEL_LABEL[r.channel as CertChannel] || r.channel}
                          </span>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className={cn("text-[11px]", STAGE_STYLE[tone])}>{stageLabel(r.stage_days)}</Badge>
                        </TableCell>
                        <TableCell className="text-sm tabular-nums">{formatDateBr(r.certificate_valid_until)}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className={cn("text-[11px]", STATUS_STYLE[r.status] || "")}>
                            {LOG_STATUS_LABEL[r.status as CertLogStatus] || r.status}
                          </Badge>
                          {r.error && <p className="mt-1 max-w-[200px] truncate text-[11px] text-red-600 dark:text-red-400" title={r.error}>{r.error}</p>}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs tabular-nums text-muted-foreground">
                          {new Date(r.created_at).toLocaleString("pt-BR")}
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
