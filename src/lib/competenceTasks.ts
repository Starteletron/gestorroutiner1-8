/**
 * Vínculo entre os rótulos exibidos nas telas de rotina (DP/Contábil) e as
 * linhas gravadas em `competence_tasks`.
 *
 * O vínculo histórico é feito pelo texto do título, o que quebrou em dois casos:
 *  - tarefas gravadas com os nomes antigos (antes das renomeações);
 *  - tarefas geradas automaticamente no formato "Título - Razão Social".
 *
 * As funções abaixo normalizam os dois casos para que competências passadas
 * abram com o status e os anexos corretos.
 */

/** Nome antigo (normalizado) -> nome atual */
const LEGACY_TITLES: Record<string, string> = {
  "funcionarios": "folha de pagamento",
  "inss patronal": "inss",
  "encargos sociais (inss/fgts)": "relatorio fgts",
  "encargos sociais inss/fgts": "relatorio fgts",
  "esocial - eventos periodicos": "relatorio inss",
  "esocial eventos periodicos": "relatorio inss",
  "demonstrativo fgts": "relatorio fgts",
  "demonstrativo inss": "relatorio inss",
};

/** Minúsculas, sem acentos e sem espaços duplicados. */
export function normalizeTaskTitle(title?: string | null): string {
  return (title || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Remove o sufixo " - Razão Social" usado pelas tarefas geradas automaticamente. */
function stripCompanySuffix(normalizedTitle: string, companyNames: string[]): string {
  for (const name of companyNames) {
    const suffix = ` - ${name}`;
    if (name && normalizedTitle.endsWith(suffix)) {
      return normalizedTitle.slice(0, -suffix.length).trim();
    }
  }
  return normalizedTitle;
}

/** Chave canônica de uma tarefa, já sem sufixo de empresa e com nomes antigos convertidos. */
export function taskKey(title?: string | null, companyNames: string[] = []): string {
  const normalized = normalizeTaskTitle(title);
  const withoutCompany = stripCompanySuffix(
    normalized,
    companyNames.map((n) => normalizeTaskTitle(n)).filter(Boolean),
  );
  return LEGACY_TITLES[withoutCompany] || withoutCompany;
}

/**
 * Localiza a linha de `competence_tasks` correspondente ao rótulo exibido,
 * aceitando títulos antigos e o formato "Título - Razão Social".
 */
export function findTaskByLabel<T extends { titulo?: string | null }>(
  tasks: T[],
  label: string,
  companyNames: string[] = [],
): T | undefined {
  const target = taskKey(label, companyNames);
  if (!target) return undefined;
  // Preferência: correspondência exata do título atual
  const exact = tasks.find((t) => normalizeTaskTitle(t.titulo) === normalizeTaskTitle(label));
  if (exact) return exact;
  return tasks.find((t) => taskKey(t.titulo, companyNames) === target);
}
