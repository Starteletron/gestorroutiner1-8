# Corrigir baixa indevida de estoque ao marcar pedido como expedido

## O que está acontecendo (verificado no banco)

Existe um gatilho no banco (`warehouse_order_stock_movement`) que, sempre que um pedido de armazém passa para o status `entregue`, cria uma saída de estoque para cada item do pedido, com a nota "Saída automática - Pedido Vxxx - Item ID: ...".

Como o botão "Já foi expedido" marca o pedido como `entregue`, o estoque é baixado de novo — mesmo o pedido já tendo saído pela expedição.

Movimentos indevidos encontrados (todos em pedidos que já possuem expedição vinculada):

| Pedido | Itens | Quantidades |
|---|---|---|
| V017 | 3 | 6, 4, 2 |
| V012 | 2 | 6, 6 |
| V010 | 1 | 1 |

## Correções

### 1. Devolver as quantidades

- Remover essas 6 movimentações de saída indevidas do histórico.
- Somar de volta as quantidades correspondentes ao estoque de cada produto (o gatilho de estoque só atua na criação do movimento, então a devolução é feita explicitamente).

### 2. Impedir que volte a acontecer

- Remover o gatilho que gera saída de estoque quando o pedido de armazém vira `entregue`.
- A baixa passa a ocorrer apenas pelo fluxo de expedição/separação (`warehouse_expeditions` / `warehouse_separations`), que já é o responsável e já trata SN, kits e estorno.
- Marcar "Já foi expedido" continua mudando o pedido para expedido/entregue e vinculando a expedição, sem tocar no estoque.

## Detalhes técnicos

- Migração 1 (dados): `DELETE` dos 6 registros em `stock_movements` cujo `notes LIKE 'Saída automática - Pedido %'` e `reference_id` nos 3 pedidos, com `UPDATE public.products SET stock_quantity = stock_quantity + <qtd>` para cada produto afetado, na mesma transação.
- Migração 2 (comportamento): `DROP TRIGGER` do gatilho ligado a `warehouse_orders` que executa `public.warehouse_order_stock_movement()` (e a função, que fica sem uso).
- Nenhuma alteração de frontend necessária: `ExpeditionFlowTab.tsx` continua igual.
