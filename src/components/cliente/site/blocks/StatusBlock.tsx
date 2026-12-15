import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";

interface Props {
  ativo: boolean;
  onChange: (v: boolean) => void;
  label?: string;
  desc?: string;
}

export const StatusBlock = ({ ativo, onChange, label = "Site ativo", desc = "Quando ativo, este site fica acessível ao público." }: Props) => {
  const { isDark, theme } = useClientThemeClasses();
  return (
    <Card className={cn("p-4 flex items-center justify-between", isDark ? "bg-[#0f1923] border-white/10" : "bg-white")}>
      <div className="space-y-0.5">
        <Label className={theme.textPrimary}>{label}</Label>
        <p className={cn("text-xs", theme.textSecondary)}>{desc}</p>
      </div>
      <Switch checked={ativo} onCheckedChange={onChange} />
    </Card>
  );
};
