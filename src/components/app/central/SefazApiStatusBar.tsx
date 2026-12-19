import { Activity, Bot, Clock, Loader2, WifiOff } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { useSefazApiConfig, useSefazHealth, useSefazRobotStatus } from "@/hooks/useSefazApi";
import { TONE_CLASS, dateTimeBR, runStatusInfo } from "@/lib/central-rules";
import { sefazErrorMessage } from "@/lib/sefaz-api/client";

/** Indicadores de disponibilidade da API Central SEFAZ e do robô (GET /health e GET /robot/status). */
export function SefazApiStatusBar() {
  const { ready, baseUrl, hasToken } = useSefazApiConfig();
  const health = useSefazHealth(ready && !!baseUrl);
  const robot = useSefazRobotStatus(ready && !!baseUrl && hasToken);

  if (!baseUrl) {
    return (
      <Card className="border-dashed">
        <CardContent className="flex flex-wrap items-center gap-2 py-3 text-sm text-muted-foreground">
          <WifiOff className="h-4 w-4" />
          API Central SEFAZ não configurada. Informe a URL e o token em Configurações → Central SEFAZ para acompanhar e disparar consultas pelo robô.
        </CardContent>
      </Card>
    );
  }

  const online = health.isSuccess && health.data?.status === "online";
  const active = robot.data?.active_run;
  const activeInfo = active?.status ? runStatusInfo(active.status) : null;
  const queueSize = typeof robot.data?.queue_size === "number" ? robot.data.queue_size : null;

  return (
    <Card>
      <CardContent className="flex flex-wrap items-center gap-x-6 gap-y-2 py-3 text-sm">
        <span className="flex items-center gap-2">
          {health.isLoading ? <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
            : online ? <Activity className="h-4 w-4 text-success" /> : <WifiOff className="h-4 w-4 text-destructive" />}
          <span className="font-medium">API Central SEFAZ</span>
          {health.isError ? (
            <span className="text-destructive">{sefazErrorMessage(health.error)}</span>
          ) : health.isSuccess ? (
            <>
              <Badge className={TONE_CLASS[online ? "success" : "warning"]}>{online ? "Online" : health.data?.status || "Sem resposta"}</Badge>
              {health.data?.version && <span className="text-xs text-muted-foreground">v{health.data.version}</span>}
            </>
          ) : null}
        </span>

        {health.data?.time && (
          <span className="flex items-center gap-1 text-xs text-muted-foreground"><Clock className="h-3 w-3" />Verificado em {dateTimeBR(health.data.time)}</span>
        )}

        {hasToken && robot.isSuccess && (
          <span className="flex items-center gap-2">
            <Bot className="h-4 w-4 text-accent" />
            <span className="font-medium">Robô</span>
            {active && activeInfo ? (
              <Badge className={TONE_CLASS[activeInfo.tone]}>{activeInfo.label}{active.competencia ? ` · ${active.competencia}` : ""}</Badge>
            ) : (
              <Badge className={TONE_CLASS.neutral}>Ocioso</Badge>
            )}
            {queueSize !== null && <span className="text-xs text-muted-foreground">{queueSize} na fila</span>}
          </span>
        )}
        {hasToken && robot.isError && (
          <span className="text-xs text-destructive">Status do robô indisponível: {sefazErrorMessage(robot.error)}</span>
        )}
      </CardContent>
    </Card>
  );
}
