export interface ContractService {
  contract_id: string;
  service_catalog_id: string | null;
}

/** Only exact catalog matches qualify; names, clients and prices are not proof. */
export function contractForServices(
  serviceIds: (string | null | undefined)[],
  contractItems: ContractService[],
): string | null {
  if (!serviceIds.length || serviceIds.some((id) => !id)) return null;
  const candidates = [...new Set(contractItems.map((item) => item.contract_id))]
    .filter((contractId) => serviceIds.every((id) => contractItems.some(
      (item) => item.contract_id === contractId && item.service_catalog_id === id,
    )));
  return candidates.length === 1 ? candidates[0] : null;
}