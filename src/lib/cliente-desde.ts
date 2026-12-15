/**
 * Regra "Cliente desde": a empresa só gera/cobra obrigações a partir do mês
 * (competência) em que passou a ser cliente. Sem data informada, sempre vale.
 */
export function isClienteAtivoNaCompetencia(
  clienteDesde: string | null | undefined,
  anoMes: string | null | undefined,
): boolean {
  if (!clienteDesde || !anoMes) return true;
  const desdeAnoMes = clienteDesde.slice(0, 7); // yyyy-MM
  return anoMes.slice(0, 7) >= desdeAnoMes;
}
