import { useState, useEffect, useCallback, useRef } from "react";
import { useClient } from "@/contexts/ClientContext";

/**
 * Estado persistente por sessão (sobrevive à troca de abas/rotas dentro da sessão).
 * Usado para manter filtros/buscas ativos ao navegar pelo sistema.
 *
 * Escopo automático por empresa selecionada: filtros aplicados na matriz não vazam
 * para as filiais (e vice-versa). Cada empresa mantém seu próprio conjunto de filtros.
 */
export function usePersistentFilter<T>(key: string, initialValue: T) {
  const { selectedCompany } = useClient();
  const scope = selectedCompany?.id ?? "global";
  const storageKey = `filter:${scope}:${key}`;

  const readValue = (): T => {
    try {
      const raw = sessionStorage.getItem(storageKey);
      if (raw !== null) return JSON.parse(raw) as T;
    } catch {
      /* ignore */
    }
    return initialValue;
  };

  const [value, setValue] = useState<T>(readValue);

  // Recarrega o valor quando o escopo (empresa) muda, para que cada empresa
  // veja seus próprios filtros salvos.
  const lastScope = useRef(scope);
  useEffect(() => {
    if (lastScope.current !== scope) {
      lastScope.current = scope;
      setValue(readValue());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope]);

  useEffect(() => {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(value));
    } catch {
      /* ignore */
    }
  }, [storageKey, value]);

  const reset = useCallback(() => setValue(initialValue), [initialValue]);

  return [value, setValue, reset] as const;
}

/** Limpa todos os filtros persistidos (ex.: ao trocar de empresa ou sair). */
export function clearPersistedFilters(prefix?: string) {
  try {
    const keys: string[] = [];
    for (let i = 0; i < sessionStorage.length; i++) {
      const k = sessionStorage.key(i);
      if (!k) continue;
      if (prefix ? k.startsWith("filter:") && k.includes(`:${prefix}`) : k.startsWith("filter:")) {
        keys.push(k);
      }
    }
    keys.forEach((k) => sessionStorage.removeItem(k));
  } catch {
    /* ignore */
  }
}
