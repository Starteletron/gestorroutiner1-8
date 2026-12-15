export type AccountingCategoryOption = {
  value: string;
  label: string;
  group: "Recorrentes" | "Serviços Contábeis" | "Legalizações" | "Certificados" | "Outros Serviços";
};

export const ACCOUNTING_INCOME_CATEGORIES: AccountingCategoryOption[] = [
  // Serviços recorrentes
  { value: "honorarios", label: "Honorários Mensais", group: "Recorrentes" },
  { value: "consultoria", label: "Consultoria", group: "Recorrentes" },

  // Serviços contábeis avulsos
  { value: "balanco", label: "Balanço/Demonstrações", group: "Serviços Contábeis" },
  { value: "declaracao_ir", label: "Declaração IR (PF/PJ)", group: "Serviços Contábeis" },
  { value: "defis", label: "DEFIS", group: "Serviços Contábeis" },
  { value: "ecf", label: "ECF", group: "Serviços Contábeis" },
  { value: "ecd", label: "ECD/SPED Contábil", group: "Serviços Contábeis" },
  { value: "dirf", label: "DIRF", group: "Serviços Contábeis" },
  { value: "rais", label: "RAIS/eSocial", group: "Serviços Contábeis" },

  // Legalizações
  { value: "abertura", label: "Abertura de Empresa", group: "Legalizações" },
  { value: "alteracao", label: "Alteração Contratual", group: "Legalizações" },
  { value: "encerramento", label: "Encerramento/Baixa", group: "Legalizações" },
  { value: "transformacao", label: "Transformação Societária", group: "Legalizações" },
  { value: "cisao_fusao", label: "Cisão/Fusão/Incorporação", group: "Legalizações" },
  { value: "filial", label: "Abertura/Baixa de Filial", group: "Legalizações" },
  { value: "alvara", label: "Alvará/Licenças", group: "Legalizações" },
  { value: "regularizacao", label: "Regularização Cadastral", group: "Legalizações" },

  // Certificados
  { value: "certificado_a1", label: "Certificado A1", group: "Certificados" },
  { value: "certificado_a3", label: "Certificado A3", group: "Certificados" },
  { value: "certificado_renovacao", label: "Renovação Certificado", group: "Certificados" },

  // Outros serviços
  { value: "recuperacao_credito", label: "Recuperação de Crédito", group: "Outros Serviços" },
  { value: "parcelamento", label: "Parcelamento Fiscal", group: "Outros Serviços" },
  { value: "certidoes", label: "Emissão de Certidões", group: "Outros Serviços" },
  { value: "pericia", label: "Perícia Contábil", group: "Outros Serviços" },
  { value: "laudo", label: "Laudos/Pareceres", group: "Outros Serviços" },
  { value: "planejamento", label: "Planejamento Tributário", group: "Outros Serviços" },
  { value: "outros", label: "Outros", group: "Outros Serviços" },
];

export const getIncomeCategoryLabel = (value: string) =>
  ACCOUNTING_INCOME_CATEGORIES.find((c) => c.value === value)?.label || value;
