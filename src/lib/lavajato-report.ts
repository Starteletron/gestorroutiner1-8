import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import { formatOrderNumber, elapsedSeconds, formatDuration, LAVAJATO_STATUS, type LavaJatoOrder } from "@/hooks/useLavaJato";
import { computeLavaJatoAnalytics, orderRevenue, type CustomerInfo, type VehicleInfo } from "@/lib/lavajato-analytics";

const brl = (v: number) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dt = (s?: string | null) => (s ? new Date(s).toLocaleString("pt-BR") : "");
const fmtDate = (s: string) => (s ? new Date(`${s}T12:00:00`).toLocaleDateString("pt-BR") : "");

export interface ReportContext {
  orders: LavaJatoOrder[];
  driverName: (id: string | null) => string;
  de?: string;
  ate?: string;
  empresa?: string;
  /** Opcional: permite classificar os veículos por tipo (carro, moto, SUV...) no resumo. */
  vehicles?: VehicleInfo[];
  /** Opcional: permite mascarar documento e obter telefone dos clientes no resumo. */
  customers?: CustomerInfo[];
}

const statusLabel = (s: string) => LAVAJATO_STATUS.find((x) => x.key === s)?.label || (s === "cancelada" ? "Cancelada" : s);

const pagamentoLabel = (o: LavaJatoOrder) => {
  if (o.payment_splits && o.payment_splits.length > 1) {
    return o.payment_splits.map((p) => `${p.label || p.method}: ${brl(p.amount)}`).join(" + ");
  }
  return o.forma_pagamento || "";
};

const situacao = (o: LavaJatoOrder) => {
  if (o.pago || o.pagamento_status === "pago") return "Pago";
  if (o.pagamento_status === "parcial") return "Parcial";
  if (o.sale_id) return "A receber";
  return "Pendente";
};

const itensOf = (o: LavaJatoOrder) => (o.lavajato_order_items || []).map((i: any) => i.nome).filter(Boolean).join(", ");

function buildRows(ctx: ReportContext) {
  return ctx.orders.map((o) => ({
    Ordem: formatOrderNumber(o.numero),
    Placa: o.placa || "",
    Cliente: o.cliente_nome || "",
    Entrada: dt(o.entrada_at),
    Início: dt(o.inicio_at),
    Fim: dt(o.fim_at),
    Saída: dt(o.saida_at),
    Duração: o.inicio_at ? formatDuration(elapsedSeconds(o)) : "",
    Motorista: ctx.driverName(o.driver_id),
    Serviços: itensOf(o),
    KM: o.quilometragem ?? "",
    Combustível: o.combustivel || "",
    Status: statusLabel(o.status),
    Subtotal: Number(o.subtotal || 0),
    Desconto:
      Number(o.desconto_valor || 0) > 0
        ? o.desconto_tipo === "percentual" ? `${o.desconto_valor}%` : Number(o.desconto_valor)
        : 0,
    Total: Number(o.total || 0),
    "Valor pago": Number(o.pago ? o.total : o.valor_pago || 0),
    Situação: situacao(o),
    "Forma de pagamento": pagamentoLabel(o),
    Receita: o.revenue_generating === false ? "Sem receita" : "Gera receita",
    Observações: o.observacoes || "",
  }));
}

function summary(ctx: ReportContext) {
  const valid = ctx.orders.filter((o) => o.status !== "cancelada");
  const total = valid.reduce((s, o) => s + orderRevenue(o), 0);
  const byMethod = new Map<string, number>();
  valid.forEach((o) => {
    if (o.payment_splits && o.payment_splits.length > 0) {
      o.payment_splits.forEach((p) => {
        if (p.revenue_generating === false) return;
        byMethod.set(p.label || p.method, (byMethod.get(p.label || p.method) || 0) + Number(p.amount || 0));
      });
    } else if (o.revenue_generating === false) {
      // Venda sem geração de receita (ex.: cortesia) não entra no faturamento por forma de pagamento.
    } else if (o.pago && o.forma_pagamento) {
      byMethod.set(o.forma_pagamento, (byMethod.get(o.forma_pagamento) || 0) + Number(o.total || 0));
    } else {
      byMethod.set("A receber / pendente", (byMethod.get("A receber / pendente") || 0) + Number(o.total || 0));
    }
  });
  return {
    veiculos: valid.length,
    canceladas: ctx.orders.length - valid.length,
    total,
    ticket: valid.length ? total / valid.length : 0,
    byMethod: [...byMethod.entries()].sort((a, b) => b[1] - a[1]),
  };
}

/** Síntese analítica do relatório: tipos de veículo e ranking de lavadores. */
function analyticsOf(ctx: ReportContext) {
  const dates = ctx.orders.map((o) => new Date(o.entrada_at).getTime()).filter((t) => !Number.isNaN(t));
  const from = ctx.de ? new Date(`${ctx.de}T00:00:00`) : dates.length ? new Date(Math.min(...dates)) : new Date(0);
  const to = ctx.ate ? new Date(`${ctx.ate}T23:59:59`) : dates.length ? new Date(Math.max(...dates)) : new Date();
  return computeLavaJatoAnalytics({ orders: ctx.orders, vehicles: ctx.vehicles, customers: ctx.customers, from, to });
}

const periodo = (ctx: ReportContext) =>
  ctx.de || ctx.ate ? `${ctx.de ? fmtDate(ctx.de) : "início"} a ${ctx.ate ? fmtDate(ctx.ate) : "hoje"}` : "Todo o período";

const fileStamp = () => new Date().toISOString().slice(0, 10);

export function exportLavaJatoExcel(ctx: ReportContext) {
  const rows = buildRows(ctx);
  const s = summary(ctx);
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.sheet_add_json(ws, [{ Ordem: "TOTAL", Total: s.total }], { origin: -1, skipHeader: true });
  ws["!cols"] = Object.keys(rows[0] || { Ordem: "" }).map((k) => ({ wch: Math.max(12, k.length + 2, k === "Serviços" || k === "Observações" || k === "Forma de pagamento" ? 40 : 0) }));
  XLSX.utils.book_append_sheet(wb, ws, "Veículos lavados");

  const a = analyticsOf(ctx);
  const resumo = [
    ["Relatório de veículos lavados"],
    ["Empresa", ctx.empresa || ""],
    ["Período", periodo(ctx)],
    ["Gerado em", new Date().toLocaleString("pt-BR")],
    [],
    ["Veículos atendidos", s.veiculos],
    ["Canceladas", s.canceladas],
    ["Faturamento total", s.total],
    ["Ticket médio", s.ticket],
    [],
    ["Forma de pagamento", "Valor"],
    ...s.byMethod.map(([k, v]) => [k, v]),
    [],
    ["Tipos de veículo", "Lavagens", "%", "Ticket médio"],
    ...a.veiculos.map((v) => [v.label, v.count, `${v.pct.toFixed(1)}%`, v.ticketMedio]),
    [],
    ["Ranking de lavadores", "Veículos", "Faturamento", "Comissões", "Tempo médio (min)"],
    ...a.lavadores.slice(0, 10).map((w) => [w.nome, w.lavagens, w.faturamento, w.comissao, w.tempoMedioMin === null ? "" : Math.round(w.tempoMedioMin)]),
    [],
    ["Clientes atendidos", a.kpis.clientes],
    ["Taxa de recorrência", `${a.kpis.taxaRecorrencia.toFixed(1)}%`],
    ["Frequência média (dias)", a.kpis.frequenciaMediaDias === null ? "" : Number(a.kpis.frequenciaMediaDias.toFixed(1))],
    ["Ticket médio por cliente", a.kpis.ticketMedioCliente],
    [],
    ["Clientes mais fiéis", "Lavagens", "Total gasto", "Última lavagem"],
    ...a.topClientes.map((c) => [c.nome, c.lavagens, c.total, new Date(c.ultimaLavagem).toLocaleDateString("pt-BR")]),
    [],
    ["Clientes sumidos (30+ dias)", "Lavagens", "Total gasto", "Dias sem lavar"],
    ...a.clientesSumidos.slice(0, 10).map((c) => [c.nome, c.lavagens, c.total, c.diasSemLavar]),
  ];
  const ws2 = XLSX.utils.aoa_to_sheet(resumo);
  ws2["!cols"] = [{ wch: 28 }, { wch: 22 }];
  XLSX.utils.book_append_sheet(wb, ws2, "Resumo");
  XLSX.writeFile(wb, `veiculos-lavados-${fileStamp()}.xlsx`);
}

export function exportLavaJatoPdf(ctx: ReportContext) {
  const s = summary(ctx);
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const w = doc.internal.pageSize.getWidth();
  doc.setFontSize(15);
  doc.text("Relatório de veículos lavados", 14, 15);
  doc.setFontSize(9);
  doc.setTextColor(100);
  doc.text(`${ctx.empresa ? ctx.empresa + " · " : ""}Período: ${periodo(ctx)} · Gerado em ${new Date().toLocaleString("pt-BR")}`, 14, 21);
  doc.setTextColor(0);

  autoTable(doc, {
    startY: 26,
    theme: "grid",
    styles: { fontSize: 9 },
    headStyles: { fillColor: [30, 58, 95] },
    head: [["Veículos atendidos", "Canceladas", "Faturamento", "Ticket médio", "Por forma de pagamento"]],
    body: [[
      String(s.veiculos), String(s.canceladas), brl(s.total), brl(s.ticket),
      s.byMethod.map(([k, v]) => `${k}: ${brl(v)}`).join("  |  ") || "—",
    ]],
  });

  const a = analyticsOf(ctx);
  if (a.veiculos.length > 0) {
    autoTable(doc, {
      startY: (doc as any).lastAutoTable.finalY + 5,
      theme: "grid",
      styles: { fontSize: 8 },
      headStyles: { fillColor: [30, 58, 95] },
      head: [["Tipo de veículo", "Lavagens", "%", "Ticket médio"]],
      body: a.veiculos.map((v) => [v.label, String(v.count), `${v.pct.toFixed(1)}%`, brl(v.ticketMedio)]),
    });
  }
  if (a.lavadores.length > 0) {
    autoTable(doc, {
      startY: (doc as any).lastAutoTable.finalY + 5,
      theme: "grid",
      styles: { fontSize: 8 },
      headStyles: { fillColor: [30, 58, 95] },
      head: [["Ranking de lavadores", "Veículos", "Faturamento", "Comissões", "Tempo médio"]],
      body: a.lavadores.slice(0, 10).map((w) => [
        w.nome,
        String(w.lavagens),
        brl(w.faturamento),
        brl(w.comissao),
        w.tempoMedioMin === null ? "—" : formatDuration(Math.round(w.tempoMedioMin * 60)),
      ]),
    });
  }
  if (a.topClientes.length > 0) {
    autoTable(doc, {
      startY: (doc as any).lastAutoTable.finalY + 5,
      theme: "grid",
      styles: { fontSize: 8 },
      headStyles: { fillColor: [30, 58, 95] },
      head: [["Clientes mais fiéis", "Documento", "Placas", "Lavagens", "Total gasto", "Última lavagem"]],
      body: a.topClientes.map((c) => [
        c.nome,
        c.documento,
        c.placas.join(", ") || "—",
        String(c.lavagens),
        brl(c.total),
        new Date(c.ultimaLavagem).toLocaleDateString("pt-BR"),
      ]),
    });
  }
  if (a.clientesSumidos.length > 0) {
    autoTable(doc, {
      startY: (doc as any).lastAutoTable.finalY + 5,
      theme: "grid",
      styles: { fontSize: 8 },
      headStyles: { fillColor: [153, 27, 27] },
      head: [["Clientes sumidos (30+ dias sem lavar)", "Lavagens", "Total gasto", "Dias sem lavar"]],
      body: a.clientesSumidos.slice(0, 10).map((c) => [c.nome, String(c.lavagens), brl(c.total), String(c.diasSemLavar)]),
    });
  }

  autoTable(doc, {
    startY: (doc as any).lastAutoTable.finalY + 5,
    theme: "striped",
    styles: { fontSize: 7.5, cellPadding: 1.5, overflow: "linebreak" },
    headStyles: { fillColor: [30, 58, 95], fontSize: 8 },
    head: [["Ordem", "Placa", "Cliente", "Entrada", "Saída", "Duração", "Motorista", "Serviços", "Status", "Pagamento", "Situação", "Total"]],
    body: ctx.orders.map((o) => [
      formatOrderNumber(o.numero), o.placa || "", o.cliente_nome || "—", dt(o.entrada_at), dt(o.saida_at) || "—",
      o.inicio_at ? formatDuration(elapsedSeconds(o)) : "—", ctx.driverName(o.driver_id), itensOf(o),
      statusLabel(o.status), pagamentoLabel(o) || "—",
      situacao(o) + (o.revenue_generating === false ? " (sem receita)" : ""), brl(o.total),
    ]),
    foot: [["", "", "", "", "", "", "", "", "", "", "TOTAL", brl(s.total)]],
    footStyles: { fillColor: [230, 236, 245], textColor: 20, fontStyle: "bold" },
    columnStyles: { 7: { cellWidth: 55 }, 9: { cellWidth: 35 }, 11: { halign: "right" } },
    didDrawPage: () => {
      const h = doc.internal.pageSize.getHeight();
      doc.setFontSize(8);
      doc.setTextColor(120);
      doc.text(`Página ${doc.getNumberOfPages()}`, w - 14, h - 6, { align: "right" });
      doc.setTextColor(0);
    },
  });
  doc.save(`veiculos-lavados-${fileStamp()}.pdf`);
}
