import { describe, expect, it } from "vitest";
import { vehicleTypeKey, washKind, washKindLabel } from "./lavajato-vehicle-types";

describe("identificação da lavagem por imagem", () => {
  it("normaliza o tipo gravado no cadastro do veículo", () => {
    expect(vehicleTypeKey("moto")).toBe("moto");
    expect(vehicleTypeKey("Caminhão")).toBe("caminhao");
    expect(vehicleTypeKey(null)).toBe("carro");
    expect(vehicleTypeKey("trator")).toBe("carro");
  });

  it("trata lavagem sem placa e sem veículo como item avulso (tapete)", () => {
    expect(washKind({ placa: null, vehicle_id: null })).toBe("item");
    expect(washKindLabel("item")).toBe("Tapete e outros itens");
  });

  it("usa o tipo do veículo quando há placa ou veículo", () => {
    expect(washKind({ placa: "ABC-1D23", vehicle_id: "v1" }, "moto")).toBe("moto");
    expect(washKind({ placa: "ABC-1D23", vehicle_id: null })).toBe("carro");
  });
});
