// Motor de cálculo do Simulador de Impostos (funções puras, sem acesso ao banco).
// Regras do Simples Nacional: LC 123/2006, Anexos I a V, Fator R e início de atividade.

import {
  ANEXO_LABEL, FATOR_R_MINIMO, LIMITE_SIMPLES, SUBLIMITE_ICMS_ISS, TABELAS_SIMPLES,
  reformaDoAno, type Anexo, type FaixaSimples,
} from "./tabelas";

export const round2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;
export const pct = (v: number) => Math.round((v + Number.EPSILON) * 10000) / 10000;

export interface ReceitaMes {
  month: string; // AAAA-MM
  comercio: number;
  servicos: number;
  outras: number;
  origem: "notas" | "manual" | "historico" | "calculado";
}

export interface EntradaSimulacao {
  competencia: string; // AAAA-MM
  receitaComercio: number;
  receitaServicos: number;
  receitaOutras?: number;
  rbt12: number;
  folha12: number;
  anexoServicos: Anexo; // anexo pretendido para serviços (III, IV ou V)
  inicioAtividade?: string | null; // AAAA-MM
  sublimite?: number;
  anoReforma?: number;
}

export interface FaixaAplicada {
  anexo: Anexo;
  anexoLabel: string;
  faixa: FaixaSimples;
  aliquotaNominal: number;
  parcelaDeduzir: number;
  aliquotaEfetiva: number; // %
  formula: string;
}

export interface TributoDetalhe {
  codigo: string;
  valor: number;
  percentual: number; // % da receita
}

export interface ResultadoSimples {
  competencia: string;
  receitaComercio: number;
  receitaServicos: number;
  receitaTotal: number;
  rbt12: number;
  rbt12Considerada: number;
  fatorR: number; // %
  anexoServicos: Anexo;
  fatorRAplicavel: boolean;
  comercio?: FaixaAplicada & { imposto: number; tributos: TributoDetalhe[] };
  servicos?: FaixaAplicada & { imposto: number; tributos: TributoDetalhe[] };
  impostoTotal: number;
  aliquotaEfetivaTotal: number; // %
  alertas: string[];
  reforma: { ano: number; cbs: number; ibs: number; fase: string; observacao: string; fonte: string; cbsValor: number; ibsValor: number };
}

/** RBT12 proporcional para empresa em início de atividade (LC 123/2006, art. 18, § 2º). */
export function rbt12InicioAtividade(competencia: string, inicio: string, receitas: ReceitaMes[]): number {
  const meses = mesesEntre(inicio, competencia); // meses de atividade antes da competência
  if (meses <= 0) return 0;
  const soma = receitas
    .filter((r) => r.month >= inicio && r.month < competencia)
    .reduce((a, r) => a + r.comercio + r.servicos + r.outras, 0);
  if (meses >= 12) return round2(soma);
  return round2((soma / meses) * 12);
}

/** Quantidade de meses entre dois AAAA-MM (exclusivo no final). */
export function mesesEntre(de: string, ate: string): number {
  const [ay, am] = de.split("-").map(Number);
  const [by, bm] = ate.split("-").map(Number);
  return (by - ay) * 12 + (bm - am);
}

/** Os 12 meses anteriores à competência, em ordem cronológica. */
export function ultimos12Meses(competencia: string): string[] {
  const [y, m] = competencia.split("-").map(Number);
  const out: string[] = [];
  for (let i = 12; i >= 1; i--) {
    const d = new Date(y, m - 1 - i, 1);
    out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  }
  return out;
}

export function faixaDaRbt12(anexo: Anexo, rbt12: number): FaixaSimples {
  const tabela = TABELAS_SIMPLES[anexo];
  return tabela.find((f) => rbt12 >= f.min && rbt12 <= f.max) ?? tabela[tabela.length - 1];
}

/** Alíquota efetiva = (RBT12 × nominal − parcela a deduzir) ÷ RBT12. */
export function aliquotaEfetiva(rbt12: number, faixa: FaixaSimples): number {
  if (rbt12 <= 0) return faixa.nominal;
  return pct(((rbt12 * faixa.nominal) - faixa.deduzir) / rbt12);
}

export function anexoServicosPorFatorR(pretendido: Anexo, fatorR: number): Anexo {
  if (pretendido === "III" || pretendido === "V") return fatorR >= FATOR_R_MINIMO ? "III" : "V";
  return pretendido;
}

export function fatorRPercentual(folha12: number, rbt12: number): number {
  if (rbt12 <= 0) return 0;
  return pct((folha12 / rbt12) * 100);
}

function tributosDaFaixa(imposto: number, faixa: FaixaSimples, receita: number): TributoDetalhe[] {
  return Object.entries(faixa.reparticao)
    .filter(([, p]) => p > 0)
    .map(([codigo, p]) => ({
      codigo,
      valor: round2((imposto * p) / 100),
      percentual: receita > 0 ? pct((imposto * p) / 100 / receita * 100) : 0,
    }));
}

function calcularSegmento(anexo: Anexo, receita: number, rbt12: number): FaixaAplicada & { imposto: number; tributos: TributoDetalhe[] } {
  const faixa = faixaDaRbt12(anexo, rbt12);
  const efetiva = aliquotaEfetiva(rbt12, faixa);
  const imposto = round2((receita * efetiva) / 100);
  return {
    anexo,
    anexoLabel: ANEXO_LABEL[anexo],
    faixa,
    aliquotaNominal: faixa.nominal,
    parcelaDeduzir: faixa.deduzir,
    aliquotaEfetiva: efetiva,
    formula: `(${rbt12.toFixed(2)} × ${faixa.nominal}% − ${faixa.deduzir.toFixed(2)}) ÷ ${rbt12.toFixed(2)} = ${efetiva}%`,
    imposto,
    tributos: tributosDaFaixa(imposto, faixa, receita),
  };
}

export function simularSimples(e: EntradaSimulacao): ResultadoSimples {
  const alertas: string[] = [];
  const receitaComercio = round2(e.receitaComercio || 0);
  const receitaServicos = round2(e.receitaServicos || 0);
  const receitaTotal = round2(receitaComercio + receitaServicos + (e.receitaOutras || 0));
  const rbt12 = round2(e.rbt12 || 0);
  const fatorR = fatorRPercentual(e.folha12 || 0, rbt12);
  const anexoServicos = anexoServicosPorFatorR(e.anexoServicos, fatorR);
  const fatorRAplicavel = e.anexoServicos === "III" || e.anexoServicos === "V";

  if (rbt12 > LIMITE_SIMPLES) alertas.push("RBT12 acima de R$ 4.800.000,00: empresa fora do Simples Nacional.");
  if (rbt12 > (e.sublimite ?? SUBLIMITE_ICMS_ISS)) alertas.push("RBT12 acima do sublimite estadual: ICMS/ISS recolhidos fora do DAS.");
  if (fatorRAplicavel && fatorR < FATOR_R_MINIMO) alertas.push(`Fator R de ${fatorR}% (abaixo de 28%): serviços tributados pelo Anexo V.`);
  if (fatorRAplicavel && fatorR >= FATOR_R_MINIMO) alertas.push(`Fator R de ${fatorR}% (igual ou acima de 28%): serviços tributados pelo Anexo III.`);

  const comercio = receitaComercio > 0 ? calcularSegmento("I", receitaComercio, rbt12) : undefined;
  const servicos = receitaServicos > 0 ? calcularSegmento(anexoServicos, receitaServicos, rbt12) : undefined;
  const impostoTotal = round2((comercio?.imposto ?? 0) + (servicos?.imposto ?? 0));

  const ano = Number(e.competencia.slice(0, 4)) || new Date().getFullYear();
  const ref = reformaDoAno(e.anoReforma ?? ano);

  return {
    competencia: e.competencia,
    receitaComercio,
    receitaServicos,
    receitaTotal,
    rbt12,
    rbt12Considerada: rbt12,
    fatorR,
    anexoServicos,
    fatorRAplicavel,
    comercio,
    servicos,
    impostoTotal,
    aliquotaEfetivaTotal: receitaTotal > 0 ? pct((impostoTotal / receitaTotal) * 100) : 0,
    alertas,
    reforma: {
      ano: ref.ano, cbs: ref.cbs, ibs: ref.ibs, fase: ref.fase, observacao: ref.observacao, fonte: ref.fonte,
      cbsValor: round2((receitaTotal * ref.cbs) / 100),
      ibsValor: round2((receitaTotal * ref.ibs) / 100),
    },
  };
}
