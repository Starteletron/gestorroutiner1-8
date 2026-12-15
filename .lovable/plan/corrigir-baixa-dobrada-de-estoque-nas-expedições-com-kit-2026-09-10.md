# Corrigir baixa dobrada de estoque nas expedições com kit

## O problema (confirmado nos dados)

Na expedição NF 116, o produto do kit teve duas saídas iguais registradas no mesmo dia (18:18 e 18:27), somando o dobro da quantidade (3 + 3 = 6). Os itens dessa expedição foram recriados depois (item gravado em 28/08, saídas em 26/08), o que confirma a causa:

- Ao salvar/editar uma expedição, o sistema apaga os itens e grava tudo de novo.
- Existe uma regra automática no banco que dá baixa a cada item recém-gravado quando a expedição já está marcada como "estoque baixado".
- A baixa anterior nunca é estornada, então a quantidade é debitada duas vezes — tanto do produto principal quanto dos componentes do kit (3 A viram 6 A, 2 B viram 4 B).

O mesmo acontece quando a expedição volta a um status anterior e depois é baixada novamente.

## O que será feito

1. A baixa passa a ser calculada pelo saldo: antes de debitar, o sistema soma o que já foi baixado e o que já foi estornado/devolvido para aquela expedição e para cada produto, e movimenta **apenas a diferença que falta**.
   - Já baixado por completo: não gera nova baixa ao reeditar ou re-salvar a expedição.
   - Baixado parcialmente (item novo adicionado depois): baixa só a diferença.
   - Item removido na edição: gera o estorno da parte que deixou de existir, em vez de deixar estoque baixado a mais.
2. A mesma regra de saldo vale para os componentes do kit, respeitando o campo "Baixar estoque" já implementado.
3. Estorno de cancelamento e devolução continuam funcionando: eles entram no cálculo do saldo, então uma nova baixa após devolução é permitida e correta.

## Detalhes técnicos

- Migração substituindo `public.handle_warehouse_stock_movement_v3()`:
  - montar a quantidade alvo por (expedição, produto) a partir de `warehouse_expedition_items` + `kit_components_snapshot` (com `COALESCE((e->>'deduct_stock')::boolean, true)`);
  - calcular o já movimentado: `sum(saida) - sum(entrada)` em `stock_movements` filtrando `reference_id = expedição`;
  - inserir apenas `alvo - já_movimentado` quando positivo, e uma `entrada` de ajuste quando negativo;
  - manter a marcação de SNs (`product_serial_numbers`, `standalone_serials`) e as notas atuais das movimentações.
- Não haverá mudança de interface; a correção é toda no banco.

## Verificação

- Conferir em `stock_movements` que o saldo por expedição/produto passa a bater com a quantidade dos itens.
- Repetir salvamento/edição de uma expedição já baixada e confirmar que nenhuma saída nova é criada.
