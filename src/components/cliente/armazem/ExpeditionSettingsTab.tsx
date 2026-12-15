import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { Settings, Clock, Truck, PackageCheck, AlertTriangle, Save } from "lucide-react";

interface ExpeditionSettings {
  prazo_separacao_horas: number;
  prazo_despacho_horas: number;
  prazo_entrega_dias: number;
  prazo_retirada_dias: number;
  alerta_atraso_horas: number;
  notificar_cliente_atraso: boolean;
}

const DEFAULTS: ExpeditionSettings = {
  prazo_separacao_horas: 24,
  prazo_despacho_horas: 48,
  prazo_entrega_dias: 5,
  prazo_retirada_dias: 7,
  alerta_atraso_horas: 12,
  notificar_cliente_atraso: true,
};

const TABS = [
  { id: "separacao", label: "Separação", icon: PackageCheck, desc: "Prazo de preparo" },
  { id: "despacho", label: "Despacho", icon: Truck, desc: "Saída do armazém" },
  { id: "entrega", label: "Entrega/Retirada", icon: Clock, desc: "Prazos finais" },
  { id: "alertas", label: "Alertas", icon: AlertTriangle, desc: "Avisos de atraso" },
] as const;

type TabId = typeof TABS[number]["id"];

const clamp = (n: number, min: number, max: number) =>
  Math.max(min, Math.min(max, Number.isFinite(n) ? n : min));

const ExpeditionSettingsTab = () => {
  const { selectedCompany } = useClient();
  const { isDark, theme } = useClientThemeClasses();
  const { toast } = useToast();
  const qc = useQueryClient();
  const companyId = selectedCompany?.id;

  const [activeTab, setActiveTab] = useState<TabId>("separacao");
  const [settings, setSettings] = useState<ExpeditionSettings>(DEFAULTS);

  const { data: config, isLoading } = useQuery({
    queryKey: ["expedition-settings", companyId],
    queryFn: async () => {
      if (!companyId) return null;
      const { data, error } = await supabase
        .from("companies")
        .select("configuracoes")
        .eq("id", companyId)
        .maybeSingle();
      if (error) throw error;
      return (data?.configuracoes as any) || {};
    },
    enabled: !!companyId,
  });

  useEffect(() => {
    if (!config) return;
    const e = (config.expedicao_config || {}) as Partial<ExpeditionSettings>;
    setSettings({
      prazo_separacao_horas: clamp(Number(e.prazo_separacao_horas ?? DEFAULTS.prazo_separacao_horas), 1, 720),
      prazo_despacho_horas: clamp(Number(e.prazo_despacho_horas ?? DEFAULTS.prazo_despacho_horas), 1, 720),
      prazo_entrega_dias: clamp(Number(e.prazo_entrega_dias ?? DEFAULTS.prazo_entrega_dias), 1, 90),
      prazo_retirada_dias: clamp(Number(e.prazo_retirada_dias ?? DEFAULTS.prazo_retirada_dias), 1, 90),
      alerta_atraso_horas: clamp(Number(e.alerta_atraso_horas ?? DEFAULTS.alerta_atraso_horas), 1, 240),
      notificar_cliente_atraso: Boolean(e.notificar_cliente_atraso ?? DEFAULTS.notificar_cliente_atraso),
    });
  }, [config]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!companyId) throw new Error("Empresa não selecionada");
      const cleaned: ExpeditionSettings = {
        prazo_separacao_horas: clamp(settings.prazo_separacao_horas, 1, 720),
        prazo_despacho_horas: clamp(settings.prazo_despacho_horas, 1, 720),
        prazo_entrega_dias: clamp(settings.prazo_entrega_dias, 1, 90),
        prazo_retirada_dias: clamp(settings.prazo_retirada_dias, 1, 90),
        alerta_atraso_horas: clamp(settings.alerta_atraso_horas, 1, 240),
        notificar_cliente_atraso: Boolean(settings.notificar_cliente_atraso),
      };
      const merged = { ...(config || {}), expedicao_config: cleaned };
      const { error } = await supabase
        .from("companies")
        .update({ configuracoes: merged })
        .eq("id", companyId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast({ title: "Salvo", description: "Configurações de expedição salvas com sucesso." });
      qc.invalidateQueries({ queryKey: ["expedition-settings", companyId] });
    },
    onError: (err: any) => {
      toast({ title: "Erro", description: err?.message || "Erro ao salvar", variant: "destructive" });
    },
  });

  const SectionHeader = ({ title, desc }: { title: string; desc: string }) => (
    <div className="mb-2">
      <h3 className={cn("text-base font-bold", theme.textPrimary)}>{title}</h3>
      <p className={cn("text-xs", theme.textSecondary)}>{desc}</p>
    </div>
  );

  const FieldRow = ({
    label,
    desc,
    suffix,
    value,
    min,
    max,
    onChange,
  }: {
    label: string;
    desc: string;
    suffix: string;
    value: number;
    min: number;
    max: number;
    onChange: (n: number) => void;
  }) => (
    <div className={cn(
      "flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between",
      isDark ? "bg-[#0f1923] border-white/10" : "bg-white border-slate-200"
    )}>
      <div>
        <Label className={cn("text-sm font-medium", theme.textPrimary)}>{label}</Label>
        <p className={cn("text-xs mt-0.5", theme.textSecondary)}>{desc}</p>
      </div>
      <div className="relative w-full sm:w-32">
        <Input
          type="number"
          min={min}
          max={max}
          value={value}
          onChange={(e) => onChange(clamp(Number(e.target.value), min, max))}
          className={cn("h-9 text-center text-sm font-bold pr-12", theme.inputBg, theme.border, theme.textPrimary)}
        />
        <span className={cn("absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-medium pointer-events-none", theme.textSecondary)}>
          {suffix}
        </span>
      </div>
    </div>
  );

  const renderContent = () => {
    switch (activeTab) {
      case "separacao":
        return (
          <div className="space-y-4">
            <SectionHeader title="Separação" desc="Tempo máximo para separar o pedido após confirmação." />
            <FieldRow
              label="Prazo de separação"
              desc="Horas para preparar o pedido para despacho."
              suffix="horas"
              value={settings.prazo_separacao_horas}
              min={1}
              max={720}
              onChange={(n) => setSettings((s) => ({ ...s, prazo_separacao_horas: n }))}
            />
          </div>
        );
      case "despacho":
        return (
          <div className="space-y-4">
            <SectionHeader title="Despacho" desc="Tempo máximo para o pedido sair do armazém." />
            <FieldRow
              label="Prazo de despacho"
              desc="Horas até a saída do armazém após separação."
              suffix="horas"
              value={settings.prazo_despacho_horas}
              min={1}
              max={720}
              onChange={(n) => setSettings((s) => ({ ...s, prazo_despacho_horas: n }))}
            />
          </div>
        );
      case "entrega":
        return (
          <div className="space-y-4">
            <SectionHeader title="Entrega e Retirada" desc="Prazos finais para conclusão do pedido." />
            <FieldRow
              label="Prazo de entrega"
              desc="Dias para entrega de pedidos com transporte."
              suffix="dias"
              value={settings.prazo_entrega_dias}
              min={1}
              max={90}
              onChange={(n) => setSettings((s) => ({ ...s, prazo_entrega_dias: n }))}
            />
            <FieldRow
              label="Prazo de retirada"
              desc="Dias limite para o cliente retirar o pedido."
              suffix="dias"
              value={settings.prazo_retirada_dias}
              min={1}
              max={90}
              onChange={(n) => setSettings((s) => ({ ...s, prazo_retirada_dias: n }))}
            />
          </div>
        );
      case "alertas":
        return (
          <div className="space-y-4">
            <SectionHeader title="Alertas de Atraso" desc="Configure avisos automáticos para riscos de atraso." />
            <FieldRow
              label="Antecedência do alerta"
              desc="Horas antes do prazo para sinalizar risco de atraso."
              suffix="horas"
              value={settings.alerta_atraso_horas}
              min={1}
              max={240}
              onChange={(n) => setSettings((s) => ({ ...s, alerta_atraso_horas: n }))}
            />
            <div className={cn(
              "flex flex-col gap-4 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between",
              isDark ? "bg-[#0f1923] border-white/10" : "bg-white border-slate-200"
            )}>
              <div>
                <Label className={cn("text-sm font-medium", theme.textPrimary)}>
                  Notificar cliente em caso de atraso
                </Label>
                <p className={cn("text-xs mt-0.5", theme.textSecondary)}>
                  Envia notificação automática quando o prazo é ultrapassado.
                </p>
              </div>
              <Switch
                checked={settings.notificar_cliente_atraso}
                onCheckedChange={(v) => setSettings((s) => ({ ...s, notificar_cliente_atraso: v }))}
              />
            </div>
          </div>
        );
    }
  };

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
          <h2 className={cn("text-lg font-bold", theme.textPrimary)}>Configurações de Expedição</h2>
          <p className={cn("text-xs", theme.textSecondary)}>
            Defina prazos e alertas para o fluxo de expedição.
          </p>
        </div>
      </div>

      {/* Layout: Sidebar Tabs + Content */}
      <div className="flex flex-col gap-4 xl:flex-row">
        <div className="shrink-0 xl:w-64">
          <nav className={cn(
            "grid grid-cols-2 gap-2 rounded-xl border p-2 sm:grid-cols-4 xl:flex xl:flex-col",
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
                      isActive ? (isDark ? "text-[#5b9bd5]" : "text-[#1e3a5f]") : ""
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

          <div className="pt-4 flex">
            <Button
              onClick={() => saveMutation.mutate()}
              disabled={saveMutation.isPending || isLoading}
              className={cn(
                "gap-2 w-full sm:w-auto sm:ml-auto",
                "bg-gradient-to-r from-[#1e3a5f] to-[#2a4f7f] text-white hover:from-[#1a3355] hover:to-[#254570]"
              )}
            >
              <Save className="h-4 w-4" />
              {saveMutation.isPending ? "Salvando..." : "Salvar"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ExpeditionSettingsTab;
