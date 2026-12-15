# Lançar despesas do aplicativo no Financeiro

## Resultado esperado

- Despesas novas serão enviadas automaticamente para **Financeiro > Lançamentos** quando a opção estiver ativada.
- Despesas antigas ainda não enviadas terão a ação **Lançar no Financeiro** na própria linha.
- Depois do envio, a ação será substituída por uma indicação de que o lançamento já está no Financeiro.
- Repetir o clique ou ocorrerem duas tentativas ao mesmo tempo não criará duplicidade.

## Implementação

1. Garantir no banco uma identificação única entre a despesa do aplicativo e seu lançamento financeiro.
2. Consultar, junto da lista de despesas, quais já possuem lançamento financeiro.
3. Adicionar a ação manual com carregamento, mensagem de sucesso/erro e atualização imediata da tela.
4. Ao cadastrar uma nova despesa, verificar a configuração da empresa e criar o lançamento automaticamente quando ela estiver ativa.
5. Evitar que a listagem financeira mostre ao mesmo tempo o lançamento real e a representação temporária da mesma despesa.

## Regras do lançamento

- Tipo: despesa operacional.
- Origem: despesa do aplicativo.
- Data e competência: data informada na despesa.
- Valor, categoria, descrição, responsável, observação e comprovante: copiados da despesa.
- Situação: preserva a situação da despesa, usando pago para aprovada e pendente nos demais casos.

## Validação

- Confirmar que despesa antiga pode ser lançada manualmente apenas uma vez.
- Confirmar que uma despesa nova é lançada automaticamente somente com a opção ativa.
- Confirmar que a lista financeira não exibe duplicados.
- Conferir compilação e consistência dos arquivos alterados.
