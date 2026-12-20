// Tabelas oficiais do Simples Nacional (LC 123/2006, Anexos I a V, redação da LC 155/2016)
// e cronograma da Reforma Tributária do Consumo (EC 132/2023 e LC 214/2025).
// Fonte única para o simulador; os mesmos valores ficam em public.tax_simulator_params.

export type Anexo = "I" | "II" | "III" | "IV" | "V";

export interface FaixaSimples {
  faixa: number;
  min: number;
  max: number;
  nominal: number; // %
  deduzir: number; // R$
  reparticao: Record<string, number>; // % do DAS por tributo
}

export const ANEXO_LABEL: Record<Anexo, string> = {
  I: "Anexo I — Comércio",
  II: "Anexo II — Indústria",
  III: "Anexo III — Serviços (Fator R ≥ 28%)",
  IV: "Anexo IV — Serviços (construção, limpeza, vigilância, advocacia)",
  V: "Anexo V — Serviços (Fator R < 28%)",
};

export const ANEXO_FONTE = "LC 123/2006, Anexos I a V (redação da LC 155/2016), vigente desde 01/01/2018";

const REP_I = { IRPJ: 5.5, CSLL: 3.5, COFINS: 12.74, PIS: 2.76, CPP: 41.5, ICMS: 34.0 };
const REP_I6 = { IRPJ: 13.5, CSLL: 10.0, COFINS: 28.27, PIS: 6.13, CPP: 42.1, ICMS: 0 };
const REP_II = { IRPJ: 5.5, CSLL: 3.5, COFINS: 11.51, PIS: 2.49, CPP: 37.5, IPI: 7.5, ICMS: 32.0 };
const REP_II6 = { IRPJ: 13.5, CSLL: 10.0, COFINS: 20.93, PIS: 4.54, CPP: 30.5, IPI: 0, ICMS: 20.53 };
const REP_III = { IRPJ: 4.0, CSLL: 3.5, COFINS: 12.82, PIS: 2.78, CPP: 43.4, ISS: 33.5 };
const REP_III6 = { IRPJ: 35.0, CSLL: 15.0, COFINS: 16.03, PIS: 3.47, CPP: 30.5, ISS: 0 };
const REP_IV = { IRPJ: 18.8, CSLL: 15.2, COFINS: 17.67, PIS: 3.83, ISS: 44.5 };
const REP_V = { IRPJ: 25.0, CSLL: 15.0, COFINS: 14.1, PIS: 3.05, CPP: 28.85, ISS: 14.0 };

const FAIXAS = [
  { faixa: 1, min: 0, max: 180000 },
  { faixa: 2, min: 180000.01, max: 360000 },
  { faixa: 3, min: 360000.01, max: 720000 },
  { faixa: 4, min: 720000.01, max: 1800000 },
  { faixa: 5, min: 1800000.01, max: 3600000 },
  { faixa: 6, min: 3600000.01, max: 4800000 },
];

const montar = (nominais: number[], deduzir: number[], reps: Record<string, number>[]): FaixaSimples[] =>
  FAIXAS.map((f, i) => ({ ...f, nominal: nominais[i], deduzir: deduzir[i], reparticao: reps[i] }));

export const TABELAS_SIMPLES: Record<Anexo, FaixaSimples[]> = {
  I: montar([4, 7.3, 9.5, 10.7, 14.3, 19], [0, 5940, 13860, 22500, 87300, 378000], [REP_I, REP_I, REP_I, REP_I, REP_I, REP_I6]),
  II: montar([4.5, 7.8, 10, 11.2, 14.7, 30], [0, 5940, 13860, 22500, 85500, 720000], [REP_II, REP_II, REP_II, REP_II, REP_II, REP_II6]),
  III: montar([6, 11.2, 13.5, 16, 21, 33], [0, 9360, 17640, 35640, 125640, 648000], [REP_III, REP_III, REP_III, REP_III, REP_III, REP_III6]),
  IV: montar([4.5, 9, 10.2, 14, 22, 33], [0, 8100, 12420, 39780, 183780, 828000], [REP_IV, REP_IV, REP_IV, REP_IV, REP_IV, REP_IV]),
  V: montar([15.5, 18, 19.5, 20.5, 23, 30.5], [0, 4500, 9900, 17100, 62100, 540000], [REP_V, REP_V, REP_V, REP_V, REP_V, REP_V]),
};

export const TRIBUTOS_LABEL: Record<string, string> = {
  IRPJ: "IRPJ", CSLL: "CSLL", COFINS: "COFINS", PIS: "PIS", CPP: "CPP (INSS patronal)",
  ICMS: "ICMS", IPI: "IPI", ISS: "ISS", CBS: "CBS", IBS: "IBS", IS: "Imposto Seletivo",
};

export const LIMITE_SIMPLES = 4800000;
export const SUBLIMITE_ICMS_ISS = 3600000;

/** Fator R: folha de salários (12 meses) ÷ receita bruta (12 meses). */
export const FATOR_R_MINIMO = 28;

export interface ReformaAno {
  ano: number;
  cbs: number; // %
  ibs: number; // %
  is: number; // % estimado
  fase: string;
  observacao: string;
  fonte: string;
}

/** Cronograma da Reforma Tributária do Consumo por ano-calendário. */
export const REFORMA_POR_ANO: ReformaAno[] = [
  { ano: 2026, cbs: 0.9, ibs: 0.1, is: 0, fase: "Teste", observacao: "CBS 0,9% e IBS 0,1%, compensáveis com PIS/COFINS e ICMS/ISS.", fonte: "EC 132/2023; LC 214/2025" },
  { ano: 2027, cbs: 8.7, ibs: 0.1, is: 0, fase: "Transição", observacao: "CBS cheia (8,7%) com redução de PIS/COFINS; IBS 0,1%.", fonte: "LC 214/2025" },
  { ano: 2028, cbs: 8.7, ibs: 0.1, is: 0, fase: "Transição", observacao: "CBS 8,7%; IBS 0,1%.", fonte: "LC 214/2025" },
  { ano: 2029, cbs: 8.7, ibs: 0.1, is: 0, fase: "Transição", observacao: "CBS 8,7%; IBS 0,1%.", fonte: "LC 214/2025" },
  { ano: 2030, cbs: 8.7, ibs: 0.1, is: 0, fase: "Transição", observacao: "CBS 8,7%; IBS 0,1%.", fonte: "LC 214/2025" },
  { ano: 2031, cbs: 8.7, ibs: 0.1, is: 0, fase: "Transição", observacao: "CBS 8,7%; IBS 0,1%.", fonte: "LC 214/2025" },
  { ano: 2032, cbs: 8.7, ibs: 0.1, is: 0, fase: "Transição", observacao: "CBS 8,7%; IBS 0,1%.", fonte: "LC 214/2025" },
  { ano: 2033, cbs: 8.7, ibs: 16.3, is: 0, fase: "Regime pleno", observacao: "IBS 16,3% (alíquota de referência estimada); extinção de ICMS/ISS.", fonte: "LC 214/2025" },
];

export function reformaDoAno(ano: number): ReformaAno {
  const exato = REFORMA_POR_ANO.find((r) => r.ano === ano);
  if (exato) return exato;
  if (ano < 2026) return { ano, cbs: 0, ibs: 0, is: 0, fase: "Anterior à reforma", observacao: "Regime anterior à EC 132/2023.", fonte: "EC 132/2023" };
  return { ...REFORMA_POR_ANO[REFORMA_POR_ANO.length - 1], ano };
}

/** Regime tributário normalizado a partir do cadastro da empresa. */
export type Regime = "simples" | "presumido" | "real" | "mei" | "desconhecido";

export function regimeDaEmpresa(regime?: string | null): Regime {
  const r = (regime ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  if (r.includes("mei")) return "mei";
  if (r.includes("simples")) return "simples";
  if (r.includes("presumido")) return "presumido";
  if (r.includes("real")) return "real";
  return "desconhecido";
}

export const REGIME_LABEL: Record<Regime, string> = {
  simples: "Simples Nacional",
  presumido: "Lucro Presumido",
  real: "Lucro Real",
  mei: "MEI",
  desconhecido: "Não informado",
};
