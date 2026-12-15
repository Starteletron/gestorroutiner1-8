import { useMemo, useState } from "react";
import {
  ArrowUpDown,
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  Search,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "sonner";
import {
  IcmsRule,
  MERCADORIAS,
  UF_INFO,
  UFS,
  ruleHaystack,
  searchRules,
  normalize,
  useIcmsStore,
} from "@/lib/icms-interstate";

const REGIOES = ["Norte", "Nordeste", "Centro-Oeste", "Sudeste", "Sul"];
const ALL = "__all";

type SortKey =
  | "ufOrigem"
  | "ufDestino"
  | "aliquota"
  | "regiaoOrigem"
  | "ultimaAtualizacao"
  | "fundamento"
  | "versao";

export default function TabelaCompletaTab() {
  const { base } = useIcmsStore();
  const [q, setQ] = useState("");
  const [fOrigem, setFOrigem] = useState(ALL);
  const [fDestino, setFDestino] = useState(ALL);
  const [fRegOrigem, setFRegOrigem] = useState(ALL);
  const [fRegDestino, setFRegDestino] = useState(ALL);
  const [fMerc, setFMerc] = useState(ALL);
  const [fAliq, setFAliq] = useState(ALL);
  const [fStatus, setFStatus] = useState(ALL);
  const [fFund, setFFund] = useState("");
  const [fVigencia, setFVigencia] = useState("");
  const [fAtualizacao, setFAtualizacao] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" }>({
    key: "ufOrigem",
    dir: "asc",
  });
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);

  const filtered = useMemo(() => {
    let rows = searchRules(base.regras, q);
    rows = rows.filter((r) => {
      if (fOrigem !== ALL && r.ufOrigem !== fOrigem) return false;
      if (fDestino !== ALL && r.ufDestino !== fDestino) return false;
      if (fRegOrigem !== ALL && r.regiaoOrigem !== fRegOrigem) return false;
      if (fRegDestino !== ALL && r.regiaoDestino !== fRegDestino) return false;
      if (fMerc !== ALL && r.mercadoria !== fMerc) return false;
      if (fAliq !== ALL && String(r.aliquota) !== fAliq) return false;
      if (fStatus !== ALL && r.status !== fStatus) return false;
      if (fFund && !normalize(r.fundamento).includes(normalize(fFund))) return false;
      if (fVigencia && r.vigenciaInicio < fVigencia) return false;
      if (fAtualizacao && r.ultimaAtualizacao < fAtualizacao) return false;
      return true;
    });
    const dir = sort.dir === "asc" ? 1 : -1;
    return [...rows].sort((a, b) => {
      const va = a[sort.key];
      const vb = b[sort.key];
      if (typeof va === "number" && typeof vb === "number") return (va - vb) * dir;
      return String(va).localeCompare(String(vb)) * dir;
    });
  }, [
    base.regras,
    q,
    fOrigem,
    fDestino,
    fRegOrigem,
    fRegDestino,
    fMerc,
    fAliq,
    fStatus,
    fFund,
    fVigencia,
    fAtualizacao,
    sort,
  ]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
  const currentPage = Math.min(page, totalPages);
  const rows = filtered.slice((currentPage - 1) * perPage, currentPage * perPage);

  const toRecords = (list: IcmsRule[]) =>
    list.map((r) => ({
      "UF Origem": r.ufOrigem,
      "Estado Origem": UF_INFO[r.ufOrigem]?.nome ?? "",
      "UF Destino": r.ufDestino,
      "Estado Destino": UF_INFO[r.ufDestino]?.nome ?? "",
      "Região Origem": r.regiaoOrigem,
      "Região Destino": r.regiaoDestino,
      "Tipo Mercadoria": r.mercadoria,
      "Alíquota (%)": r.aliquota,
      Fundamento: r.fundamento,
      "Vigência Inicial": r.vigenciaInicio,
      "Vigência Final": r.vigenciaFim ?? "",
      Status: r.status,
      Versão: r.versao,
      "Última Atualização": r.ultimaAtualizacao,
    }));

  const download = (blob: Blob, name: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportar = async (fmt: "xlsx" | "csv" | "pdf" | "json") => {
    const records = toRecords(filtered);
    const stamp = new Date().toISOString().slice(0, 10);
    try {
      if (fmt === "json") {
        download(
          new Blob(
            [
              JSON.stringify(
                {
                  versao: base.versao,
                  ultimaAtualizacao: base.ultimaAtualizacao,
                  fonte: base.fonte,
                  regras: filtered,
                },
                null,
                2
              ),
            ],
            { type: "application/json" }
          ),
          `aliquotas-interestaduais-${stamp}.json`
        );
      } else if (fmt === "csv") {
        const headers = Object.keys(records[0] ?? {});
        const csv = [
          headers.join(";"),
          ...records.map((r) => headers.map((h) => `"${(r as any)[h]}"`).join(";")),
        ].join("\n");
        download(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }), `aliquotas-interestaduais-${stamp}.csv`);
      } else if (fmt === "xlsx") {
        const XLSX = await import("xlsx");
        const ws = XLSX.utils.json_to_sheet(records);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Alíquotas");
        XLSX.writeFile(wb, `aliquotas-interestaduais-${stamp}.xlsx`);
      } else {
        const { default: jsPDF } = await import("jspdf");
        const autoTable = (await import("jspdf-autotable")).default;
        const doc = new jsPDF({ orientation: "landscape" });
        doc.setFontSize(13);
        doc.text("Alíquotas Interestaduais de ICMS", 14, 14);
        doc.setFontSize(9);
        doc.text(
          `Versão ${base.versao} · ${filtered.length} registros · ${base.fonte}`,
          14,
          20
        );
        autoTable(doc, {
          startY: 25,
          styles: { fontSize: 7 },
          head: [
            ["Origem", "Destino", "Reg. Origem", "Reg. Destino", "Mercadoria", "Alíq.", "Fundamento", "Vigência", "Status"],
          ],
          body: filtered.map((r) => [
            r.ufOrigem,
            r.ufDestino,
            r.regiaoOrigem,
            r.regiaoDestino,
            r.mercadoria,
            `${r.aliquota}%`,
            r.fundamento,
            r.vigenciaInicio,
            r.status,
          ]),
        });
        doc.save(`aliquotas-interestaduais-${stamp}.pdf`);
      }
      toast.success(`Exportação (${fmt.toUpperCase()}) concluída — ${filtered.length} registros.`);
    } catch (e) {
      toast.error("Falha ao exportar: " + (e as Error).message);
    }
  };

  const th = (label: string, key: SortKey) => (
    <th
      className="px-3 py-2 text-left font-semibold whitespace-nowrap cursor-pointer select-none hover:text-primary"
      onClick={() =>
        setSort((s) => ({ key, dir: s.key === key && s.dir === "asc" ? "desc" : "asc" }))
      }
    >
      <span className="inline-flex items-center gap-1">
        {label}
        <ArrowUpDown className="h-3 w-3 opacity-50" />
      </span>
    </th>
  );

  return (
    <Card>
      <CardHeader className="gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle className="text-base">
            Tabela completa{" "}
            <span className="text-sm font-normal text-muted-foreground">
              ({filtered.length} de {base.regras.length} registros)
            </span>
          </CardTitle>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm">
                <Download className="mr-2 h-4 w-4" /> Exportar
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => exportar("xlsx")}>
                <FileSpreadsheet className="mr-2 h-4 w-4" /> Excel (.xlsx)
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => exportar("csv")}>
                <FileText className="mr-2 h-4 w-4" /> CSV
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => exportar("pdf")}>
                <FileText className="mr-2 h-4 w-4" /> PDF
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => exportar("json")}>
                <FileJson className="mr-2 h-4 w-4" /> JSON
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="Pesquisa geral (UF, estado, região, alíquota, fundamento, versão...)"
            className="pl-9"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Select value={fOrigem} onValueChange={(v) => { setFOrigem(v); setPage(1); }}>
            <SelectTrigger><SelectValue placeholder="UF Origem" /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Todas as origens</SelectItem>
              {UFS.map((u) => <SelectItem key={u.sigla} value={u.sigla}>{u.sigla} — {u.nome}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={fDestino} onValueChange={(v) => { setFDestino(v); setPage(1); }}>
            <SelectTrigger><SelectValue placeholder="UF Destino" /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Todos os destinos</SelectItem>
              {UFS.map((u) => <SelectItem key={u.sigla} value={u.sigla}>{u.sigla} — {u.nome}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={fRegOrigem} onValueChange={(v) => { setFRegOrigem(v); setPage(1); }}>
            <SelectTrigger><SelectValue placeholder="Região Origem" /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Todas as regiões (origem)</SelectItem>
              {REGIOES.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={fRegDestino} onValueChange={(v) => { setFRegDestino(v); setPage(1); }}>
            <SelectTrigger><SelectValue placeholder="Região Destino" /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Todas as regiões (destino)</SelectItem>
              {REGIOES.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={fMerc} onValueChange={(v) => { setFMerc(v); setPage(1); }}>
            <SelectTrigger><SelectValue placeholder="Mercadoria" /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Todas as mercadorias</SelectItem>
              {MERCADORIAS.map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={fAliq} onValueChange={(v) => { setFAliq(v); setPage(1); }}>
            <SelectTrigger><SelectValue placeholder="Alíquota" /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Todas as alíquotas</SelectItem>
              {["4", "7", "12"].map((a) => <SelectItem key={a} value={a}>{a}%</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={fStatus} onValueChange={(v) => { setFStatus(v); setPage(1); }}>
            <SelectTrigger><SelectValue placeholder="Status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Todos os status</SelectItem>
              <SelectItem value="Vigente">Vigente</SelectItem>
              <SelectItem value="Inativa">Inativa</SelectItem>
            </SelectContent>
          </Select>
          <Input
            placeholder="Fundamento legal"
            value={fFund}
            onChange={(e) => { setFFund(e.target.value); setPage(1); }}
          />
          <div className="space-y-1">
            <span className="text-xs text-muted-foreground">Vigência a partir de</span>
            <Input type="date" value={fVigencia} onChange={(e) => { setFVigencia(e.target.value); setPage(1); }} />
          </div>
          <div className="space-y-1">
            <span className="text-xs text-muted-foreground">Atualizada a partir de</span>
            <Input type="date" value={fAtualizacao} onChange={(e) => { setFAtualizacao(e.target.value); setPage(1); }} />
          </div>
        </div>
      </CardHeader>

      <CardContent>
        <div className="overflow-auto rounded-lg border border-border max-h-[60vh]">
          <table className="w-full text-sm">
            <thead className="bg-muted sticky top-0 z-10">
              <tr>
                {th("UF Origem", "ufOrigem")}
                {th("UF Destino", "ufDestino")}
                {th("Região Origem", "regiaoOrigem")}
                <th className="px-3 py-2 text-left font-semibold">Região Destino</th>
                <th className="px-3 py-2 text-left font-semibold">Tipo Mercadoria</th>
                {th("Alíquota", "aliquota")}
                {th("Fundamento", "fundamento")}
                <th className="px-3 py-2 text-left font-semibold">Vigência Inicial</th>
                <th className="px-3 py-2 text-left font-semibold">Vigência Final</th>
                <th className="px-3 py-2 text-left font-semibold">Status</th>
                {th("Versão", "versao")}
                {th("Última Atualização", "ultimaAtualizacao")}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.id} className={i % 2 ? "bg-muted/40" : ""}>
                  <td className="px-3 py-2 font-medium">{r.ufOrigem}</td>
                  <td className="px-3 py-2 font-medium">{r.ufDestino}</td>
                  <td className="px-3 py-2 text-muted-foreground">{r.regiaoOrigem}</td>
                  <td className="px-3 py-2 text-muted-foreground">{r.regiaoDestino}</td>
                  <td className="px-3 py-2">{r.mercadoria}</td>
                  <td className="px-3 py-2 font-semibold text-primary">{r.aliquota}%</td>
                  <td className="px-3 py-2 text-muted-foreground whitespace-nowrap">{r.fundamento}</td>
                  <td className="px-3 py-2 whitespace-nowrap">{r.vigenciaInicio}</td>
                  <td className="px-3 py-2 whitespace-nowrap">{r.vigenciaFim ?? "—"}</td>
                  <td className="px-3 py-2">
                    <Badge variant={r.status === "Vigente" ? "default" : "secondary"}>{r.status}</Badge>
                  </td>
                  <td className="px-3 py-2">{r.versao}</td>
                  <td className="px-3 py-2 whitespace-nowrap">{r.ultimaAtualizacao}</td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={12} className="px-3 py-10 text-center text-muted-foreground">
                    Nenhum registro encontrado com os filtros aplicados.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            Registros por página
            <Select
              value={String(perPage)}
              onValueChange={(v) => {
                setPerPage(Number(v));
                setPage(1);
              }}
            >
              <SelectTrigger className="w-[90px] h-8">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[25, 50, 100, 200].map((n) => (
                  <SelectItem key={n} value={String(n)}>
                    {n}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>
              Anterior
            </Button>
            <span className="text-sm text-muted-foreground">
              Página {currentPage} de {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={currentPage >= totalPages}
              onClick={() => setPage(currentPage + 1)}
            >
              Próxima
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
