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

const SANDBOX_URL = "https://sandbox-api.spedy.com.br/v1";
const PROD_URL = "https://api.spedy.com.br/v1";

const IntegrationSpedy = () => {
  const { selectedCompany } = useClient();
  const { isDark, theme } = useClientThemeClasses();
  const { toast } = useToast();

  const [tenantId, setTenantId] = useState<string | null>(null);
  const [environment, setEnvironment] = useState<"sandbox" | "production">("sandbox");
  const [apiKeySandbox, setApiKeySandbox] = useState("");
  const [apiKeyProduction, setApiKeyProduction] = useState("");
  const [showSandbox, setShowSandbox] = useState(false);
  const [showProd, setShowProd] = useState(false);
  const [status, setStatus] = useState<"connected" | "disconnected" | "connecting">("disconnected");
  const [isLoading, setIsLoading] = useState(true);
  const [settingsId, setSettingsId] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      if (!selectedCompany?.id) return;
      setIsLoading(true);
      try {
        const { data: comp } = await supabase
          .from("companies").select("tenant_id").eq("id", selectedCompany.id).maybeSingle();
        const tid = comp?.tenant_id || null;
        setTenantId(tid);
        if (tid) {
          const { data } = await supabase
            .from("fiscal_settings")
            .select("id, spedy_api_key, spedy_api_key_sandbox, spedy_api_key_production, environment")
            .eq("tenant_id", tid).maybeSingle();
          if (data) {
            setSettingsId(data.id);
            const env = (data.environment as any) === "production" ? "production" : "sandbox";
            setEnvironment(env);
            // Backfill legacy single key into matching env slot
            const sandboxKey = (data as any).spedy_api_key_sandbox || (env === "sandbox" ? data.spedy_api_key : "") || "";
            const prodKey = (data as any).spedy_api_key_production || (env === "production" ? data.spedy_api_key : "") || "";
            setApiKeySandbox(sandboxKey);
            setApiKeyProduction(prodKey);
            const activeKey = env === "production" ? prodKey : sandboxKey;
            setStatus(activeKey ? "connected" : "disconnected");
          }
        }
      } finally {
        setIsLoading(false);
      }
    };
    load();
  }, [selectedCompany?.id]);

  const apiUrl = environment === "production" ? PROD_URL : SANDBOX_URL;
  const activeKey = environment === "production" ? apiKeyProduction : apiKeySandbox;

  const handleConnect = async () => {
    if (!activeKey.trim()) {
      toast({ title: `Informe a API Key da Spedy (${environment === "production" ? "Produção" : "Sandbox"})`, variant: "destructive" });
      return;
    }
    if (!tenantId) {
      toast({ title: "Empresa sem tenant configurado", variant: "destructive" });
      return;
    }
    setStatus("connecting");
    try {
      const payload: any = {
        tenant_id: tenantId,
        spedy_api_key_sandbox: apiKeySandbox.trim() || null,
        spedy_api_key_production: apiKeyProduction.trim() || null,
        // Keep legacy field in sync with the active env for older callers
        spedy_api_key: activeKey.trim(),
        environment,
      };
      if (settingsId) {
        const { error } = await supabase.from("fiscal_settings").update(payload).eq("id", settingsId);
        if (error) throw error;
      } else {
        const { data, error } = await supabase.from("fiscal_settings").insert(payload).select("id").single();
        if (error) throw error;
        setSettingsId(data.id);
      }

      // Test via existing spedy-api proxy (uses selected environment)
      const { data: res, error: invokeErr } = await supabase.functions.invoke("spedy-api", {
        body: { action: "/companies", method: "GET", companyId: selectedCompany!.id },
      });
      if (invokeErr) throw invokeErr;
      if (res?.error) throw new Error(res.error);

      setStatus("connected");
      toast({ title: "Spedy conectada", description: `Ambiente ${environment === "production" ? "Produção" : "Sandbox"} ativo.` });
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
            <Select value={environment} onValueChange={(v) => setEnvironment(v as any)}>
              <SelectTrigger className={cn(theme.inputBg, theme.border, theme.textPrimary)}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="sandbox">Sandbox (Teste)</SelectItem>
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
              API Key Sandbox
              {environment === "sandbox" && <Badge className="bg-amber-500/15 text-amber-600 border-amber-500/30 text-[10px]">Ativo</Badge>}
            </Label>
            <div className="relative">
              <Input
                type={showSandbox ? "text" : "password"}
                value={apiKeySandbox}
                onChange={(e) => setApiKeySandbox(e.target.value)}
                placeholder="Chave X-Api-Key de teste"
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
              API Key Produção
              {environment === "production" && <Badge className="bg-emerald-500/15 text-emerald-600 border-emerald-500/30 text-[10px]">Ativo</Badge>}
            </Label>
            <div className="relative">
              <Input
                type={showProd ? "text" : "password"}
                value={apiKeyProduction}
                onChange={(e) => setApiKeyProduction(e.target.value)}
                placeholder="Chave X-Api-Key de produção"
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
          Cada ambiente possui sua própria chave. Requisições usam a chave do ambiente selecionado como header <code>X-Api-Key</code>.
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
