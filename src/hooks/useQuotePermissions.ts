import { useMemo } from "react";
import { useClient } from "@/contexts/ClientContext";
import { useAuth } from "@/contexts/AuthContext";

/**
 * Permissões finas do PDV/Cotações.
 *
 * Regras:
 * - `cliente_admin` tem todas as permissões.
 * - Se o usuário não tiver nenhuma chave `pdv_` configurada, aplica-se o padrão
 *   permissivo já usado no restante do PDV (mantém compatibilidade).
 */
export function useQuotePermissions() {
  const { memberModules } = useClient();
  const { roles } = useAuth();
  const isAdmin = roles.includes("cliente_admin") || roles.includes("super_admin");

  return useMemo(() => {
    const has = (key: string, fallback = true) => {
      if (isAdmin) return true;
      if (memberModules === null) return fallback;
      const hasFine = memberModules.some((m) => m.startsWith("pdv_"));
      if (!hasFine) return fallback;
      return memberModules.includes(key);
    };

    return {
      isAdmin,
      canViewCost: has("pdv_ver_custo", false),
      canEditPrice: has("pdv_editar_preco", true),
      canDiscount: has("pdv_conceder_desconto", true),
      canSellBelowMin: has("pdv_vender_abaixo_minimo", false),
      canSellBelowCost: has("pdv_vender_abaixo_custo", false),
      canCreateQuote: has("pdv_cotacao_criar", true),
      canEditOthersQuotes: has("pdv_cotacao_editar_outros", false),
      canViewAllQuotes: has("pdv_cotacao_ver_todas", true),
      canConvertQuote: has("pdv_cotacao_converter", true),
      canCancelQuote: has("pdv_cotacao_cancelar", true),
      canReopenQuote: has("pdv_cotacao_reabrir", false),
      canGeneratePdf: has("pdv_cotacao_pdf", true),
      canSendQuote: has("pdv_cotacao_enviar", true),
      canViewHistory: has("pdv_cotacao_historico", true),
    };
  }, [memberModules, isAdmin]);
}

export type QuotePermissions = ReturnType<typeof useQuotePermissions>;
