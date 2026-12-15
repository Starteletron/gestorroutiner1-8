import { useMemo, useState } from "react";
import { MapContainer, TileLayer, CircleMarker, Tooltip as LTooltip } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MapPin } from "lucide-react";
import type { GeoRow } from "./abc-analytics";

const CLASS_COLORS: Record<string, string> = { A: "#10b981", B: "#f59e0b", C: "#ef4444" };

const fmtBRL = (v: number) =>
  (v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const fmtNum = (v: number, d = 0) =>
  (v || 0).toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });
const fmtPct = (v: number) => `${(v || 0).toFixed(1)}%`;

/** Deslocamento determinístico para distinguir municípios dentro do mesmo estado. */
const hash = (s: string) => {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
};
const jitter = (key: string, seed: number) => {
  const h = hash(key + seed);
  return ((h % 1000) / 1000 - 0.5) * 2.4; // ±1.2 graus
};

interface Props {
  ufs: GeoRow[];
  municipios: GeoRow[];
  regioes: GeoRow[];
  total: number;
}

export default function AbcGeoTab({ ufs, municipios, regioes, total }: Props) {
  const [level, setLevel] = useState<"uf" | "municipio">("municipio");

  const source = level === "uf" ? ufs : municipios;
  const mapped = useMemo(
    () =>
      source
        .filter((r) => r.lat != null && r.lng != null && r.valor > 0 && r.uf !== "ND")
        .map((r) => ({
          ...r,
          plotLat: level === "uf" ? (r.lat as number) : (r.lat as number) + jitter(r.key, 1),
          plotLng: level === "uf" ? (r.lng as number) : (r.lng as number) + jitter(r.key, 2),
        })),
    [source, level]
  );
  const maxVal = Math.max(1, ...mapped.map((u) => u.valor));
  const radius = (v: number) => 6 + Math.sqrt(v / maxVal) * 26;

  const semLocal = ufs.find((u) => u.uf === "ND");


  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          ["Estados atendidos", String(ufs.filter((u) => u.uf !== "ND").length)],
          ["Municípios atendidos", String(municipios.filter((m) => m.nome !== "Não informado").length)],
          ["Estado líder", ufs[0] ? `${ufs[0].uf} — ${fmtBRL(ufs[0].valor)}` : "—"],
          ["Município líder", municipios[0] ? `${municipios[0].nome} — ${fmtBRL(municipios[0].valor)}` : "—"],
        ].map(([t, v]) => (
          <div key={t} className="rounded-xl border bg-card p-4">
            <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{t}</p>
            <p className="text-sm font-semibold mt-1 break-words leading-snug">{v}</p>
          </div>
        ))}
      </div>

      <div className="rounded-xl border bg-card overflow-hidden">
        <div className="p-4 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold flex items-center gap-2">
            <MapPin className="h-4 w-4 text-emerald-500" />
            Mapa de vendas por {level === "uf" ? "estado" : "município"}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex gap-1">
              <Button size="sm" variant={level === "uf" ? "default" : "outline"} onClick={() => setLevel("uf")}>
                Estados
              </Button>
              <Button size="sm" variant={level === "municipio" ? "default" : "outline"} onClick={() => setLevel("municipio")}>
                Municípios
              </Button>
            </div>
            <div className="flex gap-3 text-xs text-muted-foreground">
              {(["A", "B", "C"] as const).map((c) => (
                <span key={c} className="flex items-center gap-1">
                  <span className="inline-block w-2.5 h-2.5 rounded-full" style={{ background: CLASS_COLORS[c] }} />
                  Classe {c}
                </span>
              ))}
            </div>
          </div>
        </div>
        <MapContainer center={[-14.2, -51.9]} zoom={4} style={{ height: 460, width: "100%" }} scrollWheelZoom>
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          {mapped.map((u) => (
            <CircleMarker
              key={u.key}
              center={[u.plotLat, u.plotLng]}
              radius={radius(u.valor)}
              pathOptions={{
                color: "#ffffff",
                weight: 1.5,
                fillColor: CLASS_COLORS[u.classe],
                fillOpacity: 0.75,
              }}
            >
              <LTooltip direction="top" offset={[0, -4]}>
                <div className="text-xs">
                  <p className="font-semibold">{u.uf} — {u.nome}</p>
                  <p>Faturamento: {fmtBRL(u.valor)}</p>
                  <p>Quantidade: {fmtNum(u.qtd)}</p>
                  <p>Notas: {u.notas} • Clientes: {u.clientes}</p>
                  <p>Participação: {fmtPct(u.part)} • Classe {u.classe}</p>
                </div>
              </LTooltip>
            </CircleMarker>
          ))}
        </MapContainer>
        {level === "municipio" && (
          <p className="px-4 py-2 text-[11px] text-muted-foreground border-t">
            Municípios posicionados dentro do respectivo estado (posição aproximada) — o tamanho do círculo representa o faturamento.
          </p>
        )}
        {semLocal && (
          <p className="px-4 py-2 text-[11px] text-muted-foreground border-t">
            {semLocal.notas} nota(s) sem UF identificada ({fmtBRL(semLocal.valor)}) não aparecem no mapa.
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <GeoTable title="Curva ABC por estado" rows={ufs} total={total} label="Estado" />
        <GeoTable title="Curva ABC por município" rows={municipios} total={total} label="Município" showUf />
      </div>

      <GeoTable title="Resumo por região" rows={regioes} total={total} label="Região" />
    </div>
  );
}

function GeoTable({
  title, rows, total, label, showUf,
}: { title: string; rows: GeoRow[]; total: number; label: string; showUf?: boolean }) {
  return (
    <div className="rounded-xl border bg-card">
      <div className="p-4 flex items-center justify-between">
        <p className="text-sm font-semibold">{title}</p>
        <span className="text-xs text-muted-foreground">{rows.length} registro(s)</span>
      </div>
      <div className="max-h-[380px] overflow-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="text-xs">{label}</TableHead>
              {showUf && <TableHead className="text-xs">UF</TableHead>}
              <TableHead className="text-xs">Faturamento</TableHead>
              <TableHead className="text-xs">Qtd</TableHead>
              <TableHead className="text-xs">Notas</TableHead>
              <TableHead className="text-xs">Clientes</TableHead>
              <TableHead className="text-xs">Ticket médio</TableHead>
              <TableHead className="text-xs">Part.%</TableHead>
              <TableHead className="text-xs">Acum.%</TableHead>
              <TableHead className="text-xs">ABC</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.key}>
                <TableCell className="text-xs whitespace-normal break-words">
                  {showUf ? r.nome : `${r.uf ? r.uf + " — " : ""}${r.nome}`}
                </TableCell>
                {showUf && <TableCell className="text-xs">{r.uf}</TableCell>}
                <TableCell className="text-xs font-medium">{fmtBRL(r.valor)}</TableCell>
                <TableCell className="text-xs">{fmtNum(r.qtd)}</TableCell>
                <TableCell className="text-xs">{r.notas}</TableCell>
                <TableCell className="text-xs">{r.clientes}</TableCell>
                <TableCell className="text-xs">{fmtBRL(r.ticket)}</TableCell>
                <TableCell className="text-xs">{fmtPct(r.part)}</TableCell>
                <TableCell className="text-xs">{fmtPct(r.acc)}</TableCell>
                <TableCell>
                  <Badge style={{ background: CLASS_COLORS[r.classe] }} className="text-white">{r.classe}</Badge>
                </TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={showUf ? 10 : 9} className="text-center text-xs text-muted-foreground py-8">
                  Sem dados de localidade no período selecionado.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      {total > 0 && (
        <p className="px-4 py-2 text-[11px] text-muted-foreground border-t">
          Total analisado: {fmtBRL(total)}
        </p>
      )}
    </div>
  );
}
