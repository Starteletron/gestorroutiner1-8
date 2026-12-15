# Cotação visível nos pedidos + pedidos do financeiro no armazém

## 1. Mostrar a cotação de origem nos pedidos do financeiro

Na lista de pedidos do financeiro (aba Pedidos do Site / PDV), cada pedido que veio de uma cotação passa a exibir um selo azul "Cotação COT-2026-000029" ao lado do número do pedido, e a mesma informação aparece no cabeçalho ao abrir o pedido para emissão da nota.

Hoje o número da cotação só é buscado dentro da tela de emissão, para preencher o "Nº do Pedido de Compra do Cliente". Passa a ser buscado em lote para todos os pedidos listados.

## 2. Cotação nos pedidos do armazém

O card do pedido no armazém já mostra "Cotação ...", mas apenas quando o número foi copiado para o pedido. Passa a usar também o número vindo da própria cotação vinculada, garantindo o selo sempre que houver cotação — inclusive nos pedidos que vierem do financeiro (item 3).

## 3. Pedidos do financeiro aparecendo no armazém

Hoje a aba Pedidos do armazém lista somente registros já criados na tabela de pedidos de armazém (existem apenas 3). Vendas do financeiro geradas a partir de cotações convertidas não aparecem.

Mudança: a lista do armazém passa a unir duas origens:

- Pedidos de armazém existentes (comportamento atual).
- Vendas do financeiro vinculadas a cotações que ainda não têm pedido de armazém, exibidas como cards "pendentes de pedido", com número da venda, cliente, cotação, itens, valor e situação da NF.

Nesses cards vindos do financeiro:

- Botão "Separar" cria o pedido de armazém a partir da venda (itens, cliente, cotação) e abre a aba Separar Mercadoria já preenchida — o mesmo fluxo aprovado anteriormente.
- Depois disso o pedido passa a ser um pedido normal do armazém e some da lista de "pendentes".
- Filtros de busca, tipo e status continuam funcionando sobre a lista unificada.

Também será tratado o caso de pedidos de outras empresas do grupo: a consulta deixa de fixar apenas a empresa selecionada quando o usuário tem acesso a filiais, seguindo o mesmo critério já usado no financeiro.

## Detalhes técnicos

- `src/components/app/financeiro/PedidosSiteTab.tsx`: nova query em lote `quotes(id, quote_number)` pelos `quote_id` dos grupos; mapa `quoteNumberById`; selo no card da lista e no cabeçalho do detalhe; a query individual existente passa a reaproveitar o mapa.
- `src/components/cliente/armazem/ExpeditionFlowTab.tsx`:
  - `orderMeta` já resolve a cotação; o selo passa a usar `o.quote_number || quote?.quote_number`.
  - nova query de `sales` com `quote_id` não nulo (+ `sale_items`) para as empresas acessíveis, excluindo as que já possuem `warehouse_orders.quote_id` correspondente;
  - itens virtuais normalizados (`__pending: true`) concatenados a `filteredOrders`, com render de card reduzido;
  - ação "Separar" insere `warehouse_orders` + `warehouse_order_items` e dispara o handoff existente de `src/lib/warehouse-flow.ts`.
- Sem alterações de banco de dados.
