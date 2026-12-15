import { useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { Camera, Upload, X, FileText, ChevronLeft, ChevronRight, Loader2 } from "lucide-react";

export type SeparationAttachmentKind =
  | "mercadoria"
  | "embalagem"
  | "lacre"
  | "documento"
  | "outros";

export interface SeparationAttachment {
  url: string;
  kind: SeparationAttachmentKind;
  caption?: string | null;
  name?: string | null;
  mime?: string | null;
  uploaded_at?: string | null;
}

export const ATTACHMENT_KINDS: Array<{ value: SeparationAttachmentKind; label: string; hint: string }> = [
  { value: "mercadoria", label: "Mercadoria", hint: "Fotos dos produtos separados" },
  { value: "embalagem", label: "Embalagem / Volume", hint: "Caixas, paletes e volumes" },
  { value: "lacre", label: "Lacre / Etiqueta", hint: "Lacres, etiquetas e romaneio" },
  { value: "documento", label: "Documentos", hint: "PDF, XML, planilhas" },
  { value: "outros", label: "Outros", hint: "Demais registros" },
];

const isImage = (a: SeparationAttachment) =>
  (a.mime || "").startsWith("image/") || /\.(png|jpe?g|webp|gif|heic)(\?|$)/i.test(a.url);

interface Props {
  companyId?: string;
  value: SeparationAttachment[];
  onChange: (next: SeparationAttachment[]) => void;
  isDark?: boolean;
  disabled?: boolean;
}

export function SeparationAttachments({ companyId, value, onChange, isDark, disabled }: Props) {
  const [uploading, setUploading] = useState<SeparationAttachmentKind | null>(null);
  const [lightbox, setLightbox] = useState<number | null>(null);
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const upload = async (files: FileList, kind: SeparationAttachmentKind) => {
    if (!companyId) {
      toast.error("Empresa não identificada");
      return;
    }
    setUploading(kind);
    const added: SeparationAttachment[] = [];
    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (file.size > 20 * 1024 * 1024) {
          toast.error(`${file.name} excede 20MB`);
          continue;
        }
        const rawExt = file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "bin";
        const ext = rawExt.length > 5 ? "bin" : rawExt;
        const path = `${companyId}/separations/${Date.now()}_${i}_${Math.random().toString(36).slice(2)}.${ext}`;

        const { error: upErr } = await supabase.storage
          .from("company-documents")
          .upload(path, file, { cacheControl: "3600", upsert: false, contentType: file.type || undefined });
        if (upErr) throw new Error(`${file.name}: ${upErr.message}`);

        const { data: urlData, error: urlErr } = await supabase.storage
          .from("company-documents")
          .createSignedUrl(path, 60 * 60 * 24 * 365);
        if (urlErr) throw new Error(`${file.name}: ${urlErr.message}`);

        if (urlData?.signedUrl) {
          added.push({
            url: urlData.signedUrl,
            kind,
            caption: null,
            name: file.name,
            mime: file.type || null,
            uploaded_at: new Date().toISOString(),
          });
        }
      }
      if (added.length > 0) {
        onChange([...value, ...added]);
        toast.success(`${added.length} anexo(s) adicionado(s)`);
      }
    } catch (e: any) {
      if (added.length > 0) onChange([...value, ...added]);
      toast.error(e?.message || "Erro ao enviar anexos");
    } finally {
      setUploading(null);
    }
  };

  const removeAt = (index: number) => onChange(value.filter((_, i) => i !== index));
  const setCaption = (index: number, caption: string) =>
    onChange(value.map((a, i) => (i === index ? { ...a, caption } : a)));

  const images = value.filter(isImage);
  const lightboxItem = lightbox !== null ? images[lightbox] : null;

  return (
    <div className="space-y-4">
      {ATTACHMENT_KINDS.map((k) => {
        const list = value.map((a, i) => ({ a, i })).filter(({ a }) => a.kind === k.value);
        const accept = k.value === "documento" ? ".pdf,.xml,.csv,.xls,.xlsx,.doc,.docx,image/*" : "image/*";
        return (
          <div key={k.value} className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className={cn("text-xs font-semibold uppercase tracking-wide", isDark ? "text-slate-200" : "text-slate-600")}>
                  {k.label} <span className="opacity-60 font-normal normal-case">· {list.length}</span>
                </p>
                <p className="text-[11px] text-muted-foreground">{k.hint}</p>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="file"
                  multiple
                  accept={accept}
                  className="hidden"
                  ref={(el) => (inputRefs.current[`${k.value}-file`] = el)}
                  onChange={(e) => {
                    if (e.target.files?.length) upload(e.target.files, k.value);
                    e.target.value = "";
                  }}
                />
                {k.value !== "documento" && (
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    ref={(el) => (inputRefs.current[`${k.value}-cam`] = el)}
                    onChange={(e) => {
                      if (e.target.files?.length) upload(e.target.files, k.value);
                      e.target.value = "";
                    }}
                  />
                )}
                {k.value !== "documento" && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={disabled || uploading !== null}
                    onClick={() => inputRefs.current[`${k.value}-cam`]?.click()}
                    className="h-8 gap-1.5 text-xs"
                    title="Tirar foto"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    Câmera
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={disabled || uploading !== null}
                  onClick={() => inputRefs.current[`${k.value}-file`]?.click()}
                  className="h-8 gap-1.5 text-xs"
                >
                  {uploading === k.value ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                  {uploading === k.value ? "Enviando..." : "Anexar"}
                </Button>
              </div>
            </div>

            {list.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {list.map(({ a, i }) => (
                  <div
                    key={i}
                    className={cn(
                      "relative rounded-lg overflow-hidden border group",
                      isDark ? "border-white/10 bg-white/[0.02]" : "border-slate-200 bg-white",
                    )}
                  >
                    {isImage(a) ? (
                      <img
                        src={a.url}
                        alt={a.caption || a.name || "Anexo"}
                        className="w-full h-24 object-cover cursor-zoom-in"
                        onClick={() => setLightbox(images.findIndex((img) => img.url === a.url))}
                      />
                    ) : (
                      <a
                        href={a.url}
                        target="_blank"
                        rel="noreferrer"
                        className="flex h-24 flex-col items-center justify-center gap-1 px-2 text-center"
                      >
                        <FileText className="h-6 w-6 text-muted-foreground" />
                        <span className="text-[10px] truncate w-full text-muted-foreground">{a.name || "Documento"}</span>
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => removeAt(i)}
                      className="absolute top-1 right-1 p-1 bg-black/60 text-white rounded-full opacity-0 group-hover:opacity-100 transition-opacity"
                      title="Remover"
                    >
                      <X className="h-3 w-3" />
                    </button>
                    <Input
                      value={a.caption || ""}
                      onChange={(e) => setCaption(i, e.target.value)}
                      placeholder="Legenda..."
                      className={cn("h-7 rounded-none border-0 border-t text-[11px]", isDark && "bg-white/5 border-white/10 text-white placeholder:text-white/30")}
                    />
                  </div>
                ))}
              </div>
            ) : (
              <div className={cn("border border-dashed rounded-lg p-3 text-center", isDark ? "border-white/10" : "border-slate-200")}>
                <p className="text-[11px] text-muted-foreground">Nenhum anexo</p>
              </div>
            )}
          </div>
        );
      })}

      <Dialog open={lightbox !== null} onOpenChange={() => setLightbox(null)}>
        <DialogContent className="max-w-4xl p-0 bg-black border-white/10">
          {lightboxItem && (
            <div className="relative">
              <img src={lightboxItem.url} alt={lightboxItem.caption || ""} className="w-full max-h-[80vh] object-contain" />
              {images.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => setLightbox((p) => ((p! - 1 + images.length) % images.length))}
                    className="absolute left-2 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/60 text-white"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setLightbox((p) => ((p! + 1) % images.length))}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/60 text-white"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </>
              )}
              {(lightboxItem.caption || lightboxItem.name) && (
                <p className="absolute bottom-0 inset-x-0 bg-black/70 text-white text-xs p-2 text-center">
                  {lightboxItem.caption || lightboxItem.name}
                </p>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default SeparationAttachments;
