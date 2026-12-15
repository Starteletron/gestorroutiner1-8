import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";

interface Seo {
  title?: string;
  description?: string;
  og_image?: string;
  ga_id?: string;
  meta_pixel_id?: string;
}

interface Props { value: Seo; onChange: (v: Seo) => void; }

export const SeoBlock = ({ value, onChange }: Props) => {
  const { isDark, theme } = useClientThemeClasses();
  const inputCls = cn(isDark && "bg-white/5 border-white/15 text-white");
  const set = (patch: Partial<Seo>) => onChange({ ...value, ...patch });

  return (
    <Card className={cn("p-4 space-y-4", isDark ? "bg-[#0f1923] border-white/10" : "bg-white")}>
      <div>
        <h3 className={cn("text-base font-bold", theme.textPrimary)}>SEO & Analytics</h3>
        <p className={cn("text-xs", theme.textSecondary)}>Como seu site aparece no Google e nas redes.</p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label className={theme.textPrimary}>Título (Title)</Label>
          <Input value={value.title || ""} onChange={(e) => set({ title: e.target.value })} maxLength={60} className={inputCls} />
        </div>
        <div className="space-y-1.5">
          <Label className={theme.textPrimary}>Imagem Social (OG)</Label>
          <Input value={value.og_image || ""} onChange={(e) => set({ og_image: e.target.value })} placeholder="https://..." className={inputCls} />
        </div>
        <div className="space-y-1.5 md:col-span-2">
          <Label className={theme.textPrimary}>Descrição</Label>
          <Textarea value={value.description || ""} onChange={(e) => set({ description: e.target.value })} maxLength={160} rows={2} className={inputCls} />
        </div>
        <div className="space-y-1.5">
          <Label className={theme.textPrimary}>Google Analytics ID</Label>
          <Input value={value.ga_id || ""} onChange={(e) => set({ ga_id: e.target.value })} placeholder="G-XXXXXXX" className={inputCls} />
        </div>
        <div className="space-y-1.5">
          <Label className={theme.textPrimary}>Meta Pixel ID</Label>
          <Input value={value.meta_pixel_id || ""} onChange={(e) => set({ meta_pixel_id: e.target.value })} className={inputCls} />
        </div>
      </div>
    </Card>
  );
};
