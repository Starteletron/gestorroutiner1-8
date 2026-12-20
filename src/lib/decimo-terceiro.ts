/**
 * Regras do 13º salário no Departamento Pessoal.
 *
 * - Modalidade por empresa: duas parcelas (novembro/dezembro) ou pagamento integral.
 * - As tarefas seguem o mesmo padrão das demais tarefas do DP (competence_tasks),
 *   com títulos próprios para folha, comprovantes e recibos individuais.
 * - Os valores por colaborador vêm da tabela `decimo_terceiro_colaboradores`
 *   (preenchidos pelo escritório a partir da folha), nunca calculados aqui.
 */

export type DecimoModalidade = "duas_parcelas" | "integral";
export type DecimoParcela = "primeira" | "segunda" | "integral";

export interface DecimoConfig {
  company_id: string;
  modalidade: DecimoModalidade;
  mes_pagamento_integral: number;
  ativo: boolean;
}

export const DEFAULT_DECIMO_CONFIG: Omit<DecimoConfig, "company_id"> = {
  modalidade: "duas_parcelas",
  mes_pagamento_integral: 12,
  ativo: true,
};

export interface DecimoColaboradorRow {
  id?: string;
  company_id: string;
  ano: number;
  employee_id: string;
  valor_primeira_parcela: number | null;
  valor_segunda_parcela: number | null;
  valor_integral: number | null;
  situacao_pagamento: "pendente" | "pago";
  observacao?: string | null;
}

export interface DecimoTaskDef {
  id: string;
  parcela: DecimoParcela;
  label: string;
  description: string;
  /** Data limite (yyyy-mm-dd) usada como prazo da tarefa em competence_tasks */
  prazo: string;
  folhaLabel: string;
  comprovantesLabel: string;
  reciboLabel: (nome: string) => string;
}

export const DECIMO_PARCELA_LABELS: Record<DecimoParcela, string> = {
  primeira: "13º salário — primeira parcela",
  segunda: "13º salário — segunda parcela",
  integral: "13º salário — pagamento integral",
};

export const DECIMO_MODALIDADE_LABELS: Record<DecimoModalidade, string> = {
  duas_parcelas: "Duas parcelas (novembro e dezembro)",
  integral: "Pagamento integral (parcela única)",
};

export function buildDecimoTask(parcela: DecimoParcela, ano: number, mes?: number): DecimoTaskDef {
  const label = DECIMO_PARCELA_LABELS[parcela];
  const prazo =
    parcela === "primeira" || (parcela === "integral" && mes === 11)
      ? `${ano}-11-30`
      : `${ano}-12-20`;
  const description =
    parcela === "primeira"
      ? "Anexe a folha da 1ª parcela, os recibos individuais e os comprovantes de pagamento (prazo legal: 30/11)."
      : parcela === "segunda"
        ? "Anexe a folha da 2ª parcela, os recibos individuais e os comprovantes de pagamento (prazo legal: 20/12)."
        : "Anexe a folha integral, os recibos individuais e os comprovantes de pagamento (prazo legal: 20/12).";
  return {
    id: `decimo_${parcela}`,
    parcela,
    label,
    description,
    prazo,
    folhaLabel: `${label} — Folha`,
    comprovantesLabel: `${label} — Comprovantes`,
    reciboLabel: (nome: string) => `${label} — Recibo - ${nome}`,
  };
}

/**
 * Tarefas de 13º que devem aparecer na competência informada (yyyy-mm).
 * - Duas parcelas: 1ª em novembro, 2ª em dezembro.
 * - Integral: apenas no mês configurado (padrão dezembro), sem duplicar parcelas.
 */
export function getDecimoTasksForMonth(anoMes: string, config: DecimoConfig): DecimoTaskDef[] {
  if (!anoMes || !config?.ativo) return [];
  const [yearStr, monthStr] = anoMes.split("-");
  const ano = Number(yearStr);
  const mes = Number(monthStr);
  if (!ano || !mes) return [];

  if (config.modalidade === "integral") {
    const mesIntegral = Number(config.mes_pagamento_integral) || 12;
    return mes === mesIntegral ? [buildDecimoTask("integral", ano, mes)] : [];
  }
  if (mes === 11) return [buildDecimoTask("primeira", ano, mes)];
  if (mes === 12) return [buildDecimoTask("segunda", ano, mes)];
  return [];
}

export function formatBRL(value?: number | null): string {
  if (value == null || Number.isNaN(Number(value))) return "—";
  return Number(value).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

/** Converte texto digitado ("1.234,56" ou "1234.56") em número. Vazio -> null. */
export function parseMoneyInput(raw: string): number | null {
  const text = (raw || "").trim();
  if (!text) return null;
  const normalized = text.includes(",")
    ? text.replace(/\./g, "").replace(",", ".")
    : text;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

export function moneyToInput(value?: number | null): string {
  if (value == null || Number.isNaN(Number(value))) return "";
  return Number(value).toFixed(2).replace(".", ",");
}
