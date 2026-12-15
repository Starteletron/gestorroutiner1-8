import { ArrowRight, Star, Trash2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { icmsStore, useIcmsStore, UF_INFO } from "@/lib/icms-interstate";

interface Props {
  onOpen: (ufOrigem: string, ufDestino: string) => void;
}

export default function FavoritosTab({ onOpen }: Props) {
  const { favoritos } = useIcmsStore();

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <Star className="h-4 w-4" /> Favoritos ({favoritos.length})
        </CardTitle>
      </CardHeader>
      <CardContent>
        {favoritos.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nenhuma consulta favoritada. Use o botão "Favoritar" na Consulta Inteligente.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {favoritos.map((f) => (
              <div
                key={f.id}
                className="group rounded-lg border border-border p-4 hover:border-primary/50 transition-colors"
              >
                <div className="flex items-start justify-between gap-2">
                  <button className="text-left" onClick={() => onOpen(f.ufOrigem, f.ufDestino)}>
                    <div className="flex items-center gap-2 font-semibold">
                      <Star className="h-4 w-4 fill-current text-amber-500" />
                      {f.ufOrigem}
                      <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                      {f.ufDestino}
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {UF_INFO[f.ufOrigem]?.nome} → {UF_INFO[f.ufDestino]?.nome}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {f.mercadoria} · {f.operacao}
                    </p>
                  </button>
                  <div className="flex flex-col items-end gap-2">
                    <Badge>{f.aliquota}%</Badge>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 opacity-0 group-hover:opacity-100"
                      onClick={() => icmsStore.removerFavorito(f.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
