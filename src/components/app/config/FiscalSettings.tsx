import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Loader2, Globe, Shield, AlertTriangle, Eye, EyeOff, Webhook, Package, Store } from "lucide-react";
import { toast } from "sonner";

export function FiscalSettings({ tenantId }: { tenantId: string }) {
  const queryClient = useQueryClient();
  const [showApiKey, setShowApiKey] = useState(false);
  const [showCsc, setShowCsc] = useState(false);
  const [registeringWebhook, setRegisteringWebhook] = useState(false);

  const [formData, setFormData] = useState({
    environment: "sandbox",
    spedy_api_key: "",
    default_federal_service_code: "",
    default_city_service_code: "",
    default_taxation_type: "taxationInMunicipality",
    default_iss_rate: "0.05",
    auto_send_email: true,
    // NF-e
    nfe_serie: "1",
    nfe_proximo_numero: "",
    default_cfop_interno: "5102",
    default_cfop_interestadual: "6102",
    default_icms_origin: "0",
    default_icms_cst: "",
    default_icms_csosn: "400",
    default_pis_cst: "7",
    default_cofins_cst: "7",
    // NFC-e
    nfce_serie: "1",
    nfce_token_id: "",
    nfce_csc: "",
  });

  const { data: settings, isLoading } = useQuery({
    queryKey: ["fiscal-settings", tenantId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("fiscal_settings").select("*").eq("tenant_id", tenantId).maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!tenantId,
  });

  useEffect(() => {
    if (settings) {
      setFormData({
        environment: settings.environment || "sandbox",
        spedy_api_key: settings.spedy_api_key || "",
        default_federal_service_code: settings.default_federal_service_code || "",
        default_city_service_code: settings.default_city_service_code || "",
        default_taxation_type: settings.default_taxation_type || "taxationInMunicipality",
        default_iss_rate: settings.default_iss_rate?.toString() || "0.05",
        auto_send_email: settings.auto_send_email ?? true,
        nfe_serie: settings.nfe_serie || "1",
        nfe_proximo_numero: settings.nfe_proximo_numero?.toString() || "",
        default_cfop_interno: settings.default_cfop_interno || "5102",
        default_cfop_interestadual: settings.default_cfop_interestadual || "6102",
        default_icms_origin: settings.default_icms_origin?.toString() || "0",
        default_icms_cst: settings.default_icms_cst || "",
        default_icms_csosn: settings.default_icms_csosn || "400",
        default_pis_cst: settings.default_pis_cst || "7",
        default_cofins_cst: settings.default_cofins_cst || "7",
        nfce_serie: settings.nfce_serie || "1",
        nfce_token_id: settings.nfce_token_id || "",
        nfce_csc: settings.nfce_csc || "",
      });
    }
  }, [settings]);

  const registerWebhook = async () => {
    setRegisteringWebhook(true);
    try {
      const { data, error } = await supabase.functions.invoke("spedy-register-webhook", {
        body: { tenant_id: tenantId },
      });
      if (error) throw error;
      toast.success(`Webhook ${data?.action === "created" ? "criado" : "ativado"} com sucesso!`);
      queryClient.invalidateQueries({ queryKey: ["fiscal-settings", tenantId] });
    } catch (err: any) {
      toast.error("Erro ao registrar webhook: " + (err.message || "desconhecido"));
    } finally {
      setRegisteringWebhook(false);
    }
  };

  const saveMutation = useMutation({
    mutationFn: async (newData: typeof formData) => {
      const payload: any = {
        ...newData,
        tenant_id: tenantId,
        default_iss_rate: parseFloat(newData.default_iss_rate),
        default_icms_origin: parseInt(newData.default_icms_origin) || 0,
        nfe_proximo_numero: newData.nfe_proximo_numero ? parseInt(newData.nfe_proximo_numero) : null,
      };
      if (settings?.id) {
        const { error } = await supabase.from("fiscal_settings").update(payload).eq("id", settings.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("fiscal_settings").insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: async () => {
      queryClient.invalidateQueries({ queryKey: ["fiscal-settings", tenantId] });
      toast.success("Configurações fiscais salvas!");
      // Auto-register webhook on save when API key is present
      if (formData.spedy_api_key) {
        await registerWebhook();
      }
    },
    onError: (error: any) => toast.error("Erro ao salvar: " + error.message),
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shield className="h-5 w-5" />
            Integração Spedy
          </CardTitle>
          <CardDescription>
            Credenciais e ambiente da API Spedy. O webhook é registrado automaticamente ao salvar.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label>Ambiente</Label>
              <Select value={formData.environment} onValueChange={(v) => setFormData({ ...formData, environment: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="sandbox">Homologação (Teste)</SelectItem>
                  <SelectItem value="production">Produção</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Chave da API (X-Api-Key)</Label>
              <div className="relative">
                <Input
                  type={showApiKey ? "text" : "password"}
                  placeholder="Insira sua chave da Spedy"
                  value={formData.spedy_api_key}
                  onChange={(e) => setFormData({ ...formData, spedy_api_key: e.target.value })}
                />
                <button type="button" className="absolute right-3 top-1/2 -translate-y-1/2"
                  onClick={() => setShowApiKey(!showApiKey)}>
                  {showApiKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={registerWebhook}
              disabled={!formData.spedy_api_key || registeringWebhook}>
              {registeringWebhook ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Webhook className="h-4 w-4 mr-2" />}
              {settings?.webhook_id_spedy ? "Reativar Webhook" : "Registrar Webhook"}
            </Button>
            {settings?.webhook_id_spedy && (
              <span className="text-xs text-muted-foreground">Webhook ativo: {settings.webhook_id_spedy.substring(0, 8)}…</span>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Globe className="h-5 w-5" />
            Padrões NFS-e (Serviço)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label>Código Federal (LC 116)</Label>
              <Input placeholder="Ex: 1.07" value={formData.default_federal_service_code}
                onChange={(e) => setFormData({ ...formData, default_federal_service_code: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Código Municipal</Label>
              <Input placeholder="Ex: 0107" value={formData.default_city_service_code}
                onChange={(e) => setFormData({ ...formData, default_city_service_code: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Tipo de Tributação</Label>
              <Select value={formData.default_taxation_type} onValueChange={(v) => setFormData({ ...formData, default_taxation_type: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="taxationInMunicipality">No município</SelectItem>
                  <SelectItem value="taxationOutsideMunicipality">Fora do município</SelectItem>
                  <SelectItem value="exemption">Isenção</SelectItem>
                  <SelectItem value="exportation">Exportação</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Alíquota ISS (%)</Label>
              <Input type="number" step="0.01"
                value={parseFloat(formData.default_iss_rate) * 100}
                onChange={(e) => setFormData({ ...formData, default_iss_rate: (parseFloat(e.target.value) / 100).toString() })} />
            </div>
          </div>
          <div className="flex items-center justify-between pt-2">
            <div>
              <Label>Enviar e-mail automaticamente</Label>
              <p className="text-xs text-muted-foreground">Enviar nota por e-mail ao cliente após autorização.</p>
            </div>
            <Switch checked={formData.auto_send_email}
              onCheckedChange={(checked) => setFormData({ ...formData, auto_send_email: checked })} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Package className="h-5 w-5" />
            Padrões NF-e (Produto)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-3">
            <div className="space-y-2">
              <Label>Série</Label>
              <Input value={formData.nfe_serie} onChange={(e) => setFormData({ ...formData, nfe_serie: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Próximo Número</Label>
              <Input type="number" value={formData.nfe_proximo_numero}
                onChange={(e) => setFormData({ ...formData, nfe_proximo_numero: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Origem ICMS</Label>
              <Select value={formData.default_icms_origin} onValueChange={(v) => setFormData({ ...formData, default_icms_origin: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="0">0 - Nacional</SelectItem>
                  <SelectItem value="1">1 - Estrangeiro (Importação direta)</SelectItem>
                  <SelectItem value="2">2 - Estrangeiro (Mercado interno)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>CFOP Interno</Label>
              <Input value={formData.default_cfop_interno}
                onChange={(e) => setFormData({ ...formData, default_cfop_interno: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>CFOP Interestadual</Label>
              <Input value={formData.default_cfop_interestadual}
                onChange={(e) => setFormData({ ...formData, default_cfop_interestadual: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>CSOSN (Simples)</Label>
              <Input placeholder="400" value={formData.default_icms_csosn}
                onChange={(e) => setFormData({ ...formData, default_icms_csosn: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>CST ICMS (Reg. Normal)</Label>
              <Input placeholder="0" value={formData.default_icms_cst}
                onChange={(e) => setFormData({ ...formData, default_icms_cst: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>CST PIS</Label>
              <Input value={formData.default_pis_cst}
                onChange={(e) => setFormData({ ...formData, default_pis_cst: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>CST COFINS</Label>
              <Input value={formData.default_cofins_cst}
                onChange={(e) => setFormData({ ...formData, default_cofins_cst: e.target.value })} />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Store className="h-5 w-5" />
            Padrões NFC-e (Consumidor) <span className="text-xs px-2 py-0.5 bg-amber-100 text-amber-700 rounded">Beta</span>
          </CardTitle>
          <CardDescription>
            Token ID e CSC são obtidos no portal da SEFAZ do seu estado.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-3">
            <div className="space-y-2">
              <Label>Série</Label>
              <Input value={formData.nfce_serie}
                onChange={(e) => setFormData({ ...formData, nfce_serie: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Token ID (CSC ID)</Label>
              <Input value={formData.nfce_token_id}
                onChange={(e) => setFormData({ ...formData, nfce_token_id: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>CSC (Código)</Label>
              <div className="relative">
                <Input type={showCsc ? "text" : "password"} value={formData.nfce_csc}
                  onChange={(e) => setFormData({ ...formData, nfce_csc: e.target.value })} />
                <button type="button" className="absolute right-3 top-1/2 -translate-y-1/2"
                  onClick={() => setShowCsc(!showCsc)}>
                  {showCsc ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="flex gap-2">
        <Button className="btn-gold" onClick={() => saveMutation.mutate(formData)} disabled={saveMutation.isPending}>
          {saveMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
          Salvar Configurações
        </Button>
      </div>

      {formData.environment === "sandbox" && (
        <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 p-4 rounded-lg flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-blue-500 shrink-0 mt-0.5" />
          <div className="text-sm text-blue-700 dark:text-blue-300">
            <p className="font-semibold">Ambiente Sandbox Ativo</p>
            <p>As notas emitidas não possuem valor fiscal e são apenas para teste.</p>
          </div>
        </div>
      )}
    </div>
  );
}
