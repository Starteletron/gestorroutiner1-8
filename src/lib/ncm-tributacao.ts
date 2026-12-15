export interface NcmExOption {
  codigo: string;
  descricao: string;
}

export interface NcmInfo {
  ncm: string;
  capitulo: string;
  posicao: string;
  subposicao: string;
  item: string;
  subitem: string;
  vigenteTipi: boolean;
  exs: NcmExOption[];
}

export interface ResultadoTributario {
  ipi: {
    aliquota: string;
    baseLegal: string;
    informacoesComplementares: string;
    vigencia: string;
  };
  pisCofins: {
    aliquotaBasica: string;
    aliquotaZero: string;
    aliquotaDiferenciada: string;
    regime: string;
    condicoesRemetente: string;
    condicoesDestinatario: string;
    cstSaida: string;
    suspensao: string;
    baseLegal: string;
    informacoesComplementares: string;
  };
  desoneracaoFolha: {
    sujeito: boolean;
    aliquota: string;
    baseLegal: string;
  };
  icms: {
    aliquotaInterna: string;
    aliquotaDiferenciada: string;
    fcp: string;
    baseReduzidaPropria: string;
    baseReduzidaSt: string;
    naoIncidencia: string;
    isencao: string;
    diferimento: string;
    suspensao: string;
    st: { sujeito: boolean; cest: string; mvaOriginal: string };
    baseLegal: string;
    informacoesComplementares: string;
  };
}

export const UFS = [
  { sigla: "AC", nome: "Acre", interna: "19%", fcp: "0%" },
  { sigla: "AL", nome: "Alagoas", interna: "19%", fcp: "1% a 2%" },
  { sigla: "AP", nome: "Amapá", interna: "18%", fcp: "0%" },
  { sigla: "AM", nome: "Amazonas", interna: "20%", fcp: "0% a 2%" },
  { sigla: "BA", nome: "Bahia", interna: "20,5%", fcp: "0% a 2%" },
  { sigla: "CE", nome: "Ceará", interna: "20%", fcp: "0% a 2%" },
  { sigla: "DF", nome: "Distrito Federal", interna: "20%", fcp: "0% a 2%" },
  { sigla: "ES", nome: "Espírito Santo", interna: "17%", fcp: "0% a 2%" },
  { sigla: "GO", nome: "Goiás", interna: "19%", fcp: "0% a 2%" },
  { sigla: "MA", nome: "Maranhão", interna: "23%", fcp: "0% a 2%" },
  { sigla: "MT", nome: "Mato Grosso", interna: "17%", fcp: "0% a 2%" },
  { sigla: "MS", nome: "Mato Grosso do Sul", interna: "17%", fcp: "0% a 2%" },
  { sigla: "MG", nome: "Minas Gerais", interna: "18%", fcp: "0% a 2%" },
  { sigla: "PA", nome: "Pará", interna: "19%", fcp: "0%" },
  { sigla: "PB", nome: "Paraíba", interna: "20%", fcp: "0% a 2%" },
  { sigla: "PR", nome: "Paraná", interna: "19,5%", fcp: "0% a 2%" },
  { sigla: "PE", nome: "Pernambuco", interna: "20,5%", fcp: "0% a 2%" },
  { sigla: "PI", nome: "Piauí", interna: "22,5%", fcp: "0% a 2%" },
  { sigla: "RJ", nome: "Rio de Janeiro", interna: "22%", fcp: "2%" },
  { sigla: "RN", nome: "Rio Grande do Norte", interna: "20%", fcp: "0% a 2%" },
  { sigla: "RS", nome: "Rio Grande do Sul", interna: "17%", fcp: "0% a 2%" },
  { sigla: "RO", nome: "Rondônia", interna: "19,5%", fcp: "0% a 2%" },
  { sigla: "RR", nome: "Roraima", interna: "20%", fcp: "0%" },
  { sigla: "SC", nome: "Santa Catarina", interna: "17%", fcp: "0%" },
  { sigla: "SP", nome: "São Paulo", interna: "18%", fcp: "0% a 2%" },
  { sigla: "SE", nome: "Sergipe", interna: "20%", fcp: "0% a 2%" },
  { sigla: "TO", nome: "Tocantins", interna: "20%", fcp: "0% a 2%" },
];

const CATALOGO: NcmInfo[] = [
  {
    ncm: "88069400",
    capitulo: "AERONAVES E APARELHOS ESPACIAIS, E SUAS PARTES",
    posicao: "",
    subposicao: "",
    item: "De peso máximo de decolagem superior a 25 kg, mas não superior a 150 kg",
    subitem: "De peso máximo de decolagem superior a 25 kg, mas não superior a 150 kg",
    vigenteTipi: true,
    exs: [
      { codigo: "EX01", descricao: "Ex 01 (IPI) - Concebidos para a obtenção ou captura de imagens" },
    ],
  },
];

export function buscarNcm(codigo: string): NcmInfo | null {
  const limpo = (codigo || "").replace(/\D/g, "");
  const achado = CATALOGO.find((c) => c.ncm === limpo);
  if (achado) return achado;
  if (limpo.length !== 8) return null;
  return {
    ncm: limpo,
    capitulo: "Capítulo " + limpo.slice(0, 2) + " da TIPI",
    posicao: limpo.slice(0, 4),
    subposicao: limpo.slice(0, 6),
    item: "Mercadoria classificada na NCM " + limpo,
    subitem: "Mercadoria classificada na NCM " + limpo,
    vigenteTipi: true,
    exs: [],
  };
}

export function formatarNcm(codigo: string) {
  const l = (codigo || "").replace(/\D/g, "").slice(0, 8);
  return l;
}

export function calcularTributacao(ncm: NcmInfo, uf: string, ex: string | null): ResultadoTributario {
  const estado = UFS.find((u) => u.sigla === uf);
  const isDrone = ncm.ncm === "88069400";
  return {
    ipi: {
      aliquota: isDrone ? (ex ? "0%" : "5%") : "Consultar TIPI vigente",
      baseLegal:
        "Decreto nº 11.158/2022 (TIPI) — Tabela de Incidência do Imposto sobre Produtos Industrializados.",
      informacoesComplementares: ex
        ? "Alíquota reduzida em razão do enquadramento no " + ex + " previsto na TIPI."
        : "Alíquota geral prevista na TIPI para a NCM " + ncm.ncm + ".",
      vigencia: "Vigente desde 01/04/2023",
    },
    pisCofins: {
      aliquotaBasica: "PIS 1,65% / COFINS 7,6% (não cumulativo)",
      aliquotaZero: "Não aplicável para esta NCM",
      aliquotaDiferenciada: "PIS 0,65% / COFINS 3,0% (regime cumulativo)",
      regime: "Não cumulativo (Leis nº 10.637/2002 e 10.833/2003)",
      condicoesRemetente:
        "Pessoa jurídica tributada pelo Lucro Real apura no regime não cumulativo; Lucro Presumido e Simples Nacional seguem regras próprias.",
      condicoesDestinatario:
        "Direito ao crédito condicionado à aquisição de bens para revenda ou insumos, nos termos do art. 3º das Leis 10.637/02 e 10.833/03.",
      cstSaida: "01 - Operação tributável com alíquota básica",
      suspensao: "Sem previsão de suspensão para esta NCM",
      baseLegal: "Lei nº 10.637/2002; Lei nº 10.833/2003; IN RFB nº 2.121/2022.",
      informacoesComplementares:
        "Verificar enquadramento em regimes monofásicos, alíquota zero ou suspensão específicos antes da emissão.",
    },
    desoneracaoFolha: {
      sujeito: false,
      aliquota: "Não aplicável",
      baseLegal: "Lei nº 12.546/2011 (CPRB) e alterações posteriores.",
    },
    icms: {
      aliquotaInterna: estado ? estado.interna : "Consultar legislação estadual",
      aliquotaDiferenciada: "Não há alíquota diferenciada prevista para esta NCM",
      fcp: estado ? estado.fcp : "Consultar legislação estadual",
      baseReduzidaPropria: "Sem redução de base de cálculo prevista",
      baseReduzidaSt: "Sem redução de base de cálculo para ICMS-ST",
      naoIncidencia: "Não há hipótese de não incidência ou imunidade específica",
      isencao: "Sem isenção específica prevista para esta NCM",
      diferimento: "Sem diferimento previsto para operações internas",
      suspensao: "Sem suspensão prevista",
      st: { sujeito: false, cest: "Não aplicável", mvaOriginal: "Não aplicável" },
      baseLegal: estado
        ? "RICMS/" + estado.sigla + " e Convênios/Protocolos ICMS aplicáveis."
        : "Consultar RICMS do estado selecionado.",
      informacoesComplementares:
        "Confirme benefícios fiscais regionais e protocolos de substituição tributária antes da emissão do documento fiscal.",
    },
  };
}
