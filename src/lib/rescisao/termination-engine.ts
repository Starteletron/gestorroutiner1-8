import { differenceInDays, differenceInMonths, getDaysInMonth, parseISO, addDays } from "date-fns";

export type TerminationType = 
  | 'dispensa_sem_justa_causa'
  | 'pedido_demissao'
  | 'dispensa_justa_causa'
  | 'termino_contrato_determinado'
  | 'termino_experiencia'
  | 'acordo'
  | 'rescisao_indireta'
  | 'falecimento'
  | 'outras';

export interface TerminationInput {
  employee_name?: string;
  employee_cpf?: string;
  dataAdmissao: string;
  dataDesligamento: string;
  salarioBase: number;
  tipoRescisao: TerminationType;
  mediaVariavel?: number;
  dependentes?: number;
  avisoPrevio: 'trabalhado' | 'indenizado' | 'nao_cumprido';
  diasAvisoPrevio?: number;
  feriasVencidas?: boolean;
}


export interface CalculationStep {
  label: string;
  formula?: string;
  value: number;
}

export interface TerminationResult {
  verbas: {
    tipo: string;
    descricao: string;
    base: number;
    quantidade: string;
    valor: number;
    memoria: CalculationStep[];
  }[];
  descontos: {
    descricao: string;
    base: number;
    percentual?: number;
    valor: number;
  }[];
  resumo: {
    totalProventos: number;
    totalDescontos: number;
    valorLiquido: number;
    fgtsDevido: number;
    multaFgts: number;
  };
}

export class TerminationEngine {
  // Tabelas 2024
  private static readonly INSS_TABLE = [
    { limit: 1412.00, rate: 0.075 },
    { limit: 2666.68, rate: 0.09 },
    { limit: 4000.03, rate: 0.12 },
    { limit: 7786.02, rate: 0.14 }
  ];

  private static readonly IRRF_TABLE = [
    { limit: 2259.20, rate: 0, deduction: 0 },
    { limit: 2826.65, rate: 0.075, deduction: 169.44 },
    { limit: 3751.05, rate: 0.15, deduction: 381.44 },
    { limit: 4664.68, rate: 0.225, deduction: 662.77 },
    { limit: Infinity, rate: 0.275, deduction: 896.00 }
  ];

  private static readonly IRRF_DEPENDENT_VALUE = 189.59;


  static calculate(input: TerminationInput): TerminationResult {
    const start = parseISO(input.dataAdmissao);
    const end = parseISO(input.dataDesligamento);
    const salarioBase = Number(input.salarioBase) || 0;
    const mediaVariavel = Number(input.mediaVariavel) || 0;
    const remuneracaoTotal = salarioBase + mediaVariavel;
    
    const verbas: TerminationResult['verbas'] = [];
    const descontos: TerminationResult['descontos'] = [];
    
    // 1. Saldo de Salário
    const diasTrabalhados = end.getDate();
    const valorDia = salarioBase / 30;
    const valorSaldoSalario = valorDia * diasTrabalhados;
    
    verbas.push({
      tipo: 'saldo_salario',
      descricao: 'Saldo de Salário',
      base: salarioBase,
      quantidade: `${diasTrabalhados} dias`,
      valor: valorSaldoSalario,
      memoria: [
        { label: 'Salário Base', value: salarioBase },
        { label: 'Valor do Dia (Base / 30)', formula: `${salarioBase} / 30`, value: valorDia },
        { label: 'Resultado', formula: `${valorDia.toFixed(4)} * ${diasTrabalhados}`, value: valorSaldoSalario }
      ]
    });

    // 2. 13º Salário Proporcional
    // Regra: 15 dias ou mais no mês conta como avo
    const mesesCompletos = differenceInMonths(end, start);
    let avos13 = end.getMonth() + 1; // Simplificado: do início do ano até a demissão
    // Se a admissão for no mesmo ano, conta da admissão
    if (start.getFullYear() === end.getFullYear()) {
      avos13 = (end.getMonth() - start.getMonth()) + (end.getDate() >= 15 ? 1 : 0);
    } else {
       avos13 = end.getMonth() + (end.getDate() >= 15 ? 1 : 0);
    }
    
    const valorAvo13 = remuneracaoTotal / 12;
    const valor13 = valorAvo13 * avos13;
    
    if (input.tipoRescisao !== 'dispensa_justa_causa' && avos13 > 0) {
      verbas.push({
        tipo: '13_proporcional',
        descricao: '13º Salário Proporcional',
        base: remuneracaoTotal,
        quantidade: `${avos13}/12`,
        valor: valor13,
        memoria: [
          { label: 'Base (Salário + Médias)', value: remuneracaoTotal },
          { label: 'Avos Conquistados', value: avos13 },
          { label: 'Cálculo', formula: `(${remuneracaoTotal} / 12) * ${avos13}`, value: valor13 }
        ]
      });
    }

    // 3. Férias Proporcionais + 1/3
    const totalMesesTrabalhados = differenceInMonths(end, start);
    const avosFerias = (totalMesesTrabalhados % 12) + (end.getDate() >= 15 ? 1 : 0);
    const valorFeriasProp = (remuneracaoTotal / 12) * avosFerias;
    const tercoFeriasProp = valorFeriasProp / 3;

    if (input.tipoRescisao !== 'dispensa_justa_causa' && avosFerias > 0) {
      verbas.push({
        tipo: 'ferias_proporcionais',
        descricao: 'Férias Proporcionais',
        base: remuneracaoTotal,
        quantidade: `${avosFerias}/12`,
        valor: valorFeriasProp,
        memoria: [
          { label: 'Remuneração Base', value: remuneracaoTotal },
          { label: 'Avos Proporcionais', value: avosFerias },
          { label: 'Cálculo', formula: `(${remuneracaoTotal} / 12) * ${avosFerias}`, value: valorFeriasProp }
        ]
      });

      verbas.push({
        tipo: 'terco_ferias_proporcionais',
        descricao: '1/3 Férias Proporcionais',
        base: valorFeriasProp,
        quantidade: '33.33%',
        valor: tercoFeriasProp,
        memoria: [
          { label: 'Base Férias', value: valorFeriasProp },
          { label: 'Cálculo (1/3)', formula: `${valorFeriasProp.toFixed(2)} / 3`, value: tercoFeriasProp }
        ]
      });
    }

    // 4. Aviso Prévio Indenizado
    if ((input.tipoRescisao === 'dispensa_sem_justa_causa' || input.tipoRescisao === 'rescisao_indireta') && input.avisoPrevio === 'indenizado') {
        const anosCompletos = Math.floor(totalMesesTrabalhados / 12);
        const diasAviso = 30 + (Math.min(anosCompletos, 20) * 3);
        const valorAviso = (remuneracaoTotal / 30) * diasAviso;
        
        verbas.push({
            tipo: 'aviso_previo_indenizado',
            descricao: 'Aviso Prévio Indenizado',
            base: remuneracaoTotal,
            quantidade: `${diasAviso} dias`,
            valor: valorAviso,
            memoria: [
                { label: 'Base Cálculo', value: remuneracaoTotal },
                { label: 'Anos de Empresa', value: anosCompletos },
                { label: 'Dias (30 + 3 por ano)', value: diasAviso },
                { label: 'Resultado', formula: `(${remuneracaoTotal} / 30) * ${diasAviso}`, value: valorAviso }
            ]
        });
    }

    // 5. Descontos: INSS sobre Saldo e 13º
    const baseINSS = valorSaldoSalario;
    const valorINSS = this.calculateINSS(baseINSS);
    
    descontos.push({
      descricao: 'INSS sobre Saldo de Salário',
      base: baseINSS,
      valor: valorINSS
    });

    const valorINSS13 = this.calculateINSS(valor13);
    if (valor13 > 0) {
      descontos.push({
        descricao: 'INSS sobre 13º Salário',
        base: valor13,
        valor: valorINSS13
      });
    }

    // 6. IRRF (Simplificado)
    const baseIRRF = baseINSS - valorINSS - ((input.dependentes || 0) * this.IRRF_DEPENDENT_VALUE);
    const valorIRRF = this.calculateIRRF(baseIRRF);
    if (valorIRRF > 0) {
      descontos.push({
        descricao: 'IRRF sobre Saldo de Salário',
        base: baseIRRF,
        valor: valorIRRF
      });
    }

    const totalProventos = verbas.reduce((acc, v) => acc + v.valor, 0);
    const totalDescontos = descontos.reduce((acc, d) => acc + d.valor, 0);
    
    // 7. FGTS
    const fgtsMensal = (valorSaldoSalario + valor13) * 0.08;
    let multaFgts = 0;
    if (input.tipoRescisao === 'dispensa_sem_justa_causa') {
      multaFgts = fgtsMensal * 0.4;
    } else if (input.tipoRescisao === 'acordo') {
      multaFgts = fgtsMensal * 0.2;
    }

    return {
      verbas,
      descontos,
      resumo: {
        totalProventos,
        totalDescontos,
        valorLiquido: totalProventos - totalDescontos,
        fgtsDevido: fgtsMensal,
        multaFgts: multaFgts
      }
    };
  }

  private static calculateINSS(base: number): number {
    let total = 0;
    let remaining = base;
    let prevLimit = 0;

    for (const tier of this.INSS_TABLE) {
      const tierRange = tier.limit - prevLimit;
      const amountInTier = Math.min(remaining, tierRange);
      total += amountInTier * tier.rate;
      remaining -= amountInTier;
      prevLimit = tier.limit;
      if (remaining <= 0) break;
    }

    return total;
  }

  private static calculateIRRF(base: number): number {
    if (base <= 0) return 0;
    const tier = this.IRRF_TABLE.find(t => base <= t.limit) || this.IRRF_TABLE[this.IRRF_TABLE.length - 1];
    return (base * tier.rate) - tier.deduction;
  }
}
