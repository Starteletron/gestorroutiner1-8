# Corrigir anexo de guia em parcelas atrasadas

## Problema confirmado

Ao anexar a guia da parcela atrasada de agosto, o arquivo é enviado, mas o sistema procura o registro pela competência fiscal informada no formulário (julho). Com isso, ele atualiza a guia de julho em vez de criar/vincular a guia de agosto; por isso a linha de agosto continua mostrando **Anexar Guia**.

## Correção

1. Identificar a parcela exclusivamente pelo mês da parcela exibida na tela, sem confundir com a competência fiscal da guia.
2. Confirmar o registro salvo no banco antes de mostrar sucesso.
3. Atualizar imediatamente as listas de parcelas e atrasos para exibir **Ver Guia**.
4. Manter valor, vencimento e competência fiscal informados, pois continuam sendo dados diferentes do mês da parcela.

## Validação

- Anexar uma guia na parcela atrasada de agosto.
- Confirmar que agosto passa para **Ver Guia** sem recarregar.
- Confirmar que a guia de julho não é sobrescrita.
- Recarregar a página e verificar que o vínculo permanece.
