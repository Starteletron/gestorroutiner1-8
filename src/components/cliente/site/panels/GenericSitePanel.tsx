import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Save } from "lucide-react";
import { useClient } from "@/contexts/ClientContext";
import { useSiteSubmoduleConfig } from "@/hooks/useSiteSubmoduleConfig";
import { StatusBlock } from "../blocks/StatusBlock";
import { DomainBlock } from "../blocks/DomainBlock";
import { IdentityBlock } from "../blocks/IdentityBlock";
import { SeoBlock } from "../blocks/SeoBlock";
import { ContactBlock } from "../blocks/ContactBlock";
import { cn } from "@/lib/utils";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";

export interface CustomField {
  key: string;
  label: string;
  type?: "text" | "textarea" | "number" | "url";
  placeholder?: string;
}

interface Props {
  submoduleKey: string;
  pathPrefix: string;
  title: string;
  description: string;
  customFields?: CustomField[];
  extra?: (config: Record<string, any>, setConfig: (c: Record<string, any>) => void) => React.ReactNode;
}

export const GenericSitePanel = ({ submoduleKey, pathPrefix, title, description, customFields = [], extra }: Props) => {
  const { selectedCompany } = useClient();
  const { isDark, theme } = useClientThemeClasses();
  const { data, isLoading, save } = useSiteSubmoduleConfig(selectedCompany?.id, submoduleKey);

  const [ativo, setAtivo] = useState(false);
  const [slug, setSlug] = useState("");
  const [identidade, setIdentidade] = useState<Record<string, any>>({});
  const [seo, setSeo] = useState<Record<string, any>>({});
  const [contato, setContato] = useState<Record<string, any>>({});
  const [config, setConfig] = useState<Record<string, any>>({});

  useEffect(() => {
    if (data) {
      setAtivo(data.ativo);
      setSlug(data.slug || "");
      setIdentidade(data.identidade || {});
      setSeo(data.seo || {});
      setContato(data.contato || {});
      setConfig(data.config || {});
    }
  }, [data]);

  const onSave = () => save.mutate({ ativo, slug: slug || null, identidade, seo, contato, config });

  const inputCls = cn(isDark && "bg-white/5 border-white/15 text-white");

  if (isLoading) return <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin" /></div>;

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className={cn("text-xl font-bold", theme.textPrimary)}>{title}</h2>
          <p className={cn("text-xs", theme.textSecondary)}>{description}</p>
        </div>
        <Button onClick={onSave} disabled={save.isPending}>
          {save.isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
          Salvar
        </Button>
      </div>

      <StatusBlock ativo={ativo} onChange={setAtivo} />
      <DomainBlock slug={slug} onChangeSlug={setSlug} pathPrefix={pathPrefix} />
      <IdentityBlock value={identidade} onChange={setIdentidade} />

      {customFields.length > 0 && (
        <Card className={cn("p-4 space-y-4", isDark ? "bg-[#0f1923] border-white/10" : "bg-white")}>
          <h3 className={cn("text-base font-bold", theme.textPrimary)}>Conteúdo</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {customFields.map((f) => (
              <div key={f.key} className={cn("space-y-1.5", f.type === "textarea" && "md:col-span-2")}>
                <Label className={theme.textPrimary}>{f.label}</Label>
                {f.type === "textarea" ? (
                  <Textarea
                    value={config[f.key] || ""}
                    onChange={(e) => setConfig({ ...config, [f.key]: e.target.value })}
                    placeholder={f.placeholder}
                    rows={3}
                    className={inputCls}
                  />
                ) : (
                  <Input
                    type={f.type === "number" ? "number" : "text"}
                    value={config[f.key] ?? ""}
                    onChange={(e) => setConfig({ ...config, [f.key]: e.target.value })}
                    placeholder={f.placeholder}
                    className={inputCls}
                  />
                )}
              </div>
            ))}
          </div>
        </Card>
      )}

      {extra?.(config, setConfig)}

      <ContactBlock value={contato} onChange={setContato} />
      <SeoBlock value={seo} onChange={setSeo} />

      <div className="flex justify-end">
        <Button onClick={onSave} disabled={save.isPending} size="lg">
          {save.isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
          Salvar configurações
        </Button>
      </div>
    </div>
  );
};
