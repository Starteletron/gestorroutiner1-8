# Corrigir duplicação e erro ao excluir clientes

## O que está acontecendo (confirmado no código)

A tela de Clientes do PDV monta a lista juntando duas tabelas diferentes: `pdv_customers` e `tomadores`.

- Ao clicar em **Editar** um cliente, a tela sempre abre o formulário de **Tomador**. Se aquele cliente ainda não existe em `tomadores`, o formulário salva criando um registro novo — o cliente original continua em `pdv_customers`. Resultado: o mesmo cliente aparece duas vezes na lista (é o que acontece quando você só quer acrescentar a IE).
- Ao excluir, a linha vinda de `tomadores` tem id no formato `tomador_<uuid>`, mas a exclusão é enviada para `pdv_customers` usando esse id — o banco rejeita (id inválido) e aparece "erro ao excluir".

## Correções

1. **Lista sem duplicidade**
   - Unificar as duas origens por CPF/CNPJ normalizado (só dígitos) e, quando não houver documento, por nome.
   - Cada cliente vira uma única linha, guardando internamente o id do registro PDV e o id do tomador quando ambos existem.

2. **Edição salva no registro certo**
   - Ao salvar o formulário de Tomador a partir de um cliente do PDV, além de gravar o tomador, atualizar o registro correspondente em `pdv_customers` (inscrição estadual, indicador de IE, contato e endereço), mantendo os dois lados sincronizados em vez de criar uma segunda linha.
   - Manter a regra atual de IE: quando informada, gravar só os dígitos e marcar o indicador como contribuinte.

3. **Exclusão e ações em massa por origem**
   - Excluir (desativar) na tabela correta: linha só do PDV → `pdv_customers`; linha só de tomador → `tomadores` usando o uuid real; linha unificada → desativar nos dois.
   - Aplicar a mesma lógica na exclusão em massa e na edição em massa, para não repetir o erro de id inválido.

4. **Feedback de erro**
   - Mostrar a mensagem real retornada pelo banco no toast de erro, em vez do texto genérico, para facilitar diagnóstico futuro.

## Limpeza dos duplicados já existentes (opcional)

Já existem pares duplicados criados em uma importação anterior (mesmo nome e CPF, criados no mesmo instante). Depois da correção, posso rodar uma limpeza que desativa a cópia mais recente de cada par, preservando a que tem mais dados/vínculos. Isso só será feito se você confirmar.

## Detalhes técnicos

- `src/pages/cliente/pdv/PDVClientes.tsx`: unificação/dedupe na query `pdv-customers-unified`, ajuste de `handleEdit`, `deleteMutation`, `bulkUpdateMutation` e da exclusão em massa no AlertDialog.
- `src/components/cliente/TomadorFormDialog.tsx`: aceitar um vínculo opcional com o id do cliente PDV e propagar os campos salvos para `pdv_customers`.
- Sem mudanças de esquema no banco; nenhuma migração necessária.
- Validação: typecheck e verificação no preview (editar um cliente sem IE, conferir que continua uma única linha, e excluir sem erro).
