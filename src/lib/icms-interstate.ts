import { useSyncExternalStore } from "react";
import { UF_LIST } from "@/lib/br-geo";

/* ------------------------------------------------------------------ */
/* Tipos                                                               */
/* ------------------------------------------------------------------ */

export type Mercadoria =
  | "Nacional"
  | "Importada"
  | "Nacional com Conteúdo de Importação";

export const MERCADORIAS: Mercadoria[] = [
  "Nacional",
  "Importada",
  "Nacional com Conteúdo de Importação",
];

export const TIPOS_OPERACAO = [
  "Venda",
  "Transferência",
  "Remessa",
  "Devolução",
  "Bonificação",
  "Demonstração",
  "Outra",
] as const;
export type TipoOperacao = (typeof TIPOS_OPERACAO)[number];

export interface IcmsRule {
  id: string;
  ufOrigem: string;
  ufDestino: string;
  regiaoOrigem: string;
  regiaoDestino: string;
  mercadoria: Mercadoria;
  aliquota: number;
  fundamento: string;
  link?: string;
  explicacao: string;
  observacoes: string[];
  vigenciaInicio: string;
  vigenciaFim: string | null;
  status: "Vigente" | "Inativa";
  versao: string;
  ultimaAtualizacao: string;
}

export interface IcmsBase {
  versao: string;
  ultimaAtualizacao: string;
  fonte: string;
  regras: IcmsRule[];
}

export interface ConsultaLog {
  id: string;
  usuario: string;
  empresa?: string | null;
  ufOrigem: string;
  ufDestino: string;
  mercadoria: Mercadoria;
  operacao: string;
  aliquota: number;
  versao: string;
  data: string; // ISO
}

export interface Favorito {
  id: string;
  ufOrigem: string;
  ufDestino: string;
  mercadoria: Mercadoria;
  operacao: string;
  aliquota: number;
  criadoEm: string;
}

export interface ChangeLogEntry {
  id: string;
  versao: string;
  data: string;
  usuario: string;
  origem: "Manual" | "Importação JSON" | "Importação CSV" | "API" | "Sistema";
  quantidade: number;
  descricao: string;
  alteracoes?: {
    regra: string;
    campo: string;
    de: string;
    para: string;
  }[];
}

/* ------------------------------------------------------------------ */
/* Geração da base oficial                                             */
/* ------------------------------------------------------------------ */

export const BASE_VERSAO = "2026.01";
export const BASE_DATA = "2026-07-29";
export const BASE_FONTE = "Base Tributária do Sistema — Gestor Routiner";

export const UFS = UF_LIST.map((u) => ({
  sigla: u.sigla,
  nome: u.nome,
  regiao: u.regiao,
})).sort((a, b) => a.sigla.localeCompare(b.sigla));

export const UF_INFO: Record<string, { sigla: string; nome: string; regiao: string }> =
  Object.fromEntries(UFS.map((u) => [u.sigla, u]));

/** Origens que aplicam 7% quando destinam a Norte/Nordeste/Centro-Oeste/ES */
const ORIGENS_SUL_SUDESTE = ["SP", "RJ", "MG", "PR", "SC", "RS"];
const DESTINOS_7 = ["ES"];

const OBS_PADRAO = [
  "A alíquota apresentada corresponde à regra geral da operação interestadual.",
  "Verifique benefícios fiscais aplicáveis ao produto e ao Estado de destino.",
  "Verifique eventual redução de base de cálculo.",
  "Verifique a incidência de Substituição Tributária (ST).",
  "Verifique o DIFAL nas operações destinadas a consumidor final.",
  "Verifique a incidência do FCP no Estado de destino.",
  "Verifique a legislação específica do produto (NCM/CEST).",
];

function aliquotaNacional(origem: string, destino: string): number {
  const infoDest = UF_INFO[destino];
  const destinoNorteNeCo =
    ["Norte", "Nordeste", "Centro-Oeste"].includes(infoDest.regiao) ||
    DESTINOS_7.includes(destino);
  if (ORIGENS_SUL_SUDESTE.includes(origem) && destinoNorteNeCo) return 7;
  return 12;
}

function buildRule(
  origem: string,
  destino: string,
  mercadoria: Mercadoria
): IcmsRule {
  const importada = mercadoria !== "Nacional";
  const aliquota = importada ? 4 : aliquotaNacional(origem, destino);
  const fundamento = importada
    ? "Resolução do Senado Federal nº 13/2012"
    : "Resolução do Senado Federal nº 22/1989";
  const link = importada
    ? "https://legis.senado.leg.br/norma/573112"
    : "https://legis.senado.leg.br/norma/590284";
  const explicacao = importada
    ? `Operação interestadual de ${origem} para ${destino} com mercadoria ${mercadoria.toLowerCase()}: aplica-se a alíquota de 4%, prevista na Resolução do Senado Federal nº 13/2012 para bens importados ou com Conteúdo de Importação superior a 40%.`
    : `Operação interestadual entre ${UF_INFO[origem].nome} (${UF_INFO[origem].regiao}) e ${UF_INFO[destino].nome} (${UF_INFO[destino].regiao}) com mercadoria nacional: alíquota de ${aliquota}% conforme Resolução do Senado Federal nº 22/1989.`;
  const observacoes = importada
    ? [
        "A alíquota de 4% não se aplica a bens sem similar nacional, aos bens da Lei nº 288/1967 (ZFM) e ao gás natural importado.",
        ...OBS_PADRAO.slice(1),
      ]
    : OBS_PADRAO;

  return {
    id: `${origem}-${destino}-${mercadoria === "Nacional" ? "N" : mercadoria === "Importada" ? "I" : "C"}`,
    ufOrigem: origem,
    ufDestino: destino,
    regiaoOrigem: UF_INFO[origem].regiao,
    regiaoDestino: UF_INFO[destino].regiao,
    mercadoria,
    aliquota,
    fundamento,
    link,
    explicacao,
    observacoes,
    vigenciaInicio: importada ? "2013-01-01" : "1989-06-01",
    vigenciaFim: null,
    status: "Vigente",
    versao: BASE_VERSAO,
    ultimaAtualizacao: BASE_DATA,
  };
}

export function gerarBaseOficial(): IcmsBase {
  const regras: IcmsRule[] = [];
  for (const o of UFS) {
    for (const d of UFS) {
      if (o.sigla === d.sigla) continue;
      for (const m of MERCADORIAS) regras.push(buildRule(o.sigla, d.sigla, m));
    }
  }
  return {
    versao: BASE_VERSAO,
    ultimaAtualizacao: BASE_DATA,
    fonte: BASE_FONTE,
    regras,
  };
}

/* ------------------------------------------------------------------ */
/* Pesquisa inteligente                                                */
/* ------------------------------------------------------------------ */

export function normalize(text: string): string {
  return (text ?? "")
    .toString()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9%]+/g, " ")
    .trim();
}

const NOME_TO_SIGLA: Record<string, string> = Object.fromEntries(
  UFS.flatMap((u) => [
    [normalize(u.nome), u.sigla],
    [normalize(u.sigla), u.sigla],
  ])
);

/** Extrai origem/destino/alíquota/mercadoria/região a partir de texto livre. */
export function parseQuery(raw: string) {
  const q = normalize(raw);
  if (!q) return { termos: [] as string[], ufs: [] as string[], aliquota: null as number | null };

  const tokens = q.split(" ").filter(Boolean);
  const ufs: string[] = [];
  // tenta nomes compostos (sao paulo, rio grande do sul...)
  const nomes = Object.keys(NOME_TO_SIGLA).sort((a, b) => b.length - a.length);
  let rest = ` ${q} `;
  for (const nome of nomes) {
    if (nome.length < 4) continue;
    if (rest.includes(` ${nome} `)) {
      ufs.push(NOME_TO_SIGLA[nome]);
      rest = rest.replace(` ${nome} `, "  ");
    }
  }
  for (const t of rest.split(" ").filter(Boolean)) {
    if (t.length === 2 && NOME_TO_SIGLA[t]) ufs.push(NOME_TO_SIGLA[t]);
  }

  const aliqMatch = q.match(/(\d{1,2})\s*%/) || q.match(/\b(4|7|12)\b/);
  const aliquota = aliqMatch ? Number(aliqMatch[1]) : null;

  return { termos: tokens, ufs: Array.from(new Set(ufs)), aliquota };
}

export function ruleHaystack(r: IcmsRule): string {
  return normalize(
    [
      r.ufOrigem,
      r.ufDestino,
      UF_INFO[r.ufOrigem]?.nome,
      UF_INFO[r.ufDestino]?.nome,
      r.regiaoOrigem,
      r.regiaoDestino,
      r.mercadoria,
      `${r.aliquota}%`,
      r.fundamento,
      r.status,
      r.versao,
      r.explicacao,
    ].join(" ")
  );
}

export function searchRules(rules: IcmsRule[], raw: string): IcmsRule[] {
  const parsed = parseQuery(raw);
  if (!raw.trim()) return rules;

  const [uf1, uf2] = parsed.ufs;
  return rules.filter((r) => {
    if (uf1 && uf2) {
      if (!(r.ufOrigem === uf1 && r.ufDestino === uf2)) return false;
    } else if (uf1) {
      if (r.ufOrigem !== uf1 && r.ufDestino !== uf1) return false;
    }
    if (parsed.aliquota != null && r.aliquota !== parsed.aliquota) return false;

    const hay = ruleHaystack(r);
    const extras = parsed.termos.filter(
      (t) =>
        t.length > 2 &&
        !/^\d+%?$/.test(t) &&
        !["para", "de", "x", "ate", "operacao"].includes(t) &&
        !parsed.ufs.some((u) => normalize(UF_INFO[u].nome).includes(t))
    );
    return extras.every((t) => hay.includes(t));
  });
}

/* ------------------------------------------------------------------ */
/* Store persistente (localStorage)                                    */
/* ------------------------------------------------------------------ */

const K_BASE = "icms-inter-base";
const K_HIST = "icms-inter-historico";
const K_FAV = "icms-inter-favoritos";
const K_LOG = "icms-inter-changelog";

interface StoreState {
  base: IcmsBase;
  historico: ConsultaLog[];
  favoritos: Favorito[];
  changelog: ChangeLogEntry[];
}

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

let state: StoreState = {
  base: read<IcmsBase | null>(K_BASE, null) ?? gerarBaseOficial(),
  historico: read<ConsultaLog[]>(K_HIST, []),
  favoritos: read<Favorito[]>(K_FAV, []),
  changelog: read<ChangeLogEntry[]>(K_LOG, [
    {
      id: "inicial",
      versao: BASE_VERSAO,
      data: BASE_DATA,
      usuario: "Sistema",
      origem: "Sistema",
      quantidade: 2106,
      descricao:
        "Carga inicial da base de alíquotas interestaduais (Resoluções do Senado Federal nº 22/1989 e nº 13/2012).",
    },
  ]),
};

const listeners = new Set<() => void>();
function emit() {
  listeners.forEach((l) => l());
}
function persist() {
  try {
    localStorage.setItem(K_BASE, JSON.stringify(state.base));
    localStorage.setItem(K_HIST, JSON.stringify(state.historico.slice(0, 500)));
    localStorage.setItem(K_FAV, JSON.stringify(state.favoritos));
    localStorage.setItem(K_LOG, JSON.stringify(state.changelog.slice(0, 200)));
  } catch {
    /* quota */
  }
}
function setState(patch: Partial<StoreState>) {
  state = { ...state, ...patch };
  persist();
  emit();
}

export const icmsStore = {
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  get: () => state,

  registrarConsulta(entry: Omit<ConsultaLog, "id" | "data">) {
    const log: ConsultaLog = {
      ...entry,
      id: crypto.randomUUID(),
      data: new Date().toISOString(),
    };
    setState({ historico: [log, ...state.historico].slice(0, 500) });
  },

  limparHistorico() {
    setState({ historico: [] });
  },

  toggleFavorito(fav: Omit<Favorito, "id" | "criadoEm">) {
    const existing = state.favoritos.find(
      (f) =>
        f.ufOrigem === fav.ufOrigem &&
        f.ufDestino === fav.ufDestino &&
        f.mercadoria === fav.mercadoria
    );
    if (existing) {
      setState({ favoritos: state.favoritos.filter((f) => f.id !== existing.id) });
      return false;
    }
    setState({
      favoritos: [
        { ...fav, id: crypto.randomUUID(), criadoEm: new Date().toISOString() },
        ...state.favoritos,
      ],
    });
    return true;
  },

  removerFavorito(id: string) {
    setState({ favoritos: state.favoritos.filter((f) => f.id !== id) });
  },

  salvarRegra(regra: IcmsRule, usuario: string, anterior?: IcmsRule) {
    const regras = anterior
      ? state.base.regras.map((r) => (r.id === anterior.id ? regra : r))
      : [regra, ...state.base.regras];

    const alteracoes = anterior
      ? (Object.keys(regra) as (keyof IcmsRule)[])
          .filter((k) => JSON.stringify(anterior[k]) !== JSON.stringify(regra[k]))
          .map((k) => ({
            regra: regra.id,
            campo: String(k),
            de: String(anterior[k] ?? ""),
            para: String(regra[k] ?? ""),
          }))
      : [{ regra: regra.id, campo: "criação", de: "", para: "nova regra" }];

    setState({
      base: {
        ...state.base,
        ultimaAtualizacao: new Date().toISOString().slice(0, 10),
        regras,
      },
      changelog: [
        {
          id: crypto.randomUUID(),
          versao: state.base.versao,
          data: new Date().toISOString(),
          usuario,
          origem: "Manual",
          quantidade: alteracoes.length,
          descricao: anterior
            ? `Regra ${regra.id} alterada.`
            : `Regra ${regra.id} cadastrada.`,
          alteracoes,
        },
        ...state.changelog,
      ],
    });
  },

  /** Exclusão lógica — nunca remove fisicamente. */
  desativarRegra(id: string, usuario: string) {
    setState({
      base: {
        ...state.base,
        regras: state.base.regras.map((r) =>
          r.id === id
            ? {
                ...r,
                status: "Inativa",
                vigenciaFim: new Date().toISOString().slice(0, 10),
                ultimaAtualizacao: new Date().toISOString().slice(0, 10),
              }
            : r
        ),
      },
      changelog: [
        {
          id: crypto.randomUUID(),
          versao: state.base.versao,
          data: new Date().toISOString(),
          usuario,
          origem: "Manual",
          quantidade: 1,
          descricao: `Regra ${id} desativada (exclusão lógica).`,
          alteracoes: [{ regra: id, campo: "status", de: "Vigente", para: "Inativa" }],
        },
        ...state.changelog,
      ],
    });
  },

  reativarRegra(id: string, usuario: string) {
    setState({
      base: {
        ...state.base,
        regras: state.base.regras.map((r) =>
          r.id === id ? { ...r, status: "Vigente", vigenciaFim: null } : r
        ),
      },
      changelog: [
        {
          id: crypto.randomUUID(),
          versao: state.base.versao,
          data: new Date().toISOString(),
          usuario,
          origem: "Manual",
          quantidade: 1,
          descricao: `Regra ${id} reativada.`,
        },
        ...state.changelog,
      ],
    });
  },

  novaVersao(versao: string, usuario: string, descricao: string) {
    setState({
      base: {
        ...state.base,
        versao,
        ultimaAtualizacao: new Date().toISOString().slice(0, 10),
        regras: state.base.regras.map((r) => ({ ...r, versao })),
      },
      changelog: [
        {
          id: crypto.randomUUID(),
          versao,
          data: new Date().toISOString(),
          usuario,
          origem: "Manual",
          quantidade: state.base.regras.length,
          descricao: descricao || `Base versionada para ${versao}.`,
        },
        ...state.changelog,
      ],
    });
  },

  importarBase(base: IcmsBase, usuario: string, origem: ChangeLogEntry["origem"]) {
    setState({
      base: {
        versao: base.versao || state.base.versao,
        ultimaAtualizacao:
          base.ultimaAtualizacao || new Date().toISOString().slice(0, 10),
        fonte: base.fonte || state.base.fonte,
        regras: base.regras,
      },
      changelog: [
        {
          id: crypto.randomUUID(),
          versao: base.versao || state.base.versao,
          data: new Date().toISOString(),
          usuario,
          origem,
          quantidade: base.regras.length,
          descricao: `Base importada (${base.regras.length} regras).`,
        },
        ...state.changelog,
      ],
    });
  },

  restaurarOficial(usuario: string) {
    const base = gerarBaseOficial();
    setState({
      base,
      changelog: [
        {
          id: crypto.randomUUID(),
          versao: base.versao,
          data: new Date().toISOString(),
          usuario,
          origem: "Sistema",
          quantidade: base.regras.length,
          descricao: "Base restaurada para a versão oficial do sistema.",
        },
        ...state.changelog,
      ],
    });
  },
};

export function useIcmsStore(): StoreState {
  return useSyncExternalStore(icmsStore.subscribe, icmsStore.get, icmsStore.get);
}

/* ------------------------------------------------------------------ */
/* Utilidades                                                          */
/* ------------------------------------------------------------------ */

export function findRule(
  regras: IcmsRule[],
  origem: string,
  destino: string,
  mercadoria: Mercadoria
): IcmsRule | undefined {
  return (
    regras.find(
      (r) =>
        r.ufOrigem === origem &&
        r.ufDestino === destino &&
        r.mercadoria === mercadoria &&
        r.status === "Vigente"
    ) ??
    regras.find(
      (r) => r.ufOrigem === origem && r.ufDestino === destino && r.mercadoria === mercadoria
    )
  );
}

export const formatBRL = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
