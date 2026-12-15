import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";

interface Contato {
  whatsapp?: string;
  telefone?: string;
  email?: string;
  instagram?: string;
  facebook?: string;
}

interface Props { value: Contato; onChange: (v: Contato) => void; }

export const ContactBlock = ({ value, onChange }: Props) => {
  const { isDark, theme } = useClientThemeClasses();
  const inputCls = cn(isDark && "bg-white/5 border-white/15 text-white");
  const set = (patch: Partial<Contato>) => onChange({ ...value, ...patch });

  const fields: [keyof Contato, string, string][] = [
    ["whatsapp", "WhatsApp", "5511999999999"],
    ["telefone", "Telefone", "(11) 3333-3333"],
    ["email", "E-mail", "contato@..."],
    ["instagram", "Instagram", "@usuario"],
    ["facebook", "Facebook", "facebook.com/..."],
  ];

  return (
    <Card className={cn("p-4 space-y-4", isDark ? "bg-[#0f1923] border-white/10" : "bg-white")}>
      <div>
        <h3 className={cn("text-base font-bold", theme.textPrimary)}>Contato & Redes</h3>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {fields.map(([k, label, ph]) => (
          <div key={k} className="space-y-1.5">
            <Label className={theme.textPrimary}>{label}</Label>
            <Input value={value[k] || ""} onChange={(e) => set({ [k]: e.target.value } as any)} placeholder={ph} className={inputCls} />
          </div>
        ))}
      </div>
    </Card>
  );
};
