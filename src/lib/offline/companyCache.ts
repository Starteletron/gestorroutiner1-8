/**
 * Cache local (localStorage) do contexto da empresa do PDV.
 *
 * Sem isso, ao abrir o app offline o Supabase não responde, `selectedCompany`
 * fica nulo e nenhuma consulta do PDV (produtos, clientes) é executada.
 */

const KEY = "pdv_company_cache_v1";

export interface CompanyCache {
  userId: string;
  companies: any[];
  selectedCompanyId: string | null;
  memberModules: string[] | null;
  memberWriteModules: string[] | null;
  savedAt: string;
}

export function loadCompanyCache(userId?: string | null): CompanyCache | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CompanyCache;
    if (!parsed?.companies?.length) return null;
    if (userId && parsed.userId !== userId) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveCompanyCache(patch: Partial<CompanyCache> & { userId: string }) {
  try {
    const current = loadCompanyCache(patch.userId);
    const next: CompanyCache = {
      userId: patch.userId,
      companies: patch.companies ?? current?.companies ?? [],
      selectedCompanyId: patch.selectedCompanyId ?? current?.selectedCompanyId ?? null,
      memberModules: patch.memberModules !== undefined ? patch.memberModules : current?.memberModules ?? null,
      memberWriteModules:
        patch.memberWriteModules !== undefined ? patch.memberWriteModules : current?.memberWriteModules ?? null,
      savedAt: new Date().toISOString(),
    };
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage cheio ou indisponível — ignora */
  }
}

export function clearCompanyCache() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
