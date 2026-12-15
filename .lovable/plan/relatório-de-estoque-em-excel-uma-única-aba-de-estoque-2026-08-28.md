# Relatório de Estoque em Excel: uma única aba de estoque

Hoje o relatório gera até três abas com visões diferentes de quantidade ("Estoque", "Explosao das Composicoes" e "Estoque Consolidado"), o que separa produtos de composição dos demais e obriga o usuário a cruzar planilhas. O objetivo é ter **uma única aba de estoque**, com todos os produtos e todas as quantidades já resolvidas pelo sistema.

## O que muda

### Aba única "Estoque"
- Todos os produtos filtrados aparecem em uma única listagem, independentemente de serem composição (kit/conjunto/caixa) ou item simples.
- Além das colunas escolhidas pelo usuário, as colunas de quantidade passam a ser sempre incluídas e exibidas juntas, nesta ordem:
  - **Qtd em unidade (un)** — saldo livre do próprio produto
  - **Qtd em composição** — soma das unidades daquele produto que estão dentro de kits/conjuntos montados ou cadastrados
  - **Total no sistema** — un + composição (mesmo número mostrado no painel de estoque)
  - **Composições que utilizam** — nomes das composições em que o produto entra (informativo, em uma coluna só)
- Componentes que hoje só apareciam na aba consolidada (por não estarem vinculados a um produto cadastrado) entram na mesma listagem, marcados como não vinculados, em vez de virar uma aba separada.

### Fim das abas duplicadas
- As opções "Incluir explosão de composições" e "Incluir estoque consolidado" são removidas do diálogo; a informação passa a estar na aba única.
- Abas opcionais que não tratam de quantidade continuam existindo: SNs por Produto, Produtos com Avaria e Movimentações.

### Dados exatos, sem cálculo na planilha
- Nenhuma fórmula é escrita no Excel: todas as células saem como valores já calculados a partir dos dados do sistema.
- Os números de quantidade usam exatamente a mesma fonte da tela de estoque (saldo do produto, quantidade em composições e, quando o produto é controlado por número de série, a contagem de SNs disponíveis), garantindo que planilha e painel batam.
- A linha TOTAL no fim da aba continua somando apenas quantidades e valores agregáveis (nunca preço/custo unitário), também como valores fixos.

## Detalhes técnicos

- Arquivo principal: `src/components/cliente/StockReportDialog.tsx`.
- Unificar o cálculo hoje espalhado em `kitQty`/`productsInKits` e no bloco `includeKits/includeConsolidated` em um único mapa por produto: `{ un, emComposicao, total, composicoes[] }`, montado a partir de `product_kits` + `product_kit_items` e do estoque dos produtos.
- Incorporar a contagem de SN disponíveis (mesma regra de `PDVEstoque.tsx`: `serialAvailableCountByProduct`) para produtos com SN, passando esse mapa como prop para o diálogo, evitando divergência entre tela e planilha.
- As colunas `total_existente`, `in_kits` e `stock_quantity` (renomeadas para Total no sistema / Qtd em composição / Qtd em unidade) passam a ser sempre adicionadas às colunas selecionadas, sem duplicar caso já estejam marcadas.
- Remover a geração das abas "Explosao das Composicoes" e "Estoque Consolidado" e os estados `includeKits` / `includeConsolidated` junto com seus switches.
- Manter `json_to_sheet` com valores primitivos e `sheet_add_aoa` para a linha TOTAL (sem `=SUM`).
