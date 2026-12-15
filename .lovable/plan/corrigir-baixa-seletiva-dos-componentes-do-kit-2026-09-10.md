# Corrigir baixa seletiva dos componentes do kit

A marcação “Baixar estoque” já é salva corretamente e a expedição recente também gravou o componente desmarcado como `deduct_stock: false`. O problema restante está em caminhos que ainda percorrem todos os componentes sem respeitar essa informação.

## Correções

1. **Montagem do kit**
   - Debitar estoque somente dos componentes com “Baixar estoque” marcado.
   - Validar saldo e exigir números de série somente desses componentes.
   - Manter componentes desmarcados visíveis na composição, identificados como “sem baixa”.

2. **Desmontagem do kit**
   - Repor somente os componentes que foram debitados na montagem.
   - Aplicar a mesma regra na desmontagem individual e em lote.

3. **Devolução de expedição**
   - Corrigir a função de devolução para ignorar componentes cujo snapshot tenha `deduct_stock: false`.
   - Evitar que um item não debitado seja creditado indevidamente no estoque durante a devolução.

4. **Validação antes da baixa**
   - Considerar falta de estoque somente para componentes marcados para baixa.

## Verificação

- Confirmar que um kit misto movimenta somente os componentes marcados.
- Confirmar que desmontagem, cancelamento e devolução não criam saldo para componentes “sem baixa”.
- Executar a validação do projeto e conferir os registros recentes no banco.
