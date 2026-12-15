# Corrigir lançamentos enviados para outra empresa

## Resultado esperado

- Cada lançamento financeiro fica vinculado à mesma empresa do registro que o originou.
- Vendas, pagamentos de vendas, despesas do aplicativo, despesas fixas e compras não poderão ser gravados no financeiro de outra empresa.
- A listagem continuará mostrando somente os registros da empresa selecionada.

## Implementação

1. Validar no banco a empresa dos lançamentos que possuem vínculo com venda, pagamento de venda, despesa do aplicativo, despesa fixa ou compra.
2. Rejeitar a criação ou alteração quando a empresa do lançamento for diferente da empresa do registro de origem.
3. Reforçar os fluxos de venda e pagamento para obter a empresa do próprio registro de origem, sem confiar apenas na empresa aberta na tela.
4. Manter lançamentos manuais permitidos para a empresa selecionada.
5. Registrar a correção no roteiro do projeto.

## Dados atuais

- A verificação encontrou zero divergências entre os lançamentos vinculados e suas origens nas despesas do aplicativo, despesas fixas, vendas e compras.
- A proteção será aplicada para impedir novas ocorrências e tornar o problema detectável no momento do salvamento.

## Validação

- Confirmar que um lançamento com empresa diferente da origem é bloqueado.
- Confirmar que lançamentos corretos e lançamentos manuais continuam funcionando.
- Conferir a compilação e a listagem filtrada pela empresa selecionada.
