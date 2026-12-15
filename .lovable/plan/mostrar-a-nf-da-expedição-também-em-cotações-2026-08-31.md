# Mostrar a NF da expedição também em Cotações

Hoje, na listagem de Cotações, o botão de nota fiscal só aparece quando existe NF emitida pelo sistema (venda com NF Spedy ou nota autorizada no fiscal). Quando a mercadoria saiu por uma nota lançada/anexada na Expedição, a cotação fica sem indicação de nota — mesmo que a expedição esteja vinculada ao pedido daquela cotação.

## O que muda

- Na listagem de Cotações, quando existir uma expedição vinculada à cotação com número de nota e/ou PDF anexado, aparece o mesmo indicador de NF ao lado do status.
- Se a expedição tiver PDF anexado, o clique abre o visualizador de nota dentro do sistema (mesma janela já usada hoje).
- Se a expedição tiver apenas o número da nota (sem arquivo), aparece o número da NF como informação, sem botão de abrir arquivo.
- A nota emitida pelo sistema continua tendo prioridade; a nota da expedição é usada como complemento quando não existe NF no financeiro.
- Marcação visual leve para diferenciar a origem (NF do sistema x NF da expedição).

## Como funciona por trás

- Vínculo usado: `warehouse_expeditions.warehouse_order_id` → `warehouse_orders.quote_id`. Confirmei que esse caminho existe e já há expedições ligadas a pedidos com cotação.
- Campos lidos da expedição: `numero_nota`, `nota_fiscal_url`, `valor_nota`, `created_at`.
- Ajuste concentrado em `src/components/cliente/pdv/QuotesTab.tsx`, na consulta `quotes-invoices`: após montar o mapa atual (vendas + `fiscal_invoices`), buscar os pedidos de armazém das cotações listadas e suas expedições, preenchendo apenas as cotações que ainda não têm nota.
- Reaproveita `DanfeViewerDialog` já presente no arquivo; sem mudanças de banco de dados.

## Fora de escopo

- Não altera o fluxo de expedição nem baixa de estoque.
- Não cria vínculo automático de expedições que hoje estão sem pedido vinculado (essas continuam invisíveis na cotação até serem vinculadas).
