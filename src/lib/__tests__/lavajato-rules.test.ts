import { describe, it, expect } from "vitest";
import {
  paymentMethodsForOrder, addonsWithoutExecutor, pendingStages, runningStage, commissionByEmployee, expectedPaymentCode,
} from "@/lib/lavajato-rules";

const formas = [
  { value: "dinheiro", label: "Dinheiro" },
  { value: "pix", label: "PIX" },
  { value: "fiado", label: "A Prazo" },
  { value: "custom:cashback", label: "CASHBACK" },
];

describe("forma de pagamento prevista", () => {
  it("lavagem aberta à vista não pode ser recebida A Prazo", () => {
    expect(paymentMethodsForOrder(formas, "pix").map((f) => f.value)).toEqual(["dinheiro", "pix", "custom:cashback"]);
  });
  it("lavagem aberta A Prazo aceita qualquer forma", () => {
    expect(paymentMethodsForOrder(formas, "fiado")).toHaveLength(4);
  });
  it("ordens antigas sem forma prevista aceitam qualquer forma", () => {
    expect(paymentMethodsForOrder(formas, null)).toHaveLength(4);
  });
  it("formas personalizadas são gravadas como outros", () => {
    expect(expectedPaymentCode("custom:cashback")).toBe("outros");
    expect(expectedPaymentCode("fiado")).toBe("fiado");
  });
});

describe("adicionais e etapas", () => {
  const items = [
    { id: "s1", tipo: "servico", etapa_status: "concluida" },
    { id: "a1", tipo: "adicional", etapa_status: "em_execucao", executor_employee_id: "e1" },
    { id: "a2", tipo: "adicional", etapa_status: "pendente", executor_employee_id: null },
  ];
  it("aponta adicionais sem quem fez", () => {
    expect(addonsWithoutExecutor(items).map((i) => i.id)).toEqual(["a2"]);
    expect(addonsWithoutExecutor(items, { a2: "e2" })).toEqual([]);
  });
  it("separa etapa em execução das pendentes", () => {
    expect(runningStage(items)?.id).toBe("a1");
    expect(pendingStages(items).map((i) => i.id)).toEqual(["a2"]);
  });
});

describe("comissão por funcionário", () => {
  it("soma a comissão das lavagens e a dos adicionais feitos por outra pessoa", () => {
    const rows = commissionByEmployee([
      { washer_employee_id: "e1", washer_name: "Isaac", washer_commission_amount: 12.5, lavajato_order_items: [
        { id: "a", tipo: "adicional", executor_employee_id: "e2", executor_name: "Éric", executor_commission_amount: 4 },
      ] },
      { washer_employee_id: "e1", washer_name: "Isaac", washer_commission_amount: "7.50", lavajato_order_items: [] },
      { washer_employee_id: null, washer_commission_amount: 0, lavajato_order_items: [] },
    ]);
    expect(rows).toEqual([
      { employeeId: "e1", nome: "Isaac", lavagens: 2, comissaoLavagens: 20, comissaoAdicionais: 0, total: 20 },
      { employeeId: "e2", nome: "Éric", lavagens: 0, comissaoLavagens: 0, comissaoAdicionais: 4, total: 4 },
    ]);
  });
});
