// Unificação da carteira de clientes: PDV / Lava-Jato (pdv_customers) + cadastro fiscal (tomadores).
// Mantém todos os clientes operacionais e mescla os dados fiscais sem duplicar a mesma pessoa.

export interface UnifiedCustomer {
  id: string;
  nome: string;
  cpf_cnpj: string;
  endereco?: string;
  endereco_rua?: string;
  endereco_numero?: string;
  endereco_bairro?: string;
  endereco_cidade?: string;
  endereco_uf?: string;
  endereco_cep?: string;
  endereco_complemento?: string;
  email?: string;
  telefone?: string;
  descricao_servico_padrao?: string;
  valor_servico_padrao?: number;
  cnae_servico?: string;
  sub_cnae_servico?: string;
  quantidade_servicos?: number;
  tipo_tributacao?: string;
  tipo_recolhimento?: string;
  observacoes?: string;
  ativo: boolean;
  prestador_simples_nacional?: boolean;
  prestador_regime_tributario?: string;
  tomador_localizado?: string;
  local_prestacao_pais?: string;
  local_prestacao_municipio?: string;
  local_prestacao_uf?: string;
  possui_reducao_base?: boolean;
  reducao_tipo?: string;
  reducao_valor?: number;
  tributacao_federal_codigo?: string;
  retencao_pis_cofins_csll?: string;
  aliquota_pis?: number;
  aliquota_cofins?: number;
  aliquota_csll?: number;
  issqn_suspenso?: boolean;
  issqn_retido_tomador?: boolean;
  issqn_beneficio_municipal?: boolean;
  aliquota_iss?: number;
  tipo_pessoa?: string;
  nome_fantasia?: string;
  inscricao_estadual?: string;
  indicador_ie?: string;
  inscricao_municipal?: string;
  inscricao_suframa?: string;
  contribuinte_icms?: boolean;
  consumidor_final?: boolean;
  regime_tributario_tomador?: string;
  nbs?: string;
  plano_servico?: string;
  dia_vencimento?: number;
  usuario_acesso?: string;
  senha_acesso?: string;
  mac_dispositivo?: string;
  status_financeiro?: string | null;
  _source: "pdv" | "tomador" | "both";
  _pdvId?: string;
  _tomadorId?: string;
}

const digits = (v: unknown) => String(v ?? "").replace(/\D/g, "");
const fold = (v: unknown) =>
  String(v ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
const str = (v: unknown): string | undefined => {
  if (v === null || v === undefined) return undefined;
  const s = String(v).trim();
  return s === "" ? undefined : s;
};
const num = (v: unknown): number | undefined => {
  if (v === null || v === undefined || v === "") return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
};
const bool = (v: unknown): boolean | undefined => (typeof v === "boolean" ? v : undefined);

const FISCAL_KEYS: (keyof UnifiedCustomer)[] = [
  "descricao_servico_padrao", "valor_servico_padrao", "cnae_servico", "sub_cnae_servico",
  "quantidade_servicos", "tipo_tributacao", "tipo_recolhimento", "prestador_simples_nacional",
  "prestador_regime_tributario", "tomador_localizado", "local_prestacao_pais",
  "local_prestacao_municipio", "local_prestacao_uf", "possui_reducao_base", "reducao_tipo",
  "reducao_valor", "tributacao_federal_codigo", "retencao_pis_cofins_csll", "aliquota_pis",
  "aliquota_cofins", "aliquota_csll", "issqn_suspenso", "issqn_retido_tomador",
  "issqn_beneficio_municipal", "aliquota_iss", "nbs", "nome_fantasia", "inscricao_estadual",
  "indicador_ie", "inscricao_municipal", "inscricao_suframa", "contribuinte_icms",
  "consumidor_final", "regime_tributario_tomador", "plano_servico", "dia_vencimento",
  "usuario_acesso", "senha_acesso", "mac_dispositivo", "tipo_pessoa",
];

const CONTACT_KEYS: (keyof UnifiedCustomer)[] = [
  "cpf_cnpj", "telefone", "email", "endereco", "endereco_rua", "endereco_numero",
  "endereco_bairro", "endereco_cidade", "endereco_uf", "endereco_cep", "endereco_complemento",
  "observacoes",
];

function mapPdv(p: any): UnifiedCustomer {
  return {
    id: String(p.id),
    nome: String(p.nome ?? "").trim(),
    cpf_cnpj: String(p.cpf_cnpj ?? "").trim(),
    endereco_rua: str(p.endereco_rua),
    endereco_numero: str(p.endereco_numero),
    endereco_bairro: str(p.endereco_bairro),
    endereco_cidade: str(p.endereco_cidade),
    endereco_uf: str(p.endereco_uf),
    endereco_cep: str(p.endereco_cep),
    endereco_complemento: str(p.endereco_complemento),
    email: str(p.email),
    telefone: str(p.telefone),
    observacoes: str(p.observacoes),
    tipo_pessoa: str(p.tipo_pessoa),
    nome_fantasia: str(p.razao),
    inscricao_estadual: str(p.inscricao_estadual),
    indicador_ie: str(p.indicador_ie),
    inscricao_municipal: str(p.inscricao_municipal),
    inscricao_suframa: str(p.suframa),
    regime_tributario_tomador: str(p.regime_tributario),
    status_financeiro: p.status_financeiro ?? null,
    ativo: p.ativo !== false,
    _source: "pdv",
    _pdvId: String(p.id),
  };
}

function mapTomador(t: any): UnifiedCustomer {
  return {
    id: `tomador_${t.id}`,
    nome: String(t.nome ?? "").trim(),
    cpf_cnpj: String(t.cpf_cnpj ?? "").trim(),
    endereco: str(t.endereco),
    endereco_rua: str(t.endereco_rua),
    endereco_numero: str(t.endereco_numero),
    endereco_bairro: str(t.endereco_bairro),
    endereco_cidade: str(t.endereco_cidade),
    endereco_uf: str(t.endereco_uf),
    endereco_cep: str(t.endereco_cep),
    endereco_complemento: str(t.endereco_complemento),
    email: str(t.email),
    telefone: str(t.telefone),
    descricao_servico_padrao: str(t.descricao_servico_padrao),
    valor_servico_padrao: num(t.valor_servico_padrao),
    cnae_servico: str(t.cnae_servico),
    sub_cnae_servico: str(t.sub_cnae_servico),
    quantidade_servicos: num(t.quantidade_servicos),
    tipo_tributacao: str(t.tipo_tributacao),
    tipo_recolhimento: str(t.tipo_recolhimento),
    observacoes: str(t.observacoes),
    ativo: t.ativo !== false,
    prestador_simples_nacional: bool(t.prestador_simples_nacional),
    prestador_regime_tributario: str(t.prestador_regime_tributario),
    tomador_localizado: str(t.tomador_localizado),
    local_prestacao_pais: str(t.local_prestacao_pais),
    local_prestacao_municipio: str(t.local_prestacao_municipio),
    local_prestacao_uf: str(t.local_prestacao_uf),
    possui_reducao_base: bool(t.possui_reducao_base),
    reducao_tipo: str(t.reducao_tipo),
    reducao_valor: num(t.reducao_valor),
    tributacao_federal_codigo: str(t.tributacao_federal_codigo),
    retencao_pis_cofins_csll: str(t.retencao_pis_cofins_csll),
    aliquota_pis: num(t.aliquota_pis),
    aliquota_cofins: num(t.aliquota_cofins),
    aliquota_csll: num(t.aliquota_csll),
    issqn_suspenso: bool(t.issqn_suspenso),
    issqn_retido_tomador: bool(t.issqn_retido_tomador),
    issqn_beneficio_municipal: bool(t.issqn_beneficio_municipal),
    aliquota_iss: num(t.aliquota_iss),
    tipo_pessoa: str(t.tipo_pessoa),
    nome_fantasia: str(t.nome_fantasia),
    inscricao_estadual: str(t.inscricao_estadual),
    indicador_ie: str(t.indicador_ie),
    inscricao_municipal: str(t.inscricao_municipal),
    inscricao_suframa: str(t.inscricao_suframa),
    contribuinte_icms: bool(t.contribuinte_icms),
    consumidor_final: bool(t.consumidor_final),
    regime_tributario_tomador: str(t.regime_tributario_tomador),
    nbs: str(t.nbs),
    plano_servico: str(t.plano_servico),
    dia_vencimento: num(t.dia_vencimento),
    usuario_acesso: str(t.usuario_acesso),
    senha_acesso: str(t.senha_acesso),
    mac_dispositivo: str(t.mac_dispositivo),
    _source: "tomador",
    _tomadorId: String(t.id),
  };
}

function mergeTomadorInto(target: UnifiedCustomer, t: any) {
  const source = mapTomador(t);
  const record = target as unknown as Record<string, unknown>;
  const src = source as unknown as Record<string, unknown>;

  for (const key of FISCAL_KEYS) {
    const value = src[key as string];
    if (value !== undefined && value !== null && value !== "") {
      record[key as string] = value;
    }
  }
  for (const key of CONTACT_KEYS) {
    const current = record[key as string];
    const value = src[key as string];
    const isEmpty = current === undefined || current === null || current === "";
    if (isEmpty && value !== undefined && value !== null && value !== "") {
      record[key as string] = value;
    }
  }

  target._tomadorId = String(t.id);
  target._source = "both";
  target.ativo = target.ativo && t.ativo !== false;
}

/**
 * Junta pdv_customers (operacional: PDV, Lava-Jato, vendas, orçamentos) com tomadores (fiscal/NFS-e).
 * - Todos os registros de pdv_customers são preservados (não há deduplicação interna do PDV).
 * - Um tomador é mesclado ao cliente do PDV quando tem o mesmo CPF/CNPJ ou o mesmo nome normalizado.
 * - Tomadores sem correspondência entram na lista com id `tomador_<id>`.
 */
export function mergeUnifiedCustomers(pdvRows: any[], tomadorRows: any[]): UnifiedCustomer[] {
  const out: UnifiedCustomer[] = [];
  const byDoc = new Map<string, UnifiedCustomer>();
  const byName = new Map<string, UnifiedCustomer>();

  const register = (c: UnifiedCustomer) => {
    const doc = digits(c.cpf_cnpj);
    if (doc && !byDoc.has(doc)) byDoc.set(doc, c);
    const name = fold(c.nome);
    if (name && !byName.has(name)) byName.set(name, c);
  };

  for (const p of pdvRows || []) {
    const c = mapPdv(p);
    out.push(c);
    register(c);
  }

  for (const t of tomadorRows || []) {
    const doc = digits(t.cpf_cnpj);
    const name = fold(t.nome);
    const match = (doc ? byDoc.get(doc) : undefined) ?? (name ? byName.get(name) : undefined) ?? null;

    if (match && !match._tomadorId) {
      mergeTomadorInto(match, t);
      continue;
    }

    const c = mapTomador(t);
    out.push(c);
    register(c);
  }

  return out.sort((a, b) => fold(a.nome).localeCompare(fold(b.nome), "pt-BR"));
}
