# RH › Folha e Recibos: mostrar os relatórios anexados no DP

## O que foi verificado no banco

Na empresa JC, competência 08/2026, as tarefas de DP concluídas com arquivo anexado têm estes títulos:

- `Folha de Pagamento`, `Recibos`
- `Relatório FGTS`, `Relatório INSS`
- `FGTS`, `INSS`, `IRRF Folha` (guias, que vão para Impostos)

A aba **Demonstrativos** só reconhece títulos que contenham a palavra "demonstrativo". Como as tarefas foram renomeadas para "Relatório FGTS" e "Relatório INSS", nenhum arquivo é reconhecido e a aba fica vazia. Essa é a causa confirmada.

Para a sub-aba **Folha e Recibos**, os arquivos existem no banco e a regra de agrupamento por competência já contempla empresas sem funcionários; a tela ainda aparece vazia, então isso será checado no próprio app antes de ajustar.

## O que será feito

1. **Reconhecer os relatórios do DP**
   - A aba Demonstrativos passa a aceitar os títulos atuais: "Relatório FGTS", "Relatório INSS" (com ou sem acento, e as grafias antigas "Demonstrativo/Demostrativo FGTS/INSS").
   - Renomear a sub-aba para "Relatórios (FGTS e INSS)" para bater com o nome usado no DP, mantendo os mesmos cartões por competência com botões de visualizar e baixar.
   - Garantir que as guias puras (`FGTS`, `INSS`, `IRRF Folha`) continuem fora dessa aba — elas pertencem a Impostos.

2. **Folha e Recibos**
   - Reproduzir a tela com a empresa real para identificar por que os documentos gerais não aparecem (filtro de busca persistido, empresa selecionada ou condição de montagem do grupo) e corrigir o ponto encontrado.
   - Com 0 funcionários cadastrados, a competência deve listar o bloco "Documentos da competência" com "Folha de Pagamento" e "Recibos".
   - Corrigir os contadores do cabeçalho da competência para refletir os documentos gerais.

3. **Estados vazios**
   - Mensagens mais claras: "Nenhuma folha ou recibo anexado pela contabilidade ainda" e "Nenhum relatório de FGTS/INSS anexado ainda".

## Detalhes técnicos

- Arquivo único: `src/components/cliente/PayrollReceiptsTab.tsx`.
- `getDemonstrativoType` passa a casar por `relatorio|demonstrativo|demostrativo` + `fgts|inss` sobre o título normalizado (sem acento), e `getDocType` continua exigindo início com `folha`/`recibo`, ignorando títulos que comecem com "relatório".
- A montagem do grupo mensal em `FolhaRecibosSection` deixa de depender da expressão redundante `showGeneric`/`!search` que hoje pode suprimir o grupo; o filtro de busca passa a valer só para a lista de funcionários.
- Sem mudanças de banco de dados; nada muda no fluxo de anexo do DP.
