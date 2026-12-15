import { describe, it, expect } from "vitest";
import {
  paymentMethodsForOrder, addonsWithoutExecutor, pendingStages, runningStage, commissionByEmployee, expectedPaymentCode,
  isContractAvailable, contractServicePrice, contractDiscount, contractServices,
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

describe("contrato na abertura da lavagem", () => {
  const contrato = {
    id: "c1", status: "ativo", contract_type: "venda", start_date: "2026-11-05", end_date: "2027-02-11",
    service_discount_type: "percentual", service_discount_value: 5,
    items: [{ service_catalog_id: "cat-1", unit_price: "67.00" }],
  };
  it("só vale contrato ativo, de venda ou convênio, dentro da vigência", () => {
    expect(isContractAvailable(contrato, "2026-12-15")).toBe(true);
    expect(isContractAvailable(contrato, "2026-11-04")).toBe(false);
    expect(isContractAvailable(contrato, "2027-02-12")).toBe(false);
    expect(isContractAvailable({ ...contrato, status: "encerrado" }, "2026-12-15")).toBe(false);
    expect(isContractAvailable({ ...contrato, contract_type: "compra" }, "2026-12-15")).toBe(false);
  });
  it("serviço previsto no contrato usa o valor do contrato; os demais mantêm o preço normal", () => {
    expect(contractServicePrice(contrato, "cat-1", 120)).toBe(67);
    expect(contractServicePrice(contrato, "cat-2", 120)).toBe(120);
    expect(contractServicePrice(null, "cat-1", 120)).toBe(120);
  });
  it("desconto de 5% do contrato: R$ 100 vira R$ 95 e R$ 80 vira R$ 76", () => {
    expect(contractDiscount(contrato, 100)).toBe(5);
    expect(contractDiscount(contrato, 80)).toBe(4);
  });
  it("contrato sem desconto não altera o total e desconto em valor não passa do subtotal", () => {
    expect(contractDiscount({ ...contrato, service_discount_type: "nenhum", service_discount_value: 0 }, 120)).toBe(0);
    expect(contractDiscount({ ...contrato, service_discount_type: "valor", service_discount_value: 150 }, 120)).toBe(120);
    expect(contractDiscount(null, 120)).toBe(0);
  });
  it("com contrato, só aparecem os serviços ativos previstos nele", () => {
    const servicos = [
      { id: "s1", ativo: true, service_catalog_id: "cat-1" },
      { id: "s2", ativo: true, service_catalog_id: "cat-2" },
      { id: "s3", ativo: false, service_catalog_id: "cat-1" },
    ];
    expect(contractServices(contrato, servicos).map((s) => s.id)).toEqual(["s1"]);
    expect(contractServices(null, servicos)).toEqual([]);
  });
});
