# Coluna "Unidade" com origem e quantidade de cada unidade

Hoje, no modo "Somar produtos iguais", a coluna "Unidade" da planilha mostra apenas "Consolidado", sem indicar de quais unidades vieram as quantidades.

## O que muda

- No modo agrupado, a coluna "Unidade" passa a listar as unidades de origem com a quantidade de cada uma, por exemplo:
  `Matriz (10), Filial Centro (4)`
- A ordem segue matriz primeiro e depois as filiais (mesma ordem já usada na tela).
- A quantidade considerada por unidade é a mesma do painel de estoque: saldo do produto, ou a contagem de números de série disponíveis quando o produto é controlado por SN.
- Sem o modo agrupado, nada muda: a coluna continua mostrando o nome da única unidade dona do produto.

## Detalhes técnicos

- `src/components/cliente/armazem/EstoqueConsolidadoTab.tsx`:
  - no bloco `merged`, ao agrupar por chave, acumular também `qtyByCompany: Record<companyId, number>` por produto base, usando SN disponível quando o produto tem série e `stock_quantity` caso contrário;
  - montar `unitNames[baseId]` como a string `"Nome (qtd), Nome (qtd)"` ordenada por `scopedCompanyIds`, ignorando unidades com quantidade zero (se todas forem zero, listar apenas os nomes);
  - `StockReportDialog` continua recebendo `unitNameByProductId` pronto — nenhuma alteração nesse arquivo.
