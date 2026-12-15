import { useState } from "react";
import { useLavaJatoSettings } from "@/hooks/useLavaJatoApp";
import { useLavaJatoOperations, useLavaJatoWashers } from "@/hooks/useLavaJatoOperations";
import { useLavaJatoContractNames } from "@/hooks/useLavaJatoContracts";
import { LavaJatoOrder, useLavaJatoServices } from "@/hooks/useLavaJato";
import { runningStage, pendingStages, STAGE_LABEL } from "@/lib/lavajato-rules";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Play, Check, ClipboardCheck } from "lucide-react";
import LavaJatoInspectionDialog from "./LavaJatoInspectionDialog";

const brl = (n: number) => Number(n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Same operation controls in the operator app and administrative queue. */
export default function LavaJatoOrderOperations({ order, readonly = false }: { order: LavaJatoOrder; readonly?: boolean }) {
  const { data: settings } = useLavaJatoSettings(order.company_id);
  const { data: washers = [], isError: washersError } = useLavaJatoWashers(order.company_id);
  const { data: services = [] } = useLavaJatoServices(order.company_id);
  const ops = useLavaJatoOperations(order.company_id);
  const { data: contractNames = {} } = useLavaJatoContractNames(order.company_id, !!order.contract_id);
  const [executors, setExecutors] = useState<Record<string, string>>({});
  const [inspection, setInspection] = useState(false);
  const items = order.lavajato_order_items || [];
  const running = runningStage(items);
  const active = ["aguardando", "em_lavagem", "pausada"].includes(order.status) && !order.sale_id;
  const stages = settings?.etapas_por_lavador;
  return <div className="space-y-3">
    <div className="rounded-lg bg-muted/50 p-3 text-xs space-y-1">
      <p><span className="text-muted-foreground">Lavador: </span><strong>{order.washer_name || "Ainda não iniciado"}</strong></p>
      <p><span className="text-muted-foreground">Previsto na entrada: </span>{order.forma_pagamento_prevista_label || order.forma_pagamento_prevista || "Não informado (registro antigo)"}</p>
      {order.contract_id && <p><span className="text-muted-foreground">Contrato: </span><strong>{contractNames[order.contract_id] || "Contrato vinculado"}</strong></p>}
      {order.washer_name && <p><span className="text-muted-foreground">Comissão da lavagem: </span>{order.washer_commission_percent ?? 0}% · {brl(Number(order.washer_commission_amount))}</p>}
    </div>
    {washersError && !readonly && <p className="text-xs text-destructive">Não foi possível carregar os lavadores.</p>}
    {items.filter((i) => i.tipo === "servico" || i.tipo === "adicional").map((i) => {
      const executor = executors[i.id] || i.executor_employee_id || order.washer_employee_id || "";
      const canChange = active && !readonly && i.etapa_status !== "concluida" && !i.etapa_fim_at;
      return <div key={i.id} className="space-y-2 rounded-lg border p-3">
        <div className="flex items-start justify-between gap-2"><span className="text-sm font-medium break-words">{i.nome}</span>{stages && <Badge variant={i.etapa_status === "concluida" ? "secondary" : "outline"} className="shrink-0 text-[10px]">{STAGE_LABEL[i.etapa_status || "pendente"] || i.etapa_status}</Badge>}</div>
        {i.executor_name && <p className="text-xs text-muted-foreground">Responsável: {i.executor_name}{Number(i.executor_commission_amount) > 0 ? ` · Comissão ${brl(Number(i.executor_commission_amount))}` : ""}</p>}
        {i.etapa_inicio_at && <p className="text-[11px] text-muted-foreground">Início {new Date(i.etapa_inicio_at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}{i.etapa_fim_at ? ` · Fim ${new Date(i.etapa_fim_at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}` : ""}</p>}
        {canChange && (stages || i.tipo === "adicional") && <div className="space-y-1">
          <Label htmlFor={`exec-${i.id}`} className="text-xs">{i.tipo === "adicional" ? "Quem faz o adicional" : "Lavador da etapa"}</Label>
          <Select value={executor} onValueChange={(v) => {
            setExecutors((old) => ({ ...old, [i.id]: v }));
            if (!stages && i.tipo === "adicional") ops.assignAddon.mutate({ orderId: order.id, itemId: i.id, employeeId: v });
          }}><SelectTrigger id={`exec-${i.id}`} className="h-9"><SelectValue placeholder="Selecione o funcionário" /></SelectTrigger><SelectContent>{washers.map((w) => <SelectItem key={w.id} value={w.id}>{w.nome}</SelectItem>)}</SelectContent></Select>
        </div>}
        {canChange && stages && <Button size="sm" className="w-full" disabled={!executor || ops.startStage.isPending || i.etapa_status === "em_execucao"} onClick={() => ops.startStage.mutate({ orderId: order.id, itemId: i.id, employeeId: executor })}><Play className="mr-1 h-3.5 w-3.5" />{running && running.id !== i.id ? "Concluir atual e iniciar esta etapa" : "Iniciar etapa"}</Button>}
        {i.id === running?.id && active && stages && !readonly && <Button size="sm" variant="outline" className="w-full" disabled={ops.completeStage.isPending} onClick={() => ops.completeStage.mutate(order.id)}><Check className="mr-1 h-3.5 w-3.5" />Concluir etapa</Button>}
        {canChange && i.tipo === "servico" && <Select value={i.service_id || ""} onValueChange={(serviceId) => ops.changeService.mutate({ orderId: order.id, itemId: i.id, serviceId })} disabled={ops.changeService.isPending}><SelectTrigger aria-label={`Trocar serviço ${i.nome}`} className="h-auto min-h-9 text-xs"><SelectValue placeholder="Trocar serviço" /></SelectTrigger><SelectContent>{services.filter((s) => s.ativo).map((s) => <SelectItem key={s.id} value={s.id}>{s.nome} · {brl(Number(s.preco))}</SelectItem>)}</SelectContent></Select>}
      </div>;
    })}
    {stages && active && <p className="text-xs text-muted-foreground">{pendingStages(items).length} etapa(s) pendente(s). Ao iniciar a próxima, a etapa em execução é concluída.</p>}
    {order.payment_splits?.length > 0 && <div className="rounded-lg border p-3 text-xs space-y-1"><p className="font-semibold">Pagamento dividido</p>{order.payment_splits.map((s, index) => <p key={index}>{s.label || s.method}: {brl(s.amount)}{s.revenue_generating === false ? " · sem receita" : ""}</p>)}</div>}
    <Button size="sm" variant="outline" className="w-full" onClick={() => setInspection(true)}><ClipboardCheck className="mr-2 h-4 w-4" />Vistoria e fotos</Button>
    <LavaJatoInspectionDialog order={order} open={inspection} onClose={() => setInspection(false)} readonly={readonly || order.status === "cancelada"} />
  </div>;
}
