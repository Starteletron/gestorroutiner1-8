import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";

interface Props {
  slug: string;
  onChangeSlug: (v: string) => void;
  pathPrefix: string; // ex.: "/site/institucional/" or "/loja/"
}

export const DomainBlock = ({ slug, onChangeSlug, pathPrefix }: Props) => {
  const { isDark, theme } = useClientThemeClasses();
  const inputCls = cn(isDark && "bg-white/5 border-white/15 text-white");
  const isPreview = typeof window !== "undefined" && (window.location.hostname.includes("lovable.app") || window.location.hostname === "localhost");
  const origin = isPreview ? "https://gestorroutiner.com" : window.location.origin;
  const url = `${origin}${pathPrefix}${slug || ""}`;

  return (
    <Card className={cn("p-4 space-y-3", isDark ? "bg-[#0f1923] border-white/10" : "bg-white")}>
      <div>
        <h3 className={cn("text-base font-bold", theme.textPrimary)}>Endereço público</h3>
        <p className={cn("text-xs", theme.textSecondary)}>URL onde este site ficará acessível.</p>
      </div>
      <div className="space-y-1.5">
        <Label className={theme.textPrimary}>Slug</Label>
        <div className="flex items-center gap-2">
          <span className={cn("text-xs whitespace-nowrap", theme.textSecondary)}>{origin}{pathPrefix}</span>
          <Input
            value={slug}
            onChange={(e) => onChangeSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
            placeholder="meu-site"
            className={cn("max-w-[240px]", inputCls)}
          />
        </div>
      </div>
      {slug && (
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="bg-sky-500/10 text-sky-500 border-sky-500/30">Preview</Badge>
          <a href={url} target="_blank" rel="noopener" className="text-xs text-sky-400 hover:underline break-all">{url}</a>
        </div>
      )}
    </Card>
  );
};
