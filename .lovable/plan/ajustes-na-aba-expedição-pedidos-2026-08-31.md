# Ajustes na aba Expedição (Pedidos)

Três correções na listagem de pedidos do armazém.

## 1. Pedidos que não aparecem

Hoje a lista de vendas pendentes é carregada sem filtro de empresa, limitada aos 500 registros mais recentes, e descarta qualquer venda sem itens. Além disso, vendas cujo número aparece no comentário de um pedido são escondidas por uma comparação frágil (regex em texto livre).

Correções:
- Filtrar as vendas explicitamente por `company_id` e ordenar por data, removendo o limite fixo (paginar se necessário).
- Deixar de esconder venda por correspondência de texto no comentário; usar apenas o vínculo real (pedido de armazém com `quote_id` ou venda já convertida em pedido).
- Mostrar também vendas sem itens cadastrados, com aviso "sem itens" em vez de sumir silenciosamente.

## 2. Pedidos que ficam aparecendo depois de expedidos

Pedidos com status `entregue` (expedidos) continuam listados junto com os pendentes.

Correções:
- Separar a lista em "Aguardando separação/expedição" (padrão) e "Concluídos", ocultando por padrão pedidos `entregue`/`cancelado`.
- Adicionar a opção "Concluídos" no filtro de status para quem quiser revê-los.
- Quando uma venda já gerou pedido de armazém, ela deixa de aparecer como venda pendente (dedupe por venda, não por texto).

## 3. Botão "Gerar Documento"

Remover o botão "Gerar Documento" de todas as telas de pedidos (lista compacta e detalhe do pedido na aba Expedição), mantendo o link "Ver Documento" quando já existir um PDF salvo.

## Detalhes técnicos

- Arquivo principal: `src/components/cliente/armazem/ExpeditionFlowTab.tsx`
  - Query `wh-quote-sales`: adicionar `.eq("company_id", companyId)`, remover `.limit(500)`.
  - `pendingSales`: dedupe por `sale_id` vinculado ao pedido (`warehouse_orders.sale_id`/`quote_id`) em vez do regex `financeiro #`.
  - `filteredOrders`: excluir `status in (entregue, cancelado)` salvo quando o filtro "Concluídos" estiver ativo.
  - Remover as duas ocorrências do botão `Gerar Documento` (linhas ~919 e ~1102) e a função `generatePdf` se ficar sem uso.
- Nenhuma alteração de banco de dados prevista.
