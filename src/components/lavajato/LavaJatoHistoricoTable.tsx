import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Search } from "lucide-react";
import { useLavaJatoContractNames } from "@/hooks/useLavaJatoContracts";
import LavaJatoContractBadge from "./LavaJatoContractBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  formatDuration,
  formatOrderNumber,
  formatPlaca,
  LAVAJATO_STATUS,
  useLavaJatoDrivers,
  useLavaJatoOrders,
  type LavaJatoOrder,
} from "@/hooks/useLavaJato";
import {
  HISTORY_TABS,
  matchesHistoryTab,
  normalizeText,
  PAGE_SIZE_OPTIONS,
  pageList,
  paginate,
  type HistoryTabKey,
  type PageSize,
} from "@/lib/lavajato-analytics";
import { cn } from "@/lib/utils";

const brl = (v: number) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dt = (s?: string | null) => (s ? new Date(s).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—");

const statusBadge = (status: string) => {
  const map: Record<string, string> = {
    aguardando: "bg-amber-500/10 text-amber-700 border-amber-500/30",
    em_lavagem: "bg-blue-500/10 text-blue-700 border-blue-500/30",
    pausada: "bg-orange-500/10 text-orange-700 border-orange-500/30",
    aguardando_retirada: "bg-violet-500/10 text-violet-700 border-violet-500/30",
    finalizada: "bg-emerald-500/10 text-emerald-700 border-emerald-500/30",
    cancelada: "bg-red-500/10 text-red-700 border-red-500/30",
  };
  const label = LAVAJATO_STATUS.find((s) => s.key === status)?.label || (status === "cancelada" ? "Cancelada" : status);
  return <Badge variant="outline" className={cn("text-[10px] font-semibold", map[status] || "")}>{label}</Badge>;
};

const situacaoBadge = (o: LavaJatoOrder) => {
  if (o.status === "cancelada") return <span className="text-xs text-muted-foreground">—</span>;
  if (o.pago || o.pagamento_status === "pago") return <Badge variant="outline" className="border-emerald-500/30 bg-emerald-500/10 text-[10px] text-emerald-700">Pago</Badge>;
  if (o.pagamento_status === "parcial") return <Badge variant="outline" className="border-amber-500/30 bg-amber-500/10 text-[10px] text-amber-700">Parcial</Badge>;
  if (o.sale_id) return <Badge variant="outline" className="border-sky-500/30 bg-sky-500/10 text-[10px] text-sky-700">A receber</Badge>;
  return <Badge variant="outline" className="text-[10px]">Pendente</Badge>;
};

export default function LavaJatoHistoricoTable({ companyId }: { companyId?: string }) {
  const { data: orders = [], isLoading } = useLavaJatoOrders(companyId);
  const { data: drivers = [] } = useLavaJatoDrivers(companyId);
  const hasContractOrders = useMemo(() => orders.some((o) => !!o.contract_id), [orders]);
  const { data: contractNames = {} } = useLavaJatoContractNames(companyId, hasContractOrders);

  const [tab, setTab] = useState<HistoryTabKey>("todas");
  const [busca, setBusca] = useState("");
  const [status, setStatus] = useState("todos");
  const [motorista, setMotorista] = useState("todos");
  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");
  const [pageSize, setPageSize] = useState<PageSize>(25);
  const [page, setPage] = useState(1);

  const driverName = (id: string | null) => (drivers as any[]).find((d) => d.id === id)?.nome || "—";

  // Contadores por aba (sobre o filtro de busca/status/motorista/data, sem a própria aba)
  const baseFiltered = useMemo(() => {
    const q = normalizeText(busca);
    const fromMs = de ? new Date(`${de}T00:00:00`).getTime() : null;
    const toMs = ate ? new Date(`${ate}T23:59:59`).getTime() : null;
    return orders.filter((o) => {
      if (status !== "todos" && o.status !== status) return false;
      if (motorista !== "todos" && o.driver_id !== motorista) return false;
      const t = new Date(o.entrada_at).getTime();
      if (fromMs !== null && t < fromMs) return false;
      if (toMs !== null && t > toMs) return false;
      if (q) {
        const contractName = (o.contract_id ? contractNames[o.contract_id] : "") || o.contract_name || "";
        const hay = normalizeText(`${o.placa || ""} ${o.cliente_nome || ""} ${formatOrderNumber(o.numero)} ${contractName}`);
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [orders, busca, status, motorista, de, ate, contractNames]);

  const tabCounts = useMemo(() => {
    const counts: Record<HistoryTabKey, number> = { todas: baseFiltered.length, finalizadas: 0, patio: 0, a_receber: 0, canceladas: 0 };
    for (const o of baseFiltered) {
      if (matchesHistoryTab(o, "finalizadas")) counts.finalizadas += 1;
      if (matchesHistoryTab(o, "patio")) counts.patio += 1;
      if (matchesHistoryTab(o, "a_receber")) counts.a_receber += 1;
      if (matchesHistoryTab(o, "canceladas")) counts.canceladas += 1;
    }
    return counts;
  }, [baseFiltered]);

  const filtered = useMemo(() => baseFiltered.filter((o) => matchesHistoryTab(o, tab)), [baseFiltered, tab]);

  // Volta para a página 1 ao alterar qualquer filtro
  useEffect(() => {
    setPage(1);
  }, [busca, status, motorista, de, ate, tab, pageSize]);

  const paged = useMemo(() => paginate(filtered, page, pageSize), [filtered, page, pageSize]);
  const pages = useMemo(() => pageList(paged.page, paged.totalPages), [paged.page, paged.totalPages]);

  return (
    <div className="space-y-4">
      {/* Abas rápidas de situação */}
      <Tabs value={tab} onValueChange={(v) => setTab(v as HistoryTabKey)}>
        <TabsList className="h-auto w-full flex-wrap justify-start gap-1 bg-muted/60 p-1">
          {HISTORY_TABS.map((t) => (
            <TabsTrigger key={t.key} value={t.key} className="gap-1.5 text-xs sm:text-sm">
              {t.label}
              <Badge variant="secondary" className="h-5 min-w-5 justify-center px-1.5 text-[10px]">{tabCounts[t.key]}</Badge>
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {/* Filtros */}
      <Card>
        <CardContent className="grid gap-2 p-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar placa, cliente, nº da ordem ou contrato" className="h-9 pl-8" />
          </div>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="h-9"><SelectValue placeholder="Status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos os status</SelectItem>
              {LAVAJATO_STATUS.map((s) => <SelectItem key={s.key} value={s.key}>{s.label}</SelectItem>)}
              <SelectItem value="cancelada">Cancelada</SelectItem>
            </SelectContent>
          </Select>
          <Select value={motorista} onValueChange={setMotorista}>
            <SelectTrigger className="h-9"><SelectValue placeholder="Motorista" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos os motoristas</SelectItem>
              {(drivers as any[]).map((d) => <SelectItem key={d.id} value={d.id}>{d.nome}</SelectItem>)}
            </SelectContent>
          </Select>
          <Input type="date" value={de} onChange={(e) => setDe(e.target.value)} className="h-9" aria-label="Data inicial" />
          <Input type="date" value={ate} onChange={(e) => setAte(e.target.value)} className="h-9" aria-label="Data final" />
        </CardContent>
      </Card>

      {/* Tabela */}
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">Ordem</TableHead>
                <TableHead>Placa</TableHead>
                <TableHead>Cliente</TableHead>
                <TableHead>Entrada</TableHead>
                <TableHead>Duração</TableHead>
                <TableHead>Motorista</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Situação</TableHead>
                <TableHead className="pr-4 text-right">Total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && (
                <TableRow><TableCell colSpan={9} className="py-8 text-center text-sm text-muted-foreground">Carregando histórico…</TableCell></TableRow>
              )}
              {!isLoading && paged.slice.length === 0 && (
                <TableRow><TableCell colSpan={9} className="py-8 text-center text-sm text-muted-foreground">Nenhuma lavagem encontrada com esses filtros.</TableCell></TableRow>
              )}
              {paged.slice.map((o) => (
                <TableRow key={o.id}>
                  <TableCell className="pl-4 font-mono text-xs">{formatOrderNumber(o.numero)}</TableCell>
                  <TableCell className="font-medium">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="whitespace-nowrap">{o.placa ? formatPlaca(o.placa) : "—"}</span>
                      {o.placa && (
                        <LavaJatoContractBadge
                          contractId={o.contract_id}
                          contractName={(o.contract_id ? contractNames[o.contract_id] : null) || o.contract_name || null}
                        />
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="max-w-[180px]">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate">{o.cliente_nome || "—"}</span>
                      {!o.placa && (
                        <LavaJatoContractBadge
                          contractId={o.contract_id}
                          contractName={(o.contract_id ? contractNames[o.contract_id] : null) || o.contract_name || null}
                        />
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs">{dt(o.entrada_at)}</TableCell>
                  <TableCell className="text-xs">{o.inicio_at && o.fim_at ? formatDuration(Math.max(0, Math.round((new Date(o.fim_at).getTime() - new Date(o.inicio_at).getTime() - (o.tempo_pausa_seg || 0) * 1000) / 1000))) : "—"}</TableCell>
                  <TableCell className="max-w-[140px] truncate text-xs">{driverName(o.driver_id)}</TableCell>
                  <TableCell>{statusBadge(o.status)}</TableCell>
                  <TableCell>{situacaoBadge(o)}</TableCell>
                  <TableCell className="pr-4 text-right font-semibold">{brl(o.total)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Rodapé de paginação */}
      <div className="flex flex-col gap-3 rounded-xl border bg-card p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span>Exibindo <strong className="text-foreground">{paged.inicio}–{paged.fim}</strong> de <strong className="text-foreground">{paged.total}</strong> lavagens</span>
          <div className="flex items-center gap-1.5">
            <span>Itens por página</span>
            <Select value={String(pageSize)} onValueChange={(v) => setPageSize(Number(v) as PageSize)}>
              <SelectTrigger className="h-8 w-[72px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                {PAGE_SIZE_OPTIONS.map((n) => <SelectItem key={n} value={String(n)}>{n}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setPage(1)} disabled={paged.page <= 1} title="Primeira">
            <ChevronsLeft className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={paged.page <= 1} title="Anterior">
            <ChevronLeft className="h-4 w-4" />
          </Button>
          {pages.map((p, idx) =>
            p === "ellipsis" ? (
              <span key={`e-${idx}`} className="px-1 text-xs text-muted-foreground">…</span>
            ) : (
              <Button
                key={p}
                variant={p === paged.page ? "default" : "outline"}
                size="sm"
                className="h-8 min-w-8 px-2 text-xs"
                onClick={() => setPage(p)}
              >
                {p}
              </Button>
            ),
          )}
          <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setPage((p) => Math.min(paged.totalPages, p + 1))} disabled={paged.page >= paged.totalPages} title="Próxima">
            <ChevronRight className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setPage(paged.totalPages)} disabled={paged.page >= paged.totalPages} title="Última">
            <ChevronsRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
