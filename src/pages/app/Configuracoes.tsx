import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";
import { useAuth } from "@/contexts/AuthContext";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Settings, Building, Mail, Shield, Upload, Loader2, Trash2, ImageIcon, Database, Globe, Key, Bot, Receipt, ListChecks, MonitorDown } from "lucide-react";
import { toast } from "sonner";
import { CatalogManagement } from "@/components/app/config/CatalogManagement";
import { PartnerLogosManager } from "@/components/admin/PartnerLogosManager";
import { ApiKeysManagement } from "@/components/app/config/ApiKeysManagement";
import { ChangePasswordSection } from "@/components/app/config/ChangePasswordSection";
import { FiscalSettings } from "@/components/app/config/FiscalSettings";
import { SefazApiSettingsCard } from "@/components/app/config/SefazApiSettingsCard";
import { RoutineTemplatesManager } from "@/components/admin/RoutineTemplatesManager";
import AppReleaseManager from "@/components/admin/AppReleaseManager";
import { EnvioConfigForm } from "@/components/app/empresas/config/EnvioConfigForm";
import { FiscalRemindersConfig } from "@/components/app/empresas/config/FiscalRemindersConfig";
import WhatsAppConnectionCard from "@/components/whatsapp/WhatsAppConnectionCard";

import { Eye, EyeOff, MessageCircle, UserRound } from "lucide-react";
import { ReorderableTabsList } from "@/components/ui/reorderable-tabs-list";
import { ResponsaveisTecnicosManager } from "@/components/app/config/ResponsaveisTecnicosManager";

const IntegrationKeysSection = ({ tenantId, settings, onSaved }: { tenantId?: string; settings: any[]; onSaved: () => void }) => {
  const [openaiKey, setOpenaiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (settings.length > 0) {
      const found = settings.find((s: any) => s.key === "openai_api_key");
      if (found?.value) setOpenaiKey(found.value);
    }
  }, [settings]);

  const handleSave = async () => {
    if (!tenantId) return;
    setSaving(true);
    try {
      const { data: existing } = await supabase
        .from("office_settings")
        .select("id")
        .eq("tenant_id", tenantId)
        .eq("key", "openai_api_key")
        .maybeSingle();

      if (existing) {
        await supabase.from("office_settings").update({ value: openaiKey }).eq("id", existing.id);
      } else {
        await supabase.from("office_settings").insert({ tenant_id: tenantId, key: "openai_api_key", value: openaiKey });
      }
      toast.success("Chave da API salva com sucesso!");
      onSaved();
    } catch (err: any) {
      toast.error(err.message || "Erro ao salvar");
    } finally {
      setSaving(false);
    }
  };

  const maskedKey = openaiKey ? openaiKey.substring(0, 7) + "•".repeat(Math.max(0, openaiKey.length - 11)) + openaiKey.substring(openaiKey.length - 4) : "";

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Bot className="h-5 w-5" />
            OpenAI (ChatGPT)
          </CardTitle>
          <CardDescription>
            Configure sua chave de API do OpenAI para integrações com análise de dados e inteligência artificial.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="openai_key">Chave da API (API Key)</Label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Input
                  id="openai_key"
                  type={showKey ? "text" : "password"}
                  placeholder="sk-..."
                  value={openaiKey}
                  onChange={(e) => setOpenaiKey(e.target.value)}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="absolute right-0 top-0 h-full px-3"
                  onClick={() => setShowKey(!showKey)}
                >
                  {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              Obtenha sua chave em{" "}
              <a href="https://platform.openai.com/api-keys" target="_blank" rel="noopener noreferrer" className="text-primary underline">
                platform.openai.com/api-keys
              </a>
            </p>
          </div>

          <div className="bg-muted/50 p-3 rounded-lg text-sm space-y-1">
            <p className="font-medium">Status:</p>
            <p className="text-muted-foreground">
              {openaiKey ? (
                <span className="text-green-600 dark:text-green-400">✓ Chave configurada ({maskedKey})</span>
              ) : (
                <span className="text-amber-600 dark:text-amber-400">⚠ Nenhuma chave configurada</span>
              )}
            </p>
          </div>

          <div className="flex gap-2">
            <Button className="btn-gold" onClick={handleSave} disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
              Salvar Chave
            </Button>
            {openaiKey && (
              <Button variant="outline" onClick={() => setOpenaiKey("")} className="text-destructive">
                Remover
              </Button>
            )}
          </div>

          <p className="text-xs text-muted-foreground">
            A chave será armazenada de forma segura e utilizada apenas no servidor para análises de dados.
          </p>
        </CardContent>
      </Card>
    </div>
  );
};

const Configuracoes = () => {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { tenant, loading: tenantLoading } = useTenant();
  const { isSuperAdmin } = useAuth();
  const [isUploading, setIsUploading] = useState(false);
  
  const [formData, setFormData] = useState({
    office_name: "",
    office_cnpj: "",
    office_logo_url: "",
    contact_email: "",
    contact_whatsapp: "",
    contact_instagram: "",
    order_notification_email: "",
  });

  // Fetch current settings for this tenant
  const { data: settings = [], isLoading, refetch: refetchSettings } = useQuery({
    queryKey: ["office-settings", tenant?.id],
    queryFn: async () => {
      if (!tenant?.id) return [];
      const { data, error } = await supabase
        .from("office_settings")
        .select("*")
        .eq("tenant_id", tenant.id);
      if (error) throw error;
      return data;
    },
    enabled: !!tenant?.id,
  });

  // Populate form when settings load
  useEffect(() => {
    if (settings.length > 0) {
      const settingsMap: Record<string, string> = {};
      settings.forEach((s: any) => {
        settingsMap[s.key] = s.value || "";
      });
      setFormData({
        office_name: settingsMap.office_name || "",
        office_cnpj: settingsMap.office_cnpj || "",
        office_logo_url: settingsMap.office_logo_url || "",
        contact_email: settingsMap.contact_email || "",
        contact_whatsapp: settingsMap.contact_whatsapp || "",
        contact_instagram: settingsMap.contact_instagram || "",
        order_notification_email: settingsMap.order_notification_email || "",
      });
    }
  }, [settings]);

  // Mutation to update or upsert a setting for current tenant
  const updateSetting = useMutation({
    mutationFn: async ({ key, value }: { key: string; value: string }) => {
      if (!tenant?.id) throw new Error("Tenant not found");
      // Try update first
      const { data: existing, error: selectErr } = await supabase
        .from("office_settings")
        .select("id")
        .eq("tenant_id", tenant.id)
        .eq("key", key)
        .maybeSingle();
      if (selectErr) throw selectErr;
      if (existing) {
        const { error } = await supabase
          .from("office_settings")
          .update({ value })
          .eq("id", existing.id);
        if (error) throw error;
      } else {
        // Insert new setting for this tenant
        const { error } = await supabase
          .from("office_settings")
          .insert({ tenant_id: tenant.id, key, value } as any);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["office-settings", tenant?.id] });
    },
  });

  const handleSaveEmpresa = async () => {
    try {
      await Promise.all([
        updateSetting.mutateAsync({ key: "office_name", value: formData.office_name }),
        updateSetting.mutateAsync({ key: "office_cnpj", value: formData.office_cnpj }),
      ]);
      toast.success("Dados da empresa salvos!");
    } catch {
      toast.error("Erro ao salvar dados");
    }
  };

  const handleSaveContato = async () => {
    try {
      await Promise.all([
        updateSetting.mutateAsync({ key: "contact_email", value: formData.contact_email }),
        updateSetting.mutateAsync({ key: "contact_whatsapp", value: formData.contact_whatsapp }),
        updateSetting.mutateAsync({ key: "contact_instagram", value: formData.contact_instagram }),
      ]);
      toast.success("Informações de contato salvas!");
    } catch {
      toast.error("Erro ao salvar contato");
    }
  };

  const handleSaveOrderEmail = async () => {
    try {
      await updateSetting.mutateAsync({ key: "order_notification_email", value: formData.order_notification_email });
      toast.success("Email de pedidos salvo!");
    } catch {
      toast.error("Erro ao salvar email de pedidos");
    }
  };

  const handleLogoUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    // Validate file type
    if (!file.type.startsWith("image/")) {
      toast.error("Por favor, selecione uma imagem");
      return;
    }

    // Validate file size (max 2MB)
    if (file.size > 2 * 1024 * 1024) {
      toast.error("A imagem deve ter no máximo 2MB");
      return;
    }

    setIsUploading(true);

    try {
      const fileExt = file.name.split(".").pop();
      const fileName = `logo.${fileExt}`;
      const filePath = `branding/${fileName}`;

      // Delete old logo if exists
      await supabase.storage.from("office-assets").remove([filePath]);

      // Upload new logo
      const { error: uploadError } = await supabase.storage
        .from("office-assets")
        .upload(filePath, file, { upsert: true });

      if (uploadError) throw uploadError;

      // Get public URL
      const { data: urlData } = supabase.storage
        .from("office-assets")
        .getPublicUrl(filePath);

      const logoUrl = `${urlData.publicUrl}?t=${Date.now()}`; // Add timestamp to bust cache

      // Save URL to settings
      await updateSetting.mutateAsync({ key: "office_logo_url", value: logoUrl });
      setFormData((prev) => ({ ...prev, office_logo_url: logoUrl }));

      toast.success("Logo atualizada com sucesso!");
    } catch (error: any) {
      console.error("Upload error:", error);
      toast.error("Erro ao fazer upload da logo");
    } finally {
      setIsUploading(false);
    }
  };

  const handleRemoveLogo = async () => {
    setIsUploading(true);
    try {
      // Remove from storage
      await supabase.storage.from("office-assets").remove(["branding/logo.png", "branding/logo.jpg", "branding/logo.jpeg", "branding/logo.webp"]);

      // Clear setting
      await updateSetting.mutateAsync({ key: "office_logo_url", value: "" });
      setFormData((prev) => ({ ...prev, office_logo_url: "" }));

      toast.success("Logo removida!");
    } catch {
      toast.error("Erro ao remover logo");
    } finally {
      setIsUploading(false);
    }
  };

  if (isLoading || tenantLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!tenant) {
    return (
      <div className="flex items-center justify-center py-12 text-muted-foreground">
        Nenhum escritório vinculado.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">Configurações</h1>
        <p className="text-muted-foreground">Ajustes gerais do sistema</p>
      </div>

      {/* Tabs */}
      <Tabs defaultValue="empresa" className="space-y-4">
        <ReorderableTabsList groupKey="Configuracoes" className="overflow-x-auto">
          {isSuperAdmin && (
            <TabsTrigger value="catalogos" className="gap-2">
              <Database className="h-4 w-4" />
              <span className="hidden sm:inline">Catálogos</span>
            </TabsTrigger>
          )}
          <TabsTrigger value="empresa" className="gap-2">
            <Building className="h-4 w-4" />
            <span className="hidden sm:inline">Empresa</span>
          </TabsTrigger>
          {isSuperAdmin && (
            <TabsTrigger value="site" className="gap-2">
              <Globe className="h-4 w-4" />
              <span className="hidden sm:inline">Site</span>
            </TabsTrigger>
          )}
          <TabsTrigger value="contato" className="gap-2">
            <Mail className="h-4 w-4" />
            <span className="hidden sm:inline">Contato</span>
          </TabsTrigger>
          <TabsTrigger value="envios" className="gap-2">
            <Mail className="h-4 w-4" />
            <span className="hidden sm:inline">Envios</span>
          </TabsTrigger>
          <TabsTrigger value="whatsapp" className="gap-2">
            <MessageCircle className="h-4 w-4" />
            <span className="hidden sm:inline">WhatsApp</span>
          </TabsTrigger>
          {isSuperAdmin && (
            <TabsTrigger value="api" className="gap-2">
              <Key className="h-4 w-4" />
              <span className="hidden sm:inline">API</span>
            </TabsTrigger>
          )}
          {isSuperAdmin && (
            <TabsTrigger value="integracoes" className="gap-2">
              <Bot className="h-4 w-4" />
              <span className="hidden sm:inline">Integrações</span>
            </TabsTrigger>
          )}
          {isSuperAdmin && (
            <TabsTrigger value="seguranca" className="gap-2">
              <Shield className="h-4 w-4" />
              <span className="hidden sm:inline">Segurança</span>
            </TabsTrigger>
          )}
          <TabsTrigger value="fiscal" className="gap-2">
            <Receipt className="h-4 w-4" />
            <span className="hidden sm:inline">Fiscal / Spedy</span>
          </TabsTrigger>
          <TabsTrigger value="sefaz-api" className="gap-2">
            <Bot className="h-4 w-4" />
            <span className="hidden sm:inline">Central SEFAZ</span>
          </TabsTrigger>
          <TabsTrigger value="responsaveis-tecnicos" className="gap-2">
            <UserRound className="h-4 w-4" />
            <span className="hidden sm:inline">Responsáveis Técnicos</span>
          </TabsTrigger>
          <TabsTrigger value="rotinas" className="gap-2">
            <ListChecks className="h-4 w-4" />
            <span className="hidden sm:inline">Rotinas</span>
          </TabsTrigger>
          {isSuperAdmin && (
            <TabsTrigger value="app-desktop" className="gap-2">
              <MonitorDown className="h-4 w-4" />
              <span className="hidden sm:inline">App Desktop</span>
            </TabsTrigger>
          )}
        </ReorderableTabsList>

        {isSuperAdmin && (
          <TabsContent value="app-desktop">
            <AppReleaseManager />
          </TabsContent>
        )}

        <TabsContent value="responsaveis-tecnicos">
          <ResponsaveisTecnicosManager />
        </TabsContent>

        <TabsContent value="rotinas">
          <RoutineTemplatesManager />
        </TabsContent>


        {isSuperAdmin && (
          <TabsContent value="catalogos">
            <CatalogManagement />
          </TabsContent>
        )}

        {isSuperAdmin && (
          <TabsContent value="site" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Mail className="h-5 w-5" />
                  Email para Pedidos
                </CardTitle>
                <CardDescription>
                  Email que receberá notificações de novos pedidos do site
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="order_email">Email de Pedidos</Label>
                  <Input
                    id="order_email"
                    type="email"
                    placeholder="pedidos@suaempresa.com"
                    value={formData.order_notification_email || ""}
                    onChange={(e) => setFormData({ ...formData, order_notification_email: e.target.value })}
                  />
                </div>
                <Button className="btn-gold" onClick={handleSaveOrderEmail}>
                  Salvar Email
                </Button>
              </CardContent>
            </Card>
            <PartnerLogosManager />
          </TabsContent>
        )}

        <TabsContent value="empresa">
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Dados da Empresa */}
            <Card>
              <CardHeader>
                <CardTitle>Dados da Empresa</CardTitle>
                <CardDescription>
                  Informações do escritório contábil
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="nome">Nome do Escritório</Label>
                  <Input
                    id="nome"
                    value={formData.office_name}
                    onChange={(e) => setFormData({ ...formData, office_name: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="cnpj">CNPJ</Label>
                  <Input
                    id="cnpj"
                    placeholder="00.000.000/0000-00"
                    value={formData.office_cnpj}
                    onChange={(e) => setFormData({ ...formData, office_cnpj: e.target.value })}
                  />
                </div>
                <Button className="btn-gold" onClick={handleSaveEmpresa}>
                  Salvar Alterações
                </Button>
              </CardContent>
            </Card>

            {/* Logo da Contabilidade */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <ImageIcon className="h-5 w-5" />
                  Logo da Contabilidade
                </CardTitle>
                <CardDescription>
                  Imagem que será exibida no site e sistemas
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center gap-6">
                  {/* Logo Preview */}
                  <div className="relative">
                    <Avatar className="h-24 w-24 border-2 border-dashed border-muted-foreground/25">
                      <AvatarImage src={formData.office_logo_url} alt="Logo" />
                      <AvatarFallback className="bg-muted">
                        <ImageIcon className="h-8 w-8 text-muted-foreground" />
                      </AvatarFallback>
                    </Avatar>
                  </div>

                  {/* Upload Controls */}
                  <div className="flex-1 space-y-3">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleLogoUpload}
                      className="hidden"
                    />
                    <Button
                      variant="outline"
                      className="w-full"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isUploading}
                    >
                      {isUploading ? (
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      ) : (
                        <Upload className="h-4 w-4 mr-2" />
                      )}
                      {formData.office_logo_url ? "Alterar Logo" : "Enviar Logo"}
                    </Button>
                    
                    {formData.office_logo_url && (
                      <Button
                        variant="ghost"
                        className="w-full text-destructive hover:text-destructive"
                        onClick={handleRemoveLogo}
                        disabled={isUploading}
                      >
                        <Trash2 className="h-4 w-4 mr-2" />
                        Remover Logo
                      </Button>
                    )}
                  </div>
                </div>

                <p className="text-xs text-muted-foreground">
                  Formatos aceitos: JPG, PNG, WEBP. Tamanho máximo: 2MB.
                  Recomendado: 200x200 pixels ou maior.
                </p>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="contato">
          <Card>
            <CardHeader>
              <CardTitle>Informações de Contato</CardTitle>
              <CardDescription>
                Configurações de contato do site público
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="email">Email de Contato</Label>
                  <Input
                    id="email"
                    type="email"
                    value={formData.contact_email}
                    onChange={(e) => setFormData({ ...formData, contact_email: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="whatsapp">WhatsApp</Label>
                  <Input
                    id="whatsapp"
                    value={formData.contact_whatsapp}
                    onChange={(e) => setFormData({ ...formData, contact_whatsapp: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="instagram">Instagram</Label>
                  <Input
                    id="instagram"
                    value={formData.contact_instagram}
                    onChange={(e) => setFormData({ ...formData, contact_instagram: e.target.value })}
                  />
                </div>
              </div>
              <Button className="btn-gold" onClick={handleSaveContato}>
                Salvar Alterações
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="envios">
          <div className="space-y-6">
            <EnvioConfigForm />
            <FiscalRemindersConfig />
          </div>
        </TabsContent>

        {isSuperAdmin && (
          <TabsContent value="api">
            <ApiKeysManagement />
          </TabsContent>
        )}

        {isSuperAdmin && (
          <TabsContent value="integracoes">
            <IntegrationKeysSection tenantId={tenant?.id} settings={settings} onSaved={() => refetchSettings()} />
          </TabsContent>
        )}

        {isSuperAdmin && (
          <TabsContent value="seguranca">
            <ChangePasswordSection />
          </TabsContent>
        )}
        <TabsContent value="fiscal">
          <FiscalSettings tenantId={tenant.id} />
        </TabsContent>
        <TabsContent value="sefaz-api">
          <SefazApiSettingsCard />
        </TabsContent>
        <TabsContent value="whatsapp">
          <WhatsAppConnectionCard scope="TENANT" title="WhatsApp do escritório" />
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default Configuracoes;
