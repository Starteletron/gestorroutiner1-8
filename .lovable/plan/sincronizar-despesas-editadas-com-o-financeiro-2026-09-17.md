# Sincronizar despesas editadas com o Financeiro

## Objetivo
Quando uma despesa da tela inicial já tiver sido lançada no Financeiro, salvar sua edição também atualizará o lançamento vinculado.

## Alterações
- Reaproveitar o vínculo existente entre a despesa e o lançamento financeiro.
- Sincronizar descrição, valor, categoria, data/competência, observação e comprovante.
- Não criar um novo lançamento durante a edição e preservar o status de pagamento já definido no Financeiro.
- Atualizar as listagens da tela inicial e do Financeiro após salvar.

## Validação
- Confirmar que uma despesa vinculada atualiza o mesmo lançamento, sem duplicidade.
- Verificar os tipos e a consistência das alterações.
