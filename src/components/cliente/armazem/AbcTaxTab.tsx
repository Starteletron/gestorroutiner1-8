import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Receipt } from "lucide-react";
import type { TaxTotals, TaxUfRow } from "./abc-analytics";

const fmtBRL = (v: number) =>
  (v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const fmtPct = (v: number) => `${(v || 0).toFixed(2)}%`;

interface Props {
  totals: TaxTotals;
  byUf: TaxUfRow[];
  byMes: any[];
}

export const TAX_CARDS: { key: keyof TaxTotals; label: string; color: string }[] = [
  { key: "icms", label: "ICMS", color: "text-blue-600 dark:text-blue-400" },
  { key: "st", label: "ICMS ST", color: "text-cyan-600 dark:text-cyan-400" },
  { key: "ipi", label: "IPI", color: "text-purple-600 dark:text-purple-400" },
  { key: "pis", label: "PIS", color: "text-amber-600 dark:text-amber-400" },
  { key: "cofins", label: "COFINS", color: "text-rose-600 dark:text-rose-400" },
  { key: "totalImpostos", label: "Total de impostos", color: "text-emerald-600 dark:text-emerald-400" },
];

export default function AbcTaxTab({ totals, byUf, byMes }: Props) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        {TAX_CARDS.map((c) => (
          <div key={c.key} className="rounded-xl border bg-card p-4">
            <div className="flex items-center justify-between">
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{c.label}</p>
              <Receipt className={`h-4 w-4 ${c.color}`} />
            </div>
            <p className="text-lg font-bold mt-1">{fmtBRL(totals[c.key] as number)}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          ["Valor total das notas", fmtBRL(totals.valorNF)],
          ["Base de cálculo ICMS", fmtBRL(totals.baseIcms)],
          ["Carga tributária média", fmtPct(totals.cargaPct)],
          ["Notas com XML importado", String(totals.notasComXml)],
          ["Valor dos produtos", fmtBRL(totals.produtos)],
          ["Frete", fmtBRL(totals.frete)],
          ["Seguro", fmtBRL(totals.seguro)],
          ["Descontos / Outras despesas", `${fmtBRL(totals.desconto)} / ${fmtBRL(totals.outros)}`],
        ].map(([t, v]) => (
          <div key={t} className="rounded-xl border bg-card p-4">
            <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{t}</p>
            <p className="text-sm font-semibold mt-1 break-words">{v}</p>
          </div>
        ))}
      </div>

      <div className="rounded-xl border bg-card">
        <div className="p-4"><p className="text-sm font-semibold">Impostos por estado de destino</p></div>
        <div className="max-h-[420px] overflow-auto">
          <Table>
            <TableHeader>
              <TableRow>
                {["UF", "Estado", "Notas", "Valor NF", "Base ICMS", "ICMS", "ST", "IPI", "PIS", "COFINS", "Total impostos", "Carga %"]
                  .map((h) => <TableHead key={h} className="text-xs whitespace-nowrap">{h}</TableHead>)}
              </TableRow>
            </TableHeader>
            <TableBody>
              {byUf.map((r) => (
                <TableRow key={r.uf}>
                  <TableCell className="text-xs font-medium">{r.uf}</TableCell>
                  <TableCell className="text-xs">{r.nome}</TableCell>
                  <TableCell className="text-xs">{r.notas}</TableCell>
                  <TableCell className="text-xs">{fmtBRL(r.valorNF)}</TableCell>
                  <TableCell className="text-xs">{fmtBRL(r.baseIcms)}</TableCell>
                  <TableCell className="text-xs">{fmtBRL(r.icms)}</TableCell>
                  <TableCell className="text-xs">{fmtBRL(r.st)}</TableCell>
                  <TableCell className="text-xs">{fmtBRL(r.ipi)}</TableCell>
                  <TableCell className="text-xs">{fmtBRL(r.pis)}</TableCell>
                  <TableCell className="text-xs">{fmtBRL(r.cofins)}</TableCell>
                  <TableCell className="text-xs font-medium">{fmtBRL(r.totalImpostos)}</TableCell>
                  <TableCell className="text-xs">{fmtPct(r.cargaPct)}</TableCell>
                </TableRow>
              ))}
              {byUf.length === 0 && (
                <TableRow>
                  <TableCell colSpan={12} className="text-center text-xs text-muted-foreground py-8">
                    Nenhuma informação tributária encontrada. Importe as notas via XML para popular estes dados.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      <div className="rounded-xl border bg-card">
        <div className="p-4"><p className="text-sm font-semibold">Evolução mensal dos impostos</p></div>
        <div className="max-h-[320px] overflow-auto">
          <Table>
            <TableHeader>
              <TableRow>
                {["Mês", "Valor NF", "ICMS", "ST", "IPI", "PIS", "COFINS", "Total impostos", "Carga %"]
                  .map((h) => <TableHead key={h} className="text-xs whitespace-nowrap">{h}</TableHead>)}
              </TableRow>
            </TableHeader>
            <TableBody>
              {byMes.map((r) => (
                <TableRow key={r.mes}>
                  <TableCell className="text-xs">{r.mes}</TableCell>
                  <TableCell className="text-xs">{fmtBRL(r.valorNF)}</TableCell>
                  <TableCell className="text-xs">{fmtBRL(r.icms)}</TableCell>
                  <TableCell className="text-xs">{fmtBRL(r.st)}</TableCell>
                  <TableCell className="text-xs">{fmtBRL(r.ipi)}</TableCell>
                  <TableCell className="text-xs">{fmtBRL(r.pis)}</TableCell>
                  <TableCell className="text-xs">{fmtBRL(r.cofins)}</TableCell>
                  <TableCell className="text-xs font-medium">{fmtBRL(r.totalImpostos)}</TableCell>
                  <TableCell className="text-xs">{fmtPct(r.cargaPct)}</TableCell>
                </TableRow>
              ))}
              {byMes.length === 0 && (
                <TableRow>
                  <TableCell colSpan={9} className="text-center text-xs text-muted-foreground py-8">
                    Sem dados no período.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  );
}
