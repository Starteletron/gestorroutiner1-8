# Corrigir retorno de mercadoria em dobro

## O que está acontecendo (confirmado nos dados)

Ao retornar 1 kit da expedição NF 135, o sistema soma a quantidade **duas vezes** no estoque do produto:

1. A rotina de retorno já soma direto na quantidade do produto.
2. Em seguida ela registra a movimentação de "entrada", e existe uma regra automática que soma a mesma quantidade outra vez.

Os componentes de kit entram só pela movimentação, então eles voltam certo — o produto principal é que dobra.

Segundo problema confirmado: a mesma expedição de 1 kit aceitou **4 retornos** seguidos. A trava que deveria impedir retornar mais do que foi expedido consulta uma tabela de movimentações do armazém que está vazia para essas expedições, então ela simplesmente não valida nada.

## O que será feito

1. **Fim da soma em dobro**: o retorno deixa de somar direto no produto e passa a depender apenas do lançamento de entrada, que já atualiza o estoque. Vale para o produto principal e para os componentes.
2. **Trava de quantidade que funciona**: antes de aceitar o retorno, o sistema compara a quantidade do item na expedição com o que já foi retornado antes. Se o total ultrapassar o expedido, o retorno é recusado com mensagem clara.
3. **Limpeza da rotina duplicada**: existe uma segunda versão antiga da rotina de retorno, com o mesmo defeito, que será removida para não voltar a ser usada.
4. **Correção do histórico**: conferir as expedições que já tiveram retorno (NF 135 e NF 110) e lançar um ajuste identificado nas movimentações para tirar a quantidade que entrou a mais.
5. **Tela de retorno**: mostrar quanto do item já foi retornado e limitar o campo ao saldo ainda retornável, para o usuário não repetir o retorno sem perceber.

## Detalhes técnicos

- Migração recriando `public.process_merchandise_return(p_return_id, p_expedition_id, p_items, p_user_id)`:
  - remover o `UPDATE public.products SET stock_quantity = ... + v_qty` (o trigger `trigger_update_stock` em `stock_movements` já faz isso);
  - calcular `v_orig_qty` a partir de `warehouse_expedition_items.quantity` (com fallback para `stock_movements` tipo `saida` da expedição), em vez de `warehouse_stock_movements`, que está vazia;
  - manter a lógica atual de `is_stocked_kit_product` (kit pronto não devolve componentes) e de `deduct_stock`;
  - manter o registro em `warehouse_stock_movements` (tipo `retorno`) apenas como rastro, sem efeito de saldo;
  - `DROP FUNCTION` do overload antigo `process_merchandise_return(p_company_id, p_expedition_id, p_items, p_notes, p_user_id)`.
- Ajuste histórico na mesma migração: para cada retorno já processado, lançar `stock_movements` tipo `saida` com nota de ajuste equivalente à duplicação (quantidade retornada do produto principal por retorno).
- Frontend `ReturnMerchandiseDialog.tsx`: buscar `warehouse_return_items` da expedição, exibir "já retornado" e usar `expedida - já retornado` como máximo do campo.

## Verificação

- Executar um retorno de teste e conferir que o estoque sobe exatamente a quantidade informada.
- Tentar retornar mais do que o expedido e confirmar a recusa.
- Conferir no banco que o saldo dos produtos da NF 135 bate com expedido menos retornado.
