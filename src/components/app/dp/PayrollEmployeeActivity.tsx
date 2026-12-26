import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { LavaJatoOrder, formatOrderNumber, LAVAJATO_STATUS, useLavaJatoOrderEvents, useLavaJatoDrivers, elapsedSeconds, formatDuration } from '@/hooks/useLavaJato';
import { useLavaJatoContractNames } from '@/hooks/useLavaJatoContracts';
import { employeeOrderItems, employeeParticipated, employeeOrderCommission, inDailyRange } from '@/lib/payroll-activity';
import { STAGE_LABEL } from '@/lib/lavajato-rules';
import { useClientThemeClasses } from '@/hooks/useClientThemeClasses';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import LavaJatoInspectionDialog from '@/components/lavajato/LavaJatoInspectionDialog';
import LavaJatoContractBadge from '@/components/lavajato/LavaJatoContractBadge';
import { cn } from '@/lib/utils';
import { resolveStorageUrl } from '@/lib/storage-urls';
import { toast } from 'sonner';

const money = (v: unknown) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const date = (v?: string | null) => v ? new Date(v).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : 'Não informado';

export function PayrollEmployeeActivity({ companyId, employeeId, start, end, dayStart = '', dayEnd = '' }: { companyId: string; employeeId: string; start: string; end: string; dayStart?: string; dayEnd?: string }) {
  const { theme } = useClientThemeClasses();
  const query = useQuery({
    queryKey: ['payroll-employee-activity', companyId, employeeId, start, end],
    queryFn: async () => {
      const [year, month] = end.split('-').map(Number);
      const next = month === 12 ? `${year + 1}-01` : `${year}-${String(month + 1).padStart(2, '0')}`;
      const orders: LavaJatoOrder[] = [];
      for (let offset = 0; ; offset += 500) {
        const { data, error } = await (supabase as any).from('lavajato_orders').select('*, lavajato_order_items(*)')
          .eq('company_id', companyId).in('status', ['aguardando_retirada', 'finalizada'])
          .gte('fim_at', `${start}-01T00:00:00-03:00`).lt('fim_at', `${next}-01T00:00:00-03:00`)
          .order('fim_at', { ascending: false }).order('id').range(offset, offset + 499);
        if (error) throw error;
        orders.push(...(data || []).filter((o: LavaJatoOrder) => employeeParticipated(o, employeeId)));
        if (!data || data.length < 500) break;
      }
      // Identifica, em cada lavagem, se é de contrato e qual contrato está em uso.
      // Lavagens sem contract_id herdam o contrato ativo do cliente (vínculo comercial).
      const missingCustomerIds = Array.from(
        new Set(orders.filter((o) => !o.contract_id && o.customer_id).map((o) => o.customer_id as string)),
      );
      const inheritedByCustomer = new Map<string, string>();
      if (missingCustomerIds.length > 0) {
        const { data: links } = await (supabase as any)
          .from('company_commercial_contract_customers')
          .select('customer_id, contract_id')
          .eq('company_id', companyId)
          .in('customer_id', missingCustomerIds);
        const linkedContractIds = Array.from(
          new Set(((links || []) as any[]).map((l) => l.contract_id).filter(Boolean)),
        ) as string[];
        if (linkedContractIds.length > 0) {
          const { data: linkedContracts } = await (supabase as any)
            .from('company_commercial_contracts')
            .select('id, status, start_date, end_date')
            .eq('company_id', companyId)
            .in('id', linkedContractIds);
          const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
          const activeIds = new Set(
            ((linkedContracts || []) as any[])
              .filter((c) => c.status === 'ativo')
              .filter((c) => !c.start_date || c.start_date <= today)
              .filter((c) => !c.end_date || c.end_date >= today)
              .map((c) => c.id),
          );
          for (const link of (links || []) as any[]) {
            if (!link.contract_id || !activeIds.has(link.contract_id)) continue;
            if (!inheritedByCustomer.has(link.customer_id)) {
              inheritedByCustomer.set(link.customer_id, link.contract_id);
            }
          }
        }
      }
      const contractIds = Array.from(
        new Set([...orders.map((o) => o.contract_id).filter(Boolean), ...inheritedByCustomer.values()]),
      ) as string[];
      if (contractIds.length > 0) {
        const { data: contracts } = await (supabase as any)
          .from('company_commercial_contracts')
          .select('id, contract_number, title')
          .eq('company_id', companyId)
          .in('id', contractIds);
        const byId = new Map<string, { contract_number: string | null; title: string | null }>(
          (contracts || []).map((c: any) => [c.id, { contract_number: c.contract_number, title: c.title }]),
        );
        for (const row of orders) {
          const cid = row.contract_id || (row.customer_id ? inheritedByCustomer.get(row.customer_id) : null);
          if (!cid) continue;
          const c = byId.get(cid);
          if (!c) continue;
          row.contract_number = c.contract_number;
          row.contract_title = c.title;
          row.contract_name = [c.contract_number, c.title].filter(Boolean).join(' · ') || null;
        }
      }
      return orders;
    },
  });
  const orders = (query.data || []).filter(o => inDailyRange(o.fim_at, dayStart, dayEnd));
  return <section className="space-y-3" aria-label="Serviços executados pelo funcionário">
    <h3 className="font-semibold">Serviços e lavagens do funcionário</h3>
    <p className={cn('text-xs', theme.textSecondary)}>Lavagens concluídas no período selecionado, pela data de conclusão em Brasília. Inclui as lavagens dele e os adicionais ou etapas em que ele foi responsável, mesmo sem comissão. Os valores não alteram a folha salva.</p>
    {query.isPending ? <p role="status">Carregando serviços...</p> : query.isError ? <div role="alert"><p>Não foi possível carregar os serviços.</p><Button variant="outline" onClick={() => query.refetch()}>Tentar carregar serviços novamente</Button></div> : <>
      <p className="text-sm">{orders.length} lavagem(ns) · Comissão registrada: <strong>{money(orders.reduce((sum, o) => sum + employeeOrderCommission(o, employeeId), 0))}</strong></p>
      {!orders.length && <p className={theme.textSecondary}>Nenhuma lavagem ou adicional deste funcionário no período.</p>}
      {orders.map(order => <ActivityOrder key={order.id} order={order} employeeId={employeeId} />)}
    </>}
  </section>;
}

function ActivityOrder({ order, employeeId }: { order: LavaJatoOrder; employeeId: string }) {
  const { theme } = useClientThemeClasses();
  const [expanded, setExpanded] = useState(false);
  const items = employeeOrderItems(order, employeeId);
  const { data: contractNames = {} } = useLavaJatoContractNames(order.company_id, !!order.contract_id);
  return <article className={cn('border rounded-lg p-3 space-y-3', theme.border, theme.cardBg)} aria-label={`Lavagem ${formatOrderNumber(order.numero)}`}>
    <div className="flex justify-between gap-2 items-start"><div><strong className="text-sm">{formatOrderNumber(order.numero)} · {order.placa || 'Sem placa'}</strong><p className={cn('text-xs', theme.textSecondary)}>{order.cliente_nome || 'Cliente não informado'} · {date(order.fim_at)}</p></div><Badge variant="secondary">{LAVAJATO_STATUS.find(s => s.key === order.status)?.label || order.status}</Badge></div>
    <div><LavaJatoContractBadge contractId={order.contract_id} contractName={(order.contract_id ? contractNames[order.contract_id] : null) || order.contract_name || null} showAvulsa /></div>
    <p className="text-xs">Atuação: {order.washer_employee_id === employeeId ? 'Lavador' : 'Responsável por adicional ou etapa'} · Comissão dele: <strong>{money(employeeOrderCommission(order, employeeId))}</strong></p>
    <ul className="space-y-1 text-sm">{items.map(i => <li key={i.id} className="flex justify-between gap-2"><span>{i.nome || 'Item sem nome'} <span className={theme.textSecondary}>({i.tipo === 'adicional' ? 'Adicional' : 'Serviço'})</span></span><span>{money(i.total)}</span></li>)}</ul>
    {!items.length && <p className="text-xs">Lavador vinculado à ordem; serviços não individualizados neste registro.</p>}
    <p className={cn('text-xs', theme.textSecondary)}>Total da lavagem: {money(order.total)} (não é o valor da comissão)</p>
    <Button size="sm" variant="outline" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? 'Ocultar detalhes' : 'Ver todos os dados da lavagem'}</Button>
    {expanded && <OrderData order={order} />}
  </article>;
}

function OrderData({ order }: { order: LavaJatoOrder }) {
  const { theme } = useClientThemeClasses();
  const [inspection, setInspection] = useState(false);
  const { data: events = [], isPending: loadingEvents, isError: eventsError } = useLavaJatoOrderEvents(order.id);
  const { data: drivers = [] } = useLavaJatoDrivers(order.company_id);
  const { data: contracts = {} } = useLavaJatoContractNames(order.company_id, !!order.contract_id);
  const vehicle = useQuery({ queryKey: ['payroll-order-vehicle', order.company_id, order.vehicle_id], enabled: !!order.vehicle_id, queryFn: async () => {
    const { data, error } = await (supabase as any).from('lavajato_vehicles').select('marca,modelo,cor,ano,tipo').eq('company_id', order.company_id).eq('id', order.vehicle_id).maybeSingle();
    if (error) throw error;
    return data;
  } });
  const receipt = async () => {
    const url = await resolveStorageUrl(order.comprovante_path || order.comprovante_url!, 'company-documents');
    if (!/^https?:\/\//i.test(url)) { toast.error('Não foi possível abrir o comprovante.'); return; }
    window.open(url, '_blank', 'noopener,noreferrer');
  };
  const fields = [
    ['Cliente', order.cliente_nome || 'Não informado'], ['Placa', order.placa || 'Não informada'],
    ['Veículo', vehicle.isError ? 'Não foi possível carregar' : vehicle.isFetching ? 'Carregando...' : [vehicle.data?.marca, vehicle.data?.modelo, vehicle.data?.cor, vehicle.data?.ano, vehicle.data?.tipo].filter(Boolean).join(' · ') || 'Não informado'],
    ['Motorista', drivers.find((d: any) => d.id === order.driver_id)?.nome || 'Não informado'],
    ['Entrada', date(order.entrada_at)], ['Início', date(order.inicio_at)], ['Conclusão', date(order.fim_at)], ['Retirada', date(order.saida_at)],
    ['Duração', order.inicio_at ? formatDuration(elapsedSeconds(order)) : 'Não informada'],
    ['Quilometragem', order.quilometragem ?? 'Não informada'], ['Combustível', order.combustivel || 'Não informado'],
    ['Lavador', order.washer_name || 'Não informado'], ['Comissão da lavagem', `${order.washer_commission_percent ?? 0}% · ${money(order.washer_commission_amount)}`],
    ['Contrato', order.contract_id ? contracts[order.contract_id] || 'Contrato vinculado' : 'Sem contrato'],
    ['Subtotal', money(order.subtotal)], ['Desconto', `${order.desconto_valor ?? 0}${order.desconto_tipo === 'percentual' ? '%' : ' R$'}`], ['Total da lavagem', money(order.total)],
    ['Pagamento previsto', order.forma_pagamento_prevista_label || order.forma_pagamento_prevista || 'Não informado'],
    ['Pagamento da lavagem', order.pagamento_status || (order.pago ? 'Pago' : 'Pendente')], ['Forma de pagamento', order.forma_pagamento || 'Não informada'],
    ['Valor recebido do cliente', order.valor_pago != null ? money(order.valor_pago) : order.pago ? money(order.total) : 'Não informado'],
    ['Gera receita', order.revenue_generating === false ? 'Não' : 'Sim'], ['Vencimento a prazo', order.fiado_vencimento ? order.fiado_vencimento.split('-').reverse().join('/') : 'Não informado'],
  ];
  return <div className={cn('border-t pt-3 space-y-3 text-sm', theme.border)}>
    <h4 className="font-semibold">Dados da lavagem</h4>
    <dl className="grid grid-cols-2 gap-3">{fields.map(([label, value]) => <div key={label} className="min-w-0"><dt className={cn('text-xs', theme.textSecondary)}>{label}</dt><dd className="break-words">{value}</dd></div>)}</dl>
    <h4 className="font-semibold">Todos os serviços e adicionais da ordem</h4>
    {(order.lavajato_order_items || []).map(i => <div key={i.id} className={cn('border rounded p-2 space-y-1', theme.border)}>
      <p className="font-medium">{i.nome} · {i.tipo === 'adicional' ? 'Adicional' : 'Serviço'}</p>
      <p className="text-xs">Quantidade: {i.quantidade ?? 1} · Unitário: {money(i.preco_unitario)} · Total: {money(i.total)}</p>
      <p className="text-xs">Responsável: {i.executor_name || (i.tipo === 'servico' ? order.washer_name : null) || 'Não informado'} · Comissão do item: {i.executor_commission_percent ?? 0}% · {money(i.executor_commission_amount)}</p>
      <p className="text-xs">Etapa: {STAGE_LABEL[i.etapa_status] || i.etapa_status || 'Não informada'} · Início: {date(i.etapa_inicio_at)} · Fim: {date(i.etapa_fim_at)}</p>
    </div>)}
    {!!order.payment_splits?.length && <div><h4 className="font-semibold">Pagamento dividido</h4>{order.payment_splits.map((p, i) => <p key={i}>{p.label || p.method}: {money(p.amount)}{p.revenue_generating === false ? ' · Sem receita' : ''}</p>)}</div>}
    <p><strong>Observações: </strong>{order.observacoes || 'Nenhuma observação registrada.'}</p>
    {(order.comprovante_path || order.comprovante_url) && <Button variant="outline" size="sm" onClick={receipt}>Ver comprovante da lavagem</Button>}
    <Button variant="outline" size="sm" onClick={() => setInspection(true)}>Vistoria e fotos</Button>
    <LavaJatoInspectionDialog order={order} open={inspection} onClose={() => setInspection(false)} readonly />
    <h4 className="font-semibold">Histórico da lavagem</h4>
    {loadingEvents ? <p>Carregando histórico...</p> : eventsError ? <p role="alert">Não foi possível carregar o histórico da lavagem.</p> : !events.length ? <p className={theme.textSecondary}>Nenhum evento registrado.</p> : events.map((e: any) => <p key={e.id} className={cn('text-xs', theme.textSecondary)}>{date(e.created_at)} — {e.descricao || e.tipo}</p>)}
  </div>;
}