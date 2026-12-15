import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Calculator, BookOpen, Globe, Save, Loader2, Wallet, Users, UserCog } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { SiteSubmodulesSelector } from "../SiteSubmodulesSelector";
import { normalizeClientModules } from "@/lib/client-modules";

interface Props {
  empresa: any;
  companyId: string;
  onSaved?: () => void;
}

export function ModulosHabilitacaoForm({ empresa, companyId, onSaved }: Props) {
  const queryClient = useQueryClient();
  const [isSaving, setIsSaving] = useState(false);
  const [modulosConfig, setModulosConfig] = useState({
    financeiro_habilitado: true,
    fiscal_habilitado: true,
    contabil_habilitado: true,
    dp_habilitado: true,
    site_habilitado: false,
    solicitacao_notas_habilitado: true,
    rh_rescisao_habilitado: true,
  });

  const [siteSubmodulos, setSiteSubmodulos] = useState<string[]>([]);

  useEffect(() => {
    if (empresa) {
      const config = empresa.configuracoes || {};
      setModulosConfig({
        financeiro_habilitado: config.financeiro_habilitado ?? true,
        fiscal_habilitado: config.fiscal_habilitado ?? true,
        contabil_habilitado: config.contabil_habilitado ?? true,
        dp_habilitado: config.dp_habilitado ?? true,
        site_habilitado: !!config.site_habilitado,
        solicitacao_notas_habilitado: config.solicitacao_notas_habilitado ?? true,
        rh_rescisao_habilitado: config.rh_rescisao_habilitado ?? true,
      });
      setSiteSubmodulos(normalizeClientModules(config.site_submodulos) || []);
    }
  }, [empresa]);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const existingConfig = empresa?.configuracoes || {};
      const newConfiguracoes = {
        ...existingConfig,
        ...modulosConfig,
        site_submodulos: siteSubmodulos,
      };

      const { error } = await supabase
        .from("companies")
        .update({
          configuracoes: newConfiguracoes,
        })
        .eq("id", companyId);

      if (error) throw error;
      
      toast.success("Módulos atualizados com sucesso!");
      queryClient.invalidateQueries({ queryKey: ["company", companyId] });
      queryClient.invalidateQueries({ queryKey: ["companies-with-employees-dp"] });
      onSaved?.();
    } catch (error: any) {
      console.error("Error updating modules:", error);
      toast.error(error.message || "Erro ao salvar módulos");
    } finally {
      setIsSaving(false);
    }
  };

  const modulos = [
    {
      key: "financeiro_habilitado" as const,
      title: "Financeiro Interno",
      description: "Gestão financeira interna da empresa",
      Icon: Wallet,
      iconColor: "text-emerald-400",
      accent: "border-l-emerald-500",
    },
    {
      key: "fiscal_habilitado" as const,
      title: "Fiscal Interno",
      description: "Setor Fiscal do escritório",
      Icon: Calculator,
      iconColor: "text-orange-400",
      accent: "border-l-orange-500",
    },
    {
      key: "contabil_habilitado" as const,
      title: "Contábil Interno",
      description: "Setor Contábil do escritório",
      Icon: BookOpen,
      iconColor: "text-indigo-400",
      accent: "border-l-indigo-500",
    },
    {
      key: "dp_habilitado" as const,
      title: "DP (Departamento Pessoal)",
      description: "Empresa aparece no setor DP do escritório",
      Icon: UserCog,
      iconColor: "text-pink-400",
      accent: "border-l-pink-500",
    },
    {
      key: "site_habilitado" as const,
      title: "Plataforma de Sites",
      description: "Ativa site, catálogo, food, blog e outras soluções web",
      Icon: Globe,
      iconColor: "text-cyan-400",
      accent: "border-l-cyan-500",
    },
    {
      key: "rh_rescisao_habilitado" as const,
      title: "Cálculo de Rescisão",
      description: "Habilita ferramenta de conferência de verbas rescisórias no RH",
      Icon: Users,
      iconColor: "text-blue-400",
      accent: "border-l-blue-500",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {modulos.map(({ key, title, description, Icon, iconColor, accent }) => {
          const active = !!modulosConfig[key];
          return (
            <div
              key={key}
              className={`rounded-sm border border-l-2 p-3 transition-colors ${
                active
                  ? `bg-[#111111] border-[#2A2A2A] ${accent}`
                  : "bg-[#0A0A0A] border-[#1A1A1A] border-l-[#2A2A2A] hover:bg-[#111111]"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div
                  className={`w-9 h-9 flex items-center justify-center rounded-sm ${
                    active ? "bg-[#1A1A1A]" : "bg-[#141414]"
                  } ${iconColor}`}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <Switch
                  checked={active}
                  onCheckedChange={(checked) =>
                    setModulosConfig((prev) => ({ ...prev, [key]: checked }))
                  }
                />
              </div>
              <p className="text-sm font-semibold text-foreground mt-2 leading-tight">{title}</p>
              <p className="text-xs text-muted-foreground leading-tight mt-1">{description}</p>
            </div>
          );
        })}
      </div>

      {modulosConfig.site_habilitado && (
        <div className="mt-6 pt-6 border-t border-border">
          <SiteSubmodulesSelector
            selected={siteSubmodulos}
            onChange={setSiteSubmodulos}
          />
        </div>
      )}

      <div className="flex justify-end pt-4 border-t border-border">
        <Button onClick={handleSave} disabled={isSaving} className="btn-gold">
          {isSaving ? (
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
          ) : (
            <Save className="h-4 w-4 mr-2" />
          )}
          Salvar Módulos
        </Button>
      </div>
    </div>
  );
}
