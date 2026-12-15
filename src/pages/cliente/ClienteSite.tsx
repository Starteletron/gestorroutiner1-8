import { Suspense, useMemo } from "react";
import { useParams, useNavigate, Navigate } from "react-router-dom";
import { useClient } from "@/contexts/ClientContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { cn } from "@/lib/utils";
import { Globe, Loader2, Lock } from "lucide-react";
import { SITE_SUBMODULE_REGISTRY, getRegistryEntry } from "@/components/cliente/site/registry";
import { Card } from "@/components/ui/card";

const ClienteSite = () => {
  const { submoduleKey } = useParams<{ submoduleKey?: string }>();
  const navigate = useNavigate();
  const { selectedCompany, moduleConfig } = useClient();
  const { isDark, theme } = useClientThemeClasses();

  const enabledKeys = useMemo(() => {
    const config = (selectedCompany?.configuracoes as Record<string, any>) || {};
    const subs = Array.isArray(config.site_submodulos) ? config.site_submodulos as string[] : [];
    return new Set(subs);
  }, [selectedCompany]);

  const availableEntries = useMemo(
    () => SITE_SUBMODULE_REGISTRY.filter((e) => enabledKeys.has(e.key)),
    [enabledKeys],
  );

  if (!moduleConfig.siteEnabled) {
    return (
      <Card className={cn("p-8 text-center", isDark ? "bg-[#0f1923] border-white/10" : "bg-white")}>
        <Lock className="h-10 w-10 mx-auto mb-3 text-slate-400" />
        <h2 className={cn("text-lg font-bold", theme.textPrimary)}>Módulo Site não habilitado</h2>
        <p className={cn("text-sm mt-1", theme.textSecondary)}>Solicite ao seu escritório contábil a ativação do módulo Site.</p>
      </Card>
    );
  }

  if (availableEntries.length === 0) {
    return (
      <Card className={cn("p-8 text-center", isDark ? "bg-[#0f1923] border-white/10" : "bg-white")}>
        <Globe className="h-10 w-10 mx-auto mb-3 text-slate-400" />
        <h2 className={cn("text-lg font-bold", theme.textPrimary)}>Nenhum submódulo do Site contratado</h2>
        <p className={cn("text-sm mt-1", theme.textSecondary)}>Contrate submódulos (E-commerce, Food, Agendamento, etc.) no Cadastro da Empresa.</p>
      </Card>
    );
  }

  // Default to first available submodule
  if (!submoduleKey) {
    return <Navigate to={`/cliente/site/${availableEntries[0].key}`} replace />;
  }

  const activeEntry = getRegistryEntry(submoduleKey);
  if (!activeEntry || !enabledKeys.has(activeEntry.key)) {
    return <Navigate to={`/cliente/site/${availableEntries[0].key}`} replace />;
  }

  const ActiveComponent = activeEntry.component;
  const isLavaJato = activeEntry.key === "site_lavajato";

  return (
    <div className={cn(isLavaJato ? "-m-3 sm:-m-5" : "space-y-4")}>
      {!isLavaJato && <div className="flex items-center gap-3">
        <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center", isDark ? "bg-sky-500/20" : "bg-sky-100")}>
          <Globe className={cn("h-5 w-5", isDark ? "text-sky-400" : "text-sky-600")} />
        </div>
        <div>
          <h1 className={cn("text-xl font-bold", theme.textPrimary)}>Meu Site</h1>
          <p className={cn("text-xs", theme.textSecondary)}>Configure cada tipo de site contratado.</p>
        </div>
      </div>}

      {/* Tabs */}
      {!isLavaJato && <div className={cn("flex gap-1 overflow-x-auto p-1 rounded-xl", isDark ? "bg-white/5" : "bg-slate-100")}>
        {availableEntries.map((e) => {
          const Icon = e.icon;
          const isActive = e.key === submoduleKey;
          return (
            <button
              key={e.key}
              onClick={() => navigate(`/cliente/site/${e.key}`)}
              className={cn(
                "flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-all",
                isActive
                  ? isDark
                    ? "bg-sky-500/20 text-sky-300 shadow-inner"
                    : "bg-white text-sky-700 shadow-sm"
                  : isDark
                    ? "text-slate-400 hover:text-white hover:bg-white/5"
                    : "text-slate-600 hover:text-slate-900 hover:bg-white/60",
              )}
            >
              <Icon className="h-4 w-4" />
              {e.label}
              {!e.implemented && (
                <span className={cn("ml-1 text-[10px] px-1.5 py-0.5 rounded-full", isDark ? "bg-amber-500/20 text-amber-300" : "bg-amber-100 text-amber-700")}>
                  em breve
                </span>
              )}
            </button>
          );
        })}
      </div>}

      <Suspense fallback={<div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin" /></div>}>
        <ActiveComponent {...(activeEntry.props || {})} />
      </Suspense>
    </div>
  );
};

export default ClienteSite;
