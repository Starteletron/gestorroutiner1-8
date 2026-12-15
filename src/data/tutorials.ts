import { BookOpen, Users, Calculator, TrendingUp, Warehouse, Settings, type LucideIcon } from "lucide-react";

import passo1 from "@/assets/tutoriais/dp-passo-1.png.asset.json";
import passo2 from "@/assets/tutoriais/dp-passo-2.png.asset.json";
import passo3 from "@/assets/tutoriais/dp-passo-3.png.asset.json";
import passo4 from "@/assets/tutoriais/dp-passo-4.png.asset.json";
import passo5 from "@/assets/tutoriais/dp-passo-5.png.asset.json";
import passo6 from "@/assets/tutoriais/dp-passo-6.png.asset.json";
import imp1 from "@/assets/tutoriais/impostos-passo-1.png.asset.json";
import imp2 from "@/assets/tutoriais/impostos-passo-2.png.asset.json";
import imp3 from "@/assets/tutoriais/impostos-passo-3.png.asset.json";
import imp4 from "@/assets/tutoriais/impostos-passo-4.png.asset.json";
import imp5 from "@/assets/tutoriais/impostos-passo-5.png.asset.json";
import imp6 from "@/assets/tutoriais/impostos-passo-6.png.asset.json";
import rhFolhas from "@/assets/tutoriais/rh-folhas-recibos.png.asset.json";
import rhRelatorios from "@/assets/tutoriais/rh-relatorios-fgts-inss.png.asset.json";

export type TutorialCategoryId =
  | "dp"
  | "fiscal"
  | "contabil"
  | "financeiro"
  | "estoque"
  | "configuracoes";

export interface TutorialCategory {
  id: TutorialCategoryId;
  label: string;
  description: string;
  icon: LucideIcon;
}

export const TUTORIAL_CATEGORIES: TutorialCategory[] = [
  { id: "dp", label: "Departamento Pessoal", description: "Rotinas, folha, impostos e relatórios do DP", icon: Users },
  { id: "fiscal", label: "Fiscal", description: "Notas fiscais, apurações e obrigações", icon: Calculator },
  { id: "contabil", label: "Contábil", description: "Plano de contas, balancetes e conciliações", icon: BookOpen },
  { id: "financeiro", label: "Financeiro", description: "Lançamentos, categorias e centros de custo", icon: TrendingUp },
  { id: "estoque", label: "Estoque e PDV", description: "Produtos, separação, expedição e vendas", icon: Warehouse },
  { id: "configuracoes", label: "Configurações", description: "Usuários, permissões e integrações", icon: Settings },
];

export interface TutorialStep {
  title: string;
  body: string;
  /** Lista opcional de itens objetivos do passo */
  bullets?: string[];
  tip?: string;
  warning?: string;
  image?: string;
  imageAlt?: string;
}

export interface Tutorial {
  slug: string;
  category: TutorialCategoryId;
  title: string;
  summary: string;
  keywords: string[];
  readingMinutes: number;
  updatedAt: string;
  steps: TutorialStep[];
}

export const TUTORIALS: Tutorial[] = [
  {
    slug: "dp-anexar-impostos-e-relatorios",
    category: "dp",
    title: "Anexar impostos e relatórios no Departamento Pessoal",
    summary:
      "Passo a passo para lançar a folha, os recibos, as guias de FGTS, INSS e IRRF e os relatórios da competência — e como marcar a tarefa quando não há imposto a recolher.",
    keywords: [
      "dp",
      "departamento pessoal",
      "anexar",
      "anexo",
      "imposto",
      "guia",
      "fgts",
      "inss",
      "irrf",
      "folha de pagamento",
      "recibos",
      "relatório",
      "competência",
      "sem imposto",
      "zip",
    ],
    readingMinutes: 4,
    updatedAt: "2026-09-02",
    steps: [
      {
        title: "Acesse o módulo DP",
        body:
          "No menu lateral, clique no ícone do Departamento Pessoal. Você também pode entrar pelo cartão “DP – Departamento Pessoal e folha” disponível na tela inicial.",
        tip: "Se o módulo DP não aparecer para você, peça ao administrador para habilitar o módulo DP na empresa e vincular você como responsável.",
        image: passo1.url,
        imageAlt: "Tela inicial destacando o menu lateral e o cartão DP",
      },
      {
        title: "Abra a aba Rotinas",
        body:
          "Dentro do DP você verá as abas RH Dashboard, Rotinas, Pendências e Rotinas do sistema. Clique em “Rotinas” para gerenciar as tarefas de cada empresa.",
        image: passo2.url,
        imageAlt: "Abas do módulo DP com destaque para Rotinas",
      },
      {
        title: "Selecione a empresa",
        body:
          "Use o campo “Buscar empresa...” para localizar rapidamente o cliente e clique no cartão da empresa desejada para abrir as rotinas dela.",
        image: passo3.url,
        imageAlt: "Lista de empresas do módulo DP",
      },
      {
        title: "Escolha a competência e abra a aba Tarefas",
        body:
          "No canto superior direito, selecione a competência (mês/ano) que você vai trabalhar. Em seguida clique na aba “Tarefas” para ver a lista de documentos e impostos da competência.",
        bullets: [
          "O cartão “Tarefas Concluídas” mostra o andamento da competência.",
          "O botão “Abrir Drive” leva à pasta da empresa no Google Drive.",
        ],
        warning: "Confira sempre a competência antes de anexar: o arquivo fica vinculado ao mês selecionado.",
        image: passo4.url,
        imageAlt: "Painel da empresa no DP com seletor de competência e aba Tarefas",
      },
      {
        title: "Anexe o arquivo de cada tarefa",
        body:
          "Cada linha é uma tarefa: Folha de Pagamento, Recibos, FGTS, INSS, IRRF Folha, Relatório FGTS e Relatório INSS. Clique em “Anexar” e escolha o arquivo (PDF, imagem, Word ou Excel). Assim que o upload termina, a linha fica verde e mostra o nome do arquivo.",
        bullets: [
          "Ícone de olho: visualiza o arquivo dentro do sistema.",
          "Ícone de download: baixa o arquivo individualmente.",
          "Ícone X: remove o anexo e reabre a tarefa.",
          "Botão “Baixar tudo (ZIP)”: baixa todos os anexos da competência de uma vez.",
        ],
        tip:
          "As guias de INSS, FGTS e IRRF anexadas aqui aparecem automaticamente na área de Impostos do cliente — não é preciso anexar duas vezes.",
        image: passo5.url,
        imageAlt: "Lista de tarefas da competência com botão Anexar em destaque",
      },
      {
        title: "Quando não houver imposto, use “Sem imposto”",
        body:
          "Se na competência não houver guia a recolher (por exemplo, IRRF sem retenção), clique no botão “Sem imposto” ao lado de “Anexar”. A tarefa é concluída, fica registrada como sem imposto e o cliente deixa de vê-la como pendência.",
        bullets: [
          "O botão “Sem imposto” aparece apenas nas tarefas de imposto (FGTS, INSS, IRRF).",
          "Para voltar atrás, clique em “Desfazer” na mesma linha e a tarefa volta a ficar pendente.",
        ],
        warning: "Só marque “Sem imposto” após conferir a apuração: essa marcação também reflete na área do cliente.",
        image: passo6.url,
        imageAlt: "Tarefa IRRF Folha com o botão Sem imposto em destaque",
      },
    ],
  },
  {
    slug: "impostos-acessar-guias-e-informar-pagamento",
    category: "fiscal",
    title: "Acessar as guias de impostos e informar o pagamento com comprovante",
    summary:
      "Como abrir a área de Impostos, baixar a guia (DAS, FGTS, INSS, IRRF ou TVI), informar o pagamento com data, comprovante e observações, e consultar os parcelamentos.",
    keywords: [
      "imposto",
      "impostos",
      "guia",
      "das",
      "simples nacional",
      "fgts",
      "inss",
      "irrf",
      "tvi",
      "parcelamento",
      "comprovante",
      "informar pagamento",
      "baixar guia",
      "vencimento",
      "pagamento",
    ],
    readingMinutes: 4,
    updatedAt: "2026-09-02",
    steps: [
      {
        title: "Acesse a área de Impostos",
        body:
          "No menu lateral, clique no ícone de Impostos. No topo da tela ficam as abas de cada tributo: DAS Simples Nacional, FGTS, INSS, IRRF Folha, TVI e Parcelamentos. Os cartões “Guias em aberto” e “Valor em aberto” resumem o que ainda falta pagar na aba selecionada.",
        bullets: [
          "Use “Selecione o ano” para trocar o exercício.",
          "As sub-abas “Pendências” e “Em Dia” separam o que está em aberto do que já foi quitado.",
          "Um selo vermelho na aba indica que há guia pendente naquele imposto.",
        ],
        image: imp1.url,
        imageAlt: "Área de impostos com as abas de tributos e os cartões de resumo",
      },
      {
        title: "Baixe a guia do imposto",
        body:
          "Na linha da competência desejada, clique no botão de download na coluna “Guia” para abrir ou baixar o documento enviado pela contabilidade. A data de vencimento aparece em vermelho quando a guia está vencida, com a indicação de há quantos dias.",
        tip: "Se a coluna “Guia” estiver vazia, a contabilidade ainda não anexou o documento daquela competência.",
        image: imp2.url,
        imageAlt: "Coluna Guia com o botão de download destacado",
      },
      {
        title: "Clique em “Informar pagamento”",
        body:
          "Depois de pagar a guia, clique no botão “Informar pagamento” na coluna “Ações” da linha correspondente. Isso abre o formulário de confirmação e envia uma solicitação ao escritório contábil.",
        image: imp3.url,
        imageAlt: "Botão Informar pagamento na coluna Ações",
      },
      {
        title: "Preencha a data, anexe o comprovante e confirme",
        body:
          "No formulário “Informar Pagamento” confira os dados da guia (imposto, competência e valor) e preencha as informações do pagamento.",
        bullets: [
          "Data do pagamento: informe o dia em que a guia foi quitada.",
          "Comprovante de pagamento: clique em “Anexar” para enviar o arquivo, ou cole o link caso o comprovante esteja na nuvem (Drive, OneDrive etc.).",
          "Observações: escreva qualquer informação adicional para o escritório.",
          "Clique em “Confirmar Pagamento” para finalizar.",
        ],
        tip: "O comprovante é opcional, mas ajuda o contador a confirmar o pagamento mais rápido.",
        image: imp4.url,
        imageAlt: "Formulário Informar Pagamento com data, comprovante e observações",
      },
      {
        title: "Confira o comprovante enviado",
        body:
          "Após confirmar, o arquivo fica disponível na coluna “Comprovante”. Clique no ícone para visualizar ou baixar o que foi enviado. Se precisar corrigir, abra novamente “Informar pagamento” e envie um novo comprovante.",
        warning: "A situação da guia só muda para “Pago” depois que o escritório confirmar o pagamento informado.",
        image: imp5.url,
        imageAlt: "Coluna Comprovante com o ícone de visualização do arquivo",
      },
      {
        title: "Acompanhe os parcelamentos",
        body:
          "Na aba “Parcelamentos” você vê os contratos ativos, o valor da parcela mensal, quantas parcelas restam e quantas guias estão pendentes. Clique na seta ao lado de cada contrato para expandir e ver as parcelas, baixar a guia e informar o pagamento do mesmo jeito.",
        bullets: [
          "O aviso amarelo indica guias já anexadas aguardando confirmação de pagamento.",
          "Use “Exportar PDF” para gerar o resumo dos seus parcelamentos.",
        ],
        image: imp6.url,
        imageAlt: "Aba Parcelamentos com a lista de contratos e o botão de expandir",
      },
    ],
  },
  {
    slug: "rh-acessar-folha-recibos-e-relatorios",
    category: "dp",
    title: "Acessar folha de pagamento, recibos e relatórios de FGTS e INSS no RH",
    summary:
      "Onde encontrar, no módulo RH, os documentos anexados pela contabilidade: folha de pagamento, recibos e os relatórios de FGTS e INSS de cada competência — e como baixá-los.",
    keywords: [
      "rh",
      "folha e recibos",
      "folha de pagamento",
      "recibos",
      "demonstrativos",
      "relatório fgts",
      "relatório inss",
      "baixar",
      "download",
      "competência",
      "dp",
      "documentos",
    ],
    readingMinutes: 3,
    updatedAt: "2026-09-02",
    steps: [
      {
        title: "Abra o módulo RH",
        body:
          "No menu lateral, clique no ícone de RH (pessoas). A tela abre com as abas Dashboard, Lista, Metas, Adiantamentos, Contratos, Salários e Folha e Recibos.",
        tip: "Os documentos aparecem mesmo que a empresa ainda não tenha funcionários cadastrados no sistema.",
      },
      {
        title: "Entre na aba “Folha e Recibos”",
        body:
          "Clique na aba “Folha e Recibos”, no fim da barra de abas. Dentro dela existem duas sub-abas: “Folha e Recibos” e “Relatórios (FGTS e INSS)”.",
        image: rhFolhas.url,
        imageAlt: "Aba Folha e Recibos do RH com os documentos da competência",
      },
      {
        title: "Baixe a folha de pagamento e os recibos",
        body:
          "Na sub-aba “Folha e Recibos”, cada competência (ex.: ago/2026) aparece como um bloco. Clique na seta para expandir e veja os “Documentos da competência”: Folha de Pagamento e Recibos. Clique no ícone de download ao lado de cada documento para baixar.",
        bullets: [
          "Os selos à direita mostram quantas folhas e recibos existem na competência.",
          "Use “Buscar funcionário...” para filtrar documentos individuais quando houver funcionários cadastrados.",
        ],
        tip: "Esses arquivos são exatamente os que a contabilidade anexou nas tarefas do Departamento Pessoal.",
      },
      {
        title: "Veja os relatórios de FGTS e INSS",
        body:
          "Clique na sub-aba “Relatórios (FGTS e INSS)”. Cada competência mostra dois cartões: FGTS e INSS, com os relatórios enviados pela contabilidade. Use o ícone de download à direita de cada item para salvar o arquivo.",
        bullets: [
          "O contador da competência indica quantos relatórios foram anexados.",
          "Se um cartão estiver vazio, o relatório daquela competência ainda não foi enviado.",
        ],
        warning:
          "As guias de pagamento (FGTS, INSS e IRRF) não ficam aqui: elas aparecem na área de Impostos, junto com o botão de informar pagamento.",
        image: rhRelatorios.url,
        imageAlt: "Sub-aba Relatórios (FGTS e INSS) com os cartões de cada relatório",
      },
    ],
  },
];

export const getTutorialBySlug = (slug?: string) => TUTORIALS.find((t) => t.slug === slug);

export const getCategory = (id: TutorialCategoryId) =>
  TUTORIAL_CATEGORIES.find((c) => c.id === id) ?? TUTORIAL_CATEGORIES[0];
