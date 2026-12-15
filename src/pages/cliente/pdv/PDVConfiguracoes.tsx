import { useState, useEffect } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useModuleWriteAccess } from "@/hooks/useModuleWriteAccess";
import { useLanguage } from "@/contexts/LanguageContext";
import { useToast } from "@/hooks/use-toast";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Settings, Users, Save, Receipt, Plus, Trash2, Award, Percent,
  ShoppingCart, MapPin, Mail, Link2, Gift, MessageSquare,
} from "lucide-react";
import StockLocationManager from "@/components/cliente/StockLocationManager";
import WhatsAppConnectionCard from "@/components/whatsapp/WhatsAppConnectionCard";

import { cn } from "@/lib/utils";
import EmailNotificationsConfig from "@/components/cliente/EmailNotificationsConfig";
import CompanyBenefitsManager from "@/components/cliente/CompanyBenefitsManager";
import EmployeeEmailsConfig from "@/components/cliente/EmployeeEmailsConfig";

import { TrustLevelConfig, TRUST_LEVEL_KEYS, getTrustLevelDisplay } from "@/lib/trust-levels";

interface ParcelaConfig {
  parcelas: number;
  entrada_percent: number;
}

const TABS = [
  { id: "vendas", label: "Vendas", icon: ShoppingCart, desc: "Regras de venda" },
  { id: "pagamentos", label: "Pagamentos", icon: Receipt, desc: "Boleto e taxas" },
  { id: "niveis", label: "Níveis", icon: Award, desc: "Confiança de clientes" },
  { id: "beneficios", label: "Benefícios", icon: Gift, desc: "Descontos e cupons" },
  { id: "estoque", label: "Estoque", icon: MapPin, desc: "Locais de armazenamento" },
  { id: "rh", label: "RH", icon: Users, desc: "E-mails dos funcionários" },
  { id: "email", label: "E-mail", icon: Mail, desc: "Notificações automáticas" },
  { id: "whatsapp", label: "WhatsApp", icon: MessageSquare, desc: "Conectar número da empresa" },
  { id: "integracoes", label: "Integrações", icon: Link2, desc: "Bling e APIs" },
] as const;

type TabId = typeof TABS[number]["id"];

const PDVConfiguracoes = () => {
  const { selectedCompany, setSelectedCompany } = useClient();
  const { isDark, theme } = useClientThemeClasses();
  const { canWrite } = useModuleWriteAccess();
  const canManageConfig = canWrite("pdv_configuracoes") || canWrite("pdv");
  const { t } = useLanguage();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<TabId>("vendas");

  const config = selectedCompany?.configuracoes as Record<string, any> | null;

  const [clienteObrigatorio, setClienteObrigatorio] = useState(config?.pdv_cliente_obrigatorio ?? false);
  const [parcelasConfig, setParcelasConfig] = useState<ParcelaConfig[]>(() => {
    const saved = config?.pdv_parcelas_boleto as ParcelaConfig[] | undefined;
    return saved && saved.length > 0 ? saved : [];
  });
  const [niveisConfig, setNiveisConfig] = useState<TrustLevelConfig>(() => {
    return (config?.pdv_niveis_confianca as TrustLevelConfig) || {};
  });
  const [taxaBoleto, setTaxaBoleto] = useState<number>(config?.pdv_taxa_boleto ?? 1);
  const [pixChave, setPixChave] = useState<string>(config?.pdv_pix_chave ?? "");
  const [pixTipo, setPixTipo] = useState<string>(config?.pdv_pix_tipo ?? "");
  const [pixQrcodeUrl, setPixQrcodeUrl] = useState<string>(config?.pdv_pix_qrcode_url ?? "");
  const [uploadingQrcode, setUploadingQrcode] = useState(false);

  useEffect(() => {
    const cfg = selectedCompany?.configuracoes as Record<string, any> | null;
    setClienteObrigatorio(cfg?.pdv_cliente_obrigatorio ?? false);
    const saved = cfg?.pdv_parcelas_boleto as ParcelaConfig[] | undefined;
    setParcelasConfig(saved && saved.length > 0 ? saved : []);
    setNiveisConfig((cfg?.pdv_niveis_confianca as TrustLevelConfig) || {});
    setTaxaBoleto(cfg?.pdv_taxa_boleto ?? 1);
    setPixChave(cfg?.pdv_pix_chave ?? "");
    setPixTipo(cfg?.pdv_pix_tipo ?? "");
    setPixQrcodeUrl(cfg?.pdv_pix_qrcode_url ?? "");
  }, [selectedCompany?.id, selectedCompany?.configuracoes]);

  const addParcela = () => {
    const nextNum = parcelasConfig.length > 0
      ? Math.max(...parcelasConfig.map(p => p.parcelas)) + 1
      : 1;
    setParcelasConfig(prev => [...prev, { parcelas: nextNum, entrada_percent: nextNum === 1 ? 50 : 30 }]);
  };

  const removeParcela = (index: number) => {
    setParcelasConfig(prev => prev.filter((_, i) => i !== index));
  };

  const updateParcela = (index: number, field: keyof ParcelaConfig, value: number) => {
    setParcelasConfig(prev => prev.map((p, i) =>
      i === index ? { ...p, [field]: value } : p
    ));
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!selectedCompany?.id) throw new Error("Empresa não selecionada");
      const { data, error } = await supabase.rpc("update_client_pdv_settings", {
        p_company_id: selectedCompany.id,
        p_cliente_obrigatorio: clienteObrigatorio,
        p_parcelas_boleto: parcelasConfig as any,
        p_niveis_confianca: niveisConfig as any,
        p_taxa_boleto: taxaBoleto,
        p_pix_chave: pixChave || null,
        p_pix_tipo: pixTipo || null,
        p_pix_qrcode_url: pixQrcodeUrl || null,
      } as any);
      if (error) throw error;
      return { ...selectedCompany, configuracoes: data } as any;
    },
    onSuccess: (updatedCompany: any) => {
      if (updatedCompany) setSelectedCompany(updatedCompany);
      queryClient.invalidateQueries({ queryKey: ["pdv-products"] });
      toast({ title: t.save, description: t.pdvSettingsSaved || "Configurações do PDV salvas com sucesso." });
    },
    onError: (error) => {
      toast({ title: "Erro", description: error.message, variant: "destructive" });
    },
  });

  const renderContent = () => {
    switch (activeTab) {
      case "vendas":
        return (
          <div className="space-y-4">
            <SectionHeader title="Vendas" desc="Configure regras de obrigatoriedade e comportamento de vendas." />
            <div className={cn(
              "flex flex-col gap-4 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between",
              isDark ? "bg-[#0f1923] border-white/10" : "bg-white border-slate-200"
            )}>
              <div>
                <Label className={cn("text-sm font-medium", theme.textPrimary)}>
                  {t.pdvCustomerRequired || "Cliente obrigatório na venda"}
                </Label>
                <p className={cn("text-xs mt-0.5", theme.textSecondary)}>
                  {t.pdvCustomerRequiredDesc || "Vendedor deverá selecionar um cliente antes de finalizar."}
                </p>
              </div>
              <Switch checked={clienteObrigatorio} onCheckedChange={setClienteObrigatorio} />
            </div>
          </div>
        );

      case "pagamentos":
        return (
          <div className="space-y-4">
            <SectionHeader title="Pagamentos" desc="Parcelamento via boleto e taxas aplicáveis." />
            <div className={cn(
              "p-4 rounded-xl border space-y-4",
              isDark ? "bg-[#0f1923] border-white/10" : "bg-white border-slate-200"
            )}>
              <div>
                <Label className={cn("text-sm font-medium", theme.textPrimary)}>{t.boletInstallment}</Label>
                <p className={cn("text-xs mt-0.5", theme.textSecondary)}>{t.boletInstallmentDesc}</p>
              </div>

              {parcelasConfig.length > 0 && (
                <div className="space-y-2">
                  <div className="hidden gap-2 px-1 sm:grid sm:grid-cols-[1fr_1fr_40px]">
                    <span className={cn("text-[10px] font-semibold uppercase tracking-wider", theme.textSecondary)}>{t.installmentsCol}</span>
                    <span className={cn("text-[10px] font-semibold uppercase tracking-wider", theme.textSecondary)}>{t.entryPercentCol}</span>
                    <span />
                  </div>
                  {parcelasConfig.map((p, index) => (
                    <div key={index} className={cn(
                      "grid grid-cols-1 gap-2 rounded-lg border p-3 sm:grid-cols-[1fr_1fr_40px] sm:items-center sm:p-2",
                      isDark ? "bg-[#0a0a0a]/50 border-white/5" : "bg-slate-50 border-slate-200"
                    )}>
                      <div className="relative">
                        <Label className={cn("mb-1 block text-[10px] sm:hidden", theme.textSecondary)}>{t.installmentsCol}</Label>
                        <Input
                          type="number" min={1} max={48} value={p.parcelas}
                          onChange={(e) => updateParcela(index, "parcelas", Math.max(1, Number(e.target.value) || 1))}
                          className={cn("h-8 text-center text-sm font-bold", theme.inputBg, theme.border, theme.textPrimary)}
                        />
                        <span className={cn("absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-medium pointer-events-none", theme.textSecondary)}>x</span>
                      </div>
                      <div className="relative">
                        <Label className={cn("mb-1 block text-[10px] sm:hidden", theme.textSecondary)}>{t.entryPercentCol}</Label>
                        <Input
                          type="number" min={0} max={100} value={p.entrada_percent}
                          onChange={(e) => updateParcela(index, "entrada_percent", Math.min(100, Math.max(0, Number(e.target.value) || 0)))}
                          className={cn("h-8 text-center text-sm font-bold", theme.inputBg, theme.border, theme.textPrimary)}
                        />
                        <span className={cn("absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-medium pointer-events-none", theme.textSecondary)}>%</span>
                      </div>
                      <Button variant="ghost" size="icon" className={cn("h-8 w-full sm:w-8", theme.errorText, "hover:bg-red-500/10")} onClick={() => removeParcela(index)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}

              <Button
                variant="outline" size="sm" onClick={addParcela}
                className={cn(
                  "gap-1.5 text-xs w-full border-dashed",
                  isDark ? "border-white/20 text-slate-400 bg-transparent hover:bg-white/5" : "border-slate-300 text-slate-500 bg-transparent hover:bg-slate-100"
                )}
              >
                <Plus className="h-3.5 w-3.5" />
                {t.addInstallmentOption}
              </Button>

              <div className={cn("flex flex-col gap-3 border-t pt-3 sm:flex-row sm:items-center sm:justify-between", isDark ? "border-white/5" : "border-slate-100")}>
                <div>
                  <Label className={cn("text-sm font-medium", theme.textPrimary)}>Taxa do Boleto</Label>
                  <p className={cn("text-xs mt-0.5", theme.textSecondary)}>Percentual cobrado sobre o total via boleto.</p>
                </div>
                <div className="relative w-full sm:w-24">
                  <Input
                    type="number" min={0} max={100} step={0.1} value={taxaBoleto}
                    onChange={(e) => setTaxaBoleto(Math.min(100, Math.max(0, Number(e.target.value) || 0)))}
                    className={cn("h-9 text-center text-sm font-bold pr-7", theme.inputBg, theme.border, theme.textPrimary)}
                  />
                  <span className={cn("absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-medium pointer-events-none", theme.textSecondary)}>%</span>
                </div>
              </div>

              {/* PIX Config */}
              <div className={cn("flex flex-col gap-3 border-t pt-3", isDark ? "border-white/5" : "border-slate-100")}>
                <div>
                  <Label className={cn("text-sm font-medium", theme.textPrimary)}>Chave PIX para pagamento no site</Label>
                  <p className={cn("text-xs mt-0.5", theme.textSecondary)}>Será exibida no site para o cliente copiar e efetuar o pagamento via PIX.</p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-[140px_1fr] gap-2">
                  <div>
                    <Label className={cn("text-[10px] mb-1 block", theme.textSecondary)}>Tipo da chave</Label>
                    <select
                      value={pixTipo}
                      onChange={(e) => setPixTipo(e.target.value)}
                      className={cn("h-9 w-full rounded-md border px-2 text-sm", theme.inputBg, theme.border, theme.textPrimary)}
                    >
                      <option value="">Selecione</option>
                      <option value="cpf">CPF</option>
                      <option value="cnpj">CNPJ</option>
                      <option value="email">E-mail</option>
                      <option value="telefone">Telefone</option>
                      <option value="aleatoria">Chave aleatória</option>
                    </select>
                  </div>
                  <div>
                    <Label className={cn("text-[10px] mb-1 block", theme.textSecondary)}>Chave PIX</Label>
                    <Input
                      value={pixChave}
                      onChange={(e) => setPixChave(e.target.value)}
                      placeholder="Ex: 12345678900 ou email@exemplo.com"
                      className={cn("h-9 text-sm", theme.inputBg, theme.border, theme.textPrimary)}
                    />
                  </div>
                </div>
              </div>

              {/* QR Code Image Upload */}
              <div className={cn("flex flex-col gap-3 border-t pt-3", isDark ? "border-white/5" : "border-slate-100")}>
                <div>
                  <Label className={cn("text-sm font-medium", theme.textPrimary)}>Imagem do QR Code PIX (opcional)</Label>
                  <p className={cn("text-xs mt-0.5", theme.textSecondary)}>Envie uma imagem personalizada do QR Code. Se não enviada, será gerado automaticamente a partir da chave.</p>
                </div>
                {pixQrcodeUrl && (
                  <div className="flex items-center gap-3">
                    <img src={pixQrcodeUrl} alt="QR Code PIX" className="w-24 h-24 rounded-lg border object-contain bg-white p-1" />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setPixQrcodeUrl("")}
                      className="text-red-600 border-red-200 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5 mr-1" /> Remover
                    </Button>
                  </div>
                )}
                <div>
                  <input
                    type="file"
                    accept="image/*"
                    id="pix-qrcode-upload"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file || !selectedCompany?.id) return;
                      setUploadingQrcode(true);
                      try {
                        const ext = file.name.split(".").pop() || "png";
                        const path = `${selectedCompany.id}/pix-qrcode-${Date.now()}.${ext}`;
                        const { error } = await supabase.storage.from("office-assets").upload(path, file, { upsert: true });
                        if (error) throw error;
                        const { data: urlData } = supabase.storage.from("office-assets").getPublicUrl(path);
                        setPixQrcodeUrl(urlData.publicUrl);
                        toast({ title: "QR Code enviado com sucesso!" });
                      } catch (err: any) {
                        toast({ title: "Erro ao enviar imagem", description: err.message, variant: "destructive" });
                      } finally {
                        setUploadingQrcode(false);
                        e.target.value = "";
                      }
                    }}
                  />
                  {!pixQrcodeUrl && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={uploadingQrcode}
                      onClick={() => document.getElementById("pix-qrcode-upload")?.click()}
                    >
                      {uploadingQrcode ? "Enviando..." : "Enviar imagem do QR Code"}
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </div>
        );

      case "niveis":
        return (
          <div className="space-y-4">
            <SectionHeader title="Níveis de Confiança" desc="Personalize nomes e emojis dos níveis de clientes." />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {TRUST_LEVEL_KEYS.map((key) => {
                const defaults = getTrustLevelDisplay(key);
                const custom = niveisConfig[key] || {};
                return (
                  <div key={key} className={cn(
                    "p-4 rounded-xl border space-y-3",
                    isDark ? "bg-[#0f1923] border-white/10" : "bg-white border-slate-200"
                  )}>
                    <div className="flex items-center gap-2">
                      <span className="text-xl">{custom.emoji || defaults.emoji}</span>
                      <span className={cn("text-xs font-semibold uppercase tracking-wider", theme.textSecondary)}>
                        Nível {key === "bronze" ? "1" : key === "prata" ? "2" : "3"}
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      <Label className={cn("text-[10px]", theme.textSecondary)}>Nome</Label>
                      <Input
                        value={custom.nome || ""}
                        onChange={(e) => setNiveisConfig((prev) => ({ ...prev, [key]: { ...prev[key], nome: e.target.value } }))}
                        placeholder={defaults.label}
                        className={cn("h-8 text-sm", theme.inputBg, theme.border, theme.textPrimary)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className={cn("text-[10px]", theme.textSecondary)}>Emoji</Label>
                      <Input
                        value={custom.emoji || ""}
                        onChange={(e) => setNiveisConfig((prev) => ({ ...prev, [key]: { ...prev[key], emoji: e.target.value } }))}
                        placeholder={defaults.emoji}
                        className={cn("h-8 text-sm", theme.inputBg, theme.border, theme.textPrimary)}
                        maxLength={4}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );


      case "beneficios":
        return (
          <div className="space-y-4">
            <SectionHeader title="Benefícios Comerciais" desc="Gerencie descontos, cupons e brindes por cliente." />
            <CompanyBenefitsManager />
          </div>
        );

      case "estoque":
        return (
          <div className="space-y-4">
            <SectionHeader title="Locais de Estoque" desc="Gerenciar locais de armazenamento dos produtos." />
            <StockLocationManager />
          </div>
        );

      case "rh":
        return (
          <div className="space-y-4">
            <SectionHeader title="E-mails do RH" desc="Configure o e-mail de cada funcionário para comunicações e notificações." />
            <EmployeeEmailsConfig />
          </div>
        );

      case "email":
        return (
          <div className="space-y-4">
            <SectionHeader title="Notificações por E-mail" desc="Configure envio automático de e-mails para eventos." />
            <EmailNotificationsConfig />
          </div>
        );

      case "whatsapp":
        return (
          <div className="space-y-4">
            <SectionHeader title="WhatsApp" desc="Conecte o WhatsApp da sua empresa lendo o QR Code." />
            {selectedCompany?.id ? (
              <WhatsAppConnectionCard scope="COMPANY" companyId={selectedCompany.id} title="WhatsApp da empresa" />
            ) : (
              <p className={cn("text-sm", theme.textSecondary)}>Selecione uma empresa.</p>
            )}
          </div>
        );

      case "integracoes":
        return (
          <div className="space-y-4">
            <SectionHeader
              title="Integrações"
              desc="A configuração da Spedy agora é feita por empresa em Contabilidade › Empresas › Fiscal."
            />
            <div className={cn("rounded-lg border p-4 text-sm", theme.textSecondary)}>
              Nenhuma integração disponível nesta tela.
            </div>
          </div>
        );

    }
  };

  const SectionHeader = ({ title, desc }: { title: string; desc: string }) => (
    <div className="mb-2">
      <h3 className={cn("text-base font-bold", theme.textPrimary)}>{title}</h3>
      <p className={cn("text-xs", theme.textSecondary)}>{desc}</p>
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className={cn(
          "flex h-10 w-10 items-center justify-center rounded-xl shrink-0",
          isDark ? "bg-[#1e3a5f]/40" : "bg-[#1e3a5f]/10"
        )}>
          <Settings className={cn("h-5 w-5", isDark ? "text-[#5b9bd5]" : "text-[#1e3a5f]")} />
        </div>
        <div>
          <h2 className={cn("text-lg font-bold", theme.textPrimary)}>
            {t.pdvSettings || "Configurações"}
          </h2>
          <p className={cn("text-xs", theme.textSecondary)}>
            {t.pdvSettingsDescription || "Configure o comportamento do ponto de venda."}
          </p>
        </div>
      </div>

      {/* Layout: Sidebar Tabs + Content */}
      <div className="flex flex-col gap-4 xl:flex-row">
        {/* Sidebar / Tab Navigation */}
        <div className="shrink-0 xl:w-64">
          <nav className={cn(
            "grid grid-cols-2 gap-2 rounded-xl border p-2 sm:grid-cols-3 xl:flex xl:flex-col",
            isDark ? "bg-[#0f1923] border-white/10" : "bg-white border-slate-200"
          )}>
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    "flex min-h-[82px] flex-col items-start justify-between gap-3 rounded-lg border px-3 py-3 text-left transition-all sm:min-h-[92px] xl:min-h-0 xl:flex-row xl:items-center xl:justify-start",
                    isActive
                      ? isDark
                        ? "border-[#5b9bd5]/40 bg-[#1e3a5f]/50 text-[#5b9bd5]"
                        : "border-[#1e3a5f]/20 bg-[#1e3a5f]/8 text-[#1e3a5f]"
                      : isDark
                        ? "border-white/5 text-slate-400 hover:bg-white/[0.03] hover:text-slate-300"
                        : "border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-700"
                  )}
                >
                  <div className="flex items-center gap-2 xl:min-w-0">
                    <Icon className={cn(
                      "h-4 w-4 shrink-0",
                      isActive
                        ? isDark ? "text-[#5b9bd5]" : "text-[#1e3a5f]"
                        : ""
                    )} />
                    <div className="min-w-0">
                      <span className={cn(
                        "block text-sm font-medium leading-tight",
                        isActive && "font-semibold"
                      )}>
                        {tab.label}
                      </span>
                    </div>
                  </div>
                  <p className={cn(
                    "line-clamp-2 text-[11px] leading-tight",
                    isActive
                      ? isDark ? "text-[#5b9bd5]/70" : "text-[#1e3a5f]/70"
                      : isDark ? "text-slate-500" : "text-slate-400"
                  )}>
                    {tab.desc}
                  </p>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Content Area */}
        <div className="flex-1 min-w-0">
          <Card className={theme.cardClass}>
            <CardContent className="p-3 sm:p-4 lg:p-5">
              {renderContent()}
            </CardContent>
          </Card>

          {/* Save button */}
          {canManageConfig && (activeTab === "vendas" || activeTab === "pagamentos" || activeTab === "niveis") && (
            <div className="pt-4 flex">
              <Button
                onClick={() => saveMutation.mutate()}
                disabled={saveMutation.isPending}
                className={cn("gap-2 w-full sm:w-auto sm:ml-auto", "bg-gradient-to-r from-[#1e3a5f] to-[#2a4f7f] text-white hover:from-[#1a3355] hover:to-[#254570]")}
              >
                <Save className="h-4 w-4" />
                {saveMutation.isPending ? t.saving : t.save}
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default PDVConfiguracoes;
