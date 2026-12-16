// Tipos de veículo do Lava-Jato e a regra que decide qual imagem identifica cada lavagem.
export const VEHICLE_TYPES = [
  { key: "carro", label: "Carro" },
  { key: "moto", label: "Moto" },
  { key: "suv", label: "SUV" },
  { key: "caminhonete", label: "Caminhonete" },
  { key: "van", label: "Van" },
  { key: "caminhao", label: "Caminhão" },
] as const;

export type VehicleTypeKey = (typeof VEHICLE_TYPES)[number]["key"];
export type WashKind = VehicleTypeKey | "item";

export const ITEM_LABEL = "Tapete e outros itens";

const plain = (value: string) =>
  value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();

/** Normaliza o tipo gravado no cadastro (ex.: "Caminhão", "MOTO"); tipo desconhecido vira carro. */
export const vehicleTypeKey = (tipo?: string | null): VehicleTypeKey => {
  const key = plain(tipo || "");
  return VEHICLE_TYPES.some((t) => t.key === key) ? (key as VehicleTypeKey) : "carro";
};

/** Lavagem sem placa e sem veículo é de item avulso (tapete, carpete...); as demais seguem o tipo do veículo. */
export const washKind = (
  order: { placa?: string | null; vehicle_id?: string | null },
  vehicleTipo?: string | null,
): WashKind => (!order.placa && !order.vehicle_id ? "item" : vehicleTypeKey(vehicleTipo));

export const washKindLabel = (kind: WashKind) =>
  kind === "item" ? ITEM_LABEL : VEHICLE_TYPES.find((t) => t.key === kind)!.label;
