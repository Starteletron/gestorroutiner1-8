import { useRef, useState } from "react";
import { Upload, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

interface FileUploadButtonProps {
  companyId: string;
  subfolder: string;
  onUploaded: (url: string, fileName: string, storagePath?: string) => void;
  label?: string;
  accept?: string;
  bucket?: string;
  className?: string;
}

/**
 * Upload de arquivo para o storage e devolve URL assinada, nome e caminho permanente.
 * Usado ao lado dos inputs de "Link do arquivo" em toda a área fiscal.
 */
export function FileUploadButton({
  companyId,
  subfolder,
  onUploaded,
  label = "Upload do arquivo",
  accept = ".pdf,.xml,.jpg,.jpeg,.png,.doc,.docx,.xls,.xlsx",
  bucket = "company-documents",
  className,
}: FileUploadButtonProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const handleFile = async (file: File) => {
    try {
      setUploading(true);
      const ext = file.name.split(".").pop();
      const cleanFolder = subfolder.replace(/^\/+|\/+$/g, "");
      const path = `${companyId}/${cleanFolder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { error: upErr } = await supabase.storage.from(bucket).upload(path, file);
      if (upErr) throw upErr;
      const { data: signed, error: sErr } = await supabase.storage
        .from(bucket)
        .createSignedUrl(path, 60 * 60 * 24 * 365);
      if (sErr) throw sErr;
      onUploaded(signed?.signedUrl ?? "", file.name, `${bucket}/${path}`);
      toast.success("Upload concluído. Salve para confirmar o anexo.");
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || "Erro ao enviar arquivo");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleFile(f);
        }}
      />
      <Button
        type="button"
        variant="outline"
        className={className}
        onClick={() => inputRef.current?.click()}
        disabled={uploading}
      >
        {uploading ? (
          <Loader2 className="h-4 w-4 mr-2 animate-spin" />
        ) : (
          <Upload className="h-4 w-4 mr-2" />
        )}
        {uploading ? "Enviando..." : label}
      </Button>
    </>
  );
}
