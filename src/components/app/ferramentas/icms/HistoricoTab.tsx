import { Clock, Trash2, RefreshCw } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { icmsStore, useIcmsStore, UF_INFO } from "@/lib/icms-interstate";

export default function HistoricoTab() {
  const { historico } = useIcmsStore();

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-base flex items-center gap-2">
          <Clock className="h-4 w-4" /> Histórico de consultas ({historico.length})
        </CardTitle>
        <Button
          variant="outline"
          size="sm"
          disabled={!historico.length}
          onClick={() => icmsStore.limparHistorico()}
        >
          <Trash2 className="mr-2 h-4 w-4" /> Limpar
        </Button>
      </CardHeader>
      <CardContent>
        <div className="overflow-auto rounded-lg border border-border max-h-[65vh]">
          <table className="w-full text-sm">
            <thead className="bg-muted sticky top-0">
              <tr>
                {["Data", "Hora", "Usuário", "Empresa", "Origem", "Destino", "Mercadoria", "Operação", "Resultado", "Versão"].map(
                  (h) => (
                    <th key={h} className="px-3 py-2 text-left font-semibold whitespace-nowrap">
                      {h}
                    </th>
                  )
                )}
              </tr>
            </thead>
            <tbody>
              {historico.map((h, i) => {
                const d = new Date(h.data);
                return (
                  <tr key={h.id} className={i % 2 ? "bg-muted/40" : ""}>
                    <td className="px-3 py-2 whitespace-nowrap">{d.toLocaleDateString("pt-BR")}</td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      {d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
                    </td>
                    <td className="px-3 py-2">{h.usuario}</td>
                    <td className="px-3 py-2 text-muted-foreground">{h.empresa || "—"}</td>
                    <td className="px-3 py-2 font-medium">
                      {h.ufOrigem} <span className="text-muted-foreground">({UF_INFO[h.ufOrigem]?.nome})</span>
                    </td>
                    <td className="px-3 py-2 font-medium">
                      {h.ufDestino} <span className="text-muted-foreground">({UF_INFO[h.ufDestino]?.nome})</span>
                    </td>
                    <td className="px-3 py-2">{h.mercadoria}</td>
                    <td className="px-3 py-2">{h.operacao}</td>
                    <td className="px-3 py-2">
                      <Badge variant="secondary">{h.aliquota}%</Badge>
                    </td>
                    <td className="px-3 py-2">{h.versao}</td>
                  </tr>
                );
              })}
              {historico.length === 0 && (
                <tr>
                  <td colSpan={10} className="px-3 py-10 text-center text-muted-foreground">
                    <RefreshCw className="mx-auto mb-2 h-5 w-5 opacity-50" />
                    Nenhuma consulta registrada.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
