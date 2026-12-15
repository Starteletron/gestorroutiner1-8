import { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "@/hooks/use-toast";
import { useClient } from "@/contexts/ClientContext";
import { Copy, Maximize2, Plus, Printer, RotateCcw, Save, Star, Trash2 } from "lucide-react";
import LabelTemplateEditor from "./LabelTemplateEditor";
import LabelPreview from "./LabelPreview";
import LabelPreviewDialog from "./LabelPreviewDialog";
import { useLabelTemplates } from "./useLabelTemplates";
import {
  defaultConfig,
  printLabelsWithTemplate,
  sampleData,
  systemTemplatesFor,
  type LabelTemplateConfig,
  type LabelTemplateType,
} from "./labelTemplate";

export default function LabelTemplateTab() {
  const { selectedCompany } = useClient();
  const [tipo, setTipo] = useState<LabelTemplateType>("mercadoria");
  const { templates, create, update, remove, setDefault, duplicate, isLoading } = useLabelTemplates(tipo);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [nome, setNome] = useState("");
  const [config, setConfig] = useState<LabelTemplateConfig>(defaultConfig("mercadoria"));
  const [saving, setSaving] = useState(false);
  const [zoom, setZoom] = useState<number | "fit">("fit");
  const [zoomDialog, setZoomDialog] = useState<{ config: LabelTemplateConfig; nome?: string } | null>(null);

  const systemTemplates = useMemo(() => systemTemplatesFor(tipo), [tipo]);

  const selected = useMemo(() => templates.find((t) => t.id === selectedId) ?? null, [templates, selectedId]);

  useEffect(() => {
    const next = templates.find((t) => t.id === selectedId) ?? templates.find((t) => t.is_default) ?? templates[0] ?? null;
    if (next?.id !== selectedId) setSelectedId(next?.id ?? null);
  }, [templates, selectedId]);

  useEffect(() => {
    setNome(selected?.nome ?? "");
    setConfig(selected?.config ?? defaultConfig(tipo));
  }, [selected, tipo]);

  const preview = useMemo(() => {
    const base = sampleData(tipo);
    return { ...base, empresa: selectedCompany?.nome_fantasia || selectedCompany?.razao_social || base.empresa };
  }, [tipo, selectedCompany]);

  const handleCreate = async () => {
    try {
      const created: any = await create(`Modelo ${templates.length + 1}`, tipo);
      if (created?.id) setSelectedId(created.id);
      toast({ title: "Modelo criado" });
    } catch (e: any) {
      toast({ title: "Erro ao criar modelo", description: e.message, variant: "destructive" });
    }
  };

  const handleSave = async () => {
    if (!selected) {
      await handleCreate();
      return;
    }
    setSaving(true);
    try {
      await update(selected.id, { nome: nome.trim() || selected.nome, config });
      toast({ title: "Modelo salvo" });
    } catch (e: any) {
      toast({ title: "Erro ao salvar", description: e.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const cardClass = "rounded-none border-border shadow-none";

  return (
    <div className="space-y-4">
      <Card className={cardClass}>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 py-3">
          <CardTitle className="text-base">Personalizar etiqueta</CardTitle>
          <Tabs value={tipo} onValueChange={(v) => setTipo(v as LabelTemplateType)}>
            <TabsList className="rounded-none">
              <TabsTrigger value="mercadoria" className="rounded-none text-xs">Mercadoria</TabsTrigger>
              <TabsTrigger value="posicao" className="rounded-none text-xs">Posição / endereço</TabsTrigger>
            </TabsList>
          </Tabs>
        </CardHeader>
        <CardContent className="flex flex-wrap items-end gap-2">
          <div className="min-w-56 flex-1">
            <Label className="text-xs">Modelos</Label>
            <div className="flex flex-wrap gap-2">
              {templates.map((t) => (
                <Button
                  key={t.id}
                  size="sm"
                  variant={t.id === selectedId ? "default" : "outline"}
                  className="rounded-none"
                  onClick={() => setSelectedId(t.id)}
                >
                  {t.nome}
                  {t.is_default && <Star className="ml-2 h-3 w-3 fill-current" />}
                </Button>
              ))}
              {!templates.length && !isLoading && (
                <Badge variant="secondary" className="rounded-none">Nenhum modelo — usando o padrão de fábrica</Badge>
              )}
            </div>
          </div>
          <Button size="sm" variant="outline" className="rounded-none" onClick={handleCreate}>
            <Plus className="mr-2 h-4 w-4" /> Novo modelo
          </Button>
        </CardContent>
      </Card>

      <Card className={cardClass}>
        <CardHeader className="py-3">
          <CardTitle className="text-sm">Modelos do sistema</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {systemTemplates.map((t) => (
            <div key={t.id} className="flex flex-col gap-2 border border-border p-3">
              <button
                type="button"
                className="group relative min-h-0 text-left"
                onClick={() => setZoomDialog({ config: t.config, nome: t.nome })}
                aria-label={`Ampliar etiqueta ${t.nome}`}
              >
                <LabelPreview config={t.config} data={preview} maxScale={1.4} />
                <span className="pointer-events-none absolute right-2 top-2 flex items-center gap-1 bg-background/90 px-2 py-1 text-[11px] text-foreground opacity-0 transition-opacity group-hover:opacity-100">
                  <Maximize2 className="h-3 w-3" /> Ampliar
                </span>
              </button>

              <div>
                <p className="text-sm font-medium">{t.nome}</p>
                <p className="text-xs text-muted-foreground">{t.descricao}</p>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {t.config.widthMm} x {t.config.heightMm} mm · {t.config.code.type === "qrcode" ? "QR Code" : "Código de barras"}
                </p>
              </div>
              <div className="mt-auto flex flex-wrap gap-2">
                <Button size="sm" variant="outline" className="rounded-none"
                  onClick={() => { setConfig(t.config); toast({ title: "Modelo aplicado", description: "Ajuste e salve como modelo da empresa." }); }}>
                  Usar este modelo
                </Button>
                <Button size="sm" variant="ghost" className="rounded-none"
                  onClick={async () => {
                    try {
                      const created: any = await create(t.nome, tipo, t.config);
                      if (created?.id) setSelectedId(created.id);
                      setConfig(t.config);
                      toast({ title: "Salvo como modelo da empresa" });
                    } catch (e: any) {
                      toast({ title: "Erro ao salvar", description: e.message, variant: "destructive" });
                    }
                  }}>
                  Salvar como meu
                </Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_420px]">
        <div className="space-y-4">
          <Card className={cardClass}>
            <CardContent className="flex flex-wrap items-end gap-2 p-4">
              <div className="min-w-48 flex-1">
                <Label className="text-xs">Nome do modelo</Label>
                <Input className="rounded-none" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Térmica padrão" />
              </div>
              <Button size="sm" className="rounded-none" onClick={handleSave} disabled={saving}>
                <Save className="mr-2 h-4 w-4" /> Salvar
              </Button>
              <Button size="sm" variant="outline" className="rounded-none" disabled={!selected}
                onClick={async () => { if (selected) { await duplicate(selected); toast({ title: "Modelo duplicado" }); } }}>
                <Copy className="mr-2 h-4 w-4" /> Duplicar
              </Button>
              <Button size="sm" variant="outline" className="rounded-none" disabled={!selected || selected.is_default}
                onClick={async () => { if (selected) { await setDefault(selected.id, tipo); toast({ title: "Definido como padrão" }); } }}>
                <Star className="mr-2 h-4 w-4" /> Tornar padrão
              </Button>
              <Button size="sm" variant="outline" className="rounded-none" onClick={() => setConfig(defaultConfig(tipo))}>
                <RotateCcw className="mr-2 h-4 w-4" /> Restaurar padrão
              </Button>
              <Button size="sm" variant="destructive" className="rounded-none" disabled={!selected}
                onClick={async () => {
                  if (!selected) return;
                  await remove(selected.id);
                  setSelectedId(null);
                  toast({ title: "Modelo excluído" });
                }}>
                <Trash2 className="mr-2 h-4 w-4" /> Excluir
              </Button>
            </CardContent>
          </Card>

          <LabelTemplateEditor tipo={tipo} config={config} onChange={setConfig} />
        </div>

        <div className="space-y-3 lg:sticky lg:top-4 lg:self-start">
          <Card className={cardClass}>
            <CardHeader className="flex flex-row items-center justify-between gap-2 py-3">
              <CardTitle className="text-sm">Pré-visualização</CardTitle>
              <div className="flex flex-wrap gap-1">
                {([["fit", "Ajustar"], [0.5, "50%"], [1, "100%"], [1.5, "150%"], [2, "200%"]] as const).map(
                  ([value, label]) => (
                    <Button
                      key={String(value)}
                      size="sm"
                      variant={zoom === value ? "default" : "outline"}
                      className="h-7 rounded-none px-2 text-[11px]"
                      onClick={() => setZoom(value as number | "fit")}
                    >
                      {label}
                    </Button>
                  ),
                )}
                <Button
                  size="sm"
                  variant="secondary"
                  className="h-7 rounded-none px-2 text-[11px]"
                  onClick={() => setZoomDialog({ config, nome: nome || selected?.nome })}
                >
                  <Maximize2 className="mr-1 h-3 w-3" /> Ampliar
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <LabelPreview config={config} data={preview} scale={zoom} />
              <div className="flex gap-2">
                <Button size="sm" variant="outline" className="flex-1 rounded-none"
                  onClick={() => printLabelsWithTemplate(config, [preview])}>
                  <Printer className="mr-2 h-4 w-4" /> Imprimir teste
                </Button>
                <Button size="sm" variant="outline" className="rounded-none"
                  onClick={() => setZoomDialog({ config, nome: nome || selected?.nome })}>
                  <Maximize2 className="mr-2 h-4 w-4" /> Ver em tela cheia
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                {config.widthMm} x {config.heightMm} mm · {config.orientation}
              </p>
            </CardContent>
          </Card>
        </div>
      </div>

      <LabelPreviewDialog
        open={!!zoomDialog}
        onOpenChange={(o) => !o && setZoomDialog(null)}
        config={zoomDialog?.config ?? config}
        data={preview}
        nome={zoomDialog?.nome}
      />
    </div>
  );

}
