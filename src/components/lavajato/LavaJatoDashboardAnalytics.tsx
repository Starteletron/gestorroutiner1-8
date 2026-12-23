import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Award, CalendarDays, Clock, MessageCircle, RefreshCw, TrendingUp, UserCheck, Users } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useLavaJatoCustomers, useLavaJatoOrders, useLavaJatoVehicles } from "@/hooks/useLavaJato";
import {
  computeLavaJatoAnalytics,
  PERIOD_OPTIONS,
  resolvePeriod,
  whatsappLink,
  type PeriodKey,
} from "@/lib/lavajato-analytics";
import { formatDuration } from "@/hooks/useLavaJato";
import { cn } from "@/lib/utils";

const brl = (v: number) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const pct = (v: number) => `${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
const dateBR = (iso: string) => new Date(iso).toLocaleDateString("pt-BR");

const KIND_COLORS = ["#0ea5e9", "#10b981", "#f59e0b", "#8b5cf6", "#ef4444", "#14b8a6", "#64748b"];
const MEDALS = ["🥇", "🥈", "🥉"];

function KpiCard({ icon: Icon, label, value, hint, tone }: { icon: any; label: string; value: string; hint?: string; tone: string }) {
  return (
    <Card>
      <CardContent className="flex items-start gap-3 p-4">
        <div className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", tone)}>
          <Icon className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted-foreground">{label}</p>
          <p className="truncate text-xl font-bold tracking-tight">{value}</p>
          {hint && <p className="truncate text-[11px] text-muted-foreground">{hint}</p>}
        </div>
      </CardContent>
    </Card>
  );
}

export default function LavaJatoDashboardAnalytics({ companyId }: { companyId?: string }) {
  const [period, setPeriod] = useState<PeriodKey>("mes");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [churnDays, setChurnDays] = useState(30);

  const { data: orders = [], isLoading } = useLavaJatoOrders(companyId);
  const { data: vehicles = [] } = useLavaJatoVehicles(companyId);
  const { data: customers = [] } = useLavaJatoCustomers(companyId);

  const range = useMemo(() => resolvePeriod(period, customFrom, customTo), [period, customFrom, customTo]);

  const analytics = useMemo(
    () =>
      computeLavaJatoAnalytics({
        orders,
        vehicles: (vehicles as any[]).map((v) => ({ id: v.id, tipo: v.tipo })),
        customers: (customers as any[]).map((c) => ({ id: c.id, nome: c.nome, cpf_cnpj: c.cpf_cnpj, telefone: c.telefone })),
        from: range.from,
        to: range.to,
        churnDays,
      }),
    [orders, vehicles, customers, range, churnDays],
  );

  const { kpis, veiculoDestaque } = analytics;
  const maxHour = Math.max(1, ...analytics.horarios.map((h) => h.count));
  const maxDay = Math.max(1, ...analytics.diasSemana.map((d) => d.count));

  return (
    <div className="space-y-5">
      {/* Cabeçalho + período */}
      <div className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-sm md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold tracking-tight">
            <TrendingUp className="h-5 w-5 text-primary" /> Dashboard Analítico
          </h2>
          <p className="text-xs text-muted-foreground">{range.label} · {analytics.totalLavagens} lavagens · {brl(analytics.faturamento)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={period} onValueChange={(v) => setPeriod(v as PeriodKey)}>
            <SelectTrigger className="h-9 w-[170px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PERIOD_OPTIONS.map((p) => (
                <SelectItem key={p.key} value={p.key}>{p.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          {period === "personalizado" && (
            <>
              <Input type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} className="h-9 w-[145px]" />
              <span className="text-xs text-muted-foreground">até</span>
              <Input type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} className="h-9 w-[145px]" />
            </>
          )}
          {isLoading && <RefreshCw className="h-4 w-4 animate-spin text-muted-foreground" />}
        </div>
      </div>

      {/* Bloco A — KPIs de CRM */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard icon={Users} label="Clientes atendidos" value={String(kpis.clientes)} hint={`${analytics.totalLavagens} lavagens no período`} tone="bg-sky-500/10 text-sky-600" />
        <KpiCard icon={UserCheck} label="Taxa de recorrência" value={pct(kpis.taxaRecorrencia)} hint={`${kpis.recorrentes} clientes voltaram`} tone="bg-emerald-500/10 text-emerald-600" />
        <KpiCard icon={CalendarDays} label="Frequência média" value={kpis.frequenciaMediaDias === null ? "—" : `${kpis.frequenciaMediaDias.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} dias`} hint="Intervalo entre lavagens" tone="bg-amber-500/10 text-amber-600" />
        <KpiCard icon={Award} label="Ticket médio por cliente" value={brl(kpis.ticketMedioCliente)} hint={`Ticket por lavagem ${brl(analytics.ticketMedio)}`} tone="bg-violet-500/10 text-violet-600" />
      </div>

      {/* Bloco A — Top clientes + Radar de sumidos */}
      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Clientes mais fiéis</CardTitle>
            <CardDescription>Top 10 por volume de lavagens no período</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-4">Cliente</TableHead>
                  <TableHead>Placas</TableHead>
                  <TableHead className="text-right">Lavagens</TableHead>
                  <TableHead className="text-right">Total gasto</TableHead>
                  <TableHead className="pr-4 text-right">Última</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {analytics.topClientes.length === 0 && (
                  <TableRow><TableCell colSpan={5} className="py-6 text-center text-sm text-muted-foreground">Nenhuma lavagem no período.</TableCell></TableRow>
                )}
                {analytics.topClientes.map((c, i) => (
                  <TableRow key={c.key}>
                    <TableCell className="pl-4">
                      <div className="flex items-center gap-2">
                        <span className="w-5 text-xs font-bold text-muted-foreground">{i + 1}º</span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{c.nome}</p>
                          <p className="text-[11px] text-muted-foreground">{c.documento}</p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="text-xs">{c.placas.join(", ") || "—"}</TableCell>
                    <TableCell className="text-right font-semibold">{c.lavagens}</TableCell>
                    <TableCell className="text-right">{brl(c.total)}</TableCell>
                    <TableCell className="pr-4 text-right">
                      <p className="text-xs">{dateBR(c.ultimaLavagem)}</p>
                      <Badge variant="secondary" className={cn("mt-0.5 text-[10px]", c.diasSemLavar <= 15 ? "bg-emerald-500/10 text-emerald-700" : c.diasSemLavar <= 30 ? "bg-amber-500/10 text-amber-700" : "bg-red-500/10 text-red-700")}>
                        {c.diasSemLavar === 0 ? "Hoje" : `Ativo há ${c.diasSemLavar}d`}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-start justify-between gap-2 pb-2">
            <div>
              <CardTitle className="text-base">Radar de clientes sumidos</CardTitle>
              <CardDescription>2+ lavagens no histórico e sem voltar há mais de {churnDays} dias</CardDescription>
            </div>
            <Select value={String(churnDays)} onValueChange={(v) => setChurnDays(Number(v))}>
              <SelectTrigger className="h-8 w-[120px] shrink-0 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="30">30 dias</SelectItem>
                <SelectItem value="45">45 dias</SelectItem>
                <SelectItem value="60">60 dias</SelectItem>
                <SelectItem value="90">90 dias</SelectItem>
              </SelectContent>
            </Select>
          </CardHeader>
          <CardContent className="max-h-[360px] space-y-2 overflow-y-auto">
            {analytics.clientesSumidos.length === 0 && (
              <p className="py-6 text-center text-sm text-muted-foreground">Nenhum cliente sumido. Carteira saudável! 🎉</p>
            )}
            {analytics.clientesSumidos.map((c) => {
              const msg = `Olá${c.nome ? `, ${c.nome.split(" ")[0]}` : ""}! Sentimos sua falta no lava-jato 🚗💦 Que tal agendar uma lavagem?`;
              const link = whatsappLink(c.telefone, msg);
              return (
                <div key={c.key} className="flex items-center justify-between gap-2 rounded-lg border p-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{c.nome}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {c.lavagens} lavagens · {brl(c.total)} · sem lavar há <span className="font-semibold text-red-600">{c.diasSemLavar} dias</span>
                    </p>
                  </div>
                  {link ? (
                    <Button asChild size="sm" variant="outline" className="shrink-0 gap-1.5 text-emerald-700">
                      <a href={link} target="_blank" rel="noopener noreferrer"><MessageCircle className="h-3.5 w-3.5" /> Convidar</a>
                    </Button>
                  ) : (
                    <Badge variant="outline" className="shrink-0 text-[10px]">Sem telefone</Badge>
                  )}
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>

      {/* Bloco B — Lavadores */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Quem mais lavou</CardTitle>
          <CardDescription>Produtividade e comissões da equipe no período</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">#</TableHead>
                <TableHead>Lavador</TableHead>
                <TableHead className="text-right">Veículos</TableHead>
                <TableHead className="text-right">Faturamento</TableHead>
                <TableHead className="text-right">Comissões</TableHead>
                <TableHead className="pr-4 text-right">Tempo médio</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {analytics.lavadores.length === 0 && (
                <TableRow><TableCell colSpan={6} className="py-6 text-center text-sm text-muted-foreground">Nenhuma lavagem atribuída a lavadores no período.</TableCell></TableRow>
              )}
              {analytics.lavadores.map((w, i) => (
                <TableRow key={w.id}>
                  <TableCell className="pl-4 text-base">{MEDALS[i] ?? <span className="text-xs font-bold text-muted-foreground">{i + 1}º</span>}</TableCell>
                  <TableCell className="font-medium">{w.nome}</TableCell>
                  <TableCell className="text-right font-semibold">{w.lavagens}</TableCell>
                  <TableCell className="text-right">{brl(w.faturamento)}</TableCell>
                  <TableCell className="text-right text-emerald-700">{brl(w.comissao)}</TableCell>
                  <TableCell className="pr-4 text-right">
                    {w.tempoMedioMin === null ? "—" : formatDuration(Math.round(w.tempoMedioMin * 60))}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Bloco C — Veículos e serviços */}
      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Tipos de veículos lavados</CardTitle>
            <CardDescription>
              {veiculoDestaque
                ? `Veículo mais lavado: ${veiculoDestaque.label} (${pct(veiculoDestaque.pct)})`
                : "Sem lavagens no período"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {analytics.veiculos.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">Sem dados no período.</p>
            ) : (
              <div className="grid gap-4 sm:grid-cols-[180px_1fr]">
                <div className="h-[180px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={analytics.veiculos} dataKey="count" nameKey="label" innerRadius={45} outerRadius={80} paddingAngle={2}>
                        {analytics.veiculos.map((v, i) => (
                          <Cell key={v.kind} fill={KIND_COLORS[i % KIND_COLORS.length] ?? "#0ea5e9"} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(value: any, name: any) => [`${value} lavagens`, name]} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="space-y-2">
                  {analytics.veiculos.map((v, i) => (
                    <div key={v.kind} className="flex items-center gap-2 text-sm">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: KIND_COLORS[i % KIND_COLORS.length] ?? "#0ea5e9" }} />
                      <span className="flex-1 truncate">{v.label}</span>
                      <span className="font-semibold">{v.count}</span>
                      <span className="w-12 text-right text-xs text-muted-foreground">{pct(v.pct)}</span>
                      <span className="w-20 text-right text-xs text-muted-foreground">{brl(v.ticketMedio)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Serviços e adicionais líderes</CardTitle>
            <CardDescription>Itens mais executados no período</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {analytics.servicos.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">Sem itens registrados no período.</p>}
            {analytics.servicos.map((s, i) => {
              const max = analytics.servicos[0]?.count || 1;
              return (
                <div key={s.nome} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="truncate font-medium">{i + 1}. {s.nome}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">{s.count}x · {brl(s.total)}</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full bg-primary" style={{ width: `${(s.count / max) * 100}%` }} />
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>

      {/* Bloco D — Ritmo operacional */}
      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base"><Clock className="h-4 w-4" /> Horários de maior movimento</CardTitle>
            <CardDescription>Entradas de veículos das 07h às 20h</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex h-[180px] items-end gap-1.5">
              {analytics.horarios.map((h) => (
                <div key={h.hora} className="flex flex-1 flex-col items-center gap-1">
                  <span className="text-[10px] font-medium text-muted-foreground">{h.count > 0 ? h.count : ""}</span>
                  <div
                    className="w-full rounded-t bg-primary/80 transition-all"
                    style={{ height: `${Math.max(2, (h.count / maxHour) * 130)}px` }}
                    title={`${h.label}: ${h.count} entradas`}
                  />
                  <span className="text-[9px] text-muted-foreground">{h.label.replace("h", "")}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Dias mais movimentados</CardTitle>
            <CardDescription>Volume de lavagens por dia da semana</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-[180px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics.diasSemana} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-border" />
                  <XAxis dataKey="label" tickFormatter={(v: string) => v.slice(0, 3)} tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(value: any) => [`${value} lavagens`, "Volume"]} />
                  <Bar dataKey="count" radius={[6, 6, 0, 0]} fill="#0ea5e9" />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p className="mt-1 text-center text-[11px] text-muted-foreground">
              Pico: {analytics.diasSemana.reduce((a, b) => (b.count > a.count ? b : a), analytics.diasSemana[0] ?? { dia: 0, label: "—", count: 0 }).label} · máx. {maxDay}
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
