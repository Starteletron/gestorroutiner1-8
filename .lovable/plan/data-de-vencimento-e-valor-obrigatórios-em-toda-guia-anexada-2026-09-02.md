# Data de vencimento e valor obrigatórios em toda guia anexada

Hoje o vencimento não é gravado em nenhuma guia: ele é **calculado** a partir da competência + dia padrão do imposto (ex.: competência 08/2026 vira vencimento 20/08/2026). Como a apuração de agosto se refere a julho e vence no mês seguinte, essa data sai errada para o cliente.

A correção: quem anexa a guia na contabilidade passa a **informar explicitamente o valor e a data de vencimento**, e todas as telas passam a exibir essa data gravada.

## O que muda

### 1. Contabilidade (anexar guia de imposto)
- No diálogo de anexo (Fiscal > Impostos), os campos **Valor** e **Data de vencimento** passam a ser obrigatórios.
- A data vem pré-preenchida com uma sugestão (competência + 1 mês no dia padrão do imposto), mas é sempre editável.
- Não é possível salvar sem os dois campos.

### 2. Anexos do DP (FGTS, INSS, IRRF, guias)
- Mesmo comportamento: ao anexar uma guia no DP, exigir valor e data de vencimento.
- Relatórios/demonstrativos (que não são guias) seguem sem exigência.

### 3. Parcelamentos
- Ao anexar a guia de uma parcela, exigir valor e data de vencimento da parcela.
- A data informada passa a substituir a data gerada pelo "dia de vencimento" do contrato.

### 4. Área do cliente
- Impostos, Parcelamentos e RH passam a mostrar a data de vencimento **gravada**, e não mais a calculada.
- Os avisos de "Vencido / Vence em X dias / Pago" passam a usar essa data real.
- Guias antigas sem data gravada continuam usando o cálculo atual como fallback, para não quebrar o histórico.

### 5. Financeiro
- A despesa gerada automaticamente a partir do imposto passa a usar a data de vencimento informada.

## Detalhes técnicos

- Migration: adicionar `data_vencimento date` em `public.company_tax_documents` e em `public.installment_documents`; `valor` em `installment_documents` (o imposto já tem `valor_apurado`).
- Backfill opcional: preencher `data_vencimento` das guias existentes com a data hoje calculada (competência + dia padrão), para o fallback ficar consistente.
- `FiscalTaxesStage.tsx`: adicionar campo de data no `linkDialog`, validação, gravar em insert/update e usar em `company_financial_transactions.data_vencimento`.
- `DP.tsx`: mesmos campos no fluxo de anexo de guia.
- `ClientInstallmentsView.tsx` / `InstallmentPaymentsTable.tsx`: gravar e exibir `data_vencimento` da parcela (`installment_payments.data_vencimento` já existe — passa a ser alimentada pelo anexo).
- `ClientTaxesView.tsx`, `useClientTaxPendencies.ts`, `useOverdueTaxes.ts`, `useCompanyFiscalOverview.ts`: ler `data_vencimento` com fallback para o cálculo atual.

## Fora do escopo
- Não altera o dia padrão cadastrado no catálogo de impostos (continua servindo só como sugestão).
