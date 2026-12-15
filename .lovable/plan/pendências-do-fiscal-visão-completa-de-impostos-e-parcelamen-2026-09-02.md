# Pendências do Fiscal: visão completa de impostos e parcelamentos

Hoje a aba **Pendências** (Fiscal / Contabilidade) já junta três fontes: pendências cadastradas manualmente, parcelas atrasadas e guias de imposto atrasadas. Mas a montagem atual deixa itens de fora:

- Guias de imposto só entram quando já existe arquivo de guia anexado (`guia_url`). Imposto apurado sem guia anexada não aparece.
- Só entram competências **anteriores** ao mês atual — o que vence no mês corrente fica invisível.
- Parcelas de parcelamento são calculadas apenas pelo contador `parcelas_pagas`, ignorando a tabela de pagamentos de parcelas (`installment_payments`), que tem vencimento, status e comprovante reais.
- Nada que já foi **pago** é exibido: não há histórico nem totais de pago.

## O que será feito

### 1. Nova fonte unificada de pendências
Criar um hook `useCompanyFiscalOverview` que consolida, por empresa:

- **Impostos** (`company_tax_documents` + `competences` + `company_taxes`/`tax_catalog`): todos os registros do período, com ou sem guia anexada, marcando situação **Pago**, **Em aberto**, **A vencer** ou **Vencido** (data de vencimento calculada pelo dia do catálogo/vencimento específico). Continua ignorando `sem_imposto` e tributos de folha (que pertencem ao DP).
- **Parcelamentos**: usar `installment_payments` quando existirem parcelas registradas (vencimento, valor, status, comprovante) e cair no cálculo por `parcelas_pagas` apenas quando não houver registros, incluindo a parcela do mês corrente.
- **Pendências manuais** (`fiscal_pendencies`), inclusive as marcadas como pagas.

### 2. Tela de Pendências atualizada
- Filtro de período no topo: ano corrente por padrão, com opção de outros anos e "tudo".
- Novos filtros de situação: Todos / Em aberto / Vencidos / A vencer / Pagos.
- Abas atuais (Dashboard, Lista, Fiscal, Financeiro) mantidas, agora alimentadas pela fonte unificada.
- Cartões de totais passam a mostrar: total em aberto, total vencido, total a vencer e total pago no período.
- Na lista, cada linha indica a origem (Manual / Imposto / Parcelamento), competência, vencimento, valor, situação e link para guia/comprovante quando houver.

### 3. Dashboard
`PendenciesDashboard` recebe os itens pagos e a vencer e ganha um resumo por situação, mantendo a quebra atual por Federal / Estadual / Municipal / Financeiro.

## Detalhes técnicos

- Arquivos: novo `src/hooks/useCompanyFiscalOverview.ts`; ajustes em `src/components/app/fiscal/FiscalPendenciesStage.tsx` e `src/components/app/fiscal/PendenciesDashboard.tsx`; `src/hooks/useOverdueTaxes.ts` passa a delegar para a nova fonte (mantendo a assinatura para os outros consumidores).
- `ExtendedPendency` ganha os campos `origem`, `dueDate`, `pago`, `dataPagamento` e `comprovanteUrl`.
- Somente leitura/apresentação: nenhuma alteração de schema, RLS ou de regras de gravação.
