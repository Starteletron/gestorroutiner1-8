export interface TrustLevelDisplay {
  key: string;
  label: string;
  emoji: string;
  bgLight: string;
  bgDark: string;
  textLight: string;
  textDark: string;
  badgeClass: string;
  borderClass: string;
}

export interface TrustLevelConfig {
  ouro?: { nome?: string; emoji?: string };
  prata?: { nome?: string; emoji?: string };
  bronze?: { nome?: string; emoji?: string };
}

const DEFAULTS: Record<string, Omit<TrustLevelDisplay, "key">> = {
  ouro: {
    label: "Ouro",
    emoji: "🥇",
    bgLight: "bg-yellow-500/20",
    bgDark: "bg-yellow-400/20",
    textLight: "text-yellow-600",
    textDark: "text-yellow-300",
    badgeClass: "bg-yellow-500/20 text-yellow-600 border-yellow-500/30",
    borderClass: "border-amber-400",
  },
  prata: {
    label: "Prata",
    emoji: "🥈",
    bgLight: "bg-gray-400/20",
    bgDark: "bg-slate-300/20",
    textLight: "text-gray-500",
    textDark: "text-slate-200",
    badgeClass: "bg-gray-400/20 text-gray-500 border-gray-400/30",
    borderClass: "border-slate-400",
  },
  bronze: {
    label: "Bronze",
    emoji: "🥉",
    bgLight: "bg-orange-500/20",
    bgDark: "bg-orange-400/20",
    textLight: "text-orange-600",
    textDark: "text-orange-300",
    badgeClass: "bg-orange-500/20 text-orange-600 border-orange-500/30",
    borderClass: "border-orange-400",
  },
};

export const TRUST_LEVEL_KEYS = ["bronze", "prata", "ouro"] as const;

export function getTrustLevelDisplay(
  nivel: string,
  config?: TrustLevelConfig | null
): TrustLevelDisplay {
  const key = (nivel || "").toLowerCase();
  const base = DEFAULTS[key] || DEFAULTS.bronze;
  const custom = config?.[key as keyof TrustLevelConfig];
  return {
    key,
    ...base,
    label: custom?.nome || base.label,
    emoji: custom?.emoji || base.emoji,
  };
}

export function getAllTrustLevels(config?: TrustLevelConfig | null): TrustLevelDisplay[] {
  return TRUST_LEVEL_KEYS.map((key) => getTrustLevelDisplay(key, config));
}

/** Extract trust level config from company configuracoes JSON */
export function extractTrustConfig(configuracoes: any): TrustLevelConfig | null {
  if (!configuracoes) return null;
  return (configuracoes as Record<string, any>)?.pdv_niveis_confianca || null;
}
