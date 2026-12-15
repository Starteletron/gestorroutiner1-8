# Somar produtos iguais entre unidades no relatório consolidado

Na aba **Estoque** do Relatório Gerencial, hoje um mesmo produto que existe na matriz e nas filiais aparece em várias linhas (uma por unidade), porque o nome pode variar de unidade para unidade.

## O que muda

- Novo botão/interruptor na aba Estoque: **"Somar produtos iguais (usar nome da matriz)"**, desligado por padrão.
- Com o botão ligado:
  - Produtos com o mesmo código são agrupados em uma única linha.
  - Quantidades somadas: saldo em estoque, quantidade em composições (kits) e contagem de números de série disponíveis.
  - O nome exibido é o da matriz. Se o produto não existir na matriz, usa o nome da primeira unidade encontrada (ordem: matriz, depois filiais).
  - A coluna "Unidade" passa a mostrar "Consolidado" para as linhas agrupadas.
  - O contador ao lado do botão mostra quantos produtos únicos serão gerados.
- Com o botão desligado, o comportamento atual é mantido (uma linha por unidade).

## Regra de agrupamento

Chave do produto, na ordem de preferência: SKU, senão código fiscal, senão GTIN/código de barras, senão o nome normalizado (sem acentos, minúsculo, sem espaços extras). Produtos sem nenhum código continuam separados apenas se os nomes normalizados diferirem.

Campos não somáveis (preço, custo, NCM, CFOP, localização, etc.) são herdados do registro da matriz, ou da primeira unidade quando a matriz não tiver o produto.

## Detalhes técnicos

- `src/components/cliente/armazem/EstoqueConsolidadoTab.tsx`:
  - novo estado `mergeEqual` controlado por `Switch` do design system;
  - função `mergeProducts(filteredProducts)` que agrupa por chave, escolhe o registro base (prioriza `company_id === scopedCompanyIds[0]`, a matriz), soma `stock_quantity` e devolve o id do produto base;
  - mapas derivados no modo agrupado: `productsInKits`, `serialAvailableCountByProduct` e `productsWithSerials` reindexados do id original para o id base, somando valores;
  - `unitNameByProductId` no modo agrupado devolve "Consolidado" para os ids base.
- Nenhuma mudança em `StockReportDialog.tsx` — ele continua recebendo `products`, mapas de quantidade e `unitNameByProductId` já prontos.
