// Gestor Routiner - Site Constants

export const SITE_CONFIG = {
  name: "Gestor Routiner",
  shortName: "Routine",
  tagline: "Gestão inteligente para escritórios",
  whatsapp: "5598981895761",
  phone: "(98) 98189-5761",
  email: "diascharles53@gmail.com",
  adminEmail: "gestaodecontabilidad3@gmail.com",
  instagram: "https://www.instagram.com/startc_tecnologias/",
  address: "São Luís - MA",
  hours: "Seg a Sex: 08h às 18h",
  developer: "StarC Tecnologias",
  developerUrl: "https://startctecnologias.com",
};

export const PRODUCTS = [
  {
    name: "Gestor Routiner",
    slug: "gestor-routine",
    tagline: "Nossa principal ferramenta de gestão",
    description: "Plataforma completa e robusta desenvolvida para modernizar a gestão de escritórios contábeis. Integra todos os departamentos em um único sistema — do fiscal ao financeiro, do pessoal ao processual — com controle preciso de processos, responsáveis e prazos.",
    features: [
      "Gestão completa de empresas PJ e PF com cadastros detalhados",
      "Departamento Fiscal com workflow automatizado e conferências",
      "Departamento Pessoal integrado com folha, férias e admissões",
      "Controle Financeiro com extrato bancário, categorização e DRE",
      "Controle de Logística completo com rastreio de entregas",
      "Processos definidos com responsáveis e prazos por departamento",
      "Portal do cliente com acesso a impostos, documentos e solicitações",
      "PDV com controle de estoque, vendas, compras e entregas",
      "Agenda inteligente e tarefas por usuário e departamento",
      "Relatórios gerenciais e dashboards em tempo real",
      "API completa para integrações com sistemas externos",
      "Multiusuário com permissões por módulo e departamento",
    ],
    highlighted: true,
    badge: "Produto Principal",
  },
  {
    name: "NeyBot",
    slug: "neybot",
    tagline: "Robô de Automação Contábil para Windows",
    description: "Robô desktop para Windows integrado com prefeituras do Maranhão e com o Gestor Routiner. Automatiza emissão de notas fiscais, download de certidões, captura de pendências da SEFAZ NET e muito mais — tudo direto no computador do escritório.",
    features: [
      "Emissão automática de notas fiscais em prefeituras do MA",
      "Integração direta com o Gestor Routiner para cadastro de empresas",
      "Download automático de certidões de todas as empresas",
      "Captura de telas de pendências da SEFAZ NET do Maranhão",
      "Cadastro manual ou automático de empresas e tomadores",
      "Ferramentas com Inteligência Artificial para análise fiscal",
      "Salva documentos organizados direto no computador",
      "Compatível com diversas prefeituras do Maranhão",
    ],
    highlighted: false,
    badge: "Automação",
  },
];

export const SERVICES = [
  {
    name: "Sistemas Sob Demanda",
    slug: "sistemas",
    icon: "Code",
    description: "Desenvolvemos sistemas personalizados para sua necessidade específica",
    longDescription: "Criamos soluções web e mobile do zero, projetadas exclusivamente para o seu negócio.",
  },
  {
    name: "Automação de Processos",
    slug: "automacao",
    icon: "Bot",
    description: "Automatize tarefas repetitivas e ganhe produtividade",
    longDescription: "Bots, scripts e integrações para eliminar trabalho manual.",
  },
  {
    name: "Integrações e APIs",
    slug: "integracoes",
    icon: "Link",
    description: "Conecte seus sistemas e centralize informações",
    longDescription: "Desenvolvimento de APIs e integrações entre plataformas.",
  },
  {
    name: "Consultoria Tech",
    slug: "consultoria",
    icon: "Lightbulb",
    description: "Orientação técnica para suas decisões de tecnologia",
    longDescription: "Análise e planejamento de soluções tecnológicas.",
  },
];

export const CERTIFICATE_TYPES = [
  { value: "A1_PF", label: "A1 Pessoa Física", preco: 160 },
  { value: "A1_PJ", label: "A1 Pessoa Jurídica", preco: 250 },
  { value: "A3_PF", label: "A3 Pessoa Física", preco: 200 },
  { value: "A3_PJ", label: "A3 Pessoa Jurídica", preco: 300 },
];

export const CERTIFICATES = [
  {
    name: "Certificado PF",
    slug: "pf",
    description: "Certificado Digital para Pessoa Física",
    price: "160",
    features: [
      "e-CPF A1 ou A3",
      "Válido por 1 a 3 anos",
      "Assinatura digital",
      "Acesso a sistemas Gov.br",
    ],
    whatsappMessage: "Olá! Quero Certificado Digital PF (R$ 160).",
  },
  {
    name: "Certificado PJ",
    slug: "pj",
    description: "Certificado Digital para Pessoa Jurídica",
    price: "250",
    features: [
      "e-CNPJ A1 ou A3",
      "Válido por 1 a 3 anos",
      "Nota fiscal eletrônica",
      "Acesso a sistemas Gov.br",
    ],
    whatsappMessage: "Olá! Quero Certificado Digital PJ (R$ 250).",
  },
];

// Legacy - keeping for backward compatibility
export const PLANS = PRODUCTS;

export const SEGMENTS = [
  {
    name: "Contabilidades",
    slug: "contabilidades",
    icon: "Calculator",
    description: "Sistemas especializados para o setor contábil",
    longDescription: "Desenvolvemos soluções sob medida para escritórios de contabilidade.",
  },
  {
    name: "Empresas",
    slug: "empresas",
    icon: "Building2",
    description: "Sistemas de gestão empresarial",
    longDescription: "Automatize e organize os processos da sua empresa.",
  },
  {
    name: "Startups",
    slug: "startups",
    icon: "Rocket",
    description: "MVPs e produtos digitais",
    longDescription: "Transformamos sua ideia em um produto funcional.",
  },
];

export const CONTENTS = [
  {
    title: "Por que desenvolver um sistema sob medida?",
    slug: "sistema-sob-medida",
    excerpt: "Descubra as vantagens de ter um sistema desenvolvido para sua necessidade.",
    category: "Desenvolvimento",
    date: "2026-02-08",
  },
  {
    title: "Automação: o primeiro passo para escalar",
    slug: "automacao-escalar",
    excerpt: "Como a automação pode transformar a produtividade da sua empresa.",
    category: "Automação",
    date: "2026-02-07",
  },
  {
    title: "Integrações que conectam seu negócio",
    slug: "integracoes-negocios",
    excerpt: "Centralize dados e elimine retrabalho com integrações inteligentes.",
    category: "Integrações",
    date: "2026-02-06",
  },
];
