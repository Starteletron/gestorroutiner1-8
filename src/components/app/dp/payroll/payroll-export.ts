import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import { salaryPaymentSummary } from "@/lib/payroll-payments";
import type { PayrollEntryRow, PayrollPaymentRow } from "./types";

const money = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(v) || 0);

const slug = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .toLowerCase();

const esc = (s: string) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export interface PayrollExportRow {
  competencia: string;
  salario: number;
  kpi: number;
  comissao: number;
  diarias: number;
  beneficios: number;
  descontos: number;
  total: number;
  pago: number;
  saldo: number;
  situacao: string;
}

export function buildPayrollExportRows(
  entries: PayrollEntryRow[],
  payments: PayrollPaymentRow[],
): PayrollExportRow[] {
  return [...entries]
    .sort((a, b) => a.ano_mes.localeCompare(b.ano_mes))
    .map((e) => {
      const s = salaryPaymentSummary(e.id, Number(e.total) || 0, payments);
      return {
        competencia: e.ano_mes.split("-").reverse().join("/"),
        salario: Number(e.salario_fixo) || 0,
        kpi: Number(e.kpi_valor) || 0,
        comissao: Number(e.comissao) || 0,
        diarias: Number(e.diaria_total) || 0,
        beneficios: (Number(e.vale_transporte) || 0) + (Number(e.vale_alimentacao) || 0),
        descontos: Number(e.desconto) || 0,
        total: Number(e.total) || 0,
        pago: s.paid,
        saldo: s.balance,
        situacao: s.status,
      };
    });
}

const HEADERS = [
  "Competência",
  "Salário fixo",
  "KPI",
  "Comissão",
  "Diárias",
  "Benefícios",
  "Descontos",
  "Total",
  "Pago",
  "Saldo",
  "Situação",
];

const rowValues = (r: PayrollExportRow) => [
  r.competencia,
  money(r.salario),
  money(r.kpi),
  money(r.comissao),
  money(r.diarias),
  money(r.beneficios),
  money(r.descontos),
  money(r.total),
  money(r.pago),
  money(r.saldo),
  r.situacao,
];

export function exportPayrollPdf(
  employeeName: string,
  entries: PayrollEntryRow[],
  payments: PayrollPaymentRow[],
  periodLabel: string,
) {
  const rows = buildPayrollExportRows(entries, payments);
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  doc.setFontSize(14);
  doc.text(`Folha de pagamento — ${employeeName}`, 40, 40);
  doc.setFontSize(10);
  doc.text(`Período: ${periodLabel}`, 40, 56);
  autoTable(doc, {
    startY: 72,
    head: [HEADERS],
    body: rows.map(rowValues),
    styles: { fontSize: 8, cellPadding: 4 },
    headStyles: { fillColor: [59, 130, 246], textColor: 255 },
    columnStyles: { 0: { cellWidth: 70 } },
  });
  doc.save(`folha_${slug(employeeName)}.pdf`);
}

export function exportPayrollXlsx(
  employeeName: string,
  entries: PayrollEntryRow[],
  payments: PayrollPaymentRow[],
  periodLabel: string,
) {
  const rows = buildPayrollExportRows(entries, payments);
  const data = rows.map((r) => ({
    Competência: r.competencia,
    "Salário fixo": r.salario,
    KPI: r.kpi,
    Comissão: r.comissao,
    Diárias: r.diarias,
    Benefícios: r.beneficios,
    Descontos: r.descontos,
    Total: r.total,
    Pago: r.pago,
    Saldo: r.saldo,
    Situação: r.situacao,
  }));
  const ws = XLSX.utils.json_to_sheet(data);
  ws["!cols"] = [
    { wch: 12 },
    { wch: 14 },
    { wch: 12 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 12 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Folha");
  XLSX.writeFile(wb, `folha_${slug(employeeName)}.xlsx`);
  void periodLabel;
}

export function printPayroll(
  employeeName: string,
  entries: PayrollEntryRow[],
  payments: PayrollPaymentRow[],
  periodLabel: string,
): boolean {
  if (typeof window === "undefined") return false;
  const rows = buildPayrollExportRows(entries, payments);
  const totals = rows.reduce(
    (acc, r) => ({
      total: acc.total + r.total,
      pago: acc.pago + r.pago,
      saldo: acc.saldo + r.saldo,
    }),
    { total: 0, pago: 0, saldo: 0 },
  );
  const body = rows
    .map(
      (r) =>
        `<tr><td>${esc(r.competencia)}</td><td>${money(r.salario)}</td><td>${money(r.kpi)}</td><td>${money(
          r.comissao,
        )}</td><td>${money(r.diarias)}</td><td>${money(r.beneficios)}</td><td>${money(
          r.descontos,
        )}</td><td><strong>${money(r.total)}</strong></td><td>${money(r.pago)}</td><td>${money(
          r.saldo,
        )}</td><td>${esc(r.situacao)}</td></tr>`,
    )
    .join("");
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8" /><title>Folha — ${esc(
    employeeName,
  )}</title><style>
    body{font-family:Inter,Arial,sans-serif;padding:24px;color:#111827}
    h1{font-size:18px;margin:0 0 4px}
    p{margin:0 0 16px;color:#6b7280;font-size:12px}
    table{width:100%;border-collapse:collapse;font-size:11px}
    th,td{border:1px solid #d1d5db;padding:6px 8px;text-align:right}
    th{background:#f3f4f6;font-weight:600}
    th:first-child,td:first-child,th:last-child,td:last-child{text-align:left}
    tfoot td{font-weight:700;background:#f9fafb}
  </style></head><body>
    <h1>Folha de pagamento — ${esc(employeeName)}</h1>
    <p>Período: ${esc(periodLabel)}</p>
    <table><thead><tr>${HEADERS.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead>
    <tbody>${body || `<tr><td colspan="11">Nenhuma folha no período.</td></tr>`}</tbody>
    <tfoot><tr><td colspan="7">Totais</td><td>${money(totals.total)}</td><td>${money(
      totals.pago,
    )}</td><td>${money(totals.saldo)}</td><td></td></tr></tfoot></table>
    <script>window.onload=function(){window.print();};</script>
  </body></html>`;
  const win = window.open("", "_blank", "width=980,height=720");
  if (!win) return false;
  win.document.open();
  win.document.write(html);
  win.document.close();
  return true;
}
