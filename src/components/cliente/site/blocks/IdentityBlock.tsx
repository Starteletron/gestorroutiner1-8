import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";

interface Identidade {
  logo_url?: string;
  cor_primaria?: string;
  cor_secundaria?: string;
  fonte?: string;
  favicon_url?: string;
}

interface Props {
  value: Identidade;
  onChange: (v: Identidade) => void;
}

export const IdentityBlock = ({ value, onChange }: Props) => {
  const { isDark, theme } = useClientThemeClasses();
  const inputCls = cn(isDark && "bg-white/5 border-white/15 text-white");

  const set = (patch: Partial<Identidade>) => onChange({ ...value, ...patch });

  return (
    <Card className={cn("p-4 space-y-4", isDark ? "bg-[#0f1923] border-white/10" : "bg-white")}>
      <div>
        <h3 className={cn("text-base font-bold", theme.textPrimary)}>Identidade Visual</h3>
        <p className={cn("text-xs", theme.textSecondary)}>Logo, cores e tipografia do seu site.</p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label className={theme.textPrimary}>URL do Logo</Label>
          <Input value={value.logo_url || ""} onChange={(e) => set({ logo_url: e.target.value })} placeholder="https://..." className={inputCls} />
        </div>
        <div className="space-y-1.5">
          <Label className={theme.textPrimary}>URL do Favicon</Label>
          <Input value={value.favicon_url || ""} onChange={(e) => set({ favicon_url: e.target.value })} placeholder="https://..." className={inputCls} />
        </div>
        <div className="space-y-1.5">
          <Label className={theme.textPrimary}>Cor Primária</Label>
          <Input type="color" value={value.cor_primaria || "#0ea5e9"} onChange={(e) => set({ cor_primaria: e.target.value })} className={cn("h-10", inputCls)} />
        </div>
        <div className="space-y-1.5">
          <Label className={theme.textPrimary}>Cor Secundária</Label>
          <Input type="color" value={value.cor_secundaria || "#0f172a"} onChange={(e) => set({ cor_secundaria: e.target.value })} className={cn("h-10", inputCls)} />
        </div>
        <div className="space-y-1.5 md:col-span-2">
          <Label className={theme.textPrimary}>Fonte</Label>
          <Input value={value.fonte || ""} onChange={(e) => set({ fonte: e.target.value })} placeholder="Inter, Poppins, Roboto..." className={inputCls} />
        </div>
      </div>
    </Card>
  );
};
