import {
  CST_ICMS,
  CSOSN,
  CST_PIS_COFINS,
  CST_IPI,
  MODALIDADE_BC_ICMS,
  MODALIDADE_BC_ST,
  MOTIVO_DESONERACAO,
  CFOPS,
  CatalogOption,
  TaxType,
} from "./catalogs";

export type FieldType = "text" | "textarea" | "number" | "percent" | "select" | "checkbox";

export interface FieldDef {
  key: string;
  label: string;
  type: FieldType;
  options?: CatalogOption[];
  placeholder?: string;
  help?: string;
  /** Ocupa a largura total no layout de coluna única. */
  wide?: boolean;
  /** Select que exibe apenas o valor no gatilho (descrição fica só na lista aberta). */
  valueOnly?: boolean;
}

export interface ColumnDef {
  key: string;
  label: string;
  /** Oculta o título da coluna (layout de coluna única). */
  hideLabel?: boolean;
  fields: FieldDef[];
}

export interface TaxFormDef {
  /** Colunas por tipo de operação; formulários simples usam uma única coluna. */
  columns: ColumnDef[];
  /** Campos que valem para toda a configuração (fora das colunas). */
  commonFields?: FieldDef[];
  /** Blocos opcionais (origem estrangeira, Simples Nacional). */
  extraSections?: { key: string; label: string; fields: FieldDef[] }[];
  /** "wide": coluna única larga com bloco de informações complementares (PIS/COFINS). */
  layout?: "grid" | "wide";
  /** Exibe o bloco "Informações Complementares para a Nota Fiscal". */
  infoComplementar?: boolean;
}

const f = (key: string, label: string, type: FieldType, extra: Partial<FieldDef> = {}): FieldDef => ({
  key, label, type, ...extra,
});

const icmsFields = (): FieldDef[] => [
  f("cst", "CST", "select", { options: CST_ICMS }),
  f("modalidade_bc", "Modalidade da base de cálculo", "select", { options: MODALIDADE_BC_ICMS }),
  f("reducao_bc", "Redução de base (%)", "percent"),
  f("aliquota", "Alíquota (%)", "percent"),
  f("motivo_desoneracao", "Motivo da desoneração", "select", { options: MOTIVO_DESONERACAO }),
  f("valor_desoneracao", "Valor desonerado", "number"),
  f("codigo_beneficio", "Código de benefício fiscal (cBenef)", "text", { placeholder: "Ex.: MA000001" }),
];

const stFields = (): FieldDef[] => [
  f("cst", "CST", "select", { options: CST_ICMS }),
  f("modalidade_bc_st", "Modalidade da base de cálculo ST", "select", { options: MODALIDADE_BC_ST }),
  f("mva", "MVA / IVA (%)", "percent"),
  f("reducao_bc_st", "Redução de base ST (%)", "percent"),
  f("aliquota_st", "Alíquota ST (%)", "percent"),
  f("aliquota_interna_destino", "Alíquota interna no destino (%)", "percent"),
];

const pisCofinsFields = (nome: string): FieldDef[] => [
  f("cst", `Situação Tributária do ${nome}`, "select", { options: CST_PIS_COFINS, wide: true }),
  f("aliquota", "Alíquota (%)", "percent"),
  f("aliquota_valor", "Alíquota por unidade (R$)", "number"),
  f("reducao_bc", "Redução de base (%)", "percent"),
];

export const TAX_FORM_DEFS: Record<TaxType, TaxFormDef> = {
  cfop: {
    infoComplementar: true,
    columns: [
      {
        key: "geral",
        label: "Operação",
        fields: [
          f("cfop_venda", "CFOP de Venda / Revenda", "select", { options: CFOPS, valueOnly: true }),
          f("cfop_consumo_final", "CFOP de Consumo Final", "select", { options: CFOPS, valueOnly: true }),
          f("cfop_devolucao", "CFOP de Devolução", "select", { options: CFOPS, valueOnly: true }),
        ],
      },
    ],
    commonFields: [
      f("movimenta_estoque", "Movimenta estoque (baixa)", "checkbox"),
      f("gera_contas_receber", "Gera contas a receber", "checkbox"),
      f("gera_financeiro", "Gera lançamento financeiro", "checkbox"),
    ],
  },
  icms: {
    infoComplementar: true,
    columns: [
      { key: "venda", label: "Venda / Revenda", fields: icmsFields() },
      { key: "consumidor_contribuinte", label: "Consumidor Final Contribuinte", fields: icmsFields() },
      { key: "consumidor_nao_contribuinte", label: "Consumidor Final Não Contribuinte", fields: icmsFields() },
    ],
    extraSections: [
      {
        key: "origem_estrangeira",
        label: "Produto de origem estrangeira",
        fields: [
          f("cst", "CST", "select", { options: CST_ICMS }),
          f("aliquota", "Alíquota (%)", "percent"),
        ],
      },
      {
        key: "simples_nacional",
        label: "Empresa do Simples Nacional (CSOSN)",
        fields: [
          f("csosn", "CSOSN", "select", { options: CSOSN }),
          f("aliquota_credito", "Alíquota de crédito (%)", "percent"),
        ],
      },
    ],
  },
  icms_st: {
    infoComplementar: true,
    columns: [
      { key: "venda", label: "Venda / Revenda", fields: stFields() },
      { key: "consumidor_contribuinte", label: "Consumidor Final Contribuinte", fields: stFields() },
    ],
  },
  ipi: {
    infoComplementar: true,
    columns: [
      {
        key: "geral",
        label: "IPI",
        fields: [
          f("cst", "CST", "select", { options: CST_IPI }),
          f("aliquota", "Alíquota (%)", "percent"),
          f("codigo_enquadramento", "Código de enquadramento", "text", { placeholder: "Ex.: 999" }),
        ],
      },
    ],
  },
  pis: {
    layout: "wide",
    infoComplementar: true,
    columns: [{ key: "geral", label: "PIS", hideLabel: true, fields: pisCofinsFields("PIS") }],
  },
  cofins: {
    layout: "wide",
    infoComplementar: true,
    columns: [{ key: "geral", label: "COFINS", hideLabel: true, fields: pisCofinsFields("COFINS") }],
  },
  difal: {
    infoComplementar: true,
    columns: [
      {
        key: "geral",
        label: "DIFAL",
        fields: [
          f("aliquota_interna_destino", "Alíquota interna do destino (%)", "percent"),
          f("aliquota_interestadual", "Alíquota interestadual (%)", "percent"),
          f("reducao_bc_destino", "Redução de base no destino (%)", "percent"),
          f("partilha_destino", "Partilha destino (%)", "percent"),
        ],
      },
    ],
  },
  fcp: {
    infoComplementar: true,
    columns: [
      {
        key: "geral",
        label: "FCP",
        fields: [
          f("aliquota_fcp", "Alíquota FCP (%)", "percent"),
          f("aliquota_fcp_st", "Alíquota FCP-ST (%)", "percent"),
          f("base_fcp", "Base de cálculo do FCP", "number"),
        ],
      },
    ],
  },
  ibs_cbs: {
    columns: [
      {
        key: "geral",
        label: "IBS / CBS",
        fields: [
          f("cst_ibs_cbs", "CST IBS/CBS", "text", { placeholder: "Ex.: 000" }),
          f("classificacao_tributaria", "Classificação tributária (cClassTrib)", "text"),
          f("aliquota_ibs_uf", "Alíquota IBS Estadual (%)", "percent"),
          f("aliquota_ibs_mun", "Alíquota IBS Municipal (%)", "percent"),
          f("aliquota_cbs", "Alíquota CBS (%)", "percent"),
          f("reducao_aliquota", "Redução de alíquota (%)", "percent"),
        ],
      },
    ],
  },
  ibpt: {
    columns: [
      {
        key: "geral",
        label: "IBPT",
        fields: [
          f("aliquota_nacional", "Tributo federal nacional (%)", "percent"),
          f("aliquota_importado", "Tributo federal importado (%)", "percent"),
          f("aliquota_estadual", "Tributo estadual (%)", "percent"),
          f("aliquota_municipal", "Tributo municipal (%)", "percent"),
          f("fonte", "Fonte", "text", { placeholder: "IBPT" }),
        ],
      },
    ],
  },
};
