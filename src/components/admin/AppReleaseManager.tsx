import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Loader2, MonitorDown, Trash2, Upload, ExternalLink } from "lucide-react";

const BUCKET = "app-downloads";
const MAX_UPLOAD_BYTES = 50 * 1024 * 1024; // limite atual do Storage do projeto

interface AppRelease {
  id: string;
  plataforma: string;
  versao: string;
  file_url: string;
  file_name: string | null;
  file_size_bytes: number | null;
  notas: string | null;
  publicado_em: string;
  ativo: boolean;
}

const formatSize = (bytes: number | null) => {
  if (!bytes) return "—";
  const mb = bytes / (1024 * 1024);
  return mb >= 1024 ? `${(mb / 1024).toFixed(2)} GB` : `${mb.toFixed(1)} MB`;
};

export default function AppReleaseManager() {
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [versao, setVersao] = useState("");
  const [url, setUrl] = useState("");
  const [notas, setNotas] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const { data: releases = [], isLoading } = useQuery({
    queryKey: ["app-releases-admin"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("app_releases")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as AppRelease[];
    },
  });

  const [fileInfo, setFileInfo] = useState<{ name: string; size: number } | null>(null);

  const handleUpload = async (file: File) => {
    if (file.size > MAX_UPLOAD_BYTES) {
      toast.error(
        `O arquivo tem ${formatSize(file.size)}. O armazenamento aceita no máximo 50 MB — publique o instalador em um link externo (GitHub Releases, Google Drive, etc.) e cole a URL abaixo.`,
      );
      return;
    }
    setUploading(true);
    const path = `${Date.now()}-${file.name}`;
    const { error } = await supabase.storage.from(BUCKET).upload(path, file, { upsert: true });
    if (error) {
      setUploading(false);
      toast.error(`Falha no upload: ${error.message}`);
      return;
    }
    const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
    setUrl(data.publicUrl);
    setFileInfo({ name: file.name, size: file.size });
    setUploading(false);
    toast.success("Arquivo enviado. Agora informe a versão e salve.");
  };

  const handleSave = async () => {
    if (!versao.trim() || !url.trim()) {
      toast.error("Informe a versão e o link (ou envie um arquivo).");
      return;
    }
    setSaving(true);
    const { error } = await supabase.from("app_releases").insert({
      plataforma: "windows",
      versao: versao.trim(),
      file_url: url.trim(),
      file_name: fileInfo?.name ?? url.split("/").pop() ?? null,
      file_size_bytes: fileInfo?.size ?? null,
      notas: notas.trim() || null,
      ativo: true,
    });
    setSaving(false);
    if (error) {
      toast.error(`Erro ao salvar: ${error.message}`);
      return;
    }
    setVersao("");
    setUrl("");
    setNotas("");
    setFileInfo(null);
    if (fileRef.current) fileRef.current.value = "";
    toast.success("Versão publicada no site");
    qc.invalidateQueries({ queryKey: ["app-releases-admin"] });
    qc.invalidateQueries({ queryKey: ["app-release-latest"] });
  };

  const toggleAtivo = async (r: AppRelease, ativo: boolean) => {
    const { error } = await supabase.from("app_releases").update({ ativo }).eq("id", r.id);
    if (error) return toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["app-releases-admin"] });
    qc.invalidateQueries({ queryKey: ["app-release-latest"] });
  };

  const remove = async (r: AppRelease) => {
    const { error } = await supabase.from("app_releases").delete().eq("id", r.id);
    if (error) return toast.error(error.message);
    toast.success("Versão removida");
    qc.invalidateQueries({ queryKey: ["app-releases-admin"] });
    qc.invalidateQueries({ queryKey: ["app-release-latest"] });
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MonitorDown className="h-5 w-5" />
            Publicar versão do aplicativo desktop
          </CardTitle>
          <CardDescription>
            O botão de download do site usa a versão ativa mais recente. Arquivos acima de 50 MB
            devem ser hospedados em um link externo (GitHub Releases, Google Drive, OneDrive) —
            basta colar a URL direta do .zip.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Versão</Label>
              <Input value={versao} onChange={(e) => setVersao(e.target.value)} placeholder="1.0.0" />
            </div>
            <div className="space-y-1.5">
              <Label>Enviar arquivo (até 50 MB)</Label>
              <div className="flex gap-2">
                <Input
                  ref={fileRef}
                  type="file"
                  accept=".zip"
                  disabled={uploading}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleUpload(f);
                  }}
                />
                {uploading && <Loader2 className="h-5 w-5 animate-spin self-center" />}
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Link do arquivo (.zip)</Label>
            <Input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://github.com/.../GestorRoutiner-PDV-win32-x64.zip"
            />
          </div>

          <div className="space-y-1.5">
            <Label>Notas da versão (opcional)</Label>
            <Textarea rows={2} value={notas} onChange={(e) => setNotas(e.target.value)} />
          </div>

          <Button onClick={handleSave} disabled={saving} className="gap-2">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
            Publicar versão
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Versões publicadas</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {isLoading ? (
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          ) : releases.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Nenhuma versão publicada — o botão do site fica indisponível até a primeira publicação.
            </p>
          ) : (
            releases.map((r) => (
              <div
                key={r.id}
                className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between rounded-lg border border-border p-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="font-medium">Versão {r.versao}</p>
                    <Badge variant={r.ativo ? "default" : "outline"}>
                      {r.ativo ? "Ativa" : "Inativa"}
                    </Badge>
                    <span className="text-xs text-muted-foreground">{formatSize(r.file_size_bytes)}</span>
                  </div>
                  <a
                    href={r.file_url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs text-primary inline-flex items-center gap-1 truncate max-w-full"
                  >
                    <ExternalLink className="h-3 w-3 shrink-0" />
                    <span className="truncate">{r.file_url}</span>
                  </a>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <Switch checked={r.ativo} onCheckedChange={(v) => toggleAtivo(r, v)} />
                  <Button variant="ghost" size="icon" className="text-destructive" onClick={() => remove(r)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
