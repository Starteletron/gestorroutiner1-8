import { useRef } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Printer, Download, ExternalLink, FileText } from "lucide-react";

export interface DanfePreview {
  url: string;
  title?: string;
  subtitle?: string;
}

/**
 * Visualizador interno de DANFE (PDF da NF-e) em modal centralizado.
 * Evita abrir nova aba/janela lateral — usado no financeiro e no armazém.
 */
export function DanfeViewerDialog({
  preview,
  onClose,
}: {
  preview: DanfePreview | null;
  onClose: () => void;
}) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const handlePrint = () => {
    try {
      iframeRef.current?.contentWindow?.focus();
      iframeRef.current?.contentWindow?.print();
    } catch {
      if (preview?.url) window.open(preview.url, "_blank");
    }
  };

  const url = preview?.url ?? null;

  return (
    <Dialog open={!!url} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-5xl w-[95vw] h-[90vh] p-0 flex flex-col rounded-none shadow-none border gap-0">
        <DialogHeader className="p-4 border-b flex-row items-center justify-between space-y-0">
          <div className="flex items-center gap-3 min-w-0">
            <FileText className="h-5 w-5 shrink-0 text-primary" />
            <div className="min-w-0">
              <DialogTitle className="text-base truncate">{preview?.title || "DANFE"}</DialogTitle>
              <DialogDescription className="text-xs truncate">
                {preview?.subtitle || "Visualização da nota fiscal"}
              </DialogDescription>
            </div>
          </div>
          <div className="flex gap-2 shrink-0 pr-8">
            <Button size="sm" className="rounded-none" onClick={handlePrint}>
              <Printer className="h-4 w-4 mr-2" /> Imprimir
            </Button>
            {url && (
              <>
                <Button size="sm" variant="outline" className="rounded-none" asChild>
                  <a href={url} download target="_blank" rel="noreferrer">
                    <Download className="h-4 w-4" />
                  </a>
                </Button>
                <Button size="sm" variant="outline" className="rounded-none" asChild>
                  <a href={url} target="_blank" rel="noreferrer" title="Abrir em nova aba">
                    <ExternalLink className="h-4 w-4" />
                  </a>
                </Button>
              </>
            )}
          </div>
        </DialogHeader>
        <div className="flex-1 bg-muted min-h-0">
          {url && <iframe ref={iframeRef} src={url} title="DANFE" className="w-full h-full border-0" />}
        </div>
      </DialogContent>
    </Dialog>
  );
}
