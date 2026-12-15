import LavaJatoStartDialog from "@/components/lavajato/LavaJatoStartDialog";
import LavaJatoOrderOperations from "@/components/lavajato/LavaJatoOrderOperations";
import { useEffect, useState } from "react";
import { useLavaJatoPaymentMethods } from "@/hooks/useLavaJatoApp";
import LavaJatoPaymentForm from "@/components/lavajato/LavaJatoPaymentForm";
import LavaJatoOrderAddonsDialog from "@/components/lavajato/LavaJatoOrderAddonsDialog";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Play, Pause, RotateCcw, CheckCircle2, LogOut, UserCog, XCircle, CreditCard, Clock, Car, ChevronDown, Pencil, Plus } from "lucide-react";
import {
  useLavaJatoOrders, useOrderActions, useLavaJatoDrivers, useLavaJatoAddons, LAVAJATO_STATUS,
  formatOrderNumber, elapsedSeconds, formatDuration, LavaJatoOrder, LavaJatoStatus,
} from "@/hooks/useLavaJato";

const brl = (v: number) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const COLUNAS: LavaJatoStatus[] = ["aguardando", "em_lavagem", "pausada", "aguardando_retirada"];


export default function LavaJatoFila({ companyId }: { companyId: string }) {
  const { data: orders = [], isLoading } = useLavaJatoOrders(companyId);
  const { data: drivers = [] } = useLavaJatoDrivers(companyId);
  const { data: addons = [] } = useLavaJatoAddons(companyId);
  const actions = useOrderActions(companyId);
  const [, setTick] = useState(0);
  const [startDialog, setStartDialog] = useState<LavaJatoOrder | null>(null);
  const [driverDialog, setDriverDialog] = useState<LavaJatoOrder | null>(null);
  const [newDriver, setNewDriver] = useState("");
  const [payDialog, setPayDialog] = useState<LavaJatoOrder | null>(null);
  const [forma, setForma] = useState("dinheiro");
  const { data: formas = [] } = useLavaJatoPaymentMethods(companyId);
  const [cancelDialog, setCancelDialog] = useState<LavaJatoOrder | null>(null);
  const [motivo, setMotivo] = useState("");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [addonsDialog, setAddonsDialog] = useState<LavaJatoOrder | null>(null);

  useEffect(() => {
    const i = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(i);
  }, []);

  const ativos = orders.filter((o) => COLUNAS.includes(o.status));
  const driverName = (id: string | null) => drivers.find((d: any) => d.id === id)?.nome || "—";

  return (
    <div className="space-y-4">
      {isLoading && <p className="text-sm text-muted-foreground">Carregando fila...</p>}
      {!isLoading && ativos.length === 0 && (
        <Card className="border-dashed"><CardContent className="flex min-h-40 flex-col items-center justify-center py-8 text-center text-muted-foreground">
          <Car className="mb-3 h-8 w-8 opacity-40" />
          <p className="text-sm font-medium text-foreground">Pátio livre</p>
          <p className="mt-1 text-xs">Nenhum veículo na fila.</p>
        </CardContent></Card>
      )}

      <div className="grid grid-cols-2 gap-x-3 gap-y-5 md:grid-cols-2 xl:grid-cols-4">
        {COLUNAS.map((status) => {
          const meta = LAVAJATO_STATUS.find((s) => s.key === status)!;
          const list = ativos.filter((o) => o.status === status);
          return (
            <div key={status} className="col-span-2 space-y-2 md:col-span-1 md:space-y-3">
              <div className="flex min-h-8 items-center gap-2 border-b pb-2 md:border-0 md:pb-0">
                <span className={`h-2.5 w-2.5 rounded-full ${meta.color}`} />
                <h3 className="font-semibold text-sm">{meta.label}</h3>
                <Badge variant="secondary" className="ml-auto">{list.length}</Badge>
              </div>
              <div className="space-y-3">
                {list.map((o) => (
                  <Collapsible key={o.id} open={!!expanded[o.id]} onOpenChange={(open) => setExpanded((current) => ({ ...current, [o.id]: open }))}>
                  <Card className="overflow-hidden border-border bg-card shadow-sm">
                    <CardContent className="space-y-2 p-3 sm:p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-mono text-lg font-bold leading-tight tracking-widest text-foreground">{o.placa}</p>
                          <p className="text-xs font-medium text-foreground/70">{formatOrderNumber(o.numero)}</p>
                        </div>
                        <div className="flex items-center gap-1">
                          <Badge variant="outline" className="font-semibold text-foreground">{brl(o.total)}</Badge>
                          <CollapsibleTrigger asChild>
                            <Button type="button" size="icon" variant="ghost" className="h-8 w-8" aria-label={expanded[o.id] ? "Fechar detalhes" : "Expandir detalhes"}>
                              <ChevronDown className={`h-4 w-4 transition-transform ${expanded[o.id] ? "rotate-180" : ""}`} />
                            </Button>
                          </CollapsibleTrigger>
                        </div>
                      </div>
                      <p className="truncate text-sm font-medium text-foreground/90">{o.cliente_nome || "Sem cliente"}</p>
                      <div className="flex items-center gap-3 text-xs font-medium text-foreground/75">
                        <span className="flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {o.inicio_at ? formatDuration(elapsedSeconds(o)) : new Date(o.entrada_at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
                        </span>
                        <span className="truncate">{o.washer_name || driverName(o.driver_id)}</span>
                      </div>
                      <CollapsibleContent className="space-y-3 border-t pt-3">
                        <LavaJatoOrderOperations order={o} />
                        <div>
                          <p className="mb-1.5 text-xs font-semibold uppercase text-foreground/70">Serviços da lavagem</p>
                          <div className="space-y-1.5">
                            {(o.lavajato_order_items || []).length === 0 && <p className="text-sm text-foreground/70">Nenhum serviço informado.</p>}
                            {(o.lavajato_order_items || []).map((item: any) => (
                              <div key={item.id} className="flex items-center justify-between gap-3 text-sm text-foreground">
                                <span className="min-w-0 truncate">{item.nome}{Number(item.quantidade) > 1 ? ` × ${item.quantidade}` : ""}</span>
                                <span className="shrink-0 font-semibold">{brl(item.total)}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                        <Button type="button" size="sm" variant="outline" className="w-full gap-2" disabled={!!o.sale_id} onClick={() => setAddonsDialog(o)}>
                          {(o.lavajato_order_items || []).some((item: any) => item.tipo === "adicional") ? <Pencil className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                          {(o.lavajato_order_items || []).some((item: any) => item.tipo === "adicional") ? "Editar adicionais" : "Adicionar serviço adicional"}
                        </Button>
                      </CollapsibleContent>
                      <div className="flex flex-wrap gap-1.5 border-t pt-2">
                        {status === "aguardando" && (
                          <Button size="sm" onClick={() => setStartDialog(o)}><Play className="h-3.5 w-3.5 mr-1" /> Iniciar</Button>
                        )}
                        {status === "em_lavagem" && (
                          <>
                            <Button size="sm" variant="outline" onClick={() => actions.pausar.mutate(o)}><Pause className="h-3.5 w-3.5 mr-1" /> Pausar</Button>
                            <Button size="sm" onClick={() => actions.finalizar.mutate(o)}><CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Finalizar</Button>
                          </>
                        )}
                        {status === "pausada" && (
                          <Button size="sm" onClick={() => actions.retomar.mutate(o)}><RotateCcw className="h-3.5 w-3.5 mr-1" /> Retomar</Button>
                        )}
                        {status === "aguardando_retirada" && (
                          <>
                            {!o.sale_id && (
                              <Button size="sm" onClick={() => { setPayDialog(o); setForma("dinheiro"); }}>
                                <CreditCard className="h-3.5 w-3.5 mr-1" /> Pagamento
                              </Button>
                            )}
                            <Button size="sm" variant={o.sale_id ? "default" : "outline"} onClick={() => actions.registrarSaida.mutate(o)}>
                              <LogOut className="h-3.5 w-3.5 mr-1" /> Saída
                            </Button>
                          </>
                        )}
                        <Button size="sm" variant="ghost" onClick={() => { setDriverDialog(o); setNewDriver(o.driver_id || ""); }}>
                          <UserCog className="h-3.5 w-3.5" />
                        </Button>
                        <Button size="sm" variant="ghost" className="text-destructive" onClick={() => { setCancelDialog(o); setMotivo(""); }}>
                          <XCircle className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                  </Collapsible>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <LavaJatoStartDialog companyId={companyId} order={startDialog} onClose={() => setStartDialog(null)} />
      <Dialog open={!!driverDialog} onOpenChange={(v) => !v && setDriverDialog(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Trocar motorista</DialogTitle></DialogHeader>
          <div className="space-y-2">
            <Label>Motorista</Label>
            <Select value={newDriver} onValueChange={setNewDriver}>
              <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
              <SelectContent>
                {drivers.filter((d: any) => d.ativo).map((d: any) => <SelectItem key={d.id} value={d.id}>{d.nome}</SelectItem>)}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">O motorista anterior permanece registrado no histórico da ordem.</p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDriverDialog(null)}>Cancelar</Button>
            <Button
              disabled={!newDriver}
              onClick={async () => {
                await actions.trocarMotorista.mutateAsync({
                  order: driverDialog, driverId: newDriver,
                  driverNome: driverName(newDriver), anterior: driverName(driverDialog!.driver_id),
                });
                setDriverDialog(null);
              }}
            >Confirmar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!payDialog} onOpenChange={(v) => !v && setPayDialog(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Registrar pagamento</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">
            {payDialog && `${formatOrderNumber(payDialog.numero)} — ${payDialog.placa} — ${brl(payDialog.total)}`}
          </p>
          {payDialog && (
            <LavaJatoPaymentForm
              order={payDialog}
              formas={formas}
              onConfirm={(args) => actions.registrarPagamento.mutateAsync(args)}
              onDone={() => setPayDialog(null)}
            />
          )}
          <p className="text-xs text-muted-foreground">A venda será lançada no financeiro do sistema com origem Lava-Jato.</p>
        </DialogContent>
      </Dialog>

      <Dialog open={!!cancelDialog} onOpenChange={(v) => !v && setCancelDialog(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Cancelar ordem</DialogTitle></DialogHeader>
          <div className="space-y-2">
            <Label>Motivo do cancelamento</Label>
            <Input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Informe o motivo" />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelDialog(null)}>Voltar</Button>
            <Button
              variant="destructive"
              disabled={!motivo.trim()}
              onClick={async () => {
                await actions.cancelar.mutateAsync({ order: cancelDialog!, motivo });
                setCancelDialog(null);
              }}
            >Cancelar ordem</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <LavaJatoOrderAddonsDialog
        companyId={companyId}
        order={addonsDialog}
        addons={addons}
        onClose={() => setAddonsDialog(null)}
      />
    </div>
  );
}
