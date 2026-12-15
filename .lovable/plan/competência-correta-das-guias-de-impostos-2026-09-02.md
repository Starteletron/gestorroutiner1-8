# Competência correta das guias de impostos

Hoje a guia herda a competência do "mês de trabalho" do fluxo fiscal. Quando você trabalha em agosto/2026 e anexa uma guia com vencimento 20/08/2026, o sistema mostra competência 08/2026 — mas a competência real é 07/2026 (mês trabalhado pela empresa). A apuração acontece no mês seguinte ao período apurado.

## Regra a adotar

- Competência da guia = mês trabalhado pela empresa (normalmente o mês anterior ao vencimento).
- Vencimento = data informada pela contabilidade (já obrigatória hoje).
- A competência passa a ser **gravada na própria guia**, deixando de ser apenas o mês do fluxo.

## O que muda

### 1. Contabilidade — diálogo de anexo (Impostos e Parcelamentos)
- Novo campo **Competência (mês/ano)**, obrigatório, ao lado de Valor e Data de vencimento.
- Pré-preenchido automaticamente como **mês do vencimento menos 1** (20/08/2026 → 07/2026), e recalculado quando a data de vencimento é alterada, enquanto o usuário não editar a competência manualmente.
- Continua editável para casos especiais (trimestral, anual, taxas avulsas).
- A sugestão de data de vencimento passa a ser o **mês de trabalho atual** no dia padrão do imposto (hoje sugere mês seguinte, o que gera vencimento errado).

### 2. Área do cliente
- Impostos, Parcelamentos, RH e pendências passam a exibir a competência gravada na guia.
- Agrupamentos e filtros por ano usam essa competência.
- Guias antigas sem competência gravada continuam usando a competência do fluxo (fallback), sem quebrar o histórico.

### 3. Financeiro
- O lançamento gerado a partir do imposto passa a usar a competência gravada no campo `competencia`.

## Detalhes técnicos

- Migration: adicionar `competencia_ref text` (formato `YYYY-MM`) em `public.company_tax_documents` e `public.installment_documents`.
- Backfill: preencher `competencia_ref` das guias existentes com o mês anterior ao `data_vencimento`; se não houver vencimento, usar `competences.ano_mes` atual (mantém o histórico como está hoje).
- `FiscalTaxesStage.tsx`: campo de competência no `linkDialog`, sugestão derivada do vencimento, validação, gravação no insert/update, e uso em `company_financial_transactions.competencia`.
- `FiscalInstallmentsStage.tsx`: mesmo campo e mesma lógica no anexo de guia de parcela.
- `ClientTaxesView.tsx`, `ClientTaxHistoryView.tsx`, `ClientInstallmentsView.tsx`, `InstallmentPaymentsTable.tsx`, `useClientTaxPendencies.ts`, `useOverdueTaxes.ts`, `useCompanyFiscalOverview.ts`: ler `competencia_ref` com fallback para `competences.ano_mes`; centralizar isso em um helper (`getRecordCompetence`) para evitar divergência entre telas.
- `competence_id` continua gravado como está (vínculo com o fluxo de trabalho); apenas a competência exibida muda.

## Fora do escopo
- Não altera o seletor de mês do fluxo fiscal interno (continua sendo o mês de trabalho).
- Não altera relatórios/demonstrativos do DP, que não são guias.
