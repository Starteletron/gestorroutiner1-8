import LavaJatoComissoes from "./LavaJatoComissoes";
import LavaJatoStagesCard from "@/components/lavajato/LavaJatoStagesCard";
import { useEffect, useMemo, useState } from "react";
import { useClient } from "@/contexts/ClientContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import {
  Car, Droplets, Clock, LogOut, DollarSign, Gauge, Plus, History, Settings2,
  LayoutDashboard, Timer, Wrench, Sparkles, CalendarDays, ChevronRight, WalletCards,
} from "lucide-react";
import {
  useLavaJatoOrders, LAVAJATO_STATUS, formatOrderNumber, elapsedSeconds, formatDuration, LavaJatoOrder,
} from "@/hooks/useLavaJato";
import LavaJatoPDV from "./LavaJatoPDV";
import LavaJatoFila from "./LavaJatoFila";
import LavaJatoCadastros from "./LavaJatoCadastros";
import LavaJatoHistorico from "./LavaJatoHistorico";
import LavaJatoAppLinkCard from "@/components/lavajato/LavaJatoAppLinkCard";
import LavaJatoPaymentMethodsCard from "@/components/lavajato/LavaJatoPaymentMethodsCard";
import LavaJatoAddonsCard from "@/components/lavajato/LavaJatoAddonsCard";
import WhatsAppConnectionCard from "@/components/whatsapp/WhatsAppConnectionCard";
import LavaJatoWhatsAppNotificationsCard from "@/components/lavajato/LavaJatoWhatsAppNotificationsCard";

const brl = (v: number) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const ATIVOS = ["aguardando", "em_lavagem", "pausada", "aguardando_retirada"];

const TABS = [
  { value: "visao", label: "Visão geral", icon: LayoutDashboard },
  { value: "fila", label: "Fila de lavagens", icon: Car },
  { value: "pdv", label: "Nova lavagem", icon: Plus },
  { value: "historico", label: "Histórico", icon: History },
  { value: "veiculos", label: "Veículos", icon: Car },
  { value: "servicos", label: "Serviços", icon: Wrench },
  { value: "adicionais", label: "Adicionais", icon: Sparkles },
  { value: "comissoes", label: "Comissões", icon: DollarSign },
  { value: "config", label: "Configurações", icon: Settings2 },
];

export default function LavaJatoConfig() {
  const { selectedCompany } = useClient();
  const companyId = selectedCompany?.id;
  const { data: orders = [] } = useLavaJatoOrders(companyId);
  const [tab, setTab] = useState("visao");

  if (!companyId) return <div className="p-6 text-muted-foreground">Selecione uma empresa.</div>;

  return (
    <div className="lavajato-workspace min-h-[calc(100dvh-4rem)] bg-background text-foreground lg:grid lg:grid-cols-[190px_minmax(0,1fr)]">
      <aside className="hidden border-r bg-card/70 lg:flex lg:flex-col">
        <div className="flex h-16 items-center gap-3 border-b px-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Droplets className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold">Lava-Jato</p>
            <p className="truncate text-[11px] text-muted-foreground">Central de operação</p>
          </div>
        </div>
        <nav className="space-y-1 p-2" aria-label="Navegação do Lava-Jato">
          {TABS.map(({ value, label, icon: Icon }) => {
            const active = tab === value;
            return (
              <Button key={value} variant={active ? "secondary" : "ghost"} className="h-9 w-full justify-start gap-2 px-3 text-xs" onClick={() => setTab(value)}>
                <Icon className={active ? "h-4 w-4 text-primary" : "h-4 w-4 text-muted-foreground"} />
                <span className="truncate">{label}</span>
              </Button>
            );
          })}
        </nav>
      </aside>

      <main className="min-w-0">
        <div className="border-b bg-card/60 px-3 py-2 lg:hidden">
          <div className="flex gap-1 overflow-x-auto">
            {TABS.map(({ value, label, icon: Icon }) => (
              <Button key={value} size="sm" variant={tab === value ? "secondary" : "ghost"} className="shrink-0 gap-1.5 text-xs" onClick={() => setTab(value)}>
                <Icon className="h-3.5 w-3.5" /> {label}
              </Button>
            ))}
          </div>
        </div>

        <Tabs value={tab} onValueChange={setTab} className="p-3 sm:p-5">
          <TabsContent value="visao" className="mt-0"><VisaoGeral orders={orders} companyName={selectedCompany?.nome_fantasia || selectedCompany?.razao_social || ""} onOpenFila={() => setTab("fila")} /></TabsContent>
        <TabsContent value="fila"><LavaJatoFila companyId={companyId} /></TabsContent>
        <TabsContent value="pdv"><LavaJatoPDV companyId={companyId} /></TabsContent>
        <TabsContent value="historico"><LavaJatoHistorico companyId={companyId} /></TabsContent>
        <TabsContent value="veiculos"><LavaJatoCadastros companyId={companyId} section="veiculos" /></TabsContent>
        <TabsContent value="servicos"><LavaJatoCadastros companyId={companyId} section="servicos" /></TabsContent>
        <TabsContent value="adicionais"><LavaJatoCadastros companyId={companyId} section="adicionais" /></TabsContent>
        <TabsContent value="comissoes"><LavaJatoComissoes companyId={companyId} /></TabsContent>
        <TabsContent value="config" className="space-y-3">
          <LavaJatoAppLinkCard companyId={companyId} />
          <LavaJatoStagesCard companyId={companyId} />
          <div className="grid items-start gap-3 lg:grid-cols-2">
            <LavaJatoPaymentMethodsCard companyId={companyId} />
            <LavaJatoAddonsCard companyId={companyId} />
          </div>
          <WhatsAppConnectionCard scope="COMPANY" companyId={companyId} title="WhatsApp da empresa" />
          <LavaJatoWhatsAppNotificationsCard companyId={companyId} />
        </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}

function VisaoGeral({ orders, companyName, onOpenFila }: { orders: LavaJatoOrder[]; companyName: string; onOpenFila: () => void }) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const i = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(i);
  }, []);

  const d = useMemo(() => {
    const hoje = new Date().toDateString();
    const doDia = orders.filter((o) => new Date(o.entrada_at).toDateString() === hoje && o.status !== "cancelada");
    const receita = doDia.filter((o) => o.pago && o.revenue_generating !== false);
    const revenueAmount = (order: LavaJatoOrder) => order.payment_splits?.length
      ? order.payment_splits.filter((split) => split.revenue_generating !== false).reduce((sum, split) => sum + Number(split.amount || 0), 0)
      : Number(order.total || 0);
    const faturamento = receita.reduce((s, o) => s + revenueAmount(o), 0);
    const porForma: Record<string, number> = {};
    receita.forEach((o) => {
      if (o.payment_splits?.length) {
        o.payment_splits.filter((split) => split.revenue_generating !== false).forEach((split) => {
          porForma[split.label] = (porForma[split.label] || 0) + Number(split.amount || 0);
        });
      } else {
        const k = o.forma_pagamento || "Não informado";
        porForma[k] = (porForma[k] || 0) + Number(o.total || 0);
      }
    });
    const porHora = Array.from({ length: 14 }, (_, i) => ({ h: i + 7, v: 0 }));
    receita.forEach((o) => {
      const h = new Date(o.entrada_at).getHours();
      const slot = porHora.find((x) => x.h === h);
      if (slot) slot.v += revenueAmount(o);
    });
    return {
      ativos: orders.filter((o) => ATIVOS.includes(o.status)),
      count: (s: string) => orders.filter((o) => o.status === s).length,
      finalizadas: doDia.filter((o) => o.status === "finalizada").length,
      faturamento,
      ticket: receita.length ? faturamento / receita.length : 0,
      porForma: Object.entries(porForma).sort((a, b) => b[1] - a[1]),
      porHora,
    };
  }, [orders]);

  const maxHora = Math.max(1, ...d.porHora.map((x) => x.v));
  const now = new Date();
  const greeting = now.getHours() < 12 ? "Bom dia" : now.getHours() < 18 ? "Boa tarde" : "Boa noite";
  const displayDate = now.toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" });
  const weekDay = now.toLocaleDateString("pt-BR", { weekday: "long" });

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 border-b pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="mb-2 flex items-center gap-1 text-xs font-medium text-muted-foreground"><span>Meu Site</span><ChevronRight className="h-3 w-3" /><span>Lava-Jato</span><ChevronRight className="h-3 w-3" /><span>Visão geral</span></p>
          <h1 className="text-2xl font-bold sm:text-3xl">{greeting}!</h1>
          <p className="mt-1 text-sm text-muted-foreground">Confira o resumo da operação {companyName ? `de ${companyName}` : "do lava-jato"} hoje.</p>
        </div>
        <Card className="w-full sm:w-auto sm:min-w-56">
          <CardContent className="flex items-center gap-3 p-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-md bg-primary/10 text-primary"><CalendarDays className="h-4 w-4" /></span>
            <div><p className="text-xs font-semibold capitalize">{displayDate}</p><p className="text-[11px] capitalize text-muted-foreground">{weekDay}</p></div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
        <Kpi icon={Car} label="No pátio" value={d.ativos.length} />
        <Kpi icon={Clock} label="Aguardando" value={d.count("aguardando")} />
        <Kpi icon={Droplets} label="Em lavagem" value={d.count("em_lavagem")} />
        <Kpi icon={LogOut} label="Aguardando retirada" value={d.count("aguardando_retirada")} />
        <Kpi icon={Gauge} label="Finalizadas hoje" value={d.finalizadas} />
        <Kpi icon={DollarSign} label="Faturamento do dia" value={brl(d.faturamento)} sub={`Ticket médio ${brl(d.ticket)}`} highlight />
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_260px]">
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-bold">Operação em andamento</h2>
            <Button variant="ghost" size="sm" className="gap-1 text-primary" onClick={onOpenFila}>Ver toda a fila <ChevronRight className="h-4 w-4" /></Button>
          </div>
            {d.ativos.length === 0 ? (
              <div className="flex min-h-40 flex-col items-center justify-center rounded-lg border border-dashed text-center text-muted-foreground">
                <Car className="mb-2 h-8 w-8 opacity-40" />
                <p className="text-sm font-medium text-foreground">Pátio livre</p>
                <p className="text-xs">Nenhum veículo em atendimento.</p>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-4">
                {d.ativos.map((o) => {
                  const meta = LAVAJATO_STATUS.find((s) => s.key === o.status);
                  return (
                    <Card key={o.id} className="overflow-hidden transition-shadow hover:shadow-md">
                      <div className="flex items-center gap-2 border-b bg-muted/40 px-3 py-2 text-xs font-semibold">
                        <span className={`h-2 w-2 rounded-full ${meta?.color}`} /> {meta?.label}
                      </div>
                      <CardContent className="p-3">
                        <div className="flex gap-3">
                          <div className="flex h-12 w-14 shrink-0 items-center justify-center rounded-md bg-primary/10"><Car className="h-7 w-7 text-primary" /></div>
                          <div className="min-w-0 flex-1">
                            <p className="font-mono text-base font-bold">{o.placa || "—"}</p>
                            <p className="truncate text-xs text-muted-foreground">{o.cliente_nome || formatOrderNumber(o.numero)}</p>
                          </div>
                        </div>
                        <div className="mt-3 flex items-center justify-between border-t pt-3 text-xs">
                          <span className="flex items-center gap-1 text-muted-foreground">
                          <Timer className="h-3.5 w-3.5" /> {formatDuration(elapsedSeconds(o))}
                          </span>
                          <span className="font-semibold">{brl(o.total)}</span>
                        </div>
                        <Button size="sm" className="mt-3 w-full" onClick={onOpenFila}>Ver detalhes</Button>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
        </section>

        <aside className="space-y-4">
          <Card>
            <CardHeader className="border-b p-4"><CardTitle className="flex items-center gap-2 text-sm"><WalletCards className="h-4 w-4 text-primary" /> Resumo financeiro</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              <div className="mb-2 flex items-end justify-between border-b py-3"><span className="text-xs text-muted-foreground">Hoje</span><span className="text-xl font-bold">{brl(d.faturamento)}</span></div>
              {d.porForma.length === 0 && <p className="text-sm text-muted-foreground">Nenhum recebimento hoje.</p>}
              {d.porForma.map(([forma, v]) => (
                <div key={forma} className="flex items-center justify-between rounded-lg bg-muted/40 px-3 py-2 text-sm">
                  <span className="capitalize">{forma}</span>
                  <span className="font-semibold">{brl(v)}</span>
                </div>
              ))}
              <div className="flex items-center justify-between border-t pt-2 text-sm font-bold">
                <span>Total</span><span>{brl(d.faturamento)}</span>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm">Evolução do faturamento</CardTitle></CardHeader>
            <CardContent>
              <div className="flex h-32 items-end gap-1">
                {d.porHora.map((x) => (
                  <div key={x.h} className="flex flex-1 flex-col items-center gap-1" title={`${x.h}h: ${brl(x.v)}`}>
                    <div className="w-full rounded-t bg-primary/80" style={{ height: `${Math.max(2, (x.v / maxHora) * 100)}%` }} />
                  </div>
                ))}
              </div>
              <div className="mt-1 flex justify-between text-[10px] text-muted-foreground">
                <span>07h</span><span>13h</span><span>20h</span>
              </div>
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  );
}

function Kpi({ icon: Icon, label, value, sub, highlight }: { icon: any; label: string; value: string | number; sub?: string; highlight?: boolean }) {
  return (
    <Card className={highlight ? "border-primary/40 bg-primary/5" : ""}>
      <CardContent className="p-3 sm:p-4">
        <div className="flex items-center gap-2 text-[11px] font-medium text-muted-foreground">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary"><Icon className="h-4 w-4" /></span>
          <span className="line-clamp-2">{label}</span>
        </div>
        <p className="mt-2 text-xl font-bold sm:text-2xl">{value}</p>
        {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
      </CardContent>
    </Card>
  );
}
