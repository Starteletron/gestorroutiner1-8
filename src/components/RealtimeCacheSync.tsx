import { useRealtimeCacheSync } from "@/hooks/useRealtimeCacheSync";

/** Componente sem UI: sincroniza o cache global com o Realtime do Supabase. */
export const RealtimeCacheSync = () => {
  useRealtimeCacheSync();
  return null;
};

export default RealtimeCacheSync;
