import { isValidBrPhone } from "@/lib/phone-validation";

export type IrregularitySeverity = "alta" | "media" | "baixa";

export type IrregularityType =
  | "placa_sem_cliente"
  | "placa_cliente_invalido"
  | "lavagem_cliente_desconhecido"
  | "telefone"
  | "documento"
  | "email"
  | "endereco"
  | "duplicado";

export interface IrregularityCustomer {
  id: string;
  nome?: string | null;
  cpf_cnpj?: string | null;
  telefone?: string | null;
  email?: string | null;
  endereco_rua?: string | null;
  endereco_numero?: string | null;
  endereco_bairro?: string | null;
  endereco_cidade?: string | null;
  endereco_uf?: string | null;
  endereco_cep?: string | null;
  endereco?: string | null;
  ativo?: boolean | null;
}

export interface IrregularityVehicle {
  id: string;
  placa?: string | null;
  customer_id?: string | null;
  marca?: string | null;
  modelo?: string | null;
  ativo?: boolean | null;
}

export interface IrregularityOrder {
  id: string;
  numero?: number | null;
  placa?: string | null;
  customer_id?: string | null;
  cliente_nome?: string | null;
  status?: string | null;
  entrada_at?: string | null;
}

export interface CustomerIrregularity {
  id: string;
  type: IrregularityType;
  severity: IrregularitySeverity;
  title: string;
  description: string;
  customerId?: string | null;
  customerName?: string | null;
  reference?: string | null;
  vehicleId?: string | null;
  orderId?: string | null;
}

export const IRREGULARITY_TYPE_LABEL: Record<IrregularityType, string> = {
  placa_sem_cliente: "Placa sem cliente",
  placa_cliente_invalido: "Placa com cliente inválido",
  lavagem_cliente_desconhecido: "Lavagem sem cliente",
  telefone: "Telefone",
  documento: "CPF/CNPJ",
  email: "E-mail",
  endereco: "Endereço",
  duplicado: "Cadastro duplicado",
};

export const SEVERITY_LABEL: Record<IrregularitySeverity, string> = {
  alta: "Alta",
  media: "Média",
  baixa: "Baixa",
};

const onlyDigits = (value?: string | null) => (value ?? "").replace(/\D/g, "");

const normalizeText = (value?: string | null) =>
  (value ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

export const normalizePlaca = (value?: string | null) =>
  (value ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");

export function isValidCpf(raw?: string | null): boolean {
  const d = onlyDigits(raw);
  if (d.length !== 11 || /^(\d)\1+$/.test(d)) return false;
  const calc = (len: number) => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(d[i] ?? 0) * (len + 1 - i);
    const rest = (sum * 10) % 11;
    return rest === 10 ? 0 : rest;
  };
  return calc(9) === Number(d[9] ?? -1) && calc(10) === Number(d[10] ?? -1);
}

export function isValidCnpj(raw?: string | null): boolean {
  const d = onlyDigits(raw);
  if (d.length !== 14 || /^(\d)\1+$/.test(d)) return false;
  const calc = (len: number) => {
    const weights = len === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(d[i] ?? 0) * (weights[i] ?? 0);
    const rest = sum % 11;
    return rest < 2 ? 0 : 11 - rest;
  };
  return calc(12) === Number(d[12] ?? -1) && calc(13) === Number(d[13] ?? -1);
}

export function isValidDocument(raw?: string | null): boolean {
  const d = onlyDigits(raw);
  if (d.length === 11) return isValidCpf(d);
  if (d.length === 14) return isValidCnpj(d);
  return false;
}

export function isValidEmail(raw?: string | null): boolean {
  const value = (raw ?? "").trim();
  if (!value) return false;
  return /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/.test(value);
}

const isUnknownName = (name?: string | null) => {
  const n = normalizeText(name);
  return !n || n.includes("desconhecid") || n === "sem cliente" || n === "cliente nao informado";
};

interface FindArgs {
  customers: IrregularityCustomer[];
  vehicles?: IrregularityVehicle[];
  orders?: IrregularityOrder[];
}

export function findCustomerIrregularities({
  customers,
  vehicles = [],
  orders = [],
}: FindArgs): CustomerIrregularity[] {
  const issues: CustomerIrregularity[] = [];
  const customerById = new Map<string, IrregularityCustomer>();
  customers.forEach((c) => customerById.set(c.id, c));

  const push = (issue: Omit<CustomerIrregularity, "id">) => {
    issues.push({ ...issue, id: `${issue.type}:${issue.customerId ?? issue.reference ?? issue.vehicleId ?? issue.orderId ?? issues.length}` });
  };

  // ── 1. Cadastro dos clientes ──────────────────────────────────────────────
  const docGroups = new Map<string, IrregularityCustomer[]>();
  const phoneGroups = new Map<string, IrregularityCustomer[]>();

  for (const c of customers) {
    const nome = c.nome || "Cliente sem nome";
    const docDigits = onlyDigits(c.cpf_cnpj);
    const phoneDigits = onlyDigits(c.telefone);

    if (!docDigits) {
      push({
        type: "documento",
        severity: "media",
        title: "CPF/CNPJ não informado",
        description: `${nome} está sem CPF ou CNPJ cadastrado, o que impede a emissão de notas fiscais.`,
        customerId: c.id,
        customerName: nome,
      });
    } else if (!isValidDocument(docDigits)) {
      push({
        type: "documento",
        severity: "alta",
        title: "CPF/CNPJ inválido",
        description: `O documento "${c.cpf_cnpj}" de ${nome} não é um CPF/CNPJ válido.`,
        customerId: c.id,
        customerName: nome,
        reference: c.cpf_cnpj || undefined,
      });
    } else {
      const list = docGroups.get(docDigits) || [];
      list.push(c);
      docGroups.set(docDigits, list);
    }

    if (!phoneDigits) {
      push({
        type: "telefone",
        severity: "media",
        title: "Telefone não informado",
        description: `${nome} está sem telefone/WhatsApp cadastrado.`,
        customerId: c.id,
        customerName: nome,
      });
    } else if (!isValidBrPhone(c.telefone)) {
      push({
        type: "telefone",
        severity: "alta",
        title: "Telefone inválido",
        description: `O telefone "${c.telefone}" de ${nome} não é um número brasileiro válido (DDD + número).`,
        customerId: c.id,
        customerName: nome,
        reference: c.telefone || undefined,
      });
    } else {
      const list = phoneGroups.get(phoneDigits) || [];
      list.push(c);
      phoneGroups.set(phoneDigits, list);
    }

    if (c.email && !isValidEmail(c.email)) {
      push({
        type: "email",
        severity: "baixa",
        title: "E-mail inválido",
        description: `O e-mail "${c.email}" de ${nome} está em formato inválido.`,
        customerId: c.id,
        customerName: nome,
        reference: c.email,
      });
    }

    const hasStreet = !!(c.endereco_rua || c.endereco);
    const hasCity = !!c.endereco_cidade;
    const hasUf = !!c.endereco_uf;
    if (!hasStreet || !hasCity || !hasUf) {
      const missing = [
        !hasStreet ? "logradouro" : null,
        !hasCity ? "cidade" : null,
        !hasUf ? "UF" : null,
      ].filter(Boolean).join(", ");
      push({
        type: "endereco",
        severity: "baixa",
        title: "Endereço incompleto",
        description: `${nome} está sem ${missing} no cadastro.`,
        customerId: c.id,
        customerName: nome,
      });
    }
  }

  docGroups.forEach((list, doc) => {
    if (list.length < 2) return;
    const second = list[1];
    push({
      type: "duplicado",
      severity: "media",
      title: "CPF/CNPJ duplicado",
      description: `${list.length} clientes usam o mesmo documento (${doc}): ${list.map((c) => c.nome || "sem nome").join(", ")}.`,
      customerId: second?.id ?? null,
      customerName: second?.nome || null,
      reference: doc,
    });
  });

  phoneGroups.forEach((list, phone) => {
    if (list.length < 2) return;
    const second = list[1];
    push({
      type: "duplicado",
      severity: "baixa",
      title: "Telefone duplicado",
      description: `${list.length} clientes usam o mesmo telefone (${phone}): ${list.map((c) => c.nome || "sem nome").join(", ")}.`,
      customerId: second?.id ?? null,
      customerName: second?.nome || null,
      reference: phone,
    });
  });

  // ── 2. Placas / veículos do Lava-Jato ─────────────────────────────────────
  const plateGroups = new Map<string, IrregularityVehicle[]>();
  for (const v of vehicles) {
    const placa = normalizePlaca(v.placa);
    if (!placa) continue;
    const list = plateGroups.get(placa) || [];
    list.push(v);
    plateGroups.set(placa, list);

    const label = [v.marca, v.modelo].filter(Boolean).join(" ");
    if (!v.customer_id) {
      push({
        type: "placa_sem_cliente",
        severity: "alta",
        title: "Placa sem cliente vinculado",
        description: `O veículo ${placa}${label ? ` (${label})` : ""} existe no sistema, mas não tem nenhum cliente vinculado — na entrada do Lava-Jato aparece como "cliente desconhecido".`,
        reference: placa,
        vehicleId: v.id,
      });
    } else if (!customerById.has(v.customer_id)) {
      push({
        type: "placa_cliente_invalido",
        severity: "alta",
        title: "Placa vinculada a cliente inexistente",
        description: `O veículo ${placa}${label ? ` (${label})` : ""} aponta para um cliente que não existe mais no cadastro.`,
        reference: placa,
        vehicleId: v.id,
      });
    }
  }

  plateGroups.forEach((list, placa) => {
    if (list.length < 2) return;
    push({
      type: "duplicado",
      severity: "media",
      title: "Placa duplicada",
      description: `A placa ${placa} está cadastrada ${list.length} vezes no controle de veículos.`,
      reference: placa,
      vehicleId: list[1]?.id ?? null,
    });
  });

  // ── 3. Lavagens com cliente desconhecido ──────────────────────────────────
  const orderGroups = new Map<string, { count: number; order: IrregularityOrder; unknown: boolean }>();
  for (const o of orders) {
    if ((o.status || "").toLowerCase() === "cancelada") continue;
    const hasCustomer = !!o.customer_id && customerById.has(o.customer_id);
    if (hasCustomer) continue;
    const placa = normalizePlaca(o.placa);
    const key = `${placa || normalizeText(o.cliente_nome) || o.id}`;
    const unknown = !o.customer_id && isUnknownName(o.cliente_nome);
    const current = orderGroups.get(key);
    if (current) {
      current.count += 1;
      if (unknown) current.unknown = true;
    } else {
      orderGroups.set(key, { count: 1, order: o, unknown });
    }
  }

  orderGroups.forEach(({ count, order, unknown }, key) => {
    const placa = normalizePlaca(order.placa);
    const numero = order.numero ? `LAV-${String(order.numero).padStart(6, "0")}` : "lavagem";
    const customerId = order.customer_id && customerById.has(order.customer_id) ? order.customer_id : null;
    push({
      type: "lavagem_cliente_desconhecido",
      severity: unknown ? "alta" : "media",
      title: unknown ? "Lavagem com cliente desconhecido" : "Lavagem sem cliente vinculado",
      description: unknown
        ? `${count > 1 ? `${count} lavagens` : `A ${numero}`}${placa ? ` da placa ${placa}` : ""} foram registradas sem cliente no cadastro (aparece como "cliente desconhecido").`
        : `${count > 1 ? `${count} lavagens` : `A ${numero}`}${placa ? ` da placa ${placa}` : ""} ${count > 1 ? "estão" : "está"} sem vínculo com um cliente cadastrado${order.cliente_nome ? ` (nome informado: ${order.cliente_nome})` : ""}.`,
      reference: placa || key,
      orderId: order.id,
      customerId,
      customerName: order.cliente_nome || null,
    });
  });

  const severityOrder: Record<IrregularitySeverity, number> = { alta: 0, media: 1, baixa: 2 };
  return issues.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);
}

export function countBySeverity(issues: CustomerIrregularity[]) {
  return issues.reduce(
    (acc, issue) => {
      acc[issue.severity] += 1;
      return acc;
    },
    { alta: 0, media: 0, baixa: 0 } as Record<IrregularitySeverity, number>,
  );
}
