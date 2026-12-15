import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Sparkles, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useClient } from "@/contexts/ClientContext";
import { useSiteSubmoduleConfig } from "@/hooks/useSiteSubmoduleConfig";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { cn } from "@/lib/utils";

interface Props {
  submoduleKey: string;
  title: string;
  description: string;
  features: string[];
}

export const ComingSoonPanel = ({ submoduleKey, title, description, features }: Props) => {
  const { selectedCompany } = useClient();
  const { isDark, theme } = useClientThemeClasses();
  const { data, isLoading, save } = useSiteSubmoduleConfig(selectedCompany?.id, submoduleKey);
  const [interesse, setInteresse] = useState(false);

  useEffect(() => {
    if (data) setInteresse(!!data.config?.interesse);
  }, [data]);

  const toggle = (v: boolean) => {
    setInteresse(v);
    save.mutate({ config: { ...(data?.config || {}), interesse: v } });
  };

  return (
    <div className="space-y-4">
      <Card className={cn("p-8 text-center space-y-4", isDark ? "bg-[#0f1923] border-white/10" : "bg-white")}>
        <div className="inline-flex w-16 h-16 items-center justify-center rounded-full bg-sky-500/10">
          <Sparkles className="h-8 w-8 text-sky-500" />
        </div>
        <div>
          <h2 className={cn("text-2xl font-bold", theme.textPrimary)}>{title}</h2>
          <p className={cn("text-sm mt-1", theme.textSecondary)}>{description}</p>
        </div>
        <div className={cn("inline-block text-xs px-3 py-1 rounded-full", isDark ? "bg-amber-500/10 text-amber-400" : "bg-amber-100 text-amber-700")}>
          Em desenvolvimento
        </div>
      </Card>

      <Card className={cn("p-5 space-y-3", isDark ? "bg-[#0f1923] border-white/10" : "bg-white")}>
        <h3 className={cn("font-bold", theme.textPrimary)}>O que virá</h3>
        <ul className={cn("text-sm space-y-1.5 list-disc pl-5", theme.textSecondary)}>
          {features.map((f) => <li key={f}>{f}</li>)}
        </ul>
      </Card>

      <Card className={cn("p-5 flex items-center justify-between", isDark ? "bg-[#0f1923] border-white/10" : "bg-white")}>
        <div>
          <p className={cn("font-medium", theme.textPrimary)}>Tenho interesse neste módulo</p>
          <p className={cn("text-xs", theme.textSecondary)}>Avisaremos assim que estiver disponível.</p>
        </div>
        {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Switch checked={interesse} onCheckedChange={toggle} disabled={save.isPending} />}
      </Card>
    </div>
  );
};
