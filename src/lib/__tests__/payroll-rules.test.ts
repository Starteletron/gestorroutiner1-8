import { describe, expect, it } from "vitest";
import { diariaDays, diariaTotal, lavaJatoPayByEmployee, payrollTotal } from "@/lib/payroll-rules";

const at = (day: string, hour = "15") => `${day}T${hour}:00:00-03:00`;

describe("comissões do Lava-Jato na folha", () => {
  it("soma a comissão das lavagens com a dos adicionais feitos pelo funcionário", () => {
    const pay = lavaJatoPayByEmployee([
      { fim_at: at("2026-12-04"), washer_employee_id: "helio", washer_commission_amount: 116 },
      { fim_at: at("2026-12-04"), washer_employee_id: "eric", washer_commission_amount: 156, lavajato_order_items: [
        { id: "i1", tipo: "adicional", executor_employee_id: "helio", executor_commission_amount: 24 },
        { id: "i2", tipo: "servico", executor_employee_id: "helio", executor_commission_amount: 99 },
      ] },
      { fim_at: at("2026-12-05"), washer_employee_id: "eric", washer_commission_amount: 160, lavajato_order_items: [
        { id: "i3", tipo: "adicional", executor_employee_id: "eric", executor_commission_amount: 12 },
      ] },
    ]);
    expect(pay.get("helio")?.comissao).toBe(140);
    expect(pay.get("eric")?.comissao).toBe(328);
    expect(pay.get("eric")?.porDia).toEqual({ "2026-12-04": 156, "2026-12-05": 172 });
  });

  it("usa o dia de Brasília da conclusão", () => {
    const pay = lavaJatoPayByEmployee([{ fim_at: "2026-12-06T01:30:00Z", washer_employee_id: "a", washer_commission_amount: 10 }]);
    expect(Object.keys(pay.get("a")!.porDia)).toEqual(["2026-12-05"]);
  });
});

describe("diária", () => {
  it("paga a diária em todo dia com lavagem ou adicional do funcionário, com ou sem comissão", () => {
    const pay = lavaJatoPayByEmployee([
      { fim_at: at("2026-12-05", "09"), washer_employee_id: "eduardo", washer_commission_amount: 0 },
      { fim_at: at("2026-12-05", "11"), washer_employee_id: "eduardo", washer_commission_amount: 0 },
      { fim_at: at("2026-12-05"), washer_employee_id: "talysson", washer_commission_amount: 56 },
      { fim_at: at("2026-12-07"), washer_employee_id: "eric", washer_commission_amount: 40, lavajato_order_items: [
        { id: "i1", tipo: "adicional", executor_employee_id: "talysson", executor_commission_amount: 0 },
      ] },
    ]);
    expect(diariaDays(pay.get("eduardo")?.porDia)).toBe(1);
    expect(diariaTotal(1, 70)).toBe(70);
    expect(diariaDays(pay.get("talysson")?.porDia)).toBe(2);
    expect(diariaTotal(2, 60)).toBe(120);
    expect(diariaDays(undefined)).toBe(0);
  });
});

describe("total da folha", () => {
  it("soma salário, KPI, comissão, diárias e benefícios e subtrai o desconto", () => {
    expect(payrollTotal({ salario_fixo: 0, comissao: 0, diaria_total: 70 })).toBe(70);
    expect(payrollTotal({ salario_fixo: 0, kpi_porcentagem_alvo: 30, kpi_alcancado: 0, comissao: "910.4", desconto: 0 })).toBe(910.4);
    expect(payrollTotal({ salario_fixo: 2000, kpi_porcentagem_alvo: 30, kpi_alcancado: 50, comissao: 100, desconto: 50, vale_transporte: 200, vale_alimentacao: 400, diaria_total: 140 })).toBe(3090);
  });
});
