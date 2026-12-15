# Botão "Já foi expedido" nas vendas pendentes

## Situação atual (verificada no código)

Na aba de Expedição existem dois tipos de cartão:

- **Pedidos de armazém** (ex.: `#V009`, `#V008`) — mostram os botões `Separar`, `Já foi expedido`, `Enviar (Reservado)`, `Editar`, `Excluir`.
- **Vendas pendentes** (ex.: `Venda #7`, `Venda #5`, `Venda #3`, `Venda #2`) — mostram **apenas** o botão `Separar`.

O botão `Já foi expedido` está implementado somente no bloco dos pedidos de armazém, e ainda assim só aparece quando o pedido **não tem** expedição vinculada. Por isso ele não aparece nas vendas que ainda não viraram pedido de armazém.

## O que será feito

1. Adicionar o botão **"Já foi expedido"** também nos cartões de venda pendente, ao lado de `Separar`.
2. Ao clicar em uma venda pendente:
   - o sistema cria automaticamente o pedido de armazém correspondente à venda (mesmo fluxo do botão `Separar`);
   - em seguida abre o diálogo "Informar pedido já expedido", já vinculado a esse pedido;
   - ao confirmar, o pedido é marcado como **entregue** e a expedição é criada/vinculada, saindo da lista de pendentes.
3. Se a venda não tiver itens cadastrados, o botão fica desativado com o mesmo aviso já usado no `Separar`.
4. Manter o botão nos pedidos de armazém como está hoje (some quando já existe expedição vinculada).

## Detalhes técnicos

Arquivo: `src/components/cliente/armazem/ExpeditionFlowTab.tsx`

- Reutilizar a mutation `createOrderFromSale`, retornando o pedido criado, para então chamar `setMarkExpeditedOrder(pedidoCriado)`.
- Novo handler `handleMarcarVendaExpedida(sale)` que encadeia criação do pedido + abertura do `MarkExpeditedDialog`.
- Invalidar as queries `wh-orders`, `wh-order-expeditions` e `wh-quote-sales` após a confirmação, para atualizar as listas.
