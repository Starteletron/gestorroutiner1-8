# Impostos do cliente no padrão TVI + Folha e Recibos no RH

## O que foi verificado no banco (empresa JC, competência 08/2026)

- O DP já anexou os arquivos: `FGTS`, `INSS`, `Relatório FGTS`, `Relatório INSS`, `Folha de Pagamento`, `Recibos` e `IRRF Folha` (marcado como sem imposto).
- Em `company_tax_documents` existem apenas registros de DAS, INSS e IRRF Folha. **Não existe registro de FGTS** — por isso a aba FGTS aparece vazia mesmo com o arquivo anexado e com a notificação chegando.
- O espelhamento DP → Impostos só acontece no momento do anexo; anexos feitos antes disso (caso do FGTS) ficaram sem registro.
- Em RH → Folha e Recibos a lista é montada por funcionário. A empresa está com **0 funcionários cadastrados**, então os arquivos de Folha e Recibos anexados pela contabilidade nunca aparecem.

## O que será feito

### 1. Abas de impostos no padrão do TVI (DAS, FGTS, INSS, IRRF)

Hoje cada aba é uma tabela simples. Passa a ter o mesmo padrão da aba TVI:

- Dois cartões de resumo no topo: quantidade de guias em aberto e valor total em aberto.
- Tabela com: Competência, Vencimento (com "vence em X dias" / "vencida há X dias"), Valor, Situação (Em aberto / Vencida / Informado / Pago / Sem imposto), Guia, Comprovante e Ações.
- Botão **Informar pagamento** em cada linha, abrindo o mesmo diálogo do TVI: data do pagamento, anexo do comprovante (upload ou link) e observações; envia a solicitação ao escritório e grava o comprovante.
- Quando já houver comprovante, botão verde "Ver comprovante"; o cliente pode atualizar o comprovante enviado.
- Estado vazio claro ("Nenhuma guia lançada para o período") e filtros de ano / Pendências / Em dia mantidos.
- Versão em cartões no celular, igual à do TVI.

### 2. Corrigir o vínculo DP → Impostos (FGTS que não aparece)

- Backfill: criar os registros de imposto que faltam a partir dos anexos de DP já existentes (FGTS e demais competências antigas), sem duplicar os que já existem.
- Ao informar pagamento de uma guia que veio de anexo do DP, o sistema cria/atualiza o registro real do imposto (hoje a atualização falha silenciosamente por usar um identificador sintético).
- Guias e comprovantes vindos do bucket privado continuam abrindo por URL assinada.

### 3. RH → Folha e Recibos

- Passa a exibir os arquivos anexados pela contabilidade **mesmo sem funcionários cadastrados**: agrupamento por competência com os documentos gerais (Folha de Pagamento, Recibos).
- Com funcionários cadastrados, mantém o agrupamento por pessoa e, além disso, mostra um bloco "Documentos da competência" com os arquivos gerais.
- Cada arquivo com botões de visualizar e baixar; contadores por competência corrigidos.

## Detalhes técnicos

- Novo componente `src/components/cliente/ClientTaxTabView.tsx` no padrão de `ClientTaxPendenciesTab.tsx`, reaproveitando `FileUploadButton` (bucket `company-documents`, subpasta `comprovantes/impostos`) e o `MediaViewer`. `ClientTaxesView.tsx` passa a renderizar esse layout, mantendo as consultas atuais (`company_tax_documents` + tarefas de DP em `competence_tasks`).
- `informar pagamento`: para registros com id `task-*`, faz insert/update em `company_tax_documents` (`company_id` + `competence_id` + `tax_id`) antes de gravar `comprovante_url`, `data_pagamento` e `client_informed_payment`, e então abre a `client_requests` (categoria `guia_paga`), como já é feito hoje.
- Backfill executado via SQL de dados (não migração de schema), inserindo em `company_tax_documents` a partir de `competence_tasks` do departamento DP cujo título casa com o imposto habilitado da empresa e que ainda não tenham documento na competência.
- `PayrollReceiptsTab.tsx`: a seção Folha e Recibos deixa de depender da lista de `employees` para montar os grupos; documentos sem nome de funcionário no título entram em um bloco geral da competência.
