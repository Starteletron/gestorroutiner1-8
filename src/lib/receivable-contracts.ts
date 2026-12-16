export interface ContractService {
  contract_id: string;
  service_catalog_id: string | null;
}

// Owner-confirmed legacy membership; display-only, not a contract pricing item.
const confirmedLegacyServices = [{
  company_id: "38620135-9369-4fe4-a1bd-6ad047ccfee7",
  contract_id: "aa83cea3-fdb4-433b-affe-d07f6abb858a",
  service_catalog_id: "458b7af8-bc01-4633-a256-62513d29e295",
}];

export function confirmedContractServices(contracts: { id: string; company_id: string }[]): ContractService[] {
  return confirmedLegacyServices.filter((item) => contracts.some(
    (contract) => contract.id === item.contract_id && contract.company_id === item.company_id,
  ));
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