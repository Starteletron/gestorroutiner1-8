import { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Smartphone, Copy, ExternalLink, Save, QrCode } from "lucide-react";
import { toast } from "sonner";
import { useLavaJatoSettings, useSaveLavaJatoSettings } from "@/hooks/useLavaJatoApp";

interface Props {
  companyId: string;
}

export default function LavaJatoAppLinkCard({ companyId }: Props) {
  const { data: settings } = useLavaJatoSettings(companyId);
  const save = useSaveLavaJatoSettings(companyId);

  const [slug, setSlug] = useState("");
  const [ativo, setAtivo] = useState(true);
  const [appNome, setAppNome] = useState("");
  const [qr, setQr] = useState<string>("");

  useEffect(() => {
    if (settings) {
      setSlug(settings.slug || "");
      setAtivo(settings.ativo);
      setAppNome(settings.app_nome || "");
    }
  }, [settings]);

  const origin = useMemo(() => {
    if (typeof window === "undefined") return "https://gestorroutiner.com";
    const host = window.location.hostname;
    const isPreview = host.includes("lovable") || host === "localhost";
    return isPreview ? "https://gestorroutiner.com" : window.location.origin;
  }, []);

  const url = slug ? `${origin}/lj/${slug}` : "";

  useEffect(() => {
    if (!url) return setQr("");
    QRCode.toDataURL(url, { width: 320, margin: 1 }).then(setQr).catch(() => setQr(""));
  }, [url]);

  return (
    <Card className="border-primary/20">
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <Smartphone className="h-4 w-4 text-primary" /> App do Lava-Jato (celular)
        </CardTitle>
        <p className="text-xs text-muted-foreground">
          Link para os operadores abrirem no celular, ler a placa pela câmera e operar as lavagens.
          O acesso exige login de um usuário da empresa.
        </p>
      </CardHeader>
      <CardContent className="space-y-4 px-3 sm:px-6">
        <div className="grid gap-4 md:grid-cols-[1fr_auto]">
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Endereço do app</Label>
               <div className="space-y-1.5 sm:flex sm:items-center sm:gap-2 sm:space-y-0">
                 <span className="block truncate text-[11px] text-muted-foreground sm:whitespace-nowrap sm:text-xs">{origin}/lj/</span>
                <Input
                  value={slug}
                  onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
                  placeholder="meu-lava-jato"
                   className="w-full sm:max-w-[240px]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Nome exibido no app</Label>
              <Input
                value={appNome}
                onChange={(e) => setAppNome(e.target.value)}
                placeholder="Lava-Jato Central"
                 className="w-full sm:max-w-[280px]"
              />
            </div>

            <div className="flex items-center gap-3">
              <Switch checked={ativo} onCheckedChange={setAtivo} id="lj-app-ativo" />
              <Label htmlFor="lj-app-ativo" className="cursor-pointer">App ativo</Label>
              {settings?.slug && (
                <Badge variant="outline" className={ativo ? "text-emerald-600 border-emerald-500/40" : "text-muted-foreground"}>
                  {ativo ? "Publicado" : "Desativado"}
                </Badge>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1 sm:flex sm:flex-wrap">
              <Button className="col-span-2 sm:col-span-1" onClick={() => save.mutate({ slug, ativo, app_nome: appNome })} disabled={save.isPending}>
                <Save className="h-4 w-4 mr-1.5" /> Salvar
              </Button>
              {url && (
                <>
                  <Button
                    variant="outline"
                    onClick={() => {
                      navigator.clipboard.writeText(url);
                      toast.success("Link copiado!");
                    }}
                  >
                    <Copy className="h-4 w-4 mr-1.5" /> Copiar link
                  </Button>
                  <Button variant="outline" asChild>
                    <a href={url} target="_blank" rel="noopener">
                      <ExternalLink className="h-4 w-4 mr-1.5" /> Abrir
                    </a>
                  </Button>
                </>
              )}
            </div>

            {url && (
              <p className="text-xs text-muted-foreground break-all">
                <span className="font-medium text-foreground">{url}</span> — abra no celular e use
                "Adicionar à tela inicial" para instalar como aplicativo.
              </p>
            )}
          </div>

          <div className="flex min-w-[180px] flex-col items-center justify-center gap-2 rounded-lg border bg-muted/30 p-4">
            {qr ? (
              <>
                <img src={qr} alt="QR Code do app do lava-jato" className="h-36 w-36 rounded-lg bg-white p-1" />
                <span className="text-[11px] text-muted-foreground text-center">Escaneie com o celular</span>
              </>
            ) : (
              <div className="text-center text-xs text-muted-foreground space-y-2">
                <QrCode className="h-8 w-8 mx-auto opacity-40" />
                Defina o endereço para gerar o QR Code
              </div>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
