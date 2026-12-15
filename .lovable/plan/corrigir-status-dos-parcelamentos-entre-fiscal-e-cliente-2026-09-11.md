# Corrigir status dos parcelamentos entre Fiscal e Cliente

A correção vai unificar a leitura e a gravação do pagamento de cada parcela, para que uma parcela marcada como paga no Fiscal nunca apareça como vencida ao cliente.

## Diagnóstico confirmado

- Hoje existem dois registros para a mesma parcela: a guia em `installment_documents` e o pagamento em `installment_payments`.
- Na área do cliente, quando existe uma linha em `installment_payments`, ela prevalece sobre a guia, mesmo que esteja `pendente`; isso oculta o `pago = true` registrado pelo Fiscal.
- Há casos reais no banco em que a guia está paga, mas a linha da mesma parcela continua pendente. Foram confirmadas divergências nas parcelas de julho/2026 de “Débitos do Simples Nacional” e “Alvará”.
- Parte dos resumos e alertas ainda usa somente o contador `parcelas_pagas`, em vez do status individual gravado para a competência.

## Alterações

### 1. Uma regra única para resolver o status da parcela
- Criar uma função compartilhada que associe contrato, número da parcela e competência (`AAAA-MM`).
- Considerar a parcela paga quando a guia fiscal estiver paga **ou** o pagamento correspondente estiver com status `pago`/`paga`.
- Considerar “informado pelo cliente” somente quando ainda não houver confirmação de pagamento pelo Fiscal.
- Usar a data de vencimento e o valor gravados na guia quando disponíveis, mantendo o cronograma do contrato apenas como fallback.

### 2. Sincronizar a gravação feita pelo Fiscal
- Ao marcar uma parcela como paga, atualizar a guia e criar/atualizar a linha correspondente em `installment_payments` com status `pago`, data, valor, vencimento e comprovante.
- Ao remover o pagamento, reverter os dois registros da parcela correspondente sem apagar comprovantes enviados pelo cliente indevidamente.
- Recalcular `parcelas_pagas` a partir das parcelas efetivamente confirmadas, evitando que um contador isolado gere falsos atrasos.

### 3. Corrigir a área do cliente
- Ajustar a tabela de parcelas para combinar os dois registros sem permitir que um pagamento pendente sobrescreva uma guia já paga.
- Corrigir os cards do contrato, saldo, progresso, próxima parcela e situação “Atrasado” para usar os status individuais consolidados.
- Corrigir os filtros “Pendências” e “Pagas”, os totais de guias em aberto e o PDF para seguirem a mesma regra.

### 4. Corrigir alertas do Fiscal
- Atualizar a lista de parcelas atrasadas para consultar os registros individuais da competência, não apenas `parcelas_pagas`.
- Remover da lista de atrasadas qualquer parcela confirmada como paga em uma das fontes válidas.
- Manter a associação por competência compatível com `competencia_ref`, competência vinculada e vencimento para registros antigos.

### 5. Reparar divergências existentes
- Executar uma correção de dados limitada às parcelas em que `installment_documents.pago = true` e o pagamento correspondente ainda está pendente.
- Preservar comprovantes e datas já existentes, preenchendo apenas os campos necessários para alinhar o status.
- Recalcular o contador dos contratos afetados após a sincronização.

## Validação

- Confirmar no banco que não restam parcelas com guia paga e pagamento correspondente pendente.
- Testar marcar e desmarcar pagamento no Fiscal e verificar imediatamente o mesmo resultado na área do cliente.
- Validar parcelas atuais, vencidas, futuras, com comprovante do cliente e registros antigos sem `competencia_ref`.
- Executar as verificações do projeto e conferir visualmente os status, totais e filtros nas duas áreas.

## Detalhes técnicos

- Arquivos principais: `FiscalInstallmentsStage.tsx`, `ClientInstallmentsView.tsx`, `InstallmentPaymentsTable.tsx` e `useOverdueInstallments.ts`.
- A correção aproveitará as tabelas e permissões atuais; não há necessidade confirmada de criar novas tabelas ou colunas.
- A reparação dos registros existentes será feita separadamente da estrutura do banco, sem alterar o histórico de arquivos.
