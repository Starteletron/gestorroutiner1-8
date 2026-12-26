import { useState } from "react";
import { useLavaJatoSettings } from "@/hooks/useLavaJatoApp";
import { useLavaJatoOperations, useLavaJatoWashers } from "@/hooks/useLavaJatoOperations";
import { useLavaJatoContractDetails, useLavaJatoContractServiceIds } from "@/hooks/useLavaJatoContracts";
import { LAVAJATO_STATUS, LavaJatoOrder, useLavaJatoServices, useOrderActions } from "@/hooks/useLavaJato";
import { runningStage, pendingStages, STAGE_LABEL } from "@/lib/lavajato-rules";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Play, Check, ClipboardCheck, ArrowLeftRight, Ban, UserRoundPen } from "lucide-react";
import LavaJatoInspectionDialog from "./LavaJatoInspectionDialog";
import LavaJatoCustomerEditDialog from "./LavaJatoCustomerEditDialog";

const brl = (n: number) => Number(n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Same operation controls in the operator app and administrative queue. */
export default function LavaJatoOrderOperations({ order, readonly = false }: { order: LavaJatoOrder; readonly?: boolean }) {
  const { data: settings } = useLavaJatoSettings(order.company_id);
  const { data: washers = [], isError: washersError } = useLavaJatoWashers(order.company_id);
  const { data: services = [], isLoading: servicesLoading, isError: servicesError } = useLavaJatoServices(order.company_id);
  const ops = useLavaJatoOperations(order.company_id);
  const { data: contractDetails = {} } = useLavaJatoContractDetails(order.company_id, !!order.contract_id);
  const { data: contractServiceIds, isLoading: contractServicesLoading, isError: contractServicesError } = useLavaJatoContractServiceIds(order.company_id, order.contract_id);
  const contract = order.contract_id ? contractDetails[order.contract_id] : null;
  const contractLabel = contract?.name || order.contract_name || "Contrato vinculado";
  const contractNumber = contract?.contract_number || order.contract_number || null;
  const contractCounterparty = contract?.counterparty_name || order.contract_counterparty_name || null;
  const contractDocument = contract?.counterparty_document || order.contract_counterparty_document || null;
  const contractStatus = contract?.status || order.contract_status || null;
  const contractStatusLabel = contractStatus === "ativo" ? "Ativo" : contractStatus === "encerrado" ? "Encerrado" : contractStatus || null;
  const orderStatusLabel = LAVAJATO_STATUS.find((s) => s.key === order.status)?.label || (order.status === "cancelada" ? "Cancelada" : order.status);
  const [executors, setExecutors] = useState<Record<string, string>>({});
  const [inspection, setInspection] = useState(false);
  const [changingItemId, setChangingItemId] = useState<string | null>(null);
  const [newServiceId, setNewServiceId] = useState("");
  const [serviceSearch, setServiceSearch] = useState("");
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelMotivo, setCancelMotivo] = useState("");
  const [editCustomerOpen, setEditCustomerOpen] = useState(false);
  const actions = useOrderActions(order.company_id);
  const canCancel = !readonly && !["finalizada", "cancelada"].includes(order.status);
  const items = order.lavajato_order_items || [];
  const changingItem = items.find((i) => i.id === changingItemId);
  const searchText = (value: string) => (value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase().trim();
  const contractScoped = !!order.contract_id;
  const matchingServices = services.filter((s) =>
    s.ativo &&
    (!contractScoped || (!!s.service_catalog_id && !!contractServiceIds?.has(s.service_catalog_id))) &&
    searchText(s.nome).includes(searchText(serviceSearch)),
  );
  const servicesLoadingAll = servicesLoading || (contractScoped && contractServicesLoading);
  const servicesErrorAll = servicesError || (contractScoped && contractServicesError);
  const running = runningStage(items);
  const active = ["aguardando", "em_lavagem", "pausada"].includes(order.status) && !order.sale_id;
  const stages = settings?.etapas_por_lavador;
  return <div className="space-y-3">
    <div className="rounded-lg bg-muted/50 p-3 text-xs space-y-1">
      <p><span className="text-muted-foreground">Lavador: </span><strong>{order.washer_name || "Ainda não iniciado"}</strong></p>
      <p><span className="text-muted-foreground">Previsto na entrada: </span>{order.forma_pagamento_prevista_label || order.forma_pagamento_prevista || "Não informado (registro antigo)"}</p>
      {order.contract_id && (
        <dl className="grid grid-cols-1 gap-x-3 gap-y-1 border-t border-border/60 pt-2 sm:grid-cols-2">
          <div className="min-w-0">
            <dt className="text-muted-foreground">Contrato</dt>
            <dd className="break-words font-semibold">{contractNumber || contractLabel}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-muted-foreground">Contratante</dt>
            <dd className="break-words font-semibold">{contractCounterparty || contract?.title || order.contract_title || "Não informado"}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-muted-foreground">Empresa contratante</dt>
            <dd className="break-words">{contract?.title || order.contract_title || contractCounterparty || "Não informada"}{contractDocument ? ` · ${contractDocument}` : ""}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-muted-foreground">Valor da lavagem</dt>
            <dd className="font-semibold">{brl(Number(order.total))}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-muted-foreground">Situação da lavagem</dt>
            <dd>{orderStatusLabel}</dd>
          </div>
          {contractStatusLabel && (
            <div className="min-w-0">
              <dt className="text-muted-foreground">Situação do contrato</dt>
              <dd>{contractStatusLabel}</dd>
            </div>
          )}
        </dl>
      )}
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
        {canChange && i.tipo === "servico" && <Button variant="outline" className="w-full min-h-11" aria-label={`Trocar lavagem: ${i.nome}`} onClick={() => { setChangingItemId(i.id); setNewServiceId(""); setServiceSearch(""); }}><ArrowLeftRight className="mr-2 h-4 w-4" />Trocar lavagem</Button>}
      </div>;
    })}
    {stages && active && <p className="text-xs text-muted-foreground">{pendingStages(items).length} etapa(s) pendente(s). Ao iniciar a próxima, a etapa em execução é concluída.</p>}
    {order.payment_splits?.length > 0 && <div className="rounded-lg border p-3 text-xs space-y-1"><p className="font-semibold">Pagamento dividido</p>{order.payment_splits.map((s, index) => <p key={index}>{s.label || s.method}: {brl(s.amount)}{s.revenue_generating === false ? " · sem receita" : ""}</p>)}</div>}
    {!readonly && <Button size="sm" variant="outline" className="w-full min-h-11" onClick={() => setEditCustomerOpen(true)}><UserRoundPen className="mr-2 h-4 w-4" />Editar dados do cliente</Button>}
    <Button size="sm" variant="outline" className="w-full" onClick={() => setInspection(true)}><ClipboardCheck className="mr-2 h-4 w-4" />Vistoria e fotos</Button>
    {canCancel && <Button size="sm" variant="outline" className="w-full min-h-11 border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => { setCancelMotivo(""); setCancelOpen(true); }}><Ban className="mr-2 h-4 w-4" />Cancelar lavagem</Button>}
    <LavaJatoInspectionDialog order={order} open={inspection} onClose={() => setInspection(false)} readonly={readonly || order.status === "cancelada"} />
    <LavaJatoCustomerEditDialog order={order} open={editCustomerOpen} onClose={() => setEditCustomerOpen(false)} />
    <Dialog open={cancelOpen} onOpenChange={(open) => { if (!open && !actions.cancelar.isPending) setCancelOpen(false); }}>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-xl">
        <DialogHeader>
          <DialogTitle>Cancelar lavagem</DialogTitle>
          <DialogDescription>Esta ação cancela a lavagem {order.placa ? `do veículo ${order.placa}` : ""} e remove a cobrança gerada. Não é possível desfazer.</DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="cancel-motivo">Motivo do cancelamento</Label>
          <Input id="cancel-motivo" placeholder="Ex.: cliente desistiu, veículo não estava no local" value={cancelMotivo} onChange={(event) => setCancelMotivo(event.target.value)} disabled={actions.cancelar.isPending} />
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" disabled={actions.cancelar.isPending} onClick={() => setCancelOpen(false)}>Voltar</Button>
          <Button variant="destructive" disabled={actions.cancelar.isPending} onClick={() => {
            actions.cancelar.mutate({ order, motivo: cancelMotivo.trim() || "Cancelada pelo operador" }, { onSuccess: () => setCancelOpen(false) });
          }}>{actions.cancelar.isPending ? "Cancelando..." : "Confirmar cancelamento"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    <Dialog open={!!changingItem} onOpenChange={(open) => { if (!open && !ops.changeService.isPending) setChangingItemId(null); }}>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-xl">
        <DialogHeader>
          <DialogTitle>Trocar lavagem</DialogTitle>
          <DialogDescription>Escolha o novo serviço e confirme. O sistema atualiza o valor da lavagem mantendo os demais itens.</DialogDescription>
        </DialogHeader>
        <div className="rounded-lg bg-muted p-3 text-sm"><span className="text-muted-foreground">Serviço atual: </span><strong>{changingItem?.nome}</strong></div>
        {order.contract_id && <p className="text-xs text-muted-foreground">Só é permitida a troca por um serviço previsto no contrato. O valor e o desconto seguem o contrato.</p>}
        <Input aria-label="Buscar nova lavagem" placeholder="Buscar serviço pelo nome" value={serviceSearch} onChange={(event) => setServiceSearch(event.target.value)} disabled={ops.changeService.isPending} />
        <div className="max-h-64 space-y-2 overflow-y-auto" role="group" aria-label="Novos serviços">
          {servicesLoadingAll && <p className="text-sm text-muted-foreground">Carregando serviços...</p>}
          {servicesErrorAll && <p className="text-sm text-destructive">Não foi possível carregar os serviços. Feche e tente novamente.</p>}
          {!servicesLoadingAll && !servicesErrorAll && matchingServices.length === 0 && (
            <p className="text-sm text-muted-foreground">
              {contractScoped ? "Nenhum serviço do contrato encontrado." : "Nenhum serviço encontrado."}
            </p>
          )}
          {matchingServices.map((service) => <Button key={service.id} variant={newServiceId === service.id ? "secondary" : "outline"} className="h-auto min-h-11 w-full justify-start whitespace-normal text-left" aria-pressed={newServiceId === service.id} disabled={service.id === changingItem?.service_id || ops.changeService.isPending} onClick={() => setNewServiceId(service.id)}>
            {newServiceId === service.id && <Check className="mr-2 h-4 w-4 shrink-0" />}
            <span>{service.nome}{service.id === changingItem?.service_id ? " (atual)" : ""}</span>
          </Button>)}
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" disabled={ops.changeService.isPending} onClick={() => setChangingItemId(null)}>Cancelar</Button>
          <Button disabled={!newServiceId || ops.changeService.isPending} onClick={() => {
            if (!changingItem) return;
            ops.changeService.mutate({ orderId: order.id, itemId: changingItem.id, serviceId: newServiceId }, { onSuccess: () => setChangingItemId(null) });
          }}>{ops.changeService.isPending ? "Salvando..." : "Confirmar troca"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>;
}
