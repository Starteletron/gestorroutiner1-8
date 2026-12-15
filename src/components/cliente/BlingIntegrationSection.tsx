import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useLanguage } from "@/contexts/LanguageContext";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { Link2, Unlink, Loader2, CheckCircle2, XCircle, Zap, Eye, EyeOff, ExternalLink, KeyRound } from "lucide-react";

const BlingIntegrationSection = () => {
  const { selectedCompany } = useClient();
  const { isDark, theme } = useClientThemeClasses();
  const { t } = useLanguage();
  const { toast } = useToast();

  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [showSecret, setShowSecret] = useState(false);
  const [isActive, setIsActive] = useState(false);
  const [hasToken, setHasToken] = useState(false);
  const [lastTestStatus, setLastTestStatus] = useState<string | null>(null);
  const [lastTestAt, setLastTestAt] = useState<string | null>(null);
  const [isTesting, setIsTesting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isAuthorizing, setIsAuthorizing] = useState(false);
  const [authCode, setAuthCode] = useState("");
  const [showAuthCodeInput, setShowAuthCodeInput] = useState(false);
  const [loaded, setLoaded] = useState(false);

  // Auto-capture OAuth code from URL redirect
  useEffect(() => {
    const url = new URL(window.location.href);
    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");
    if (code) {
      setAuthCode(code);
      setShowAuthCodeInput(true);
      // Clean URL
      url.searchParams.delete("code");
      url.searchParams.delete("state");
      window.history.replaceState({}, "", url.pathname + url.search);
      // Auto-exchange if company matches
      if (state && selectedCompany?.id && state === selectedCompany.id) {
        (async () => {
          setIsAuthorizing(true);
          try {
            const { data, error } = await supabase.functions.invoke("bling-api", {
              body: { action: "authorize", company_id: selectedCompany.id, auth_code: code },
            });
            if (error) throw error;
            if (data?.success) {
              setHasToken(true);
              setShowAuthCodeInput(false);
              setAuthCode("");
              toast({ title: "✅ OAuth Concluído!", description: "Token obtido com sucesso!" });
            } else {
              toast({ title: "Erro OAuth", description: data?.error || "Falha ao trocar código.", variant: "destructive" });
            }
          } catch (err: any) {
            toast({ title: "Erro", description: err.message, variant: "destructive" });
          } finally {
            setIsAuthorizing(false);
          }
        })();
      }
    }
  }, [selectedCompany?.id]);

  useEffect(() => {
    if (!selectedCompany?.id) return;
    setLoaded(false);

    supabase
      .from("bling_integrations")
      .select("client_id, client_secret, is_active, last_test_status, last_test_at, access_token")
      .eq("company_id", selectedCompany.id)
      .maybeSingle()
      .then(({ data }) => {
        if (data) {
          setClientId(data.client_id || "");
          setClientSecret(data.client_secret || "");
          setIsActive(data.is_active || false);
          setHasToken(!!data.access_token);
          setLastTestStatus(data.last_test_status);
          setLastTestAt(data.last_test_at);
        } else {
          setClientId("");
          setClientSecret("");
          setIsActive(false);
          setHasToken(false);
          setLastTestStatus(null);
          setLastTestAt(null);
        }
        setLoaded(true);
      });
  }, [selectedCompany?.id]);

  const handleTest = async () => {
    if (!clientId || !clientSecret) {
      toast({ title: t.error || "Erro", description: t.blingFillCredentials || "Preencha o Client ID e Client Secret.", variant: "destructive" });
      return;
    }
    setIsTesting(true);
    try {
      const { data, error } = await supabase.functions.invoke("bling-api", {
        body: { action: "test", company_id: selectedCompany?.id, client_id: clientId, client_secret: clientSecret },
      });
      if (error) throw error;
      if (data?.success) {
        setIsActive(true);
        setLastTestStatus("success");
        setLastTestAt(new Date().toISOString());
        toast({ title: "✅ Bling", description: data.message });
      } else {
        setIsActive(false);
        setLastTestStatus("error");
        setLastTestAt(new Date().toISOString());
        toast({ title: "❌ Bling", description: data?.error || t.blingTestFailed || "Falha na conexão.", variant: "destructive" });
      }
    } catch (err: any) {
      setLastTestStatus("error");
      toast({ title: t.error || "Erro", description: err.message, variant: "destructive" });
    } finally {
      setIsTesting(false);
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const { data, error } = await supabase.functions.invoke("bling-api", {
        body: { action: "save", company_id: selectedCompany?.id, client_id: clientId, client_secret: clientSecret },
      });
      if (error) throw error;
      toast({ title: t.save, description: data?.message || t.blingCredentialsSaved || "Credenciais salvas." });
    } catch (err: any) {
      toast({ title: t.error || "Erro", description: err.message, variant: "destructive" });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDisconnect = async () => {
    try {
      await supabase.functions.invoke("bling-api", {
        body: { action: "disconnect", company_id: selectedCompany?.id },
      });
      setIsActive(false);
      setHasToken(false);
      setLastTestStatus(null);
      setShowAuthCodeInput(false);
      setAuthCode("");
      toast({ title: "Bling", description: t.blingDisconnected || "Integração desconectada." });
    } catch (err: any) {
      toast({ title: t.error || "Erro", description: err.message, variant: "destructive" });
    }
  };

  const openBlingAuth = useCallback(() => {
    if (!clientId) {
      toast({ title: "Erro", description: "Salve o Client ID antes de autorizar.", variant: "destructive" });
      return;
    }
    const redirectUri = window.location.origin + "/cliente/pdv/configuracoes";
    const authUrl = `https://www.bling.com.br/Api/v3/oauth/authorize?response_type=code&client_id=${encodeURIComponent(clientId)}&redirect_uri=${encodeURIComponent(redirectUri)}&state=${selectedCompany?.id || ""}`;
    // Redirect in same window so code comes back to this page automatically
    window.location.href = authUrl;
  }, [clientId, selectedCompany?.id, toast]);

  const handleExchangeCode = async () => {
    if (!authCode.trim()) {
      toast({ title: "Erro", description: "Cole o código de autorização recebido do Bling.", variant: "destructive" });
      return;
    }
    setIsAuthorizing(true);
    try {
      const { data, error } = await supabase.functions.invoke("bling-api", {
        body: {
          action: "authorize",
          company_id: selectedCompany?.id,
          auth_code: authCode.trim(),
        },
      });
      if (error) throw error;
      if (data?.success) {
        setHasToken(true);
        setShowAuthCodeInput(false);
        setAuthCode("");
        toast({ title: "✅ OAuth Concluído!", description: "Token obtido com sucesso! Agora você pode emitir NF-e e carregar clientes do Bling." });
      } else {
        toast({ title: "Erro OAuth", description: data?.error || "Falha ao trocar código por token.", variant: "destructive" });
      }
    } catch (err: any) {
      toast({ title: "Erro", description: err.message, variant: "destructive" });
    } finally {
      setIsAuthorizing(false);
    }
  };

  if (!loaded) return null;

  return (
    <Card className={cn("rounded-2xl", isDark ? "bg-[#0a0a0a] border-white/10" : "bg-white border-slate-200")}>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className={cn("flex items-center gap-2 text-lg", theme.textPrimary)}>
              <Zap className="h-5 w-5 text-amber-500" />
              {t.blingIntegration || "Integração Bling"}
            </CardTitle>
            <CardDescription className={theme.textSecondary}>
              {t.blingIntegrationDesc || "Configure a API do Bling para emissão de notas fiscais."}
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            {hasToken && (
              <Badge className="gap-1 text-xs bg-emerald-500/15 text-emerald-600 border-emerald-500/30">
                <KeyRound className="h-3 w-3" /> OAuth OK
              </Badge>
            )}
            {lastTestStatus && (
              <Badge
                variant={lastTestStatus === "success" ? "default" : "destructive"}
                className={cn(
                  "gap-1 text-xs",
                  lastTestStatus === "success"
                    ? "bg-emerald-500/15 text-emerald-600 border-emerald-500/30"
                    : "bg-red-500/15 text-red-600 border-red-500/30"
                )}
              >
                {lastTestStatus === "success" ? (
                  <><CheckCircle2 className="h-3 w-3" /> {t.connected || "Conectado"}</>
                ) : (
                  <><XCircle className="h-3 w-3" /> {t.disconnected || "Desconectado"}</>
                )}
              </Badge>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label className={cn("text-sm font-medium", theme.textPrimary)}>Client ID</Label>
          <Input
            value={clientId}
            onChange={(e) => setClientId(e.target.value)}
            placeholder="Cole o Client ID do Bling"
            className={cn(theme.inputBg, theme.border, theme.textPrimary)}
          />
        </div>

        <div className="space-y-2">
          <Label className={cn("text-sm font-medium", theme.textPrimary)}>Client Secret</Label>
          <div className="relative">
            <Input
              type={showSecret ? "text" : "password"}
              value={clientSecret}
              onChange={(e) => setClientSecret(e.target.value)}
              placeholder="Cole o Client Secret do Bling"
              className={cn("pr-10", theme.inputBg, theme.border, theme.textPrimary)}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="absolute right-1 top-1/2 -translate-y-1/2 h-7 w-7"
              onClick={() => setShowSecret(!showSecret)}
            >
              {showSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </Button>
          </div>
        </div>

        {lastTestAt && lastTestStatus === "success" && (
          <p className={cn("text-xs", theme.textSecondary)}>
            {t.lastTest || "Último teste"}: {new Date(lastTestAt).toLocaleString()}
          </p>
        )}

        {/* OAuth Authorization Section */}
        {isActive && !hasToken && (
          <div className={cn("p-4 rounded-lg border space-y-3", isDark ? "bg-amber-950/20 border-amber-500/20" : "bg-amber-50 border-amber-200")}>
            <div className="flex items-start gap-2">
              <KeyRound className="h-4 w-4 text-amber-500 mt-0.5 shrink-0" />
              <div className="space-y-1">
                <p className={cn("text-sm font-medium", theme.textPrimary)}>Autorização OAuth Pendente</p>
                <p className={cn("text-xs", theme.textSecondary)}>
                  As credenciais foram validadas. Agora é necessário autorizar o acesso via OAuth para que o sistema possa acessar dados do Bling (clientes, NF-e, etc).
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <Button
                onClick={openBlingAuth}
                className="gap-2 bg-gradient-to-r from-blue-500 to-blue-600 text-white hover:from-blue-600 hover:to-blue-700 w-full"
              >
                <ExternalLink className="h-4 w-4" />
                Abrir Autorização Bling
              </Button>

              {showAuthCodeInput && (
                <div className="space-y-2">
                  <p className={cn("text-xs", theme.textSecondary)}>
                    Após autorizar no Bling, você será redirecionado com um código na URL. Cole o parâmetro <code className="bg-muted px-1 rounded">code</code> da URL abaixo:
                  </p>
                  <div className="flex gap-2">
                    <Input
                      value={authCode}
                      onChange={(e) => setAuthCode(e.target.value)}
                      placeholder="Cole o código de autorização aqui..."
                      className={cn("flex-1", theme.inputBg, theme.border, theme.textPrimary)}
                    />
                    <Button
                      onClick={handleExchangeCode}
                      disabled={isAuthorizing || !authCode.trim()}
                      className="gap-2 shrink-0"
                    >
                      {isAuthorizing ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
                      Trocar Token
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {isActive && hasToken && (
          <div className={cn("p-3 rounded-lg border flex items-center gap-2", isDark ? "bg-emerald-950/20 border-emerald-500/20" : "bg-emerald-50 border-emerald-200")}>
            <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
            <p className={cn("text-xs", theme.textSecondary)}>
              OAuth concluído com sucesso. O sistema pode acessar clientes e emitir NF-e via Bling.
            </p>
          </div>
        )}

        <div className="flex flex-wrap gap-2 pt-2">
          <Button
            onClick={handleTest}
            disabled={isTesting || !clientId || !clientSecret}
            className="gap-2 bg-gradient-to-r from-amber-500 to-orange-500 text-white hover:from-amber-600 hover:to-orange-600"
          >
            {isTesting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}
            {isTesting ? (t.testing || "Testando...") : (t.testConnection || "Testar Conexão")}
          </Button>

          <Button
            onClick={handleSave}
            disabled={isSaving}
            variant="outline"
            className={cn("gap-2", isDark ? "border-white/20 text-slate-300 hover:bg-white/5" : "")}
          >
            {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {t.saveCredentials || "Salvar Credenciais"}
          </Button>

          {isActive && (
            <Button
              onClick={handleDisconnect}
              variant="ghost"
              className="gap-2 text-red-500 hover:text-red-600 hover:bg-red-500/10"
            >
              <Unlink className="h-4 w-4" />
              {t.disconnect || "Desconectar"}
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
};

export default BlingIntegrationSection;
