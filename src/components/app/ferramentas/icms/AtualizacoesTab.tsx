import { Fragment } from "react";
import { History, Radio } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useIcmsStore } from "@/lib/icms-interstate";

export default function AtualizacoesTab() {
  const { base, changelog } = useIcmsStore();

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Radio className="h-4 w-4" /> Canais de atualização
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {[
            ["API", "Preparado"],
            ["JSON", "Disponível"],
            ["CSV", "Disponível"],
            ["XML", "Preparado"],
            ["Fontes oficiais", "Preparado"],
          ].map(([canal, st]) => (
            <div key={canal} className="rounded-lg border border-border p-3">
              <p className="text-sm font-medium">{canal}</p>
              <Badge variant={st === "Disponível" ? "default" : "secondary"} className="mt-2">
                {st}
              </Badge>
            </div>
          ))}
          <p className="sm:col-span-2 lg:col-span-5 text-xs text-muted-foreground">
            A base é sempre versionada: novas cargas geram nova versão e o histórico anterior nunca é
            sobrescrito (exclusão apenas lógica).
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <History className="h-4 w-4" /> Histórico de atualizações — base atual {base.versao}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-auto rounded-lg border border-border max-h-[60vh]">
            <table className="w-full text-sm">
              <thead className="bg-muted sticky top-0">
                <tr>
                  {["Versão", "Data", "Usuário", "Origem", "Alterações", "Descrição"].map((h) => (
                    <th key={h} className="px-3 py-2 text-left font-semibold whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {changelog.map((c, i) => (
                  <Fragment key={c.id}>
                    <tr className={i % 2 ? "bg-muted/40" : ""}>
                      <td className="px-3 py-2 font-medium">{c.versao}</td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        {new Date(c.data).toLocaleString("pt-BR", {
                          dateStyle: "short",
                          timeStyle: "short",
                        })}
                      </td>
                      <td className="px-3 py-2">{c.usuario}</td>
                      <td className="px-3 py-2">
                        <Badge variant="secondary">{c.origem}</Badge>
                      </td>
                      <td className="px-3 py-2">{c.quantidade}</td>
                      <td className="px-3 py-2 text-muted-foreground">{c.descricao}</td>
                    </tr>
                    {c.alteracoes?.length ? (
                      <tr className={i % 2 ? "bg-muted/40" : ""}>
                        <td />
                        <td colSpan={5} className="px-3 pb-3 text-xs text-muted-foreground">
                          {c.alteracoes.slice(0, 8).map((a, idx) => (
                            <div key={idx}>
                              • {a.regra} — <span className="font-medium">{a.campo}</span>: "{a.de}" →
                              "{a.para}"
                            </div>
                          ))}
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
