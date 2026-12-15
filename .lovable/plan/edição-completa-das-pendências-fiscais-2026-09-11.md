# Edição completa das pendências fiscais

## Objetivo
Permitir editar qualquer registro exibido na tabela, incluindo pendências manuais, impostos, parcelamentos e parcelas individuais, mantendo os dados sincronizados com a área do cliente.

## Alterações
- Exibir o botão de editar em todas as linhas, inclusive impostos e parcelas de parcelamentos.
- Adicionar edição no cabeçalho de cada parcelamento para alterar descrição, órgão, tipo, processo, valor total, valor da parcela, quantidade de parcelas, início, dia de vencimento, situação e observação.
- Para cada parcela, permitir editar competência, vencimento, valor, situação de pagamento, data do pagamento, guia e comprovante.
- Para impostos, permitir editar competência, vencimento, valor apurado, situação, guia, comprovante e observações.
- Manter a edição completa já existente para registros manuais: tipo, órgão, competência, tributo, valor, vencimento, situação, pagamento, nota, observações e arquivo.
- Abrir um formulário adequado à origem do registro, evitando gravar impostos ou parcelas na tabela errada.
- Atualizar imediatamente os totais, status e dados apresentados ao cliente após salvar.

## Regras de consistência
- Alterações de pagamento continuarão usando os registros específicos de cada imposto ou parcela, que prevalecem sobre contadores gerais.
- Ao mudar competência ou vencimento de uma parcela, atualizar os vínculos da guia sem criar duplicatas.
- Ao alterar quantidade ou valores gerais de um parcelamento, preservar pagamentos e comprovantes existentes.
- Campos de catálogo, como o nome oficial do imposto, permanecem vinculados à configuração tributária; nesta tela serão editados os dados da obrigação daquele mês.

## Validação
- Conferir edição e atualização visual para as três origens: Manual, Imposto e Parcelamento.
- Validar que valores, vencimentos, guias, comprovantes e status aparecem iguais no Fiscal e na área do cliente.
- Executar validação de tipos e conferência das alterações antes de concluir.
