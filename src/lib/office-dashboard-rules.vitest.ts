import { describe, expect, it } from "vitest";
import {
  dueDate, filterObligations, monthsBack, obligationSituation, officeMonthFinance, overdueDeliveries, pctChange,
  regimeBreakdown, requestBuckets, teamProgress, weekRange,
} from "./office-dashboard-rules";

describe("Painel do escritório", () => {
  it("agrupa as empresas por regime tributário", () => {
    const rows = regimeBreakdown(["simples_nacional", "Simples Nacional", "mei", "lucro_presumido", "Lucro Real", null]);
    expect(rows.map((r) => [r.key, r.count])).toEqual([
      ["simples_nacional", 2], ["lucro_presumido", 1], ["lucro_real", 1], ["mei", 1], ["outros", 1],
    ]);
    expect(rows[0].pct).toBe(33);
  });

  it("compara o faturamento com o mês anterior", () => {
    expect(pctChange(48720, 43306.67)).toBe(12.5);
    expect(pctChange(100, 0)).toBeNull();
  });

  it("a semana vai de segunda a domingo", () => {
    expect(weekRange("2026-12-16")).toEqual({ start: "2026-12-14", end: "2026-12-20" });
    expect(weekRange("2026-12-20")).toEqual({ start: "2026-12-14", end: "2026-12-20" });
    expect(monthsBack("2026-12", 6)).toEqual(["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"]);
  });

  it("classifica as obrigações em concluída, em andamento e pendente e separa as que ainda vão vencer", () => {
    const rows = [
      { nome: "eSocial", concluido: 36, total: 36, vencimento: "2026-12-07" },
      { nome: "DAS", concluido: 45, total: 48, vencimento: "2026-12-20" },
      { nome: "ECF", concluido: 0, total: 6, vencimento: "2026-12-10" },
    ];
    expect(rows.map(obligationSituation)).toEqual(["concluida", "andamento", "pendente"]);
    expect(filterObligations(rows, "a_vencer", "2026-12-16").map((r) => r.nome)).toEqual(["DAS"]);
    expect(filterObligations(rows, "concluidas", "2026-12-16").map((r) => r.nome)).toEqual(["eSocial"]);
    expect(overdueDeliveries(rows, "2026-12-16")).toBe(6);
    expect(dueDate("2027-02", 30)).toBe("2027-02-28");
  });

  it("soma honorários e receitas do mês em faturamento, recebido, a receber e em atraso", () => {
    const r = officeMonthFinance({
      month: "2026-12", today: "2026-12-16",
      companies: [
        { id: "a", valor_plano: 500, dia_vencimento_honorario: 10, cliente_desde: null },
        { id: "b", valor_plano: 300, dia_vencimento_honorario: 10, cliente_desde: null },
        { id: "c", valor_plano: 200, dia_vencimento_honorario: 25, cliente_desde: null },
        { id: "d", valor_plano: 900, dia_vencimento_honorario: 10, cliente_desde: "2027-01-05" },
        { id: "e", valor_plano: 0, dia_vencimento_honorario: 10, cliente_desde: null },
      ],
      receivables: [
        { company_id: "a", valor_devido: 500, valor_pago: 500, status: "pago", proxima_cobranca: "2026-12-10" },
        { company_id: "b", valor_devido: 300, valor_pago: 300, status: "pago", proxima_cobranca: "2026-11-10" },
      ],
      incomes: [
        { valor: 100, status: "pago", data_vencimento: "2026-12-05" },
        { valor: 50, status: "pendente", data_vencimento: "2026-12-28" },
      ],
    });
    expect(r).toEqual({ faturamento: 1150, recebido: 600, aReceber: 550, emAtraso: 300 });
  });

  it("mede o avanço de cada colaborador pelas tarefas concluídas e em progresso", () => {
    const [ana, joao] = teamProgress(
      [{ id: "u1", name: "Ana", avatar: null, sector: "Fiscal" }, { id: "u2", name: "João", avatar: null, sector: "Contábil" }],
      [
        { userId: "u1", companyId: "c1", done: true }, { userId: "u1", companyId: "c2", done: true },
        { userId: "u1", companyId: "c2", done: true }, { userId: "u1", companyId: "c3", done: false },
        { userId: null, companyId: "c9", done: true },
      ],
      [{ user_id: "u2", company_id: "c5" }],
    );
    expect(ana).toMatchObject({ empresas: 3, concluidas: 3, emProgresso: 1, pct: 75 });
    expect(joao).toMatchObject({ empresas: 1, concluidas: 0, emProgresso: 0, pct: null });
  });

  it("separa os atendimentos em abertos, em atendimento, aguardando cliente e concluídos no mês", () => {
    const r = requestBuckets(
      [
        { id: "1", status: "aberta", user_id: "cli", updated_at: "2026-12-10T10:00:00Z" },
        { id: "2", status: "em_andamento", user_id: "cli", updated_at: "2026-12-10T10:00:00Z" },
        { id: "3", status: "em_andamento", user_id: "cli", updated_at: "2026-12-10T10:00:00Z" },
        { id: "4", status: "concluida", user_id: "cli", updated_at: "2026-12-02T10:00:00Z" },
        { id: "5", status: "concluida", user_id: "cli", updated_at: "2026-11-30T10:00:00Z" },
      ],
      { "2": "equipe", "3": "cli" },
      "2026-12",
    );
    expect(r).toEqual({ abertos: 1, emAtendimento: 1, aguardandoCliente: 1, concluidosMes: 1 });
  });
});
