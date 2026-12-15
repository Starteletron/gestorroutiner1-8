# Plano de Melhoria do Relatório Gerencial

Ajustes na interface, filtragem dinâmica de categorias por empresa e geração de relatório personalizado (espelho).

## Mudanças

### Interface e Estilo
- Corrigir o fundo branco na parte inferior em modo dark no componente principal.
- Garantir que o container ocupe a altura total corretamente sem deixar áreas sem tema.

### Filtragem de Categorias
- No `ExpeditionAbcReportDialog.tsx` e `GiroMovimentacaoTab.tsx`, ajustar o carregamento das categorias para que, ao selecionar uma empresa (Matriz ou Filial), apenas as categorias vinculadas a essa unidade específica sejam exibidas no filtro.

### Geração de Relatório Personalizado (Espelho)
- Implementar funcionalidade de "Relatório Espelho":
  - Permitir que o usuário selecione quais colunas e seções deseja incluir no PDF/Excel.
  - O relatório gerado deve refletir exatamente a visão filtrada e ordenada na tela.
  - Adicionar um diálogo de configuração antes da exportação para marcar/desmarcar itens (Gráficos, Tabela, Resumo, KPIs).

## Detalhes Técnicos
- Atualizar queries de `product_categories` para filtrar estritamente pelo `company_id` selecionado no dropdown.
- Adicionar estado de `visibleColumns` e `reportSections` nos diálogos de relatório.
- Refatorar funções `exportExcel` e `generatePDF` para aceitar parâmetros de visibilidade.
- Ajustar classes CSS em `ClienteRelatorioGerencial.tsx` para `min-h-screen` e cores semânticas.
