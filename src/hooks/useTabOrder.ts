import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

/**
 * Ordem personalizada de abas por usuário (persistida no banco).
 * Cada "grupo" de abas (ex.: "armazem", "armazem_expedicao") tem sua própria ordem.
 */
export function useTabOrder(groupKey: string) {
  const [order, setOrderState] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);
  const userIdRef = useRef<string | null>(null);
  const localKey = `tab_order:${groupKey}`;

  // carrega rápido do cache local e depois do banco
  useEffect(() => {
    let cancelled = false;

    try {
      const cached = localStorage.getItem(localKey);
      if (cached) setOrderState(JSON.parse(cached));
    } catch {
      /* ignore */
    }

    (async () => {
      const { data: auth } = await supabase.auth.getUser();
      const userId = auth.user?.id ?? null;
      userIdRef.current = userId;
      if (!userId) {
        if (!cancelled) setLoaded(true);
        return;
      }

      const { data } = await supabase
        .from("user_tab_orders")
        .select("tab_order")
        .eq("user_id", userId)
        .eq("group_key", groupKey)
        .maybeSingle();

      if (cancelled) return;
      const remote = Array.isArray(data?.tab_order) ? (data!.tab_order as string[]) : [];
      if (remote.length > 0) {
        setOrderState(remote);
        try {
          localStorage.setItem(localKey, JSON.stringify(remote));
        } catch {
          /* ignore */
        }
      }
      setLoaded(true);
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupKey]);

  const persist = useCallback(
    async (next: string[]) => {
      try {
        localStorage.setItem(localKey, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      const userId = userIdRef.current ?? (await supabase.auth.getUser()).data.user?.id ?? null;
      userIdRef.current = userId;
      if (!userId) return;
      await supabase
        .from("user_tab_orders")
        .upsert(
          { user_id: userId, group_key: groupKey, tab_order: next },
          { onConflict: "user_id,group_key" }
        );
    },
    [groupKey, localKey]
  );

  const setOrder = useCallback(
    (next: string[]) => {
      setOrderState(next);
      void persist(next);
    },
    [persist]
  );

  const resetOrder = useCallback(() => {
    setOrderState([]);
    try {
      localStorage.removeItem(localKey);
    } catch {
      /* ignore */
    }
    void persist([]);
  }, [localKey, persist]);

  return { order, setOrder, resetOrder, loaded, hasCustomOrder: order.length > 0 };
}

/** Ordena uma lista de ids conforme a ordem salva, mantendo novos itens no fim. */
export function applyTabOrder<T>(items: T[], getId: (item: T) => string, order: string[]): T[] {
  if (!order.length) return items;
  const index = new Map(order.map((id, i) => [id, i]));
  return [...items].sort((a, b) => {
    const ai = index.has(getId(a)) ? (index.get(getId(a)) as number) : Number.MAX_SAFE_INTEGER;
    const bi = index.has(getId(b)) ? (index.get(getId(b)) as number) : Number.MAX_SAFE_INTEGER;
    if (ai === bi) return 0;
    return ai - bi;
  });
}
