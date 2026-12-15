import { Fragment, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Search, ChevronDown, ChevronRight, FileDown, HandCoins, AlertTriangle, Users, Paperclip, FileSignature, Building2, Contact, CalendarClock } from "lucide-react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { SaleReceivable, useSaleReceivables } from "@/hooks/useSaleReceivables";
import { resolvePaymentLabel } from "@/lib/payment-methods";
import ReceivablePaymentDialog from "./ReceivablePaymentDialog";

const formatPrice = (v: number) =>
  (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const extractClient = (exp: any): string => {
  if (exp.cliente_nome) return exp.cliente_nome;
  if (exp.destinatario?.nome) return exp.destinatario.nome;
  if (exp.nfe_details?.destinatario?.nome) return exp.nfe_details.destinatario.nome;
  const obs = exp.observacao;
  if (!obs) return "Sem cliente identificado";
  const match = obs.match(/Ref:\s*Separação\s+(.+)/i);
  return match ? match[1].trim() : obs;
};

interface Props {
  companyId: string;
}

const ContasAReceberTab = ({ companyId }: Props) => {
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [expandedSales, setExpandedSales] = useState<Set<string>>(new Set());
  const [baixando, setBaixando] = useState<SaleReceivable | null>(null);

  const toggleSale = (id: string) => {
    setExpandedSales((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const { data: branches = [] } = useQuery({
    queryKey: ["company-branches-receivables", companyId],
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc("get_company_branches", { p_company_id: companyId });
      if (error) return [];
      return data || [];
    },
    enabled: !!companyId,
  });

  const scopedCompanyIds = useMemo(
    () => (companyId ? [companyId, ...(branches as any[]).map((b: any) => b.id)] : []),
    [companyId, branches]
  );

  const { data, isLoading } = useQuery({
    queryKey: ["expedition-receivables", scopedCompanyIds.join(",")],
    queryFn: async () => {
      if (scopedCompanyIds.length === 0) return { expeditions: [], payments: [] };
      const { data: expeditions, error } = await supabase
        .from("warehouse_expeditions")
        .select("*")
        .in("company_id", scopedCompanyIds)
        .neq("status", "cancelado")
        .order("data_venda", { ascending: false });
      if (error) throw error;

      const ids = (expeditions || []).map((e: any) => e.id);
      let payments: any[] = [];
      if (ids.length > 0) {
        const { data: pays, error: pErr } = await supabase
          .from("warehouse_expedition_payments")
          .select("expedition_id, valor, data_pagamento")
          .in("expedition_id", ids);
        if (pErr) throw pErr;
        payments = pays || [];
      }
      return { expeditions: expeditions || [], payments };
    },
    enabled: scopedCompanyIds.length > 0,
  });

  const paidMap = useMemo(() => {
    const map: Record<string, number> = {};
    (data?.payments || []).forEach((p: any) => {
      map[p.expedition_id] = (map[p.expedition_id] || 0) + Number(p.valor || 0);
    });
    return map;
  }, [data]);

  const { data: saleReceivables = [] } = useSaleReceivables(scopedCompanyIds);

  const saleNotes = useMemo(
    () =>
      (saleReceivables as SaleReceivable[]).map((s) => ({
        id: s.id,
        numero_nota: s.is_service_sale ? "Serviço" : "Venda",
        data_venda: s.created_at,
        _total: s.total,
        _pago: s.pago,
        _saldo: s.saldo,
        _cliente: s.cliente,
        _isSale: true,
        _sale: s,
      })),
    [saleReceivables],
  );

  const openNotes = useMemo(() => {
    const expedicoes = (data?.expeditions || [])
      .map((exp: any) => {
        const total = Number(exp.valor_nota || exp.valor_venda || 0);
        const pago = Number(paidMap[exp.id] || 0);
        const saldo = Number((total - pago).toFixed(2));
        return { ...exp, _total: total, _pago: pago, _saldo: saldo, _cliente: extractClient(exp) };
      })
      .filter((e: any) => e._total > 0 && e._saldo > 0.009);
    return [...expedicoes, ...saleNotes];
  }, [data, paidMap, saleNotes]);

  const grouped = useMemo(() => {
    const map: Record<string, { cliente: string; total: number; pago: number; saldo: number; notas: any[] }> = {};
    openNotes.forEach((exp: any) => {
      const key = exp._cliente || "Sem cliente identificado";
      if (!map[key]) map[key] = { cliente: key, total: 0, pago: 0, saldo: 0, notas: [] };
      map[key].total += exp._total;
      map[key].pago += exp._pago;
      map[key].saldo += exp._saldo;
      map[key].notas.push(exp);
    });
    let list = Object.values(map).sort((a, b) => b.saldo - a.saldo);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list
        .map((g) => ({
          ...g,
          notas: g.notas.filter(
            (n: any) => {
              const sale = n._sale as SaleReceivable | undefined;
              return (n.numero_nota || "").toLowerCase().includes(q)
                || g.cliente.toLowerCase().includes(q)
                || (sale?.contract?.contract_number || "").toLowerCase().includes(q)
                || (sale?.contract?.title || "").toLowerCase().includes(q)
                || (sale?.order_placa || "").toLowerCase().includes(q);
            }
          ),
        }))
        .filter((g) => g.cliente.toLowerCase().includes(q) || g.notas.length > 0);
    }
    return list;
  }, [openNotes, search]);

  const totals = useMemo(() => {
    const saldo = grouped.reduce((s, g) => s + g.saldo, 0);
    const parciais = openNotes.filter((n: any) => n._pago > 0).length;
    return { saldo, notas: openNotes.length, clientes: grouped.length, parciais };
  }, [grouped, openNotes]);

  const toggle = (cliente: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      next.has(cliente) ? next.delete(cliente) : next.add(cliente);
      return next;
    });
  };

  const exportCsv = () => {
    const rows = [["Cliente", "Documento", "Contato", "Empresa", "Venda/OS", "Contrato", "Título do contrato", "Data", "Vencimento", "Valor total", "Recebido", "Em aberto", "Situação"]];
    grouped.forEach((g) => {
      g.notas.forEach((n: any) => {
        rows.push([
          g.cliente,
          n._sale?.customer_document || "",
          n._sale?.customer_phone || n._sale?.customer_email || "",
          n._sale?.company_name || "",
          n.numero_nota || "s/n",
          n._sale?.contract?.contract_number || "",
          n._sale?.contract?.title || "",
          n.data_venda ? format(new Date(n.data_venda), "dd/MM/yyyy") : "",
          n._sale?.due_date ? format(new Date(`${n._sale.due_date}T12:00:00`), "dd/MM/yyyy") : "",
          String(n._total.toFixed(2)),
          String(n._pago.toFixed(2)),
          String(n._saldo.toFixed(2)),
          n._pago > 0 ? "Parcial" : "Em aberto",
        ]);
      });
    });
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(";")).join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `contas-a-receber-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
        <Card><CardContent className="p-3">
          <p className="text-[11px] text-muted-foreground flex items-center gap-1"><HandCoins className="h-3 w-3" /> Total a receber</p>
          <p className="text-lg font-semibold text-amber-500">{formatPrice(totals.saldo)}</p>
        </CardContent></Card>
        <Card><CardContent className="p-3">
          <p className="text-[11px] text-muted-foreground flex items-center gap-1"><Users className="h-3 w-3" /> Clientes devedores</p>
          <p className="text-lg font-semibold">{totals.clientes}</p>
        </CardContent></Card>
        <Card><CardContent className="p-3">
          <p className="text-[11px] text-muted-foreground">Notas em aberto</p>
          <p className="text-lg font-semibold">{totals.notas}</p>
        </CardContent></Card>
        <Card><CardContent className="p-3">
          <p className="text-[11px] text-muted-foreground flex items-center gap-1"><AlertTriangle className="h-3 w-3" /> Recebidas parcialmente</p>
          <p className="text-lg font-semibold text-blue-500">{totals.parciais}</p>
        </CardContent></Card>
      </div>

      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar cliente, venda, placa ou contrato..."
            className="pl-8 h-9"
          />
        </div>
        <Button variant="outline" size="sm" onClick={exportCsv} disabled={grouped.length === 0}>
          <FileDown className="h-4 w-4 mr-1.5" /> Exportar
        </Button>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-8"></TableHead>
                <TableHead>Cliente</TableHead>
                <TableHead className="text-center">Notas</TableHead>
                <TableHead className="text-right">Total vendido</TableHead>
                <TableHead className="text-right">Recebido</TableHead>
                <TableHead className="text-right">Em aberto</TableHead>
                <TableHead className="w-24"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && (
                <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">Carregando...</TableCell></TableRow>
              )}
              {!isLoading && grouped.length === 0 && (
                <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">Nenhum título pendente de recebimento</TableCell></TableRow>
              )}
              {grouped.map((g) => {
                const isOpen = expanded.has(g.cliente);
                return (
                  <>
                    <TableRow key={g.cliente} className="cursor-pointer hover:bg-muted/40" onClick={() => toggle(g.cliente)}>
                      <TableCell>{isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}</TableCell>
                      <TableCell className="font-medium">{g.cliente}</TableCell>
                      <TableCell className="text-center">{g.notas.length}</TableCell>
                      <TableCell className="text-right">{formatPrice(g.total)}</TableCell>
                      <TableCell className="text-right text-emerald-500">{formatPrice(g.pago)}</TableCell>
                      <TableCell className="text-right font-semibold text-amber-500">{formatPrice(g.saldo)}</TableCell>
                      <TableCell></TableCell>
                    </TableRow>
                    {isOpen &&
                      g.notas.map((n: any) => {
                        const saleOpen = n._isSale && expandedSales.has(n.id);
                        const s: SaleReceivable | undefined = n._sale;
                        return (
                          <Fragment key={n.id}>
                            <TableRow className="bg-muted/30 text-xs">
                              <TableCell></TableCell>
                              <TableCell colSpan={2}>
                                <div className="flex items-center gap-2 flex-wrap">
                                  {n._isSale && (
                                    <button
                                      type="button"
                                      onClick={() => toggleSale(n.id)}
                                      className="text-muted-foreground hover:text-foreground"
                                      title="Ver detalhes da venda"
                                    >
                                      {saleOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                                    </button>
                                  )}
                                  <span className="font-medium">
                                    {n._isSale
                                      ? `${n.numero_nota} (fiado)${s?.sale_number ? ` #${s.sale_number}` : ""}${s?.order_numero ? ` · OS ${s.order_numero}` : ""}`
                                      : `NF ${n.numero_nota || "s/n"}`}
                                  </span>
                                  {n._isSale && s?.order_placa && (
                                    <Badge variant="outline" className="text-[10px] font-mono">{s.order_placa}</Badge>
                                  )}
                                  {n._isSale && s?.contract && (
                                    <Badge variant="secondary" className="text-[10px] gap-1">
                                      <FileSignature className="h-3 w-3" /> {s.contract.contract_number}
                                    </Badge>
                                  )}
                                  {n._isSale && s?.due_date && (
                                    <Badge
                                      variant="outline"
                                      className={cn(
                                        "text-[10px]",
                                        s.vencido ? "text-destructive border-destructive/40" : "text-muted-foreground",
                                      )}
                                    >
                                      venc. {format(new Date(`${s.due_date}T12:00:00`), "dd/MM/yyyy")}
                                      {s.vencido ? " — atrasado" : ""}
                                    </Badge>
                                  )}
                                  <Badge variant="outline" className={cn("text-[10px]", n._pago > 0 ? "text-blue-500 border-blue-500/40" : "text-amber-500 border-amber-500/40")}>
                                    {n._pago > 0 ? "Parcial" : "Em aberto"}
                                  </Badge>
                                  <span className="text-muted-foreground">
                                    {n.data_venda ? format(new Date(n.data_venda), "dd/MM/yyyy") : "—"}
                                  </span>
                                </div>
                              </TableCell>
                              <TableCell className="text-right">{formatPrice(n._total)}</TableCell>
                              <TableCell className="text-right text-emerald-500">{formatPrice(n._pago)}</TableCell>
                              <TableCell className="text-right font-medium text-amber-500">{formatPrice(n._saldo)}</TableCell>
                              <TableCell className="text-right">
                                {n._isSale && (
                                  <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => setBaixando(n._sale)}>
                                    <HandCoins className="h-3 w-3 mr-1" /> Baixar
                                  </Button>
                                )}
                              </TableCell>
                            </TableRow>
                            {saleOpen && s && (
                              <TableRow key={`${n.id}-det`} className="bg-muted/15">
                                <TableCell></TableCell>
                                <TableCell colSpan={6} className="py-2">
                                   <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4 text-[11px]">
                                    <div className="space-y-1">
                                      <p className="font-medium text-muted-foreground uppercase tracking-wide text-[10px]">
                                        {s.is_service_sale ? "Serviços" : "Itens da venda"}
                                      </p>
                                      {(s.items ?? []).length === 0 && <p className="text-muted-foreground">Sem itens registrados</p>}
                                      {(s.items ?? []).map((it) => (
                                        <div key={it.id} className="flex justify-between gap-2">
                                          <span className="truncate">{it.quantity}x {it.product_name}</span>
                                          <span className="shrink-0">{formatPrice(Number(it.total))}</span>
                                        </div>
                                      ))}
                                      {(Number(s.discount) || 0) > 0 && (
                                        <div className="flex justify-between text-muted-foreground">
                                          <span>Desconto</span>
                                          <span>-{formatPrice(Number(s.discount))}</span>
                                        </div>
                                      )}
                                      <div className="flex justify-between font-medium border-t border-border/50 pt-1">
                                        <span>Total</span>
                                        <span>{formatPrice(s.total)}</span>
                                      </div>
                                    </div>
                                    <div className="space-y-1">
                                      <p className="font-medium text-muted-foreground uppercase tracking-wide text-[10px]">Venda</p>
                                      <p><span className="text-muted-foreground">Data: </span>{format(new Date(s.created_at), "dd/MM/yyyy HH:mm")}</p>
                                      {s.payment_method && (
                                        <p><span className="text-muted-foreground">Forma: </span>{resolvePaymentLabel(s.payment_method)}</p>
                                      )}
                                      {s.customer_document && (
                                        <p><span className="text-muted-foreground">CPF/CNPJ: </span>{s.customer_document}</p>
                                      )}
                                       {s.customer_phone && <p><span className="text-muted-foreground">Telefone: </span>{s.customer_phone}</p>}
                                       {s.customer_email && <p className="break-all"><span className="text-muted-foreground">E-mail: </span>{s.customer_email}</p>}
                                       {s.company_name && (
                                         <p className="flex items-start gap-1"><Building2 className="mt-0.5 h-3 w-3 shrink-0 text-muted-foreground" /><span>{s.company_name}</span></p>
                                       )}
                                      {s.notes && <p><span className="text-muted-foreground">Obs: </span>{s.notes}</p>}
                                    </div>
                                     <div className="space-y-1">
                                       <p className="font-medium text-muted-foreground uppercase tracking-wide text-[10px] flex items-center gap-1">
                                         <FileSignature className="h-3 w-3" /> Contrato
                                       </p>
                                       {!s.contract && <p className="text-muted-foreground">Venda sem contrato vinculado</p>}
                                       {s.contract && (
                                         <>
                                           <p className="font-medium">{s.contract.contract_number} · {s.contract.title}</p>
                                           <p><span className="text-muted-foreground">Tipo: </span>{s.contract.contract_type === "convenio" ? "Convênio" : s.contract.contract_type === "venda" ? "Venda" : "Compra"}</p>
                                           <p><span className="text-muted-foreground">Situação: </span>{s.contract.status}</p>
                                           <p><span className="text-muted-foreground">Vigência: </span>{format(new Date(`${s.contract.start_date}T12:00:00`), "dd/MM/yyyy")}{s.contract.end_date ? ` a ${format(new Date(`${s.contract.end_date}T12:00:00`), "dd/MM/yyyy")}` : " · sem término"}</p>
                                           <p><span className="text-muted-foreground">Valor contratado: </span>{formatPrice(s.contract.total)}</p>
                                           <p><span className="text-muted-foreground">Prazo: </span>{s.contract.payment_term_days} dia(s){s.contract.installments > 1 ? ` · ${s.contract.installments} parcelas` : ""}</p>
                                           {s.contract.expected_payment_method && <p><span className="text-muted-foreground">Forma prevista: </span>{resolvePaymentLabel(s.contract.expected_payment_method)}</p>}
                                           {s.contract.payment_condition && <p><span className="text-muted-foreground">Condição: </span>{s.contract.payment_condition}</p>}
                                           {s.contract.responsible_name && <p className="flex items-start gap-1"><Contact className="mt-0.5 h-3 w-3 shrink-0 text-muted-foreground" /><span>{s.contract.responsible_name}</span></p>}
                                           {s.contract.document_name && <p><span className="text-muted-foreground">Documento: </span>{s.contract.document_name}</p>}
                                           {s.contract.notes && <p><span className="text-muted-foreground">Obs. contrato: </span>{s.contract.notes}</p>}
                                         </>
                                       )}
                                       {s.contract_execution && (
                                         <div className="mt-2 border-t border-border/50 pt-2 space-y-1">
                                           <p className="font-medium flex items-center gap-1"><CalendarClock className="h-3 w-3" /> Execução do contrato</p>
                                           <p><span className="text-muted-foreground">Realizada em: </span>{format(new Date(`${s.contract_execution.performed_at}T12:00:00`), "dd/MM/yyyy")}</p>
                                           {s.contract_execution.description && <p><span className="text-muted-foreground">Descrição: </span>{s.contract_execution.description}</p>}
                                           <p><span className="text-muted-foreground">Valor executado: </span>{formatPrice(s.contract_execution.total)}</p>
                                           {(s.contract_execution.discount > 0 || s.contract_execution.surcharge > 0) && (
                                             <p className="text-muted-foreground">Desconto {formatPrice(s.contract_execution.discount)} · Acréscimo {formatPrice(s.contract_execution.surcharge)}</p>
                                           )}
                                         </div>
                                       )}
                                     </div>
                                    <div className="space-y-1">
                                      <p className="font-medium text-muted-foreground uppercase tracking-wide text-[10px]">Recebimentos</p>
                                      {(s.payments ?? []).length === 0 && <p className="text-muted-foreground">Nenhum recebimento ainda</p>}
                                      {(s.payments ?? []).map((p) => (
                                        <div key={p.id} className="flex items-center justify-between gap-2">
                                          <span className="text-muted-foreground">
                                            {format(new Date(`${p.data_pagamento}T12:00:00`), "dd/MM/yyyy")}
                                            {p.forma_pagamento ? ` · ${resolvePaymentLabel(p.forma_pagamento)}` : ""}
                                          </span>
                                          <span className="flex items-center gap-1.5 shrink-0">
                                            <span className="text-emerald-500">{formatPrice(Number(p.valor))}</span>
                                            {p.comprovante_url && (
                                              <a href={p.comprovante_url} target="_blank" rel="noreferrer" title="Ver comprovante" className="text-muted-foreground hover:text-foreground">
                                                <Paperclip className="h-3 w-3" />
                                              </a>
                                            )}
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                </TableCell>
                              </TableRow>
                            )}
                          </Fragment>
                        );
                      })}
                  </>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <ReceivablePaymentDialog sale={baixando} onClose={() => setBaixando(null)} />
    </div>
  );
};

export default ContasAReceberTab;
