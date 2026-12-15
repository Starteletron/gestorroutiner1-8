import { useState, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import CertificateCard from "@/components/fiscal/CertificateCard";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { CheckCircle2, XCircle, AlertCircle, Loader2, ShieldCheck, Building2, KeyRound, FileKey, Activity, Trash2 } from "lucide-react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { toast } from "sonner";

interface Props { companyId: string }

type Company = any;

export function FiscalEmissaoTab({ companyId }: Props) {
  const qc = useQueryClient();
  const [savingKey, setSavingKey] = useState<"sandbox" | "production" | null>(null);
  const [savingCompanyKey, setSavingCompanyKey] = useState<"sandbox" | "production" | null>(null);
  const [apiKeyProdInput, setApiKeyProdInput] = useState("");
  const [apiKeySandboxInput, setApiKeySandboxInput] = useState("");
  const [companyApiKeyProdInput, setCompanyApiKeyProdInput] = useState("");
  const [companyApiKeySandboxInput, setCompanyApiKeySandboxInput] = useState("");

  const [environment, setEnvironment] = useState<string>("sandbox");
  const [busy, setBusy] = useState<string | null>(null);
  const [nfceTokenId, setNfceTokenId] = useState("");
  const [nfceCsc, setNfceCsc] = useState("");
  const [nfceSerie, setNfceSerie] = useState("");
  const [savingNfce, setSavingNfce] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [testResult, setTestResult] = useState<{
    ready: boolean;
    reason: string;
    details?: Array<{ key: string; label: string; ok: boolean; help: string }>;
  } | null>(null);


  async function saveNfceCsc() {
    if (!nfceTokenId.trim() || !nfceCsc.trim()) return toast.error("Informe o Id Token e o CSC");
    setSavingNfce(true);
    try {
      const { error } = await (supabase as any).from("companies").update({
        nfce_token_id: nfceTokenId.trim(),
        nfce_csc: nfceCsc.trim(),
        nfce_serie: nfceSerie.trim() || null,
      }).eq("id", companyId);
      if (error) throw error;
      setNfceTokenId(""); setNfceCsc(""); setNfceSerie("");
      invalidate();
      const synced = await callAction("sync_nfce_settings");
      if (!synced?.ok) return;
      toast.success("Token NFC-e salvo e sincronizado na Spedy");
    } catch (e: any) { toast.error(e.message); } finally { setSavingNfce(false); }
  }

  const { data: company, isLoading, error: companyError } = useQuery({
    queryKey: ["fiscal-company", companyId],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("companies")
        .select("id, razao_social, cnpj, regime_tributario, spedy_company_id, spedy_environment, spedy_connected, spedy_api_url, spedy_last_sync_at, spedy_api_key_encrypted, spedy_api_key_sandbox_encrypted, spedy_api_key_production_encrypted, spedy_company_api_key_encrypted, spedy_company_api_key_sandbox_encrypted, spedy_company_api_key_production_encrypted, certificate_status, certificate_type, certificate_environment, certificate_valid_until, certificate_holder_name, certificate_document, certificate_uploaded_at, certificate_last_validation_at, certificate_message, fiscal_ready_to_issue, nfce_token_id, nfce_csc, nfce_serie")
        .eq("id", companyId)
        .maybeSingle();
      if (error) throw error;
      if (data) setEnvironment(data.spedy_environment || "sandbox");
      return data as Company;
    },
  });

  const { data: logs } = useQuery({
    queryKey: ["fiscal-logs", companyId],
    queryFn: async () => {
      const { data } = await (supabase as any)
        .from("company_fiscal_logs")
        .select("id, action, status, error_message, created_at")
        .eq("company_id", companyId)
        .order("created_at", { ascending: false })
        .limit(15);
      return data ?? [];
    },
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["fiscal-company", companyId] });
    qc.invalidateQueries({ queryKey: ["fiscal-logs", companyId] });
  };

  async function saveApiKey(env: "sandbox" | "production") {
    const value = env === "production" ? apiKeyProdInput.trim() : apiKeySandboxInput.trim();
    if (!value) return toast.error("Informe a chave da conta");
    setSavingKey(env);
    try {
      const { error } = await (supabase as any).rpc("set_company_spedy_api_key_env", { p_company_id: companyId, p_api_key: value, p_environment: env });
      if (error) throw error;
      await (supabase as any).from("companies").update({ spedy_environment: environment }).eq("id", companyId);
      if (env === "production") setApiKeyProdInput(""); else setApiKeySandboxInput("");
      toast.success(`Chave da conta (${env === "production" ? "Produção" : "Homologação"}) salva`);
      invalidate();
    } catch (e: any) { toast.error(e.message); } finally { setSavingKey(null); }
  }

  const [fetchingKey, setFetchingKey] = useState(false);
  async function fetchCompanyKeyFromSpedy() {
    setFetchingKey(true);
    // callAction já exibe o toast de sucesso/erro com a mensagem da função
    try { await callAction("fetch_company_key"); } finally { setFetchingKey(false); }
  }

  async function saveCompanyApiKey(env: "sandbox" | "production") {
    const value = env === "production" ? companyApiKeyProdInput.trim() : companyApiKeySandboxInput.trim();
    if (!value) return toast.error("Informe a chave desta empresa");
    if (value.includes("*")) return toast.error("A chave está mascarada. Cole a chave completa da empresa.");
    setSavingCompanyKey(env);
    try {
      const { error } = await (supabase as any).rpc("set_company_spedy_company_api_key_env", { p_company_id: companyId, p_api_key: value, p_environment: env });
      if (error) throw error;
      if (env === "production") setCompanyApiKeyProdInput(""); else setCompanyApiKeySandboxInput("");
      toast.success(`Chave desta empresa (${env === "production" ? "Produção" : "Homologação"}) salva`);
      invalidate();
    } catch (e: any) { toast.error(e.message); } finally { setSavingCompanyKey(null); }
  }


  async function callAction(action: string, extra?: Record<string, unknown>) {
    setBusy(action);
    try {
      if (company?.spedy_environment !== environment) {
        const { error: environmentError } = await (supabase as any)
          .from("companies")
          .update({ spedy_environment: environment })
          .eq("id", companyId);
        if (environmentError) throw environmentError;
      }
      let { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData?.session) {
        const refreshed = await supabase.auth.refreshSession();
        sessionData = refreshed.data as any;
      }
      const token = sessionData?.session?.access_token;
      if (!token) throw new Error("Sessão expirada. Faça login novamente para salvar/validar a chave da Spedy.");
      const { data, error } = await supabase.functions.invoke("spedy-company-config", {
        body: { action, company_id: companyId, ...extra },
        headers: { Authorization: `Bearer ${token}` },
      });

      if (error) {
        // Try to surface the Spedy detail returned in the function body (2xx wrapper hides non-2xx body sometimes)
        const ctx: any = (error as any)?.context;
        let detail: any = null;
        try { detail = ctx && typeof ctx.text === "function" ? JSON.parse(await ctx.text()) : null; } catch { /* ignore */ }
        const msg = detail?.message || detail?.error || error.message;
        const extraLines = [
          detail?.field ? `Campo: ${detail.field}` : null,
          Array.isArray(detail?.missing) && detail.missing.length ? `Faltando: ${detail.missing.join(", ")}` : null,
          detail?.status ? `HTTP ${detail.status}` : null,
        ].filter(Boolean).join(" • ");
        throw new Error(extraLines ? `${msg}\n${extraLines}` : msg);
      }
      if (data?.ok === false || data?.error) {
        const msg = data?.message || data?.error || "Falha na Spedy";
        const extraLines = [
          data?.field ? `Campo: ${data.field}` : null,
          Array.isArray(data?.missing) && data.missing.length ? `Faltando: ${data.missing.join(", ")}` : null,
          data?.status ? `HTTP ${data.status}` : null,
        ].filter(Boolean).join(" • ");
        throw new Error(extraLines ? `${msg}\n${extraLines}` : msg);
      }
      if (action === "test_config" || action === "sync_company") {
        setTestResult({ ready: !!data?.ready, reason: data?.reason ?? "", details: data?.details });
        if (data?.ready) toast.success("Configuração aprovada: empresa pronta para emitir");
        else toast.error(data?.reason || "Emissão bloqueada — veja o resultado do teste", { duration: 12000 });
      } else {
        toast.success("Operação concluída");
      }
      invalidate();
      return data;

    } catch (e: any) {
      toast.error(e?.message || "Falha na operação", { duration: 10000 });
    } finally { setBusy(null); }
  }


  if (isLoading) return <div className="p-8 text-center text-muted-foreground">Carregando...</div>;
  if (companyError) {
    return (
      <div className="p-8 text-center text-destructive">
        Falha ao carregar configuração fiscal: {(companyError as Error).message}
      </div>
    );
  }
  if (!company) return <div className="p-8 text-center text-muted-foreground">Empresa não encontrada.</div>;

  const hasKeyLegacy = !!company.spedy_api_key_encrypted;
  const hasKeyProd = !!company.spedy_api_key_production_encrypted || hasKeyLegacy;
  const hasKeySandbox = !!company.spedy_api_key_sandbox_encrypted || hasKeyLegacy;
  const hasSpedy = !!company.spedy_company_id;
  const hasCompanyKeyProd = !!company.spedy_company_api_key_production_encrypted || (company.spedy_environment === "production" && !!company.spedy_company_api_key_encrypted);
  const hasCompanyKeySandbox = !!company.spedy_company_api_key_sandbox_encrypted || (company.spedy_environment !== "production" && !!company.spedy_company_api_key_encrypted);
  const hasCompanyKey = company.spedy_environment === "production" ? hasCompanyKeyProd : hasCompanyKeySandbox;
  const activeEnv = company.spedy_environment === "production" ? "production" : "sandbox";
  const hasKey = activeEnv === "production" ? hasKeyProd : hasKeySandbox;
  const activeEnvLabel = activeEnv === "production" ? "Produção" : "Homologação";
  const certEnvRaw = company.certificate_environment as string | null;
  const certEnv = certEnvRaw ? (certEnvRaw === "production" ? "production" : "sandbox") : null;
  const certEnvLabel = certEnv ? (certEnv === "production" ? "Produção" : "Homologação") : null;
  const certEnvMismatch = !!certEnv && certEnv !== activeEnv;
  const certUploaded = (!!company.certificate_uploaded_at || company.certificate_status === "valido") && !certEnvMismatch;
  const certValid = company.certificate_status === "valido" && !certEnvMismatch && (!company.certificate_valid_until || new Date(company.certificate_valid_until) > new Date());
  const hasEnv = !!company.spedy_environment;
  const allOk = hasKey && hasSpedy && hasCompanyKey && certUploaded && certValid && hasEnv && company.spedy_connected;
  const ready = allOk;
  const pendingReason = !hasKey
    ? "Chave da conta pendente"
    : !company.spedy_connected
    ? "Conexão com Spedy pendente"
    : !hasSpedy
    ? "Empresa não criada na Spedy"
    : !hasCompanyKey
    ? "Empresa criada na Spedy, mas a chave desta empresa não foi salva. Recrie na Spedy ou cole a chave completa da empresa."
    : certEnvMismatch
    ? `Certificado foi enviado em ${certEnvLabel} — reenvie o .PFX no ambiente ${activeEnvLabel}`
    : !certUploaded
    ? "Certificado não enviado"
    : !certValid
    ? "Certificado inválido ou vencido"
    : !hasEnv
    ? "Ambiente não configurado"
    : "Empresa pronta para emitir";


  const envLabel = environment === "production" ? "Produção" : "Homologação";

  const statusPill = (ok: boolean, label: string) => (

    <div className="flex items-center gap-2 text-sm">
      {ok ? <CheckCircle2 className="h-4 w-4 text-emerald-500" /> : <XCircle className="h-4 w-4 text-muted-foreground" />}
      <span>{label}</span>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* CARD 1 - Integração Spedy */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><KeyRound className="h-5 w-5" /> Integração Spedy</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-3">
            <div>
              <Label className="text-xs text-muted-foreground">Status</Label>
              <div>
                <Badge className={company.spedy_connected ? "bg-emerald-600 hover:bg-emerald-600 text-white" : "bg-muted text-muted-foreground"}>
                  {company.spedy_connected ? "Conectado" : "Desconectado"}
                </Badge>
              </div>
              {!company.spedy_connected && (
                <p className="mt-1 text-xs text-muted-foreground">Salve a chave e clique em "Validar Conexão".</p>
              )}
            </div>
            <div>
              <Label className="text-xs text-muted-foreground">Ambiente</Label>
              <Select value={environment} onValueChange={setEnvironment}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="sandbox">Homologação (Teste)</SelectItem>
                  <SelectItem value="production">Produção</SelectItem>
                </SelectContent>
              </Select>
              <p className="mt-1 text-xs text-muted-foreground">
                {environment === "production"
                  ? "Use a chave gerada no painel da Spedy em Produção (api.spedy.com.br)."
                  : "Use a chave gerada no painel da Spedy em Sandbox (sandbox-api.spedy.com.br)."}
              </p>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground">URL</Label>
              <p className="text-sm font-mono truncate">{environment === "production" ? "https://api.spedy.com.br/v1" : "https://sandbox-api.spedy.com.br/v1"}</p>
            </div>
          </div>

          {company.spedy_environment && company.spedy_environment !== environment && (
            <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-600 dark:text-amber-300">
              Você mudou para {envLabel} — cole as chaves de {envLabel} e salve novamente.
            </div>
          )}

          <Separator />

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <Label>
                Chave da conta (escritório) — Produção
                {environment === "production" && <Badge variant="secondary" className="ml-2">Ativo</Badge>}
                {(company.spedy_api_key_production_encrypted || company.spedy_api_key_encrypted) && <Badge variant="outline" className="ml-2">••••••• configurada</Badge>}
              </Label>
              <div className="flex gap-2">
                <Input type="password" value={apiKeyProdInput} placeholder="Chave da conta gerada em Produção" onChange={(e) => setApiKeyProdInput(e.target.value)} />
                <Button onClick={() => saveApiKey("production")} disabled={savingKey !== null}>{savingKey === "production" ? <Loader2 className="h-4 w-4 animate-spin" /> : "Salvar"}</Button>
              </div>
            </div>
            <div>
              <Label>
                Chave da conta (escritório) — Homologação
                {environment !== "production" && <Badge variant="secondary" className="ml-2">Ativo</Badge>}
                {(company.spedy_api_key_sandbox_encrypted || company.spedy_api_key_encrypted) && <Badge variant="outline" className="ml-2">••••••• configurada</Badge>}
              </Label>
              <div className="flex gap-2">
                <Input type="password" value={apiKeySandboxInput} placeholder="Chave da conta gerada em Homologação (sandbox)" onChange={(e) => setApiKeySandboxInput(e.target.value)} />
                <Button onClick={() => saveApiKey("sandbox")} disabled={savingKey !== null}>{savingKey === "sandbox" ? <Loader2 className="h-4 w-4 animate-spin" /> : "Salvar"}</Button>
              </div>
            </div>
            <p className="md:col-span-2 -mt-2 text-xs text-muted-foreground">A Spedy emite uma chave de conta para cada ambiente (Perfil → Credenciais da API). O sistema usa automaticamente a chave do ambiente selecionado.</p>
            <div>
              <Label>
                Chave desta empresa (emissão) — Produção
                {environment === "production" && <Badge variant="secondary" className="ml-2">Ativo</Badge>}
                {hasCompanyKeyProd && <Badge variant="outline" className="ml-2">••••••• configurada</Badge>}
              </Label>
              <div className="flex gap-2">
                <Input type="password" value={companyApiKeyProdInput} placeholder={hasCompanyKeyProd ? "Digite para substituir" : "Cole a chave de Produção desta empresa"} onChange={(e) => setCompanyApiKeyProdInput(e.target.value)} />
                <Button onClick={() => saveCompanyApiKey("production")} disabled={savingCompanyKey !== null || fetchingKey}>{savingCompanyKey === "production" ? <Loader2 className="h-4 w-4 animate-spin" /> : "Salvar"}</Button>
              </div>
            </div>
            <div>
              <Label>
                Chave desta empresa (emissão) — Homologação
                {environment !== "production" && <Badge variant="secondary" className="ml-2">Ativo</Badge>}
                {hasCompanyKeySandbox && <Badge variant="outline" className="ml-2">••••••• configurada</Badge>}
              </Label>
              <div className="flex gap-2">
                <Input type="password" value={companyApiKeySandboxInput} placeholder={hasCompanyKeySandbox ? "Digite para substituir" : "Cole a chave de Homologação desta empresa"} onChange={(e) => setCompanyApiKeySandboxInput(e.target.value)} />
                <Button onClick={() => saveCompanyApiKey("sandbox")} disabled={savingCompanyKey !== null || fetchingKey}>{savingCompanyKey === "sandbox" ? <Loader2 className="h-4 w-4 animate-spin" /> : "Salvar"}</Button>
              </div>
            </div>
            <div className="md:col-span-2 flex flex-wrap items-center gap-2">
              <Button variant="outline" onClick={fetchCompanyKeyFromSpedy} disabled={!hasSpedy || fetchingKey || busy !== null} title={hasSpedy ? "Tenta obter a chave desta empresa diretamente da API da Spedy" : "Crie/vincule a empresa na Spedy primeiro"}>
                {fetchingKey ? <Loader2 className="h-4 w-4 animate-spin" /> : `Buscar na Spedy (${envLabel})`}
              </Button>
              <p className="text-xs text-muted-foreground md:flex-1">Cada ambiente tem sua própria chave de emissão. "Buscar na Spedy" preenche a chave do ambiente selecionado ({envLabel}); se vier mascarada, gere uma nova credencial no painel da Spedy (empresa › Perfil › Minha empresa › Credenciais da API) e cole aqui.</p>
            </div>

          </div>


          <div className="text-xs text-muted-foreground">Última sincronização: {company.spedy_last_sync_at ? new Date(company.spedy_last_sync_at).toLocaleString("pt-BR") : "—"}</div>

          <div className="flex flex-wrap gap-4">
            <div>
              <Button variant="outline" onClick={() => callAction("validate_connection")} disabled={!hasKey || busy !== null}>
                {busy === "validate_connection" ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null} Validar Conexão
              </Button>
              <p className="mt-1 text-xs text-muted-foreground">Testa separadamente a chave da conta e a chave de emissão no ambiente selecionado.</p>
            </div>
            <div>
              <Button variant="outline" onClick={() => callAction("sync_company")} disabled={busy !== null}>
                {busy === "sync_company" ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null} Sincronizar
              </Button>
              <p className="mt-1 text-xs text-muted-foreground">Atualiza os dados da empresa na Spedy.</p>
            </div>
          </div>

        </CardContent>
      </Card>

      {/* CARD 2 - Empresa na Spedy */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Building2 className="h-5 w-5" /> Empresa na Spedy</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {(() => {
            const regimeMap: Record<string, string> = {
              mei: "simplesNacionalMEI",
              simplesnacionalmei: "simplesNacionalMEI",
              simples: "simplesNacional",
              simplesnacional: "simplesNacional",
              simplesnacionalexcessosublimite: "simplesNacionalExcessoSublimite",
              simplesexcessosublimite: "simplesNacionalExcessoSublimite",
              excessosublimite: "simplesNacionalExcessoSublimite",
              lucropresumido: "regimeNormal",
              lucroreal: "regimeNormal",
              regimenormal: "regimeNormal",
            };
            const regimeLabelMap: Record<string, string> = {
              mei: "MEI",
              simples: "Simples Nacional",
              simples_excesso_sublimite: "Simples Nacional - Excesso Sublimite",
              lucro_presumido: "Lucro Presumido",
              lucro_real: "Lucro Real",
              regime_normal: "Regime Normal",
            };
            const raw = (company.regime_tributario || "").trim();
            const normalized = raw.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[\s_-]/g, "");
            const spedyValue = regimeMap[normalized] ?? null;
            const systemLabel = regimeLabelMap[raw] || raw || null;
            return (
              <div className="text-sm space-y-1">
                {hasSpedy && (
                  <>
                    <p><span className="text-muted-foreground">Company ID:</span> <span className="font-mono">{company.spedy_company_id}</span></p>
                    <p><span className="text-muted-foreground">Razão Social:</span> {company.razao_social}</p>
                    <p><span className="text-muted-foreground">CNPJ:</span> {company.cnpj}</p>
                  </>
                )}
                <p><span className="text-muted-foreground">Regime no sistema:</span> {systemLabel || <span className="italic text-muted-foreground">não definido</span>}</p>
                <p>
                  <span className="text-muted-foreground">Regime enviado para Spedy:</span>{" "}
                  {spedyValue ? (
                    <span className="font-mono">{spedyValue}</span>
                  ) : (
                    <span className="text-destructive">sem mapeamento válido — ajuste o regime no cadastro</span>
                  )}
                </p>
                {!hasSpedy && <p className="text-muted-foreground pt-1">A empresa ainda não foi criada na Spedy.</p>}
              </div>
            );
          })()}
          <Separator />
          <div className="space-y-3 rounded-md border border-border p-4">
            <Label className="flex items-center gap-2 text-sm font-semibold">
              <FileKey className="h-4 w-4" /> Token NFC-e da SEFAZ
              {company.nfce_token_id && company.nfce_csc && <Badge variant="outline">configurado</Badge>}
            </Label>
            <p className="text-xs text-muted-foreground">
              Preencha o Id Token (cIdToken) e o CSC gerados no portal da SEFAZ para liberar emissão de NFC-e.
              {company.nfce_token_id && <> Atual: Id Token <span className="font-mono">{company.nfce_token_id}</span>{company.nfce_serie ? ` • Série ${company.nfce_serie}` : ""}.</>}
            </p>
            <div className="grid gap-3 md:grid-cols-4">
              <div>
                <Label className="text-xs">Id Token SEFAZ (cIdToken)</Label>
                <Input value={nfceTokenId} onChange={(e) => setNfceTokenId(e.target.value)} placeholder="Ex.: 000001" />
              </div>
              <div className="md:col-span-2">
                <Label className="text-xs">CSC SEFAZ (Token NFC-e)</Label>
                <Input type="password" value={nfceCsc} onChange={(e) => setNfceCsc(e.target.value)} placeholder="Cole a chave CSC completa" />
              </div>
              <div>
                <Label className="text-xs">Série NFC-e</Label>
                <Input value={nfceSerie} onChange={(e) => setNfceSerie(e.target.value)} placeholder="Ex.: 1" />
              </div>
            </div>
            <Button size="sm" onClick={saveNfceCsc} disabled={savingNfce}>
              {savingNfce ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null} Salvar Token NFC-e
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => callAction("validate_company_data")} disabled={busy !== null}>
              {busy === "validate_company_data" ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null} Validar Dados
            </Button>
            <Button onClick={() => callAction("create_company")} disabled={!hasKey || busy !== null}>
              {busy === "create_company" ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              {hasSpedy ? "Recriar na Spedy" : "Criar Empresa na Spedy"}
            </Button>
            <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
              <AlertDialogTrigger asChild>
                <Button variant="destructive" disabled={!hasSpedy || !hasKey || busy !== null}>
                  {busy === "delete_company" ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Trash2 className="h-4 w-4 mr-2" />}
                  Excluir cadastro na Spedy
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Excluir cadastro na Spedy?</AlertDialogTitle>
                  <AlertDialogDescription>
                    O cadastro da empresa <strong>{company.razao_social}</strong> (ID {company.spedy_company_id}) será removido da Spedy.
                    A chave desta empresa e o vínculo local também serão apagados. Esta ação não pode ser desfeita.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancelar</AlertDialogCancel>
                  <AlertDialogAction
                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    onClick={async () => {
                      setConfirmDelete(false);
                      await callAction("delete_company");
                    }}
                  >
                    Excluir
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>

        </CardContent>
      </Card>

      {/* CARD 3 - Certificado Digital (componente compartilhado com NFS-e) */}
      <CertificateCard companyId={companyId} />

      {/* CARD 4 - Status Fiscal */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><ShieldCheck className="h-5 w-5" /> Status Fiscal</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {statusPill(hasKey, "Chave da conta configurada")}
          {statusPill(hasSpedy, "Empresa criada na Spedy")}
          {statusPill(testResult ? !!testResult.details?.find((d) => d.key === "company_api_key")?.ok : hasCompanyKey, "Chave desta empresa (emissão) válida")}
          {statusPill(testResult ? !!testResult.details?.find((d) => d.key === "certificate")?.ok : certValid, "Certificado A1 conferido na Spedy")}
          {statusPill(testResult ? !!testResult.details?.find((d) => d.key === "environment")?.ok : !!company.spedy_environment, "Ambiente configurado")}
          <Separator className="my-3" />
          <div className="flex items-center gap-2">
            {(testResult ? testResult.ready : ready) ? (
              <Badge className="bg-emerald-600 hover:bg-emerald-600"><CheckCircle2 className="h-3 w-3 mr-1" /> Empresa pronta para emitir</Badge>
            ) : (
              <Badge variant="destructive"><AlertCircle className="h-3 w-3 mr-1" /> {testResult ? "Emissão bloqueada" : pendingReason}</Badge>
            )}
          </div>
          {testResult && !testResult.ready && (
            <p className="text-xs text-muted-foreground">{testResult.reason}</p>
          )}
        </CardContent>
      </Card>

      {/* CARD 5 - Teste da Configuração */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Activity className="h-5 w-5" /> Teste da Configuração</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Faz a mesma checagem da emissão: conexão, chave da conta, chave desta empresa (conferindo o CNPJ na Spedy), certificado A1 e ambiente.
          </p>
          <Button onClick={() => callAction("test_config")} disabled={busy !== null}>
            {busy === "test_config" ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null} Testar Configuração
          </Button>

          {testResult && (
            <div className="rounded-lg border p-3 space-y-3">
              <div className="flex items-center gap-2">
                {testResult.ready ? (
                  <Badge className="bg-emerald-600 hover:bg-emerald-600"><CheckCircle2 className="h-3 w-3 mr-1" /> Pronta para emitir</Badge>
                ) : (
                  <Badge variant="destructive"><AlertCircle className="h-3 w-3 mr-1" /> Emissão bloqueada</Badge>
                )}
              </div>
              <div className="space-y-2">
                {(testResult.details ?? []).map((d) => (
                  <div key={d.key} className="flex items-start gap-2 text-sm">
                    {d.ok
                      ? <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0 text-emerald-500" />
                      : <XCircle className="h-4 w-4 mt-0.5 shrink-0 text-destructive" />}
                    <div>
                      <div className={d.ok ? "" : "font-medium text-destructive"}>{d.label}</div>
                      <p className="text-xs text-muted-foreground whitespace-pre-line">{d.help}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}


          {!!logs?.length && (
            <div className="mt-4">
              <Label className="text-xs text-muted-foreground">Histórico recente</Label>
              <div className="mt-2 space-y-1 max-h-64 overflow-y-auto">
                {logs.map((l: any) => (
                  <div key={l.id} className="flex items-center gap-2 text-xs border-b py-1">
                    <Badge variant={l.status === "success" ? "default" : l.status === "warning" ? "secondary" : "destructive"} className="text-[10px]">{l.status}</Badge>
                    <span className="font-mono">{l.action}</span>
                    {l.error_message && <span className="text-destructive truncate">— {l.error_message}</span>}
                    <span className="ml-auto text-muted-foreground">{new Date(l.created_at).toLocaleString("pt-BR")}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
