import { useState, useEffect } from "react";
import { useClient } from "@/contexts/ClientContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { Zap, Loader2, CheckCircle2, XCircle, Eye, EyeOff, Link2 } from "lucide-react";
import {
  saveOfficeSpedyKey,
  useOfficeSpedyCredentialsStatus,
  type SpedyEnv,
} from "@/hooks/useOfficeSpedyCredentials";

const SANDBOX_URL = "https://sandbox-api.spedy.com.br/v1";
const PROD_URL = "https://api.spedy.com.br/v1";

const IntegrationSpedy = () => {
  const { selectedCompany } = useClient();
  const { isDark, theme } = useClientThemeClasses();
  const { toast } = useToast();

  const [tenantId, setTenantId] = useState<string | null>(null);
  const [environment, setEnvironment] = useState<SpedyEnv>("sandbox");
  const [apiKeySandbox, setApiKeySandbox] = useState("");
  const [apiKeyProduction, setApiKeyProduction] = useState("");
  const [showSandbox, setShowSandbox] = useState(false);
  const [showProd, setShowProd] = useState(false);
  const [status, setStatus] = useState<"connected" | "disconnected" | "connecting">("disconnected");
  const [isLoading, setIsLoading] = useState(true);

  const { data: officeStatus = [], refetch: refetchStatus } = useOfficeSpedyCredentialsStatus(tenantId);

  useEffect(() => {
    const load = async () => {
      if (!selectedCompany?.id) return;
      setIsLoading(true);
      try {
        const { data: comp } = await supabase
          .from("companies").select("tenant_id, spedy_environment").eq("id", selectedCompany.id).maybeSingle();
        const tid = comp?.tenant_id || null;
        setTenantId(tid);
        setEnvironment(comp?.spedy_environment === "production" ? "production" : "sandbox");
      } finally {
        setIsLoading(false);
      }
    };
    load();
  }, [selectedCompany?.id]);

  useEffect(() => {
    if (!tenantId || officeStatus.length === 0) return;
    const active = officeStatus.find((s) => s.environment === environment);
    setStatus(active?.configured ? "connected" : "disconnected");
  }, [tenantId, officeStatus, environment]);

  const apiUrl = environment === "production" ? PROD_URL : SANDBOX_URL;
  const activeKey = environment === "production" ? apiKeyProduction : apiKeySandbox;
  const configured = (env: SpedyEnv) => !!officeStatus.find((s) => s.environment === env)?.configured;

  const handleConnect = async () => {
    if (!tenantId) {
      toast({ title: "Empresa sem escritório vinculado", variant: "destructive" });
      return;
    }
    if (!activeKey.trim()) {
      toast({
        title: `Informe a chave da conta Spedy (${environment === "production" ? "Produção" : "Homologação"})`,
        variant: "destructive",
      });
      return;
    }
    setStatus("connecting");
    try {
      await saveOfficeSpedyKey(tenantId, environment, activeKey);
      if (environment === "production") setApiKeyProduction("");
      else setApiKeySandbox("");

      // Testa a conexão pelo proxy da Spedy (usa o ambiente da empresa)
      const { data: res, error: invokeErr } = await supabase.functions.invoke("spedy-api", {
        body: { action: "/companies", method: "GET", companyId: selectedCompany!.id },
      });
      if (invokeErr) throw invokeErr;
      if (res?.error) throw new Error(res.error);

      await refetchStatus();
      setStatus("connected");
      toast({
        title: "Spedy conectada",
        description: `Chave da conta salva e ambiente ${environment === "production" ? "Produção" : "Homologação"} ativo.`,
      });
    } catch (e: any) {
      setStatus("disconnected");
      toast({ title: "Falha ao conectar à Spedy", description: e.message, variant: "destructive" });
    }
  };

  if (isLoading) {
    return (
      <Card className={cn("rounded-2xl flex items-center justify-center p-8", isDark ? "bg-[#0a0a0a] border-white/10" : "bg-white border-slate-200")}>
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </Card>
    );
  }

  return (
    <Card className={cn("rounded-2xl", isDark ? "bg-[#0a0a0a] border-white/10" : "bg-white border-slate-200")}>
      <CardHeader>
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div>
            <CardTitle className={cn("flex items-center gap-2 text-lg", theme.textPrimary)}>
              <Zap className="h-5 w-5 text-emerald-500" />
              Spedy API
            </CardTitle>
            <CardDescription className={theme.textSecondary}>
              Emissão automática de notas fiscais via Spedy ao concluir vendas no PDV.
            </CardDescription>
          </div>
          <Badge
            className={cn(
              "gap-1 text-xs",
              status === "connected"
                ? "bg-emerald-500/15 text-emerald-600 border-emerald-500/30"
                : status === "connecting"
                ? "bg-blue-500/15 text-blue-600 border-blue-500/30 animate-pulse"
                : "bg-red-500/15 text-red-600 border-red-500/30",
            )}
          >
            {status === "connected" ? (<><CheckCircle2 className="h-3 w-3" /> Conectado</>)
              : status === "connecting" ? (<><Loader2 className="h-3 w-3 animate-spin" /> Conectando...</>)
              : (<><XCircle className="h-3 w-3" /> Desconectado</>)}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label className={cn("text-sm font-medium", theme.textPrimary)}>Ambiente</Label>
            <Select value={environment} onValueChange={(v) => setEnvironment(v as SpedyEnv)}>
              <SelectTrigger className={cn(theme.inputBg, theme.border, theme.textPrimary)}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="sandbox">Homologação (Teste)</SelectItem>
                <SelectItem value="production">Produção</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label className={cn("text-sm font-medium", theme.textPrimary)}>URL da API</Label>
            <Input value={apiUrl} readOnly className={cn(theme.inputBg, theme.border, theme.textPrimary, "opacity-80")} />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label className={cn("text-sm font-medium flex items-center gap-2", theme.textPrimary)}>
              Chave da conta — Homologação
              {environment === "sandbox" && <Badge className="bg-amber-500/15 text-amber-600 border-amber-500/30 text-[10px]">Ativo</Badge>}
              {configured("sandbox") && <Badge variant="outline" className="text-[10px]">Configurada</Badge>}
            </Label>
            <div className="relative">
              <Input
                type={showSandbox ? "text" : "password"}
                value={apiKeySandbox}
                onChange={(e) => setApiKeySandbox(e.target.value)}
                placeholder={configured("sandbox") ? "Digite uma nova chave para substituir" : "Chave da conta de homologação"}
                className={cn("pr-10", theme.inputBg, theme.border, theme.textPrimary)}
              />
              <Button
                type="button" variant="ghost" size="icon"
                className="absolute right-1 top-1/2 -translate-y-1/2 h-7 w-7"
                onClick={() => setShowSandbox(!showSandbox)}
              >
                {showSandbox ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </Button>
            </div>
          </div>
          <div className="space-y-2">
            <Label className={cn("text-sm font-medium flex items-center gap-2", theme.textPrimary)}>
              Chave da conta — Produção
              {environment === "production" && <Badge className="bg-emerald-500/15 text-emerald-600 border-emerald-500/30 text-[10px]">Ativo</Badge>}
              {configured("production") && <Badge variant="outline" className="text-[10px]">Configurada</Badge>}
            </Label>
            <div className="relative">
              <Input
                type={showProd ? "text" : "password"}
                value={apiKeyProduction}
                onChange={(e) => setApiKeyProduction(e.target.value)}
                placeholder={configured("production") ? "Digite uma nova chave para substituir" : "Chave da conta de produção"}
                className={cn("pr-10", theme.inputBg, theme.border, theme.textPrimary)}
              />
              <Button
                type="button" variant="ghost" size="icon"
                className="absolute right-1 top-1/2 -translate-y-1/2 h-7 w-7"
                onClick={() => setShowProd(!showProd)}
              >
                {showProd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </Button>
            </div>
          </div>
        </div>
        <p className={cn("text-xs", theme.textSecondary)}>
          A chave da conta é do escritório (vale para todas as empresas) e fica criptografada. Cada ambiente tem a sua:
          gere em Perfil › Credenciais da API no painel da Spedy. Requisições usam a chave do ambiente selecionado como
          header <code>X-Api-Key</code>.
        </p>

        <div className="flex flex-wrap gap-2 pt-2">
          <Button
            onClick={handleConnect}
            disabled={status === "connecting" || !activeKey.trim()}
            className="gap-2 bg-gradient-to-r from-emerald-600 to-emerald-500 text-white hover:from-emerald-700 hover:to-emerald-600"
          >
            {status === "connecting" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}
            {status === "connecting" ? "Conectando..." : status === "connected" ? "Salvar e Reconectar" : "Salvar e Conectar"}
          </Button>
        </div>

      </CardContent>
    </Card>
  );
};

export default IntegrationSpedy;
