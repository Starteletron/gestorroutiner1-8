# Vincular lançamentos pela lista de movimentações

## Resultado esperado

- Na aba **Movimentações**, cada lançamento financeiro terá uma ação para vinculá-lo a uma transação do extrato.
- A nova ação será a forma inversa da vinculação já existente: o usuário escolhe primeiro o lançamento e depois a linha correspondente do extrato.
- Lançamentos já vinculados mostrarão essa situação e permitirão trocar ou remover o vínculo.
- Uma transação do extrato ou lançamento financeiro não poderá ficar ligado a dois registros ao mesmo tempo.

## Implementação

1. Adicionar uma coluna de vínculo na tabela de Movimentações, com botão de vincular, trocar ou desvincular.
2. Criar uma janela de seleção das transações do extrato, com busca e sugestões por valor e data.
3. Reutilizar o mesmo mapa de vínculos atual para que a vinculação apareça imediatamente nas duas abas.
4. Manter os filtros e contadores de vinculados e não vinculados atualizados.

## Validação

- Vincular um lançamento ainda não vinculado pela aba Movimentações.
- Trocar e remover um vínculo existente.
- Confirmar que o resultado também aparece na aba Lançamentos e que não há vínculos duplicados.
- Conferir a compilação e a consistência das alterações.
