# Gerenciamento de Centros de Custo

Hoje os centros de custo (tabela `cost_centers`) só podem ser criados dentro da área do cliente, no painel de classificação de compras. Na área interna só é possível vê-los e vinculá-los em Contábil → Plano de Contas → Vínculos. O plano adiciona uma tela própria de configuração, reutilizando o padrão visual já existente.

## 1. Nova aba "Centros de Custo" no Plano de Contas

Em `PlanoContasTab.tsx` (Contábil), adicionar uma quarta aba **Centros de Custo** ao lado de Plano de Contas / Vínculos / Imobilizado:

- Listagem com: nome, conta contábil vinculada (combobox existente) e situação.
- **Criar** centro de custo (nome).
- **Renomear** (edição inline ou diálogo).
- **Excluir**, com aviso quando houver vínculos em lançamentos (compras, rateios, despesas fixas) — a FK atual usa `ON DELETE SET NULL/CASCADE` conforme a tabela; exibir confirmação sempre.
- Botão **"Criar centros padrão"** reaproveitando `CENTROS_CUSTO_PADRAO` (Administrativo, Financeiro, Comercial, Loja, Armazém, Produção, Logística, Marketing, Manutenção, Tecnologia), ignorando os que já existem.
- Vínculo com conta contábil usando o mesmo `ChartAccountCombobox` da aba Vínculos (grava direto em `cost_centers.chart_account_id`).

## 2. Consistência com o resto do sistema

- O painel de Vínculos continua funcionando igual (mesma coluna `chart_account_id`), apenas consumindo os centros criados na nova aba.
- A criação rápida na área do cliente (classificação de compras) permanece como atalho.
- Invalidação de `["cost-centers", companyId]` e `["chart-links", companyId]` após cada operação.

## Detalhes técnicos

- Novo componente `src/components/app/contabil/CentrosCustoTab.tsx`, seguindo o padrão de `ChartLinksPanel.tsx` (react-query + supabase).
- Nenhuma migração de banco: usa as colunas existentes de `cost_centers` (`company_id`, `nome`, `chart_account_id`).
