import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowDown, ArrowUp } from "lucide-react";
import {
  fieldsFor,
  type LabelFieldKey,
  type LabelTemplateConfig,
  type LabelTemplateType,
} from "./labelTemplate";

interface Props {
  tipo: LabelTemplateType;
  config: LabelTemplateConfig;
  onChange: (config: LabelTemplateConfig) => void;
}

const PRESETS = [
  { label: "50 x 30 mm (térmica)", w: 50, h: 30 },
  { label: "60 x 40 mm", w: 60, h: 40 },
  { label: "100 x 50 mm", w: 100, h: 50 },
];

export default function LabelTemplateEditor({ tipo, config, onChange }: Props) {
  const fieldLabels = Object.fromEntries(fieldsFor(tipo).map((f) => [f.key, f.label])) as Record<LabelFieldKey, string>;
  const set = (patch: Partial<LabelTemplateConfig>) => onChange({ ...config, ...patch });

  const move = (index: number, dir: -1 | 1) => {
    const next = [...config.fields];
    const target = index + dir;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    set({ fields: next });
  };

  const toggleField = (index: number, enabled: boolean) => {
    const next = config.fields.map((f, i) => (i === index ? { ...f, enabled } : f));
    set({ fields: next });
  };

  const cardClass = "rounded-none border-border shadow-none";

  return (
    <div className="space-y-4">
      <Card className={cardClass}>
        <CardHeader className="py-3"><CardTitle className="text-sm">Papel</CardTitle></CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Label className="text-xs">Tamanho</Label>
            <Select
              value={PRESETS.find((p) => p.w === config.widthMm && p.h === config.heightMm)?.label ?? "custom"}
              onValueChange={(v) => {
                const p = PRESETS.find((x) => x.label === v);
                if (p) set({ widthMm: p.w, heightMm: p.h });
              }}
            >
              <SelectTrigger className="rounded-none"><SelectValue /></SelectTrigger>
              <SelectContent>
                {PRESETS.map((p) => <SelectItem key={p.label} value={p.label}>{p.label}</SelectItem>)}
                <SelectItem value="custom">Medida livre</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">Largura (mm)</Label>
            <Input className="rounded-none" type="number" min={20} value={config.widthMm}
              onChange={(e) => set({ widthMm: Number(e.target.value) || 50 })} />
          </div>
          <div>
            <Label className="text-xs">Altura (mm)</Label>
            <Input className="rounded-none" type="number" min={15} value={config.heightMm}
              onChange={(e) => set({ heightMm: Number(e.target.value) || 30 })} />
          </div>
          <div>
            <Label className="text-xs">Margem interna (mm)</Label>
            <Input className="rounded-none" type="number" step={0.5} min={0} value={config.paddingMm}
              onChange={(e) => set({ paddingMm: Number(e.target.value) || 0 })} />
          </div>
          <div>
            <Label className="text-xs">Orientação</Label>
            <Select value={config.orientation} onValueChange={(v: any) => set({ orientation: v })}>
              <SelectTrigger className="rounded-none"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="retrato">Retrato</SelectItem>
                <SelectItem value="paisagem">Paisagem</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <Card className={cardClass}>
        <CardHeader className="py-3"><CardTitle className="text-sm">Campos exibidos</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          <p className="text-xs text-muted-foreground">O primeiro campo ativo é impresso como título.</p>
          {config.fields.map((f, i) => (
            <div key={f.key} className="flex items-center gap-2 border border-border px-2 py-1.5">
              <Switch checked={f.enabled} onCheckedChange={(v) => toggleField(i, v)} />
              <span className="flex-1 text-sm">{fieldLabels[f.key] || f.key}</span>
              <Button variant="ghost" size="icon" className="h-7 w-7 rounded-none" aria-label="Mover para cima" onClick={() => move(i, -1)}>
                <ArrowUp className="h-3.5 w-3.5" />
              </Button>
              <Button variant="ghost" size="icon" className="h-7 w-7 rounded-none" aria-label="Mover para baixo" onClick={() => move(i, 1)}>
                <ArrowDown className="h-3.5 w-3.5" />
              </Button>
            </div>
          ))}
          <div>
            <Label className="text-xs">Texto livre</Label>
            <Input className="rounded-none" value={config.freeText} placeholder="Ex.: Conferido por ____"
              onChange={(e) => set({ freeText: e.target.value })} />
          </div>
        </CardContent>
      </Card>

      <Card className={cardClass}>
        <CardHeader className="py-3"><CardTitle className="text-sm">Código</CardTitle></CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <div className="flex items-center gap-2 sm:col-span-2">
            <Switch checked={config.code.show} onCheckedChange={(v) => set({ code: { ...config.code, show: v } })} />
            <span className="text-sm">Imprimir código</span>
          </div>
          <div>
            <Label className="text-xs">Tipo</Label>
            <Select value={config.code.type} onValueChange={(v: any) => set({ code: { ...config.code, type: v } })}>
              <SelectTrigger className="rounded-none"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="barcode">Código de barras (Code128)</SelectItem>
                <SelectItem value="qrcode">QR Code</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">Altura (mm)</Label>
            <Input className="rounded-none" type="number" min={4} value={config.code.heightMm}
              onChange={(e) => set({ code: { ...config.code, heightMm: Number(e.target.value) || 10 } })} />
          </div>
          <div>
            <Label className="text-xs">Largura das barras</Label>
            <Input className="rounded-none" type="number" step={0.1} min={0.6} value={config.code.barWidth}
              onChange={(e) => set({ code: { ...config.code, barWidth: Number(e.target.value) || 1.3 } })} />
          </div>
          <div className="flex items-center gap-2">
            <Switch checked={config.code.showText} onCheckedChange={(v) => set({ code: { ...config.code, showText: v } })} />
            <span className="text-sm">Mostrar o número</span>
          </div>
        </CardContent>
      </Card>

      <Card className={cardClass}>
        <CardHeader className="py-3"><CardTitle className="text-sm">Tipografia e cabeçalho</CardTitle></CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label className="text-xs">Tamanho do título (pt)</Label>
            <Input className="rounded-none" type="number" min={4} value={config.typography.titleSize}
              onChange={(e) => set({ typography: { ...config.typography, titleSize: Number(e.target.value) || 8 } })} />
          </div>
          <div>
            <Label className="text-xs">Tamanho dos textos (pt)</Label>
            <Input className="rounded-none" type="number" min={4} value={config.typography.textSize}
              onChange={(e) => set({ typography: { ...config.typography, textSize: Number(e.target.value) || 6 } })} />
          </div>
          <div className="flex items-center gap-2">
            <Switch checked={config.typography.titleBold}
              onCheckedChange={(v) => set({ typography: { ...config.typography, titleBold: v } })} />
            <span className="text-sm">Título em negrito</span>
          </div>
          <div>
            <Label className="text-xs">Alinhamento</Label>
            <Select value={config.typography.align} onValueChange={(v: any) => set({ typography: { ...config.typography, align: v } })}>
              <SelectTrigger className="rounded-none"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="left">Esquerda</SelectItem>
                <SelectItem value="center">Centralizado</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-2 sm:col-span-2">
            <Switch checked={config.header.enabled} onCheckedChange={(v) => set({ header: { ...config.header, enabled: v } })} />
            <span className="text-sm">Exibir cabeçalho</span>
          </div>
          {config.header.enabled && (
            <>
              <div className="flex items-center gap-2">
                <Switch checked={config.header.showCompany}
                  onCheckedChange={(v) => set({ header: { ...config.header, showCompany: v } })} />
                <span className="text-sm">Nome da empresa</span>
              </div>
              <div>
                <Label className="text-xs">Texto do cabeçalho</Label>
                <Input className="rounded-none" value={config.header.text}
                  onChange={(e) => set({ header: { ...config.header, text: e.target.value } })} />
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <Card className={cardClass}>
        <CardHeader className="py-3"><CardTitle className="text-sm">Rodapé</CardTitle></CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          {(["left", "right"] as const).map((side) => (
            <div key={side}>
              <Label className="text-xs">{side === "left" ? "Esquerda" : "Direita"}</Label>
              <Select
                value={config.footer[side]}
                onValueChange={(v: any) => set({ footer: { ...config.footer, [side]: v } })}
              >
                <SelectTrigger className="rounded-none"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Nenhum</SelectItem>
                  {fieldsFor(tipo).map((f) => <SelectItem key={f.key} value={f.key}>{f.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
