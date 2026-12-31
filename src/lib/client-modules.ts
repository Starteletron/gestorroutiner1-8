// All available client portal modules
export const CLIENT_MODULES = [
  { key: "cadastro", label: "Cadastro" },
  { key: "clientes", label: "Gestão de Clientes" },
  { key: "financeiro", label: "Financeiro" },
  { key: "notas_fiscais", label: "Notas Fiscais" },
  { key: "impostos", label: "Impostos" },
  { key: "declaracoes", label: "Declarações" },
  { key: "documentos", label: "Documentos" },
  { key: "solicitacoes", label: "Solicitações" },
  { key: "processos", label: "Processos" },
  { key: "pdv", label: "PDV" },
  { key: "logistica", label: "Logística" },
  { key: "gestao_pedidos", label: "Gestão de Pedidos" },
  { key: "gestao_armazem", label: "Gestão de Armazém" },
  { key: "relatorio_gerencial", label: "Relatório Gerencial" },
  { key: "servicos", label: "Serviços" },

  { key: "site", label: "Plataforma de Sites" },
  { key: "rh", label: "RH" },
  { key: "funcionarios", label: "Funcionários" },
  { key: "vendedores_gestao", label: "Gestão Vendedores" },
  { key: "demandas", label: "Demandas" },
  { key: "filiais", label: "Filiais" },
  { key: "agenda", label: "Agenda" },
  { key: "contratos", label: "Contratos" },
  { key: "configuracoes", label: "Configurações" },
] as const;

export type ClientModuleKey = (typeof CLIENT_MODULES)[number]["key"];

// PDV sub-modules (each maps to a tab inside PDV)
// Estoque, Compras e Armazéns foram migrados para Gestão de Armazém
export const PDV_SUBMODULES = [
  { key: "pdv_vendas", label: "Vendas" },
  { key: "pdv_clientes", label: "Clientes" },
  { key: "pdv_entregas", label: "Entregas" },
  { key: "pdv_vendedores", label: "Vendedores" },
  { key: "pdv_analytics", label: "Índices" },
  { key: "pdv_configuracoes", label: "Configurações" },
  { key: "pdv_historico", label: "Histórico" },
  { key: "pdv_pedidos_site", label: "Pedidos do Site" },
  { key: "pdv_filiais", label: "Filiais" },
  { key: "pdv_cotacoes", label: "Cotações" },
  // Permissões finas de venda/cotação
  { key: "pdv_ver_custo", label: "Visualizar custo" },
  { key: "pdv_editar_preco", label: "Editar preço de venda" },
  { key: "pdv_conceder_desconto", label: "Conceder desconto" },
  { key: "pdv_vender_abaixo_minimo", label: "Vender abaixo do preço mínimo" },
  { key: "pdv_vender_abaixo_custo", label: "Vender abaixo do custo" },
  { key: "pdv_cotacao_criar", label: "Criar cotação" },
  { key: "pdv_cotacao_editar_outros", label: "Editar cotação de outro vendedor" },
  { key: "pdv_cotacao_ver_todas", label: "Visualizar todas as cotações" },
  { key: "pdv_cotacao_converter", label: "Converter cotação em venda" },
  { key: "pdv_cotacao_cancelar", label: "Cancelar cotação" },
  { key: "pdv_cotacao_reabrir", label: "Reabrir cotação" },
  { key: "pdv_cotacao_pdf", label: "Gerar PDF da cotação" },
  { key: "pdv_cotacao_enviar", label: "Enviar cotação" },
  { key: "pdv_cotacao_historico", label: "Visualizar histórico da cotação" },
] as const;


export type PdvSubmoduleKey = (typeof PDV_SUBMODULES)[number]["key"];

/** All PDV sub-module keys for convenience */
export const ALL_PDV_SUBMODULE_KEYS: PdvSubmoduleKey[] = PDV_SUBMODULES.map(s => s.key);

// Gestão de Armazém sub-modules (each maps to a tab inside warehouse management)
export const ARMAZEM_SUBMODULES = [
  { key: "armazem_overview", label: "Visão Geral" },
  { key: "armazem_estoque", label: "Estoque" },
  { key: "armazem_compras", label: "Compras" },
  { key: "armazem_armazens", label: "Armazéns" },
  { key: "armazem_expedicao", label: "Expedição" },
  { key: "armazem_pendentes", label: "Pendentes" },
  { key: "armazem_transito", label: "Em Trânsito" },
  { key: "armazem_entregues", label: "Entregues" },
  { key: "armazem_avarias", label: "Avarias" },
] as const;

export type ArmazemSubmoduleKey = (typeof ARMAZEM_SUBMODULES)[number]["key"];

/** All Armazém sub-module keys for convenience */
export const ALL_ARMAZEM_SUBMODULE_KEYS: ArmazemSubmoduleKey[] = ARMAZEM_SUBMODULES.map(s => s.key);

// Financeiro sub-modules (each maps to a tab inside Financeiro)
export const FINANCEIRO_SUBMODULES = [
  { key: "financeiro_resumo", label: "Resumo" },
  { key: "financeiro_producao", label: "Produção" },
  { key: "financeiro_pendencias", label: "Pendências" },
  { key: "financeiro_contas_a_pagar", label: "Contas a Pagar" },
  { key: "financeiro_despesas_fixas", label: "Despesas Fixas" },
  { key: "financeiro_pedidos_site", label: "Pedidos / Emissão NF" },
  { key: "financeiro_emissao_nfe", label: "Emitir NF-e" },
  { key: "financeiro_investimentos", label: "Investimentos" },
  { key: "financeiro_solicitacoes_nfe", label: "Solicitações de NF" },
  { key: "financeiro_notas_fiscais", label: "Notas Fiscais" },
  { key: "financeiro_contas_a_receber", label: "Contas a Receber" },
  { key: "financeiro_configuracoes", label: "Configurações Financeiras" },
] as const;

export type FinanceiroSubmoduleKey = (typeof FINANCEIRO_SUBMODULES)[number]["key"];

/** All Financeiro sub-module keys for convenience */
export const ALL_FINANCEIRO_SUBMODULE_KEYS: FinanceiroSubmoduleKey[] = FINANCEIRO_SUBMODULES.map(s => s.key);

// Estoque tab-level sub-modules (tabs inside armazem_estoque)
export const ESTOQUE_TAB_SUBMODULES = [
  { key: "estoque_produtos", label: "Produtos" },
  { key: "estoque_movimentacoes", label: "Movimentações" },
  { key: "estoque_kits", label: "Kits" },
  { key: "estoque_emprestimos", label: "Empréstimos" },
  { key: "estoque_avarias", label: "Avarias" },
  { key: "estoque_atividades", label: "Atividades" },
  { key: "estoque_configuracoes", label: "Configurações" },
] as const;

export type EstoqueTabKey = (typeof ESTOQUE_TAB_SUBMODULES)[number]["key"];

/** All Estoque tab keys for convenience */
export const ALL_ESTOQUE_TAB_KEYS: EstoqueTabKey[] = ESTOQUE_TAB_SUBMODULES.map(s => s.key);

// RH sub-modules (each maps to a tab inside RH)
export const RH_SUBMODULES = [
  { key: "rh_dashboard", label: "Dashboard" },
  { key: "rh_lista", label: "Lista de Funcionários" },
  { key: "rh_metas", label: "Metas" },
  { key: "rh_adiantamentos", label: "Adiantamentos" },
  { key: "rh_contratos", label: "Contratos" },
  { key: "rh_salarios", label: "Salários" },
  { key: "rh_folha_recibos", label: "Folha e Recibos" },
  { key: "rh_rescisao", label: "Cálculo de Rescisão" },
] as const;


export type RhSubmoduleKey = (typeof RH_SUBMODULES)[number]["key"];

/** All RH sub-module keys for convenience */
export const ALL_RH_SUBMODULE_KEYS: RhSubmoduleKey[] = RH_SUBMODULES.map(s => s.key);

// Site sub-modules — each represents an independent solution the platform will offer.
// Some are already implemented, others are placeholders reserved for future development.
// The architecture is designed so each submodule can evolve independently.
export const SITE_SUBMODULES = [
  { key: "site_institucional", label: "Site Institucional", icon: "🌐", implemented: true },
  { key: "site_ecommerce", label: "E-commerce", icon: "🛒", implemented: true },
  { key: "site_food", label: "Food (Restaurantes, Delivery)", icon: "🍔", implemented: true },
  { key: "site_agendamento", label: "Agendamento (Clínicas, Salões)", icon: "📅", implemented: true },
  { key: "site_landing", label: "Landing Page", icon: "📱", implemented: true },
  { key: "site_linkbio", label: "Link na Bio", icon: "💬", implemented: true },
  { key: "site_portfolio", label: "Portfólio", icon: "🎨", implemented: true },
  { key: "site_cardapio", label: "Cardápio Digital", icon: "📖", implemented: true },
  { key: "site_catalogo", label: "Catálogo Digital", icon: "📦", implemented: true },
  { key: "site_blog", label: "Blog", icon: "📰", implemented: true },
  { key: "site_lavajato", label: "Lava-Jato", icon: "🚿", implemented: true },
  { key: "site_hotelaria", label: "Hotelaria (Hotéis, Pousadas)", icon: "🏨", implemented: false },
  { key: "site_educacao", label: "Educação (Escolas, EAD)", icon: "🎓", implemented: false },
  { key: "site_academia", label: "Academia", icon: "🏋️", implemented: false },
  { key: "site_locacao", label: "Locação (Veículos, Máquinas)", icon: "🚗", implemented: false },
  { key: "site_imobiliaria", label: "Imobiliária", icon: "🏠", implemented: false },
  { key: "site_marketplace", label: "Marketplace", icon: "💼", implemented: false },
  { key: "site_eventos", label: "Eventos (Ingressos)", icon: "🎟️", implemented: false },
  { key: "site_assinaturas", label: "Assinaturas (Clubes, SaaS)", icon: "💳", implemented: false },
] as const;

export type SiteSubmoduleKey = (typeof SITE_SUBMODULES)[number]["key"];

/** All Site sub-module keys for convenience */
export const ALL_SITE_SUBMODULE_KEYS: SiteSubmoduleKey[] = SITE_SUBMODULES.map(s => s.key);

// Structured cargo definitions with descriptions and default module access
export interface CargoDefinition {
  id: string;
  label: string;
  description: string;
  role_cliente: "cliente_admin" | "cliente_colaborador" | "cliente_pdv" | "cliente_rh";
  /** null = full access (admin), otherwise array of module keys */
  defaultModules: string[] | null;
}

export const ALL_CLIENT_MODULE_KEYS: string[] = CLIENT_MODULES.map(m => m.key);

export const CLIENT_CARGOS: CargoDefinition[] = [
  {
    id: "socio",
    label: "Sócio",
    description: "Acesso total ao portal. Visualiza e gerencia todas as áreas incluindo financeiro, fiscal, documentos e PDV.",
    role_cliente: "cliente_admin",
    defaultModules: [...ALL_CLIENT_MODULE_KEYS, ...ALL_PDV_SUBMODULE_KEYS, ...ALL_ARMAZEM_SUBMODULE_KEYS, ...ALL_ESTOQUE_TAB_KEYS, ...ALL_FINANCEIRO_SUBMODULE_KEYS, ...ALL_RH_SUBMODULE_KEYS],
  },
  {
    id: "administrador",
    label: "Administrador",
    description: "Acesso completo ao portal, incluindo gestão de funcionários, financeiro e todas as operações da empresa.",
    role_cliente: "cliente_admin",
    defaultModules: [...ALL_CLIENT_MODULE_KEYS, ...ALL_PDV_SUBMODULE_KEYS, ...ALL_ARMAZEM_SUBMODULE_KEYS, ...ALL_ESTOQUE_TAB_KEYS, ...ALL_FINANCEIRO_SUBMODULE_KEYS, ...ALL_RH_SUBMODULE_KEYS],
  },
  {
    id: "vendedor",
    label: "Vendedor",
    description: "Responsável por vendas no PDV. Acessa o ponto de venda e clientes. Não acessa financeiro, estoque ou documentos fiscais.",
    role_cliente: "cliente_pdv",
    defaultModules: ["pdv", "pdv_vendas", "pdv_clientes", "pdv_historico", "cadastro", "demandas"],
  },
  {
    id: "lavador",
    label: "Lavador",
    description: "Operador de lavagem de veículos. Atua na execução de lavagens, etapas e serviços adicionais, com apuração de comissões e diárias.",
    role_cliente: "cliente_pdv",
    defaultModules: ["lavajato"],
  },
  {
    id: "pos_venda",
    label: "Pós-Venda",
    description: "Responsável pelo atendimento pós-venda. Acessa solicitações, histórico de vendas e documentos. Não realiza vendas diretamente.",
    role_cliente: "cliente_colaborador",
    defaultModules: ["solicitacoes", "cadastro", "documentos", "demandas"],
  },
  {
    id: "operador_logistica",
    label: "Operador de Logística / Estoquista",
    description: "Controle completo de estoque: movimentações, armazéns, compras e entregas. Acessa Gestão de Armazém e PDV para entregas.",
    role_cliente: "cliente_pdv",
    defaultModules: ["pdv", "pdv_entregas", "pdv_historico", "logistica", "cadastro", "demandas", "gestao_armazem", "relatorio_gerencial", ...ALL_ARMAZEM_SUBMODULE_KEYS, ...ALL_ESTOQUE_TAB_KEYS],
  },
  {
    id: "financeiro",
    label: "Financeiro",
    description: "Gestão financeira da empresa. Acessa módulos financeiros, PDV (para conferência de vendas) e documentos.",
    role_cliente: "cliente_colaborador",
    defaultModules: ["financeiro", ...ALL_FINANCEIRO_SUBMODULE_KEYS, "pdv", "pdv_vendas", "pdv_historico", "pdv_analytics", "cadastro", "documentos", "demandas"],
  },
  {
    id: "rh",
    label: "RH",
    description: "Recursos humanos e departamento pessoal. Acesso total aos dados de funcionários, incluindo cadastro, documentos e solicitações internas.",
    role_cliente: "cliente_rh",
    defaultModules: ["cadastro", "documentos", "solicitacoes", "rh", "demandas", ...ALL_RH_SUBMODULE_KEYS],
  },
  {
    id: "gerente_vendas",
    label: "Gerente de Vendas",
    description: "Supervisiona equipe de vendas. Acesso completo ao PDV (vendas, estoque, clientes, relatórios) e visão financeira.",
    role_cliente: "cliente_admin",
    defaultModules: ["pdv", ...ALL_PDV_SUBMODULE_KEYS, "financeiro", ...ALL_FINANCEIRO_SUBMODULE_KEYS, "logistica", "cadastro", "configuracoes", "vendedores_gestao", "demandas", "gestao_pedidos", "gestao_armazem", "relatorio_gerencial", ...ALL_ARMAZEM_SUBMODULE_KEYS, ...ALL_ESTOQUE_TAB_KEYS],
  },
  {
    id: "engenheiro_solucoes",
    label: "Engenheiro de Soluções",
    description: "Suporte técnico e pré-venda. Acessa documentos técnicos, solicitações e cadastro de clientes.",
    role_cliente: "cliente_colaborador",
    defaultModules: ["cadastro", "documentos", "solicitacoes", "demandas"],
  },
  {
    id: "gerente_operacoes",
    label: "Gerente de Operações",
    description: "Responsável pela operação geral. Acessa financeiro, PDV completo, estoque, documentos e processos.",
    role_cliente: "cliente_admin",
    defaultModules: ["pdv", ...ALL_PDV_SUBMODULE_KEYS, "financeiro", ...ALL_FINANCEIRO_SUBMODULE_KEYS, "logistica", "cadastro", "documentos", "processos", "rh", "configuracoes", "demandas", "gestao_pedidos", "gestao_armazem", "relatorio_gerencial", ...ALL_ARMAZEM_SUBMODULE_KEYS, ...ALL_ESTOQUE_TAB_KEYS, ...ALL_RH_SUBMODULE_KEYS],
  },
  {
    id: "coordenador_marketing",
    label: "Coordenador(a) de Marketing",
    description: "Coordena estratégias de marketing. Acessa cadastro, documentos e solicitações para campanhas.",
    role_cliente: "cliente_colaborador",
    defaultModules: ["cadastro", "documentos", "solicitacoes", "demandas"],
  },
  {
    id: "auxiliar_marketing",
    label: "Auxiliar de Marketing",
    description: "Apoia a equipe de marketing. Acessa documentos e solicitações de forma limitada.",
    role_cliente: "cliente_colaborador",
    defaultModules: ["cadastro", "documentos", "solicitacoes", "demandas"],
  },
];
// Map legacy funcao values to structured cargo IDs
const LEGACY_FUNCAO_MAP: Record<string, string> = {
  funcionario_pdv: "vendedor",
  funcionario: "pos_venda",
  socio_administrador: "administrador",
};

export function getCargoById(id: string): CargoDefinition | undefined {
  const resolved = LEGACY_FUNCAO_MAP[id] || id;
  return CLIENT_CARGOS.find((c) => c.id === resolved);
}

export const normalizeClientModuleKey = (key: unknown): string =>
  String(key ?? "")
    .trim()
    .toLowerCase();

export const normalizeClientModules = (modules?: unknown[] | null): string[] | null => {
  if (!Array.isArray(modules)) return null;
  return Array.from(
    new Set(
      modules
        .map(normalizeClientModuleKey)
        .filter(Boolean)
    )
  );
};

const FULL_CLIENT_MODULES = [
  ...ALL_CLIENT_MODULE_KEYS,
  ...ALL_PDV_SUBMODULE_KEYS,
  ...ALL_ARMAZEM_SUBMODULE_KEYS,
  ...ALL_ESTOQUE_TAB_KEYS,
  ...ALL_FINANCEIRO_SUBMODULE_KEYS,
  ...ALL_RH_SUBMODULE_KEYS,
  "rh_rescisao",
];


const CLIENT_ROLE_DEFAULT_MODULES: Record<string, string[] | null> = {
  cliente_admin: null,
  cliente_gestor: FULL_CLIENT_MODULES,
  cliente_financeiro: [
    "cadastro",
    "documentos",
    "solicitacoes",
    "demandas",
    "financeiro",
    ...ALL_FINANCEIRO_SUBMODULE_KEYS,
  ],
  cliente_rh: ["cadastro", "documentos", "solicitacoes", "demandas", "rh", ...ALL_RH_SUBMODULE_KEYS, "rh_rescisao"],
  cliente_pdv: ["cadastro", "demandas", "pdv", ...ALL_PDV_SUBMODULE_KEYS],
  cliente_readonly: [
    "cadastro",
    "impostos",
    "declaracoes",
    "documentos",
    "solicitacoes",
    "processos",
    "financeiro",
    "financeiro_resumo",
    "financeiro_pendencias",
    "demandas",
  ],
};

export const getClientRoleDefaultModules = (
  roleCliente?: string | null,
  authRoles: string[] = []
): string[] | null | undefined => {
  const roleCandidates = new Set([roleCliente, ...authRoles]
    .map(normalizeClientModuleKey)
    .filter((role) => role.startsWith("cliente_")));

  if (roleCandidates.has("cliente_admin")) return null;

  const rolePriority = ["cliente_gestor", "cliente_financeiro", "cliente_rh", "cliente_pdv", "cliente_readonly"];
  const roleWithDefaults = rolePriority.find((role) => roleCandidates.has(role));
  return roleWithDefaults ? CLIENT_ROLE_DEFAULT_MODULES[roleWithDefaults] : undefined;
};

const MODULE_ALIASES: Record<string, string[]> = {
  cliente_financeiro: ["financeiro", ...ALL_FINANCEIRO_SUBMODULE_KEYS],
  financeiro_contas: ["financeiro_contas_a_pagar"],
  fin_dashboard: ["financeiro_resumo"],
  fin_transacoes: ["financeiro_resumo"],
  fin_producao: ["financeiro_producao"],
  fin_pendencias: ["financeiro_pendencias"],
  fin_contas: ["financeiro_contas_a_pagar"],
  fin_despesas_fixas: ["financeiro_despesas_fixas"],
  fin_pedidos_site: ["financeiro_pedidos_site"],
  fin_emissao_nfe: ["financeiro_emissao_nfe"],
  fin_investimentos: ["financeiro_investimentos"],
};

export const expandClientModuleAliases = (modules: string[] | null): string[] | null => {
  if (modules === null) return null;
  const expanded = new Set<string>();

  modules.forEach((module) => {
    const normalized = normalizeClientModuleKey(module);
    if (!normalized) return;
    expanded.add(normalized);
    MODULE_ALIASES[normalized]?.forEach((alias) => expanded.add(alias));
  });

  return Array.from(expanded);
};
