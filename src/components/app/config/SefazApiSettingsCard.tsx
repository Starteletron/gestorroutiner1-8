import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Activity, Bot, CheckCircle2, Eye, EyeOff, Loader2, Save, Server, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useTenant } from "@/contexts/TenantContext";
import { useSefazApiConfig, useSefazDiagnostic, useSefazHealth } from "@/hooks/useSefazApi";
import { SEFAZ_API_DEFAULT_URL, SEFAZ_TOKEN_KEY, SEFAZ_URL_KEY, loadSefazApiSettings, normalizeSefazUrl, saveSefazApiSetting, sefazApiBaseUrl, sefazApiEnvUrl, sefazApiUrlFromEnv } from "@/lib/sefaz-api/auth";
import { sefazErrorMessage } from "@/lib/sefaz-api/client";
import { testSefazConnection, type ConnectionTestResult } from "@/lib/sefaz-api/connection-test";
import { TONE_CLASS, dateTimeBR } from "@/lib/central-rules";

/** Configuração da API Central SEFAZ (FastAPI): URL base, token Bearer e teste de conexão. */
export function SefazApiSettingsCard() {
  const { tenant } = useTenant();
  const queryClient = useQueryClient();
  const { ready } = useSefazApiConfig();
  const [url, setUrl] = useState("");
  const [token, setToken] = useState("");
  const [showToken, setShowToken] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<ConnectionTestResult | null>(null);

  useEffect(() => {
    if (!tenant?.id || !ready) return;
    loadSefazApiSettings(tenant.id)
      .then(({ url: u, token: t }) => { setUrl(u ?? ""); setToken(t ?? ""); })
      .catch(() => { /* mantém campos vazios */ });
  }, [tenant?.id, ready]);

  // Recalcula a URL efetiva a cada render (inclusive depois de salvar).
  const baseUrl = sefazApiBaseUrl();
  const health = useSefazHealth(ready && !!baseUrl);
  const diag = useSefazDiagnostic(false);

  const save = async () => {
    if (!tenant?.id) return;
    setSaving(true);
    try {
      await saveSefazApiSetting(tenant.id, SEFAZ_URL_KEY, normalizeSefazUrl(url));
      await saveSefazApiSetting(tenant.id, SEFAZ_TOKEN_KEY, token);
      toast.success("Configuração da API Central SEFAZ salva.");
      queryClient.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith("sefaz-api-") });
    } catch (e) {
      toast.error(sefazErrorMessage(e));
    } finally { setSaving(false); }
  };

  // Teste completo: URL → /health → status → versão → token → /diagnostico.
  const runTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const result = await testSefazConnection(url, token);
      setTestResult(result);
      if (result.outcome === "online") toast.success(result.summary);
      else toast.error(result.summary);
      queryClient.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith("sefaz-api-") });
    } finally { setTesting(false); }
  };

  const online = health.isSuccess && health.data?.status === "online";
  const envUrl = sefazApiEnvUrl();

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Server className="h-5 w-5" />API Central SEFAZ</CardTitle>
          <CardDescription>
            Endereço e token da API FastAPI que executa o robô de consulta fiscal. O token fica guardado nas configurações do escritório e é enviado apenas no cabeçalho Authorization.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="sefaz-api-url">URL da API</Label>
            <Input id="sefaz-api-url" placeholder={SEFAZ_API_DEFAULT_URL} value={url} onChange={(e) => setUrl(e.target.value)} disabled={sefazApiUrlFromEnv()} />
            {sefazApiUrlFromEnv() ? (
              <p className="text-xs text-muted-foreground">Definida pela variável de ambiente VITE_SEFAZ_API_URL: <span className="font-mono">{envUrl}</span></p>
            ) : (
              <p className="text-xs text-muted-foreground">
                Em branco, o sistema usa a API oficial <span className="font-mono">{SEFAZ_API_DEFAULT_URL}</span>. Também pode ser definida pela variável de ambiente VITE_SEFAZ_API_URL.
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="sefaz-api-token">Token de acesso (Bearer)</Label>
            <div className="relative">
              <Input id="sefaz-api-token" type={showToken ? "text" : "password"} placeholder="Token da API" value={token}
                onChange={(e) => setToken(e.target.value)} className="pr-10" autoComplete="off" />
              <Button type="button" variant="ghost" size="sm" className="absolute right-0 top-0 h-full px-3" onClick={() => setShowToken((v) => !v)}
                aria-label={showToken ? "Ocultar token" : "Mostrar token"}>
                {showToken ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">O token nunca aparece em logs, mensagens de erro ou endereços.</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={save} disabled={saving || !tenant?.id}>
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}Salvar configuração
            </Button>
            <Button variant="outline" onClick={runTest} disabled={testing}>
              {testing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Activity className="mr-2 h-4 w-4" />}Testar conexão
            </Button>
            <Button variant="outline" onClick={() => diag.refetch()} disabled={!baseUrl || !token.trim() || diag.isFetching}>
              {diag.isFetching ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Bot className="mr-2 h-4 w-4" />}Diagnóstico técnico
            </Button>
          </div>

          <div className="rounded-lg bg-muted/50 p-3 text-sm">
            {!baseUrl ? (
              <p className="text-muted-foreground">Informe a URL da API para testar a conexão.</p>
            ) : health.isLoading ? (
              <p className="flex items-center gap-2 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Verificando a API…</p>
            ) : health.isError ? (
              <p className="flex items-center gap-2 text-destructive"><XCircle className="h-4 w-4" />{sefazErrorMessage(health.error)}</p>
            ) : (
              <div className="space-y-1">
                <p className="flex items-center gap-2">
                  {online ? <CheckCircle2 className="h-4 w-4 text-success" /> : <XCircle className="h-4 w-4 text-destructive" />}
                  <span className="font-medium">{online ? "API online" : `API respondeu: ${health.data?.status || "desconhecido"}`}</span>
                  {health.data?.version && <Badge className={TONE_CLASS.neutral}>v{health.data.version}</Badge>}
                </p>
                <p className="text-xs text-muted-foreground">
                  Robô: {health.data?.robot_exists ? "script encontrado" : "script não encontrado"} · Token: {health.data?.token_configured ? "configurado" : "não configurado"}
                  {health.data?.time ? ` · Verificado em ${dateTimeBR(health.data.time)}` : ""}
                </p>
              </div>
            )}
          </div>

          {testResult && (
            <div className="rounded-lg border p-3 text-sm" data-testid="sefaz-connection-test">
              <p className="mb-2 flex flex-wrap items-center gap-2 font-medium">
                {testResult.outcome === "online" ? <CheckCircle2 className="h-4 w-4 text-success" /> : <XCircle className="h-4 w-4 text-destructive" />}
                <span>{testResult.summary}</span>
                <Badge className={TONE_CLASS[testResult.outcome === "online" ? "success" : testResult.outcome === "token_invalid" ? "warning" : "danger"]}>
                  {testResult.outcome === "online" ? "API online" : testResult.outcome === "offline" ? "API offline"
                    : testResult.outcome === "token_invalid" ? "Token inválido" : testResult.outcome === "cors" ? "CORS bloqueando"
                    : testResult.outcome === "config" ? "Erro de configuração" : "Erro na API"}
                </Badge>
              </p>
              <ul className="space-y-1">
                {testResult.steps.map((s) => (
                  <li key={s.id} className="flex items-start gap-2">
                    {s.state === "ok" ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                      : s.state === "error" ? <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
                      : <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-muted-foreground" />}
                    <span className="min-w-0 flex-1">
                      <span className="font-medium">{s.label}: </span>
                      <span className={s.state === "error" ? "text-destructive" : "text-muted-foreground"}>{s.detail}</span>
                    </span>
                  </li>
                ))}
              </ul>
              {testResult.outcome === "cors" && (
                <p className="mt-2 text-xs text-muted-foreground">
                  No servidor da API (FastAPI), autorize a origem <span className="font-mono">https://gestorroutiner.com</span> no CORSMiddleware
                  com os métodos GET, POST, DELETE, OPTIONS e os cabeçalhos Authorization e Content-Type.
                </p>
              )}
              {testResult.technical && (
                <p className="mt-2 break-words font-mono text-xs text-muted-foreground">Detalhe técnico: {testResult.technical}</p>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {(diag.data ?? testResult?.diagnostic) && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Diagnóstico do servidor</CardTitle>
            <CardDescription>Informações técnicas devolvidas por GET /diagnostico.</CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
              {Object.entries(diag.data ?? testResult?.diagnostic ?? {}).map(([k, v]) => (
                <div key={k} className="rounded-md border p-2">
                  <dt className="text-xs text-muted-foreground">{k}</dt>
                  <dd className="break-words font-medium">{typeof v === "object" && v !== null ? JSON.stringify(v) : String(v ?? "—")}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
