# Observações do produto + reserva de estoque na separação

## 1. Campo de observações no cadastro do produto

- Nova coluna `observacoes` (texto livre, opcional) na tabela de produtos.
- No formulário do produto (aba de estoque), um campo de texto multilinha "Observações" na seção de informações gerais, salvo junto com o produto.
- A observação aparece também na visualização/detalhe do produto e é levada para a tela de separação como nota de apoio ao separador.

## 2. Reserva de estoque na separação

Modelo escolhido: **reserva** — o estoque físico continua igual, mas a quantidade separada deixa de ficar disponível.

- Nova coluna `reserved_quantity` (inteiro, padrão 0) nos produtos.
- Regras automáticas (no banco, para valer em qualquer tela):
  - Quando a separação passa para **Separada**, a quantidade de cada item é somada à reserva do produto.
  - Se a separação volta para Pendente, é cancelada, excluída, ou um item é removido/alterado, a reserva é devolvida na mesma medida.
  - Quando a separação é **expedida** e o estoque é efetivamente baixado, a reserva é liberada no mesmo momento em que a quantidade sai do estoque físico (sem contar duas vezes).
  - Reserva nunca fica negativa.
- Nas telas de estoque, produtos e separação passa a aparecer **Disponível = estoque − reservado**, com indicação da quantidade reservada. Alertas de estoque insuficiente passam a usar o disponível.

## 3. Sem baixa duplicada na expedição

- Quando uma separação vira expedição e o estoque já foi baixado por aquele fluxo, a expedição é marcada como "estoque já baixado".
- Nesse caso o botão "Realizar baixa no estoque" some da listagem de expedições, ficando apenas o indicador de baixa efetuada (mesmo comportamento já existente para expedições baixadas).
- Se a expedição ainda não teve baixa, o botão continua disponível normalmente.

## Detalhes técnicos

- Migração: `products.observacoes text`, `products.reserved_quantity integer not null default 0`, e função/trigger `sync_separation_reservation()` em `warehouse_separations` e `warehouse_separation_items` (INSERT/UPDATE/DELETE), com `SECURITY DEFINER`, `search_path=public` e `EXECUTE` revogado de anon/authenticated.
- A trigger de reserva é independente da `handle_warehouse_stock_movement_v3()`, que continua responsável pela baixa física; a liberação da reserva ocorre na transição para `expedido`.
- Frontend: `PDVEstoque.tsx` (campo observações, coluna/rótulo de disponível), `SeparacaoMercadoriaTab.tsx` (mostrar disponível e observação do produto), `ExpeditionFormDialog.tsx` (validação de estoque usando disponível), `WarehouseExpeditionTab.tsx` e `ExpeditionFlowTab.tsx` (ocultar botão de baixa quando o fluxo já baixou).
- Sem alteração nas regras fiscais nem no cálculo de notas.
