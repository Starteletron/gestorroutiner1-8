// Process types and their default steps
export const PROCESS_TYPES = [
  { value: 'abertura', label: 'Abertura de Empresa', color: 'bg-green-500' },
  { value: 'alteracao', label: 'Alteração Contratual', color: 'bg-blue-500' },
  { value: 'legalizacao', label: 'Legalização', color: 'bg-purple-500' },
  { value: 'baixa', label: 'Baixa/Encerramento', color: 'bg-red-500' },
] as const;

// Subtypes for alteração
export const ALTERACAO_SUBTYPES = [
  { value: 'mei_para_simples', label: 'MEI para Simples Nacional (ME/EPP)' },
  { value: 'mudanca_endereco', label: 'Mudança de Endereço' },
  { value: 'inclusao_socio', label: 'Inclusão de Sócio' },
  { value: 'exclusao_socio', label: 'Exclusão de Sócio' },
  { value: 'alteracao_capital', label: 'Alteração de Capital Social' },
  { value: 'alteracao_atividade', label: 'Alteração de Atividade/CNAE' },
  { value: 'alteracao_nome', label: 'Alteração de Razão Social/Nome Fantasia' },
  { value: 'outros', label: 'Outra Alteração' },
] as const;

export const PROCESS_STATUS = [
  { value: 'novo', label: 'Novo', color: 'bg-slate-500' },
  { value: 'em_andamento', label: 'Em Andamento', color: 'bg-blue-500' },
  { value: 'aguardando_cliente', label: 'Aguardando Cliente', color: 'bg-yellow-500' },
  { value: 'aguardando_orgao', label: 'Aguardando Órgão', color: 'bg-orange-500' },
  { value: 'concluido', label: 'Concluído', color: 'bg-green-500' },
  { value: 'cancelado', label: 'Cancelado', color: 'bg-red-500' },
] as const;

export const PROCESS_PRIORITY = [
  { value: 'baixa', label: 'Baixa', color: 'text-slate-500' },
  { value: 'media', label: 'Média', color: 'text-yellow-500' },
  { value: 'alta', label: 'Alta', color: 'text-orange-500' },
  { value: 'urgente', label: 'Urgente', color: 'text-red-500' },
] as const;

// Access types for process (login/password storage)
export const ACCESS_TYPES = [
  { value: 'estado', label: 'Portal Estadual (SEFAZ)', icon: '🏛️' },
  { value: 'prefeitura', label: 'Portal Municipal (Prefeitura)', icon: '🏢' },
  { value: 'ecac', label: 'e-CAC (Receita Federal)', icon: '🔐' },
  { value: 'sintegra', label: 'Sintegra', icon: '📊' },
  { value: 'caixa', label: 'Caixa Econômica Federal', icon: '🏦' },
  { value: 'dominio', label: 'Sistema Domínio', icon: '💻' },
  { value: 'outros', label: 'Outros', icon: '🔑' },
] as const;

// Default steps for each process type
export const DEFAULT_STEPS: Record<string, string[]> = {
  abertura: [
    'Coleta de documentos do sócio',
    'Análise e validação de dados',
    'Consulta viabilidade empresarial',
    'Elaboração do Contrato Social',
    'Registro na Junta Comercial',
    'Obtenção do CNPJ',
    'Inscrição Estadual',
    'Inscrição Municipal',
    'Alvará de Funcionamento',
    'Emissão de Certificado Digital',
    'Configuração contábil no sistema',
  ],
  alteracao: [
    'Análise da alteração solicitada',
    'Coleta de documentos necessários',
    'Elaboração da Alteração Contratual',
    'Registro na Junta Comercial',
    'Atualização do CNPJ (se aplicável)',
    'Atualização Inscrição Estadual (se aplicável)',
    'Atualização Inscrição Municipal (se aplicável)',
    'Atualização do Alvará (se aplicável)',
    'Atualização no sistema contábil',
  ],
  legalizacao: [
    'Análise da documentação existente',
    'Levantamento de pendências',
    'Obtenção de certidões negativas',
    'Regularização de cadastros',
    'Obtenção de licenças/alvarás',
    'Registro em órgãos de classe',
    'Atualização cadastral completa',
  ],
  baixa: [
    'Análise de pendências fiscais',
    'Apuração de débitos tributários',
    'Distrato Social/Declaração de extinção',
    'Baixa na Junta Comercial',
    'Baixa do CNPJ na Receita Federal',
    'Baixa da Inscrição Estadual',
    'Baixa da Inscrição Municipal',
    'Cancelamento do Alvará',
    'Arquivamento de documentos',
  ],
};

// Required documents per process type
export const REQUIRED_DOCUMENTS: Record<string, string[]> = {
  abertura: [
    'RG ou CNH do Sócio',
    'CPF do Sócio',
    'Comprovante de Residência',
    'Título de Eleitor',
    'Comprovante de Inscrição Imobiliária / IPTU',
  ],
  alteracao: [
    'Contrato Social Atual',
    'Última Alteração Contratual',
    'Documentos dos Novos Sócios (se aplicável)',
    'Comprovante do Novo Endereço (se aplicável)',
  ],
  legalizacao: [
    'Contrato Social',
    'Cartão CNPJ',
    'Inscrição Estadual',
    'Inscrição Municipal',
    'Alvará de Funcionamento',
    'Certidões Negativas',
  ],
  baixa: [
    'Contrato Social e Alterações',
    'Cartão CNPJ',
    'Certidões Negativas Federal, Estadual e Municipal',
    'Livros Fiscais',
    'RAIS Negativa',
  ],
};
