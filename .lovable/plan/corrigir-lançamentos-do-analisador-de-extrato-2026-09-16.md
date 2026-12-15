# Corrigir lançamentos do analisador de extrato

## Resultado esperado

- Ao clicar em **Salvar Lançamentos** no analisador aberto pelo Financeiro ou pelo Contábil, os registros aparecem em **Financeiro > Lançamentos/Produção**.
- Como uma movimentação bancária já ocorreu, o lançamento será salvo como **pago**, com a data do extrato como data de pagamento, evitando que fique oculto pelo filtro inicial da Produção.
- Importar novamente o mesmo extrato não cria cópias: cada linha terá uma identificação estável e o registro existente será atualizado.

## Implementação

1. Adicionar aos lançamentos financeiros uma chave de importação do extrato, exclusiva por empresa, sem alterar lançamentos antigos ou manuais.
2. Gerar essa chave com banco, conta, data, código, descrição, valor e posição entre linhas iguais, cobrindo também extratos sem código bancário.
3. Trocar a gravação somente por inserção por uma sincronização: cria linhas novas e atualiza as já importadas.
4. Salvar competência conforme a data de cada movimentação, status pago, data de pagamento e origem do extrato.
5. Atualizar imediatamente as consultas da Produção e do próprio analisador após salvar, informando quantos registros foram criados e quantos foram atualizados.

## Validação

- Conferir a compilação.
- Verificar que uma primeira importação cria os lançamentos e a repetição atualiza os mesmos registros.
- Confirmar que lançamentos do analisador aparecem com o filtro inicial da Produção.
