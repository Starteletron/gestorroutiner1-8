import { useState, useEffect } from "react";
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
import { Zap, Loader2, CheckCircle2, XCircle, Eye, EyeOff, Link2, Unlink } from "lucide-react";
import { waveERPService } from "@/services/waveerp";

const IntegrationWaveERP = () => {
  const { selectedCompany } = useClient();
  const { isDark, theme } = useClientThemeClasses();
  const { t } = useLanguage();
  const { toast } = useToast();

  const [serverUrl, setServerUrl] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [status, setStatus] = useState<"connected" | "disconnected" | "connecting">("disconnected");
  const [isLoading, setIsLoading] = useState(true);
  const [isConnecting, setIsConnecting] = useState(false);

  useEffect(() => {
    const loadIntegration = async () => {
      if (!selectedCompany?.id) return;
      try {
        const data = await waveERPService.getIntegration(selectedCompany.id);
        if (data) {
          setServerUrl(data.server_url || "");
          setUsername(data.wave_username || "");
          const pwd = await waveERPService.getPassword(selectedCompany.id);
          setPassword(pwd);
          setStatus(data.connection_status as any || "disconnected");
          
          // If it was connected, verify current status with the external backend
          if (data.connection_status === "connected" && data.server_url) {
             checkCurrentStatus(data.server_url);
          }
        }
      } catch (error: any) {
        console.error("Error loading WaveERP integration:", error);
      } finally {
        setIsLoading(false);
      }
    };

    loadIntegration();
  }, [selectedCompany?.id]);

  const checkCurrentStatus = async (url: string) => {
    if (!selectedCompany?.id) return;
    try {
      const result = await waveERPService.getStatus(url, selectedCompany.id);
      if (result.status === "connected") {
        setStatus("connected");
      } else {
        setStatus("disconnected");
        updateLocalStatus("disconnected");
      }
    } catch (error) {
      console.error("Error checking WaveERP status:", error);
      setStatus("disconnected");
    }
  };

  const updateLocalStatus = async (newStatus: "connected" | "disconnected") => {
    if (!selectedCompany?.id) return;
    try {
      await waveERPService.saveIntegration(selectedCompany.id, {
        connection_status: newStatus,
        last_connected_at: newStatus === "connected" ? new Date().toISOString() : undefined
      });
    } catch (error) {
      console.error("Error updating local connection status:", error);
    }
  };

  const handleConnect = async () => {
    if (!serverUrl || !username || !password) {
      toast({
        title: "Campos obrigatórios",
        description: "Por favor, preencha a URL, usuário e senha.",
        variant: "destructive",
      });
      return;
    }

    setIsConnecting(true);
    setStatus("connecting");
    
    try {
      // 1. Save credentials first
      await waveERPService.saveIntegration(selectedCompany!.id, {
        server_url: serverUrl,
        wave_username: username,
        wave_password: password,
      });

      // 2. Call external API
      const result = await waveERPService.connect(serverUrl, selectedCompany!.id, username, password);
      
      if (result.success && result.status === "connected") {
        setStatus("connected");
        await updateLocalStatus("connected");
        toast({
          title: "WaveERP conectado com sucesso",
          description: "A integração está ativa.",
        });
      } else {
        throw new Error(result.error || "Falha ao conectar");
      }
    } catch (error: any) {
      setStatus("disconnected");
      toast({
        title: "Falha ao conectar ao servidor WaveERP",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setIsConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    if (!serverUrl || !selectedCompany?.id) return;
    
    try {
      await waveERPService.disconnect(serverUrl, selectedCompany.id);
      setStatus("disconnected");
      await updateLocalStatus("disconnected");
      toast({
        title: "WaveERP desconectado",
        description: "A sessão foi encerrada.",
      });
    } catch (error: any) {
      toast({
        title: "Erro ao desconectar",
        description: error.message,
        variant: "destructive",
      });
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
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className={cn("flex items-center gap-2 text-lg", theme.textPrimary)}>
              <Zap className="h-5 w-5 text-[#5b9bd5]" />
              WaveERP Automation
            </CardTitle>
            <CardDescription className={theme.textSecondary}>
              Conecte sua conta WaveERP para automações de notas, produtos e clientes.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Badge
              variant={status === "connected" ? "default" : status === "connecting" ? "outline" : "destructive"}
              className={cn(
                "gap-1 text-xs",
                status === "connected"
                  ? "bg-emerald-500/15 text-emerald-600 border-emerald-500/30"
                  : status === "connecting"
                  ? "bg-blue-500/15 text-blue-600 border-blue-500/30 animate-pulse"
                  : "bg-red-500/15 text-red-600 border-red-500/30"
              )}
            >
              {status === "connected" ? (
                <><CheckCircle2 className="h-3 w-3" /> Conectado</>
              ) : status === "connecting" ? (
                <><Loader2 className="h-3 w-3 animate-spin" /> Conectando...</>
              ) : (
                <><XCircle className="h-3 w-3" /> Desconectado</>
              )}
            </Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label className={cn("text-sm font-medium", theme.textPrimary)}>URL do servidor</Label>
          <Input
            value={serverUrl}
            onChange={(e) => setServerUrl(e.target.value)}
            placeholder="Ex: http://187.77.56.100:8000"
            className={cn(theme.inputBg, theme.border, theme.textPrimary)}
            disabled={status === "connected" || isConnecting}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label className={cn("text-sm font-medium", theme.textPrimary)}>Usuário WaveERP</Label>
            <Input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="E-mail de acesso"
              className={cn(theme.inputBg, theme.border, theme.textPrimary)}
              disabled={status === "connected" || isConnecting}
            />
          </div>

          <div className="space-y-2">
            <Label className={cn("text-sm font-medium", theme.textPrimary)}>Senha WaveERP</Label>
            <div className="relative">
              <Input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Sua senha"
                className={cn("pr-10", theme.inputBg, theme.border, theme.textPrimary)}
                disabled={status === "connected" || isConnecting}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="absolute right-1 top-1/2 -translate-y-1/2 h-7 w-7"
                onClick={() => setShowPassword(!showPassword)}
                disabled={isConnecting}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </Button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 pt-2">
          {status !== "connected" ? (
            <Button
              onClick={handleConnect}
              disabled={isConnecting || !serverUrl || !username || !password}
              className="gap-2 bg-gradient-to-r from-[#1e3a5f] to-[#2a4f7f] text-white hover:from-[#1a3355] hover:to-[#254570]"
            >
              {isConnecting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}
              {isConnecting ? "Conectando ao WaveERP..." : "Conectar"}
            </Button>
          ) : (
            <Button
              onClick={handleDisconnect}
              variant="outline"
              className="gap-2 text-red-500 border-red-200 hover:bg-red-50 hover:text-red-600"
            >
              <Unlink className="h-4 w-4" />
              Desconectar
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
};

export default IntegrationWaveERP;
