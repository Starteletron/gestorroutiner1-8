/**
 * Classificação de itens na importação de notas fiscais de compra.
 * Define finalidade da compra, destino automático no sistema e sugestão de categoria financeira.
 */

export type Finalidade =
  | "revenda"
  | "materia_prima"
  | "embalagem"
  | "intermediario"
  | "acabado_terceiros"
  | "uso_consumo"
  | "imobilizado"
  | "peca_manutencao"
  | "material_limpeza"
  | "material_escritorio"
  | "brinde"
  | "bonificacao"
  | "demonstracao"
  | "amostra_gratis"
  | "uso_interno"
  | "despesa_administrativa"
  | "despesa_operacional"
  | "servico"
  | "outra";

export type DestinoGrupo =
  | "estoque_revenda"
  | "materias_primas"
  | "embalagens"
  | "estoque_intermediarios"
  | "estoque_acabados"
  | "uso_consumo"
  | "ativos"
  | "manutencao"
  | "financeiro"
  | "outros";

export interface FinalidadeDef {
  value: Finalidade;
  label: string;
  destino: string;
  grupo: DestinoGrupo;
  /** Categoria financeira sugerida (nome exato do cadastro padrão) */
  categoriaSugerida: string | null;
  /** Gera entrada no estoque comercial (PDV/venda) */
  estoqueComercial: boolean;
  /** Tipo de item aplicado ao produto criado/vinculado */
  tipoItem: string;
  /** Exige centro de custo */
  exigeCentroCusto: boolean;
  /** Exige categoria financeira */
  exigeCategoria: boolean;
}

export const FINALIDADES: FinalidadeDef[] = [
  { value: "revenda", label: "Mercadoria para revenda", destino: "Estoque de mercadorias", grupo: "estoque_revenda", categoriaSugerida: "Compra de mercadorias para revenda", estoqueComercial: true, tipoItem: "revenda", exigeCentroCusto: false, exigeCategoria: true },
  { value: "materia_prima", label: "Matéria-prima", destino: "Gestão de Armazém → Matérias-Primas", grupo: "materias_primas", categoriaSugerida: "Compra de matérias-primas", estoqueComercial: false, tipoItem: "materia_prima", exigeCentroCusto: false, exigeCategoria: true },
  { value: "embalagem", label: "Embalagem", destino: "Gestão de Armazém → Embalagens", grupo: "embalagens", categoriaSugerida: "Compra de embalagens", estoqueComercial: false, tipoItem: "embalagem", exigeCentroCusto: false, exigeCategoria: true },
  { value: "intermediario", label: "Produto intermediário", destino: "Estoque de produtos intermediários", grupo: "estoque_intermediarios", categoriaSugerida: "Compra de matérias-primas", estoqueComercial: false, tipoItem: "intermediario", exigeCentroCusto: false, exigeCategoria: true },
  { value: "acabado_terceiros", label: "Produto acabado adquirido de terceiros", destino: "Estoque de produtos acabados", grupo: "estoque_acabados", categoriaSugerida: "Compra de mercadorias para revenda", estoqueComercial: true, tipoItem: "acabado", exigeCentroCusto: false, exigeCategoria: true },
  { value: "uso_consumo", label: "Material de uso e consumo", destino: "Controle de uso e consumo / despesas", grupo: "uso_consumo", categoriaSugerida: "Material de uso e consumo", estoqueComercial: false, tipoItem: "uso_consumo", exigeCentroCusto: true, exigeCategoria: true },
  { value: "imobilizado", label: "Ativo imobilizado", destino: "Gestão de Ativos", grupo: "ativos", categoriaSugerida: "Aquisição de imobilizado", estoqueComercial: false, tipoItem: "imobilizado", exigeCentroCusto: true, exigeCategoria: true },
  { value: "peca_manutencao", label: "Peça para manutenção", destino: "Manutenção / controle interno", grupo: "manutencao", categoriaSugerida: "Manutenção de máquinas e equipamentos", estoqueComercial: false, tipoItem: "uso_consumo", exigeCentroCusto: true, exigeCategoria: true },
  { value: "material_limpeza", label: "Material de limpeza", destino: "Controle de uso e consumo / despesas", grupo: "uso_consumo", categoriaSugerida: "Material de limpeza", estoqueComercial: false, tipoItem: "uso_consumo", exigeCentroCusto: true, exigeCategoria: true },
  { value: "material_escritorio", label: "Material de escritório", destino: "Controle de uso e consumo / despesas", grupo: "uso_consumo", categoriaSugerida: "Material de escritório", estoqueComercial: false, tipoItem: "uso_consumo", exigeCentroCusto: true, exigeCategoria: true },
  { value: "brinde", label: "Brinde", destino: "Controle de uso e consumo / despesas", grupo: "uso_consumo", categoriaSugerida: "Marketing e publicidade", estoqueComercial: false, tipoItem: "uso_consumo", exigeCentroCusto: true, exigeCategoria: true },
  { value: "bonificacao", label: "Bonificação", destino: "Estoque de mercadorias", grupo: "estoque_revenda", categoriaSugerida: "Compra de mercadorias para revenda", estoqueComercial: true, tipoItem: "revenda", exigeCentroCusto: false, exigeCategoria: true },
  { value: "demonstracao", label: "Demonstração", destino: "Controle interno", grupo: "outros", categoriaSugerida: "Marketing e publicidade", estoqueComercial: false, tipoItem: "uso_consumo", exigeCentroCusto: true, exigeCategoria: true },
  { value: "amostra_gratis", label: "Amostra grátis", destino: "Controle interno", grupo: "outros", categoriaSugerida: "Marketing e publicidade", estoqueComercial: false, tipoItem: "uso_consumo", exigeCentroCusto: true, exigeCategoria: true },
  { value: "uso_interno", label: "Uso interno", destino: "Controle de uso e consumo / despesas", grupo: "uso_consumo", categoriaSugerida: "Material de uso e consumo", estoqueComercial: false, tipoItem: "uso_consumo", exigeCentroCusto: true, exigeCategoria: true },
  { value: "despesa_administrativa", label: "Despesa administrativa", destino: "Financeiro → Despesas administrativas", grupo: "financeiro", categoriaSugerida: "Despesas administrativas", estoqueComercial: false, tipoItem: "despesa", exigeCentroCusto: true, exigeCategoria: true },
  { value: "despesa_operacional", label: "Despesa operacional", destino: "Financeiro → Despesas operacionais", grupo: "financeiro", categoriaSugerida: "Despesas operacionais", estoqueComercial: false, tipoItem: "despesa", exigeCentroCusto: true, exigeCategoria: true },
  { value: "servico", label: "Serviço", destino: "Financeiro", grupo: "financeiro", categoriaSugerida: "Serviços de terceiros", estoqueComercial: false, tipoItem: "servico", exigeCentroCusto: true, exigeCategoria: true },
  { value: "outra", label: "Outra finalidade", destino: "A definir", grupo: "outros", categoriaSugerida: null, estoqueComercial: false, tipoItem: "outros", exigeCentroCusto: false, exigeCategoria: false },
];

export const FINALIDADE_MAP: Record<string, FinalidadeDef> = Object.fromEntries(
  FINALIDADES.map((f) => [f.value, f]),
) as Record<string, FinalidadeDef>;

export const getFinalidade = (v?: string | null): FinalidadeDef | undefined =>
  v ? FINALIDADE_MAP[v] : undefined;

export const finalidadeLabel = (v?: string | null) => getFinalidade(v)?.label ?? "—";
export const destinoDeFinalidade = (v?: string | null) => getFinalidade(v)?.destino ?? "";

/** Tipos de item aplicados ao cadastro do produto */
export const TIPO_ITEM_OPTIONS: { value: string; label: string }[] = [
  { value: "revenda", label: "Revenda" },
  { value: "materia_prima", label: "Matéria-prima" },
  { value: "embalagem", label: "Embalagem" },
  { value: "intermediario", label: "Produto intermediário" },
  { value: "acabado", label: "Produto acabado" },
  { value: "uso_consumo", label: "Uso e consumo" },
  { value: "imobilizado", label: "Ativo imobilizado" },
  { value: "despesa", label: "Despesa" },
  { value: "servico", label: "Serviço" },
  { value: "outros", label: "Outros" },
];

export const TIPO_ITEM_LABELS: Record<string, string> = Object.fromEntries(
  TIPO_ITEM_OPTIONS.map((t) => [t.value, t.label]),
);


/** Agrupamentos usados no resumo antes da conclusão */
export const RESUMO_GRUPOS: { grupo: DestinoGrupo; label: string }[] = [
  { grupo: "estoque_revenda", label: "Estoque para revenda" },
  { grupo: "materias_primas", label: "Matérias-primas" },
  { grupo: "embalagens", label: "Embalagens" },
  { grupo: "estoque_intermediarios", label: "Produtos intermediários" },
  { grupo: "estoque_acabados", label: "Produtos acabados" },
  { grupo: "ativos", label: "Ativo imobilizado" },
  { grupo: "uso_consumo", label: "Uso e consumo" },
  { grupo: "manutencao", label: "Manutenção" },
  { grupo: "financeiro", label: "Despesas e serviços" },
  { grupo: "outros", label: "Outros" },
];

/** Centros de custo sugeridos ao criar o cadastro pela primeira vez */
export const CENTROS_CUSTO_PADRAO = [
  "Administrativo",
  "Financeiro",
  "Comercial",
  "Loja",
  "Armazém",
  "Produção",
  "Logística",
  "Marketing",
  "Manutenção",
  "Tecnologia",
];

export interface ItemClassification {
  finalidade?: Finalidade | "";
  destino?: string;
  costCenterId?: string | null;
  financialCategoryId?: string | null;
  observacoes?: string;
  /** rateio entre centros de custo; vazio = usa costCenterId único */
  rateio?: { costCenterId: string; percentual: number }[];
}

export const emptyClassification = (): ItemClassification => ({
  finalidade: "",
  destino: "",
  costCenterId: null,
  financialCategoryId: null,
  observacoes: "",
  rateio: [],
});

const norm = (s: string) =>
  (s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Chaves de memorização por item da nota */
export const classificationMemoryKeys = (it: { codigo?: string; descricao?: string; ean?: string }, productId?: string | null): string[] => {
  const keys: string[] = [];
  if (productId) keys.push(`p:${productId}`);
  if (it.ean) keys.push(`e:${norm(it.ean)}`);
  if (it.codigo) keys.push(`c:${norm(it.codigo)}`);
  if (it.descricao) keys.push(`d:${norm(it.descricao)}`);
  return keys.filter(Boolean);
};

export interface ClassificationValidationIssue {
  index: number;
  descricao: string;
  motivo: string;
}

export function validateClassifications(
  itens: { descricao: string; valorTotal: number }[],
  classifications: Record<number, ItemClassification>,
): ClassificationValidationIssue[] {
  const issues: ClassificationValidationIssue[] = [];
  itens.forEach((it, i) => {
    const c = classifications[i];
    const def = getFinalidade(c?.finalidade);
    if (!def) {
      issues.push({ index: i, descricao: it.descricao, motivo: "Finalidade da compra não informada" });
      return;
    }
    if (def.exigeCentroCusto && !c?.costCenterId && !(c?.rateio && c.rateio.length > 0)) {
      issues.push({ index: i, descricao: it.descricao, motivo: "Centro de custo obrigatório" });
    }
    if (def.exigeCategoria && !c?.financialCategoryId) {
      issues.push({ index: i, descricao: it.descricao, motivo: "Categoria financeira obrigatória" });
    }
    if (c?.rateio && c.rateio.length > 0) {
      const soma = c.rateio.reduce((s, r) => s + (Number(r.percentual) || 0), 0);
      if (Math.abs(soma - 100) > 0.01) {
        issues.push({ index: i, descricao: it.descricao, motivo: `Rateio soma ${soma.toFixed(2)}% (deve ser 100%)` });
      }
    }
  });
  return issues;
}
