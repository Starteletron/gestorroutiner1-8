import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Printer } from "lucide-react";
import LabelPreview from "./LabelPreview";
import { printLabelsWithTemplate, type LabelData, type LabelTemplateConfig } from "./labelTemplate";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  config: LabelTemplateConfig;
  data: LabelData;
  nome?: string;
}

const ZOOMS = [["fit", "Ajustar"], [1, "100%"], [1.5, "150%"], [2, "200%"], [3, "300%"]] as const;

export default function LabelPreviewDialog({ open, onOpenChange, config, data, nome }: Props) {
  const [zoom, setZoom] = useState<number | "fit">(2);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[95vw] rounded-none sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle className="text-base">{nome ? `Etiqueta — ${nome}` : "Pré-visualização da etiqueta"}</DialogTitle>
        </DialogHeader>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1">
            {ZOOMS.map(([value, label]) => (
              <Button
                key={String(value)}
                size="sm"
                variant={zoom === value ? "default" : "outline"}
                className="h-7 rounded-none px-2 text-[11px]"
                onClick={() => setZoom(value as number | "fit")}
              >
                {label}
              </Button>
            ))}
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-muted-foreground">
              {config.widthMm} x {config.heightMm} mm · {config.orientation}
            </span>
            <Button size="sm" variant="outline" className="rounded-none"
              onClick={() => printLabelsWithTemplate(config, [data])}>
              <Printer className="mr-2 h-4 w-4" /> Imprimir teste
            </Button>
          </div>
        </div>

        <div className="max-h-[70vh] overflow-auto border border-border p-4">
          <LabelPreview config={config} data={data} scale={zoom} maxScale={6} className="w-full" />
        </div>
      </DialogContent>
    </Dialog>
  );
}
