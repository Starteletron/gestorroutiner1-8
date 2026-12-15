# Todos os impostos e pagamentos na visão Fiscal

## Objetivo

Fazer a área **Fiscal → Pendências** refletir os mesmos impostos visíveis ao cliente, incluindo FGTS, INSS, IRRF Folha, TVI e demais tributos, com guia, comprovante e situação sincronizados entre escritório e cliente.

## O que foi confirmado

- A visão unificada do Fiscal remove atualmente todos os impostos classificados como `folha`; no cadastro, FGTS e INSS estão nessa classificação e por isso não aparecem.
- FGTS e INSS usam registros de documentos de imposto, enquanto TVI está cadastrado como pendência fiscal manual. As duas fontes já aparecem para o cliente, mas hoje são tratadas separadamente.
- A lista Fiscal já consegue mostrar guia e comprovante quando os dados chegam nela, porém não oferece ação para confirmar ou desfazer o pagamento dos impostos nessa própria tela.
- A indicação do cliente de que pagou é tratada como se fosse pagamento confirmado em parte da visão Fiscal. É necessário separar **Informado pelo cliente** de **Pago confirmado pelo escritório**.
- As permissões atuais já permitem ao escritório atualizar os registros e ao cliente consultar o resultado; não é necessária alteração estrutural no banco.

## Implementação

### 1. Unificar todos os impostos na lista Fiscal

- Remover a exclusão dos tributos de folha na fonte da visão Fiscal.
- Incluir os registros de FGTS, INSS, IRRF Folha e qualquer outro imposto habilitado que tenha lançamento para a empresa.
- Manter TVI e outros débitos manuais na mesma tabela, identificando corretamente a origem.
- Exibir também registros marcados como **Sem imposto**, sem tratá-los como pendência financeira.
- Evitar duplicidade quando uma guia do DP também já tiver seu registro oficial de imposto.

### 2. Mostrar guia e comprovante corretamente

- Manter botões separados para **Guia** e **Comprovante** em cada linha.
- Abrir arquivos dos depósitos privados usados pelo Fiscal, DP e Cliente por link temporário seguro.
- Mostrar comprovantes enviados pelo cliente e comprovantes anexados pelo escritório.
- Corrigir a linha agrupada quando necessário para não esconder comprovantes existentes.

### 3. Controle de pagamento pelo escritório

- Substituir o texto “Gerenciar em Impostos” por ações diretas para impostos e TVI:
  - **Marcar como pago**, com data e comprovante opcional;
  - **Marcar como não pago / reabrir**, com confirmação;
  - **Ver ou atualizar comprovante**.
- Para impostos oficiais, atualizar o documento correspondente e manter a movimentação financeira relacionada sincronizada.
- Para TVI e demais pendências manuais, atualizar a situação, data e comprovante no próprio débito.
- Preservar o comprovante ao reabrir, salvo se o usuário escolher removê-lo, evitando perda de histórico.

### 4. Sincronização com a área do cliente

- Separar os estados exibidos: **Em aberto**, **A vencer**, **Informado pelo cliente**, **Pago** e **Sem imposto**.
- Uma informação de pagamento enviada pelo cliente ficará como **Informado**, aguardando confirmação do escritório; não será considerada paga automaticamente.
- Quando o escritório confirmar ou reabrir, invalidar todas as listas e indicadores relacionados para a mudança aparecer imediatamente na área do cliente.
- Manter a notificação de confirmação ao cliente quando o escritório marcar como pago.

### 5. Validação

- Testar uma empresa com FGTS e INSS lançados e TVI cadastrado, verificando que todos aparecem na visão Fiscal.
- Confirmar pagamento com e sem comprovante e conferir a atualização na área do cliente.
- Reabrir um imposto e confirmar que o cliente volta a vê-lo como pendente, sem perder indevidamente o comprovante.
- Conferir filtros, totais, versão móvel e ausência de duplicidades.

## Detalhes técnicos

- Ajustar `useCompanyFiscalOverview` para incluir impostos de folha, representar `sem_imposto` e não converter `client_informed_payment` em `pago`.
- Ampliar `ExtendedPendency` com o estado informado pelo cliente e os identificadores necessários para atualização.
- Atualizar `FiscalPendenciesStage` com ações e diálogo de pagamento para registros de `company_tax_documents` e `fiscal_pendencies`.
- Reutilizar a lógica de arquivos privados e de sincronização financeira já existente em `FiscalTaxesStage`.
- Invalidar as consultas Fiscal, Cliente/Impostos, indicadores de pendências e transações financeiras após cada alteração.
- Nenhuma migração de schema prevista; qualquer correção de dados encontrada durante a validação será feita sem apagar histórico ou comprovantes.
