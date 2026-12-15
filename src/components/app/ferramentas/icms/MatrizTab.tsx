import { useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import {
  IcmsRule,
  MERCADORIAS,
  Mercadoria,
  UF_INFO,
  UFS,
  findRule,
  useIcmsStore,
} from "@/lib/icms-interstate";

const cellColor = (a: number) =>
  a === 4
    ? "bg-sky-500/10 text-sky-600 dark:text-sky-400"
    : a === 7
    ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
    : "bg-amber-500/10 text-amber-600 dark:text-amber-400";

export default function MatrizTab() {
  const { base } = useIcmsStore();
  const [mercadoria, setMercadoria] = useState<Mercadoria>("Nacional");
  const [detalhe, setDetalhe] = useState<IcmsRule | null>(null);

  const matriz = useMemo(() => {
    const map: Record<string, Record<string, IcmsRule | undefined>> = {};
    for (const o of UFS) {
      map[o.sigla] = {};
      for (const d of UFS) {
        if (o.sigla === d.sigla) continue;
        map[o.sigla][d.sigla] = findRule(base.regras, o.sigla, d.sigla, mercadoria);
      }
    }
    return map;
  }, [base.regras, mercadoria]);

  return (
    <Card>
      <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="text-base">Matriz interestadual</CardTitle>
          <p className="text-sm text-muted-foreground mt-1">
            Linhas: UF de origem · Colunas: UF de destino. Clique em uma célula para ver os detalhes.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center gap-2 text-xs">
            <span className={cn("rounded px-2 py-1 font-semibold", cellColor(4))}>4%</span>
            <span className={cn("rounded px-2 py-1 font-semibold", cellColor(7))}>7%</span>
            <span className={cn("rounded px-2 py-1 font-semibold", cellColor(12))}>12%</span>
          </div>
          <Select value={mercadoria} onValueChange={(v) => setMercadoria(v as Mercadoria)}>
            <SelectTrigger className="w-[280px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {MERCADORIAS.map((m) => (
                <SelectItem key={m} value={m}>
                  {m}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </CardHeader>
      <CardContent>
        <div className="overflow-auto max-h-[70vh] rounded-lg border border-border">
          <table className="text-xs border-collapse">
            <thead className="sticky top-0 z-20">
              <tr>
                <th className="sticky left-0 z-30 bg-muted px-2 py-2 border-b border-r border-border text-muted-foreground">
                  O \ D
                </th>
                {UFS.map((d) => (
                  <th
                    key={d.sigla}
                    className="bg-muted px-2 py-2 border-b border-border font-semibold min-w-[42px]"
                  >
                    {d.sigla}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {UFS.map((o) => (
                <tr key={o.sigla}>
                  <th className="sticky left-0 z-10 bg-muted px-2 py-1.5 border-r border-b border-border font-semibold">
                    {o.sigla}
                  </th>
                  {UFS.map((d) => {
                    const regra = matriz[o.sigla]?.[d.sigla];
                    if (!regra)
                      return (
                        <td
                          key={d.sigla}
                          className="border-b border-border bg-muted/50 text-center text-muted-foreground"
                        >
                          —
                        </td>
                      );
                    return (
                      <Tooltip key={d.sigla}>
                        <TooltipTrigger asChild>
                          <td
                            onClick={() => setDetalhe(regra)}
                            className={cn(
                              "border-b border-border text-center py-1.5 cursor-pointer font-semibold hover:ring-1 hover:ring-primary transition-shadow",
                              cellColor(regra.aliquota)
                            )}
                          >
                            {regra.aliquota}%
                          </td>
                        </TooltipTrigger>
                        <TooltipContent>
                          <p className="font-medium">
                            {UF_INFO[o.sigla].nome} → {UF_INFO[d.sigla].nome}
                          </p>
                          <p className="text-xs">
                            {regra.aliquota}% · {regra.mercadoria} · {regra.fundamento}
                          </p>
                        </TooltipContent>
                      </Tooltip>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>

      <Sheet open={!!detalhe} onOpenChange={(o) => !o && setDetalhe(null)}>
        <SheetContent className="w-full sm:max-w-md overflow-y-auto">
          {detalhe && (
            <>
              <SheetHeader>
                <SheetTitle>
                  {detalhe.ufOrigem} → {detalhe.ufDestino}
                </SheetTitle>
              </SheetHeader>
              <div className="mt-4 space-y-4">
                <div className="rounded-lg bg-primary/5 p-4">
                  <div className="text-4xl font-bold text-primary">{detalhe.aliquota}%</div>
                  <p className="text-sm text-muted-foreground mt-1">{detalhe.explicacao}</p>
                </div>
                <dl className="space-y-2 text-sm">
                  {[
                    ["Origem", `${detalhe.ufOrigem} — ${UF_INFO[detalhe.ufOrigem].nome}`],
                    ["Destino", `${detalhe.ufDestino} — ${UF_INFO[detalhe.ufDestino].nome}`],
                    ["Região", `${detalhe.regiaoOrigem} → ${detalhe.regiaoDestino}`],
                    ["Mercadoria", detalhe.mercadoria],
                    ["Fundamento", detalhe.fundamento],
                    ["Vigência", `${detalhe.vigenciaInicio} — ${detalhe.vigenciaFim ?? "atual"}`],
                    ["Atualização", detalhe.ultimaAtualizacao],
                    ["Versão", detalhe.versao],
                  ].map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-4 border-b border-border pb-1.5">
                      <dt className="text-muted-foreground">{k}</dt>
                      <dd className="text-right font-medium">{v}</dd>
                    </div>
                  ))}
                </dl>
                <div>
                  <Badge variant={detalhe.status === "Vigente" ? "default" : "secondary"}>
                    {detalhe.status}
                  </Badge>
                </div>
                <div className="space-y-1.5 text-sm text-muted-foreground">
                  <p className="font-semibold text-foreground">Observações</p>
                  {detalhe.observacoes.map((o) => (
                    <p key={o}>• {o}</p>
                  ))}
                </div>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </Card>
  );
}
