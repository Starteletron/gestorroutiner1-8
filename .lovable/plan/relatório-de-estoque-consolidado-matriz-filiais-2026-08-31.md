# Relatório de estoque consolidado (matriz + filiais)

Hoje o relatório em Excel de estoque só existe dentro do módulo de Estoque (PDV) e sempre gera os dados da unidade selecionada. No Relatório Gerencial passa a existir uma aba "Estoque" que gera a mesma planilha, porém com matriz e todas as filiais juntas.

## O que muda

### Nova aba "Estoque" no Relatório Gerencial
- Ao lado de "Curva ABC" e "Giro e Movimentação" entra a aba "Estoque".
- A aba lista as unidades incluídas (matriz + filiais) com o total de produtos de cada uma, e permite marcar/desmarcar quais unidades entram na planilha (padrão: todas).
- Botão "Gerar planilha" abre o mesmo diálogo de configuração já usado no estoque (presets, colunas, filtros de ativo/estoque baixo/preço, abas opcionais de SNs, avarias e movimentações).

### Coluna de unidade
- A planilha consolidada ganha uma coluna "Unidade" (nome da matriz/filial dona do produto), sempre incluída quando o relatório é gerado pelo Relatório Gerencial.
- A ordenação padrão passa a agrupar por unidade e depois por nome do produto.
- A linha TOTAL no fim continua somando apenas quantidades e valores.

### Números iguais aos do painel de estoque
- Para cada unidade são carregados os mesmos dados que o painel usa: saldo do produto, quantidade em composições (kits) e contagem de SNs disponíveis para produtos controlados por número de série.
- Assim o total consolidado é a soma exata do que cada unidade mostra na sua própria tela.

## Detalhes técnicos

- `src/pages/cliente/ClienteRelatorioGerencial.tsx`: adicionar `TabsTrigger`/`TabsContent` "estoque" renderizando um novo `EstoqueConsolidadoTab`, passando `scopedCompanyIds` e `companyNameMap` já calculados na página.
- Novo `src/components/cliente/armazem/EstoqueConsolidadoTab.tsx`:
  - busca paginada (blocos de 1000, padrão de `useCatalog.ts`) de `products` com `.in("company_id", scopedCompanyIds)`;
  - busca `product_kits` + `product_kit_items` e `product_serial_numbers` das mesmas empresas para montar `productsInKits`, `productsWithSerials` e `serialAvailableCountByProduct` (mesma regra de `PDVEstoque.tsx`);
  - checkboxes de unidades filtram os `company_id` antes de repassar ao diálogo;
  - renderiza `StockReportDialog` com os dados agregados.
- `src/components/cliente/StockReportDialog.tsx`:
  - novas props opcionais `unitNameByProductId?: Record<string,string>` e `triggerLabel?: string`;
  - quando `unitNameByProductId` existe, adicionar a coluna `unidade` ("Unidade") ao início das colunas selecionadas (junto do bloco `ALWAYS_COLUMNS`) e ordenar por unidade + nome;
  - nada muda no uso atual em `PDVEstoque.tsx` (props ausentes = comportamento atual).
- Movimentações/SNs/avarias opcionais passam a consultar por `in(company_id, ...)` em vez de uma empresa só, quando em modo consolidado.
