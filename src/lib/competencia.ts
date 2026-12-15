/**
 * Competência de referência das guias fiscais.
 *
 * A competência de uma guia é o mês trabalhado pela empresa — normalmente
 * o mês anterior ao vencimento (guia com vencimento 20/08/2026 → competência 07/2026).
 */

/** Retorna "YYYY-MM" do mês anterior ao vencimento informado ("YYYY-MM-DD"). */
export function competenciaFromVencimento(dataVencimento?: string | null): string {
  if (!dataVencimento) return "";
  const [year, month] = dataVencimento.split("-").map(Number);
  if (!year || !month) return "";
  const d = new Date(year, month - 2, 1); // mês anterior
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/**
 * Competência exibida de um registro (guia de imposto ou de parcelamento):
 * prioriza a competência gravada; cai para a competência do fluxo de trabalho.
 */
export function getRecordCompetencia(record: any): string {
  return (
    record?.competencia_ref ||
    record?.competences?.ano_mes ||
    record?.competence?.ano_mes ||
    ""
  );
}
