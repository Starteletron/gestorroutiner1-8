// Catálogos fiscais — nenhum código tributário fica hardcoded em componentes React.

export const UFS = [
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG",
  "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
  "EX",
] as const;

export type Uf = (typeof UFS)[number];

export const UF_LABELS: Record<string, string> = {
  AC: "Acre", AL: "Alagoas", AP: "Amapá", AM: "Amazonas", BA: "Bahia",
  CE: "Ceará", DF: "Distrito Federal", ES: "Espírito Santo", GO: "Goiás",
  MA: "Maranhão", MT: "Mato Grosso", MS: "Mato Grosso do Sul", MG: "Minas Gerais",
  PA: "Pará", PB: "Paraíba", PR: "Paraná", PE: "Pernambuco", PI: "Piauí",
  RJ: "Rio de Janeiro", RN: "Rio Grande do Norte", RS: "Rio Grande do Sul",
  RO: "Rondônia", RR: "Roraima", SC: "Santa Catarina", SP: "São Paulo",
  SE: "Sergipe", TO: "Tocantins", EX: "Exterior",
};

export const ACTIVITY_TYPES = [
  { value: "industria", label: "Indústria" },
  { value: "comercio_varejista", label: "Comércio Varejista" },
  { value: "comercio_atacadista", label: "Comércio Atacadista" },
  { value: "servico", label: "Serviço" },
  { value: "construcao_civil", label: "Construção Civil" },
] as const;

export type TaxType =
  | "cfop" | "icms" | "icms_st" | "ipi" | "pis"
  | "cofins" | "difal" | "fcp" | "ibs_cbs" | "ibpt";

export const TAX_TYPES: { value: TaxType; label: string; descricao: string }[] = [
  { value: "cfop", label: "CFOP", descricao: "Código Fiscal de Operações e Prestações" },
  { value: "icms", label: "ICMS", descricao: "Imposto sobre Circulação de Mercadorias" },
  { value: "icms_st", label: "ICMS-ST", descricao: "Substituição Tributária" },
  { value: "ipi", label: "IPI", descricao: "Imposto sobre Produtos Industrializados" },
  { value: "pis", label: "PIS", descricao: "Programa de Integração Social" },
  { value: "cofins", label: "COFINS", descricao: "Contribuição para Financiamento da Seg. Social" },
  { value: "difal", label: "DIFAL", descricao: "Diferencial de Alíquotas" },
  { value: "fcp", label: "FCP", descricao: "Fundo de Combate à Pobreza" },
  { value: "ibs_cbs", label: "IBS / CBS", descricao: "Reforma Tributária" },
  { value: "ibpt", label: "IBPT", descricao: "Tributos aproximados (Lei da Transparência)" },
];

export const TAX_TYPE_LABELS: Record<string, string> = Object.fromEntries(
  TAX_TYPES.map((t) => [t.value, t.label]),
);

export interface CatalogOption {
  value: string;
  label: string;
}

const opt = (value: string, label: string): CatalogOption => ({ value, label: `${value} - ${label}` });

export const CST_ICMS: CatalogOption[] = [
  opt("00", "Tributada integralmente"),
  opt("10", "Tributada e com cobrança do ICMS por substituição tributária"),
  opt("20", "Com redução de base de cálculo"),
  opt("30", "Isenta/não tributada e com cobrança do ICMS por ST"),
  opt("40", "Isenta"),
  opt("41", "Não tributada"),
  opt("50", "Suspensão"),
  opt("51", "Diferimento"),
  opt("60", "ICMS cobrado anteriormente por substituição tributária"),
  opt("70", "Com redução de base de cálculo e cobrança do ICMS por ST"),
  opt("90", "Outras"),
];

export const CSOSN: CatalogOption[] = [
  opt("101", "Tributada pelo Simples Nacional com permissão de crédito"),
  opt("102", "Tributada pelo Simples Nacional sem permissão de crédito"),
  opt("103", "Isenção do ICMS no Simples Nacional para faixa de receita bruta"),
  opt("201", "Tributada com permissão de crédito e com cobrança do ICMS por ST"),
  opt("202", "Tributada sem permissão de crédito e com cobrança do ICMS por ST"),
  opt("203", "Isenção do ICMS para faixa de receita bruta e com cobrança do ICMS por ST"),
  opt("300", "Imune"),
  opt("400", "Não tributada pelo Simples Nacional"),
  opt("500", "ICMS cobrado anteriormente por ST ou por antecipação"),
  opt("900", "Outros"),
];

export const CST_PIS_COFINS: CatalogOption[] = [
  opt("01", "Operação Tributável (base de cálculo = valor da operação alíquota normal (cumulativo/não cumulativo))"),
  opt("02", "Operação Tributável (base de cálculo = valor da operação (alíquota diferenciada))"),
  opt("03", "Operação Tributável (base de cálculo = quantidade vendida x alíquota por unidade de produto)"),
  opt("04", "Operação Tributável (tributação monofásica (alíquota zero))"),
  opt("05", "Operação Tributável (Substituição Tributária)"),
  opt("06", "Operação Tributável (alíquota zero)"),
  opt("07", "Operação Isenta da Contribuição"),
  opt("08", "Operação Sem Incidência da Contribuição"),
  opt("09", "Operação com Suspensão da Contribuição"),
  opt("49", "Outras Operações de Saída"),
  opt("50", "Operação com Direito a Crédito - Vinculada Exclusivamente a Receita Tributada no Mercado Interno"),
  opt("51", "Operação com Direito a Crédito - Vinculada Exclusivamente a Receita Não Tributada no Mercado Interno"),
  opt("52", "Operação com Direito a Crédito Vinculada Exclusivamente a Receita de Exportação"),
  opt("53", "Operação com Direito a Crédito - Vinculada a Receitas Tributadas e Não-Tributadas no Mercado Interno"),
  opt("54", "Operação com Direito a Crédito - Vinculada a Receitas Tributadas no Mercado Interno e de Exportação"),
  opt("55", "Operação com Direito a Crédito - Vinculada a Receitas Não-Tributadas no Mercado Interno e de Exportação"),
  opt("56", "Operação com Direito a Crédito - Vinculada a Receitas Tributadas e Não-Tributadas no Mercado Interno e de Exportação"),
  opt("60", "Crédito Presumido - Operação de Aquisição Vinculada Exclusivamente a Receita Tributada no Mercado Interno"),
  opt("61", "Crédito Presumido - Operação de Aquisição Vinculada Exclusivamente a Receita Não-Tributada no Mercado Interno"),
  opt("62", "Crédito Presumido - Operação de Aquisição Vinculada Exclusivamente a Receita de Exportação"),
  opt("63", "Crédito Presumido - Operação de Aquisição Vinculada a Receitas Tributadas e Não-Tributadas no Mercado Interno"),
  opt("64", "Crédito Presumido - Operação de Aquisição Vinculada a Receitas Tributadas no Mercado Interno e de Exportação"),
  opt("65", "Crédito Presumido - Operação de Aquisição Vinculada a Receitas Não-Tributadas no Mercado Interno e de Exportação"),
  opt("66", "Crédito Presumido - Operação de Aquisição Vinculada a Receitas Tributadas e Não-Tributadas no Mercado Interno e de Exportação"),
  opt("67", "Crédito Presumido - Outras Operações"),
  opt("70", "Operação de Aquisição sem Direito a Crédito"),
  opt("71", "Operação de Aquisição com Isenção"),
  opt("72", "Operação de Aquisição com Suspensão"),
  opt("73", "Operação de Aquisição a Alíquota Zero"),
  opt("74", "Operação de Aquisição sem Incidência da Contribuição"),
  opt("75", "Operação de Aquisição por Substituição Tributária"),
  opt("98", "Outras Operações de Entrada"),
  opt("99", "Outras Operações"),
];

export const CST_IPI: CatalogOption[] = [
  opt("00", "Entrada com recuperação de crédito"),
  opt("49", "Outras entradas"),
  opt("50", "Saída tributada"),
  opt("51", "Saída tributável com alíquota zero"),
  opt("52", "Saída isenta"),
  opt("53", "Saída não tributada"),
  opt("54", "Saída imune"),
  opt("55", "Saída com suspensão"),
  opt("99", "Outras saídas"),
];

export const MODALIDADE_BC_ICMS: CatalogOption[] = [
  opt("0", "Margem Valor Agregado (%)"),
  opt("1", "Pauta (valor)"),
  opt("2", "Preço tabelado máximo (valor)"),
  opt("3", "Valor da operação"),
];

export const MODALIDADE_BC_ST: CatalogOption[] = [
  opt("0", "Preço tabelado ou máximo sugerido"),
  opt("1", "Lista negativa (valor)"),
  opt("2", "Lista positiva (valor)"),
  opt("3", "Lista neutra (valor)"),
  opt("4", "Margem Valor Agregado (%)"),
  opt("5", "Pauta (valor)"),
];

export const ORIGEM_MERCADORIA: CatalogOption[] = [
  opt("0", "Nacional, exceto as indicadas nos códigos 3 a 5"),
  opt("1", "Estrangeira - importação direta"),
  opt("2", "Estrangeira - adquirida no mercado interno"),
  opt("3", "Nacional com conteúdo de importação superior a 40%"),
  opt("4", "Nacional com processos produtivos básicos"),
  opt("5", "Nacional com conteúdo de importação inferior ou igual a 40%"),
  opt("6", "Estrangeira - importação direta sem similar nacional"),
  opt("7", "Estrangeira - adquirida no mercado interno sem similar nacional"),
  opt("8", "Nacional com conteúdo de importação superior a 70%"),
];

export const MOTIVO_DESONERACAO: CatalogOption[] = [
  opt("1", "Táxi"),
  opt("3", "Produtor agropecuário"),
  opt("4", "Frotista/locadora"),
  opt("5", "Diplomático/consular"),
  opt("6", "Utilitários da Amazônia Ocidental e Áreas de Livre Comércio"),
  opt("7", "SUFRAMA"),
  opt("8", "Venda a órgão público"),
  opt("9", "Outros"),
  opt("12", "Fomento agropecuário"),
];

export const TIPO_OPERACAO_COLUNAS = [
  { key: "venda", label: "Venda / Revenda" },
  { key: "consumidor_contribuinte", label: "Consumidor Final Contribuinte" },
  { key: "consumidor_nao_contribuinte", label: "Consumidor Final Não Contribuinte" },
] as const;

export type OperacaoColuna = (typeof TIPO_OPERACAO_COLUNAS)[number]["key"];

/** Naturezas de operação usadas na NF-e (descrição impressa na nota). */
export const NATUREZAS_OPERACAO: CatalogOption[] = [
  { value: "Venda de mercadoria", label: "Venda de mercadoria" },
  { value: "Venda para consumidor final", label: "Venda para consumidor final" },
  { value: "Bonificação", label: "Bonificação" },
  { value: "Doação / Brinde", label: "Doação / Brinde" },
  { value: "Amostra grátis", label: "Amostra grátis" },
  { value: "Remessa em consignação", label: "Remessa em consignação" },
  { value: "Retorno de consignação", label: "Retorno de consignação" },
  { value: "Venda de mercadoria em consignação", label: "Venda de mercadoria em consignação" },
  { value: "Devolução de venda", label: "Devolução de venda" },
  { value: "Devolução de compra", label: "Devolução de compra" },
  { value: "Remessa para conserto", label: "Remessa para conserto" },
  { value: "Retorno de conserto", label: "Retorno de conserto" },
  { value: "Remessa para industrialização", label: "Remessa para industrialização" },
  { value: "Retorno de industrialização", label: "Retorno de industrialização" },
  { value: "Transferência entre filiais", label: "Transferência entre filiais" },
  { value: "Simples remessa", label: "Simples remessa" },
  { value: "Comodato / Locação", label: "Comodato / Locação" },
  { value: "Demonstração", label: "Demonstração" },
  { value: "Retorno de demonstração", label: "Retorno de demonstração" },
  { value: "Exportação", label: "Exportação" },
];

/** Finalidade de emissão da NF-e. */
export const FINALIDADES_NFE: CatalogOption[] = [
  { value: "normal", label: "Normal" },
  { value: "complementary", label: "Complementar" },
  { value: "adjustment", label: "Ajuste" },
  { value: "devolution", label: "Devolução" },
];

export const FINALIDADE_LABELS: Record<string, string> = Object.fromEntries(
  FINALIDADES_NFE.map((f) => [f.value, f.label]),
);

/** CFOPs de saída mais usados. O valor salvo é sempre o número; a descrição aparece só na lista. */
export const CFOPS: CatalogOption[] = [
  opt("5101", "Venda de produção do estabelecimento"),
  opt("5102", "Venda de mercadoria adquirida ou recebida de terceiros"),
  opt("5103", "Venda de produção do estabelecimento, remetida anteriormente por conta e ordem do adquirente"),
  opt("5104", "Venda de mercadoria adquirida ou recebida de terceiros, remetida anteriormente por conta e ordem do adquirente"),
  opt("5109", "Venda de produção do estabelecimento, que não tenha sido objeto de industrialização"),
  opt("5110", "Venda de mercadoria adquirida ou recebida de terceiros, que não tenha sido objeto de industrialização"),
  opt("5403", "Venda de mercadoria adquirida ou recebida de terceiros em operação com substituição tributária"),
  opt("5405", "Venda de mercadoria sujeita ao ICMS-ST cujo imposto já foi retido anteriormente"),
  opt("5556", "Venda de bem do ativo imobilizado"),
  opt("5915", "Venda em bonificação, doação ou brinde"),
  opt("5916", "Retorno de mercadoria recebida em bonificação, doação ou brinde"),
  opt("5920", "Lançamento referente a simples faturamento"),
  opt("5922", "Lançamento efetuado a título de baixa de estoque"),
  opt("5949", "Outra saída de mercadoria não especificada"),
  opt("6101", "Venda de produção do estabelecimento — interestadual"),
  opt("6102", "Venda de mercadoria adquirida ou recebida de terceiros — interestadual"),
  opt("6109", "Venda de produção do estabelecimento que não tenha sido objeto de industrialização — interestadual"),
  opt("6110", "Venda de mercadoria adquirida ou recebida de terceiros que não tenha sido objeto de industrialização — interestadual"),
  opt("6403", "Venda de mercadoria em operação com substituição tributária — interestadual"),
  opt("6404", "Venda de mercadoria sujeita ao ICMS-ST cujo imposto já foi retido — interestadual"),
  opt("6949", "Outra saída de mercadoria não especificada — interestadual"),
  opt("5201", "Devolução de venda de produção do estabelecimento"),
  opt("5202", "Devolução de venda de mercadoria adquirida ou recebida de terceiros"),
  opt("6201", "Devolução de venda de produção do estabelecimento — interestadual"),
  opt("6202", "Devolução de venda de mercadoria adquirida ou recebida de terceiros — interestadual"),
  opt("5911", "Remessa em consignação"),
  opt("5913", "Retorno de mercadoria recebida em consignação"),
  opt("5917", "Venda de produção do estabelecimento em venda a ordem"),
  opt("5918", "Venda de mercadoria adquirida ou recebida de terceiros em venda a ordem"),
  opt("5926", "Lançamento efetuado a título de remessa industrialização"),
  opt("1202", "Devolução de mercadoria recebida de terceiros"),
  opt("2202", "Devolução de mercadoria recebida de terceiros — interestadual"),
];

/** Mapeia descrições oficiais para o código CFOP (usado para corrigir valores salvos como texto). */
const CFOP_LABEL_TO_CODE: Record<string, string> = Object.fromEntries(
  CFOPS.map((c) => [c.label.replace(/^\d+\s*-\s*/, "").toLowerCase(), c.value]),
);

/**
 * Normaliza um CFOP salvo para o código numérico de 4 dígitos.
 * Aceita números (com ou sem formatação). Se for texto, tenta reconhecer a
 * descrição oficial; caso contrário devolve null.
 */
export function normalizeCfop(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const raw = String(value).trim();
  if (!raw) return null;
  if (/^\d{4}$/.test(raw)) return raw;
  const digits = raw.replace(/\D/g, "");
  if (/^\d{4}$/.test(digits)) return digits;
  return CFOP_LABEL_TO_CODE[raw.trim().toLowerCase()] ?? null;
}
