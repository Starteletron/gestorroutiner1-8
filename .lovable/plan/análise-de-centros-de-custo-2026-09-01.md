# Análise de Centros de Custo

Hoje o centro de custo só existe em dois lugares: nos itens de nota de compra (`purchase_items.cost_center_id`) e nos rateios (`purchase_item_cost_allocations`). Não existe nenhuma tela de análise — só cadastro (Financeiro > Configurações no cliente e Contábil > Plano de Contas na contabilidade).

O melhor lugar é onde o número é decidido: uma aba **"Centros de custo"** dentro do Financeiro do cliente, com a mesma visão espelhada na contabilidade. Assim o gestor analisa junto do resto do dinheiro e o contador vê exatamente o mesmo painel.

## 1. Centro de custo nos lançamentos financeiros

Hoje despesas e lançamentos não têm centro de custo, então a análise ficaria só com compras. Será adicionado:

- Campo **Centro de custo** (opcional) nos lançamentos financeiros e nas despesas fixas.
- O seletor lista os centros ativos da empresa, com opção "Sem centro de custo".
- Nada quebra no que já existe: o campo é opcional e lançamentos antigos ficam como "Sem centro".

## 2. Painel de análise (Financeiro > Centros de custo)

- **Filtro de período** (mês atual, últimos 3/6/12 meses, intervalo livre) e filtro por unidade (matriz/filiais).
- **Cartões de topo**: total do período, centro com maior gasto, % do total sem centro definido.
- **Tabela por centro**: total de compras, total de lançamentos/despesas, total geral, participação (%) e variação vs. período anterior.
- **Gráfico de barras** por centro e **gráfico de linha** com a evolução mensal dos principais centros.
- **Detalhe ao clicar num centro**: painel lateral com as notas, itens, fornecedores e lançamentos que compõem o valor, ordenados por valor.
- **Exportar Excel** com as mesmas colunas + a lista detalhada.

## 3. Mesma visão na contabilidade

Em **Contábil > Plano de Contas > Centros de Custo**, ao lado da lista atual, uma sub-aba **Análise** reaproveitando exatamente o mesmo painel, para a empresa selecionada. Inclui também a conta contábil vinculada em cada linha da tabela.

## 4. Correção incluída

O formulário de edição de compras está consultando `cost_centers.name` e `financial_categories.name`, colunas que não existem (as corretas são `nome`, `codigo`, `tipo`) — hoje isso retorna erro 400 e as listas de centro de custo e categoria aparecem vazias. Será corrigido junto.

## Detalhes técnicos

- **Banco:** adicionar `cost_center_id uuid references public.cost_centers(id) on delete set null` em `company_financial_transactions` e `company_fixed_expenses` (nullable, sem impacto nos dados atuais). Índices por `(company_id, cost_center_id)`.
- **Agregação:** view/consulta unindo `purchase_items` (valor = quantidade × custo unitário, respeitando `purchase_item_cost_allocations` quando houver rateio) com `company_financial_transactions`, filtrada por empresa e período. Para evitar consultas pesadas no cliente, criar uma função SQL `get_cost_center_summary(company_ids uuid[], date_from, date_to)` retornando totais por centro e por mês.
- **Frontend:**
  - Novo `src/components/app/financeiro/CentroCustoAnalisePanel.tsx` (painel reutilizável) + `CentroCustoDetalheSheet.tsx`.
  - Nova aba em `src/pages/cliente/ClienteFinanceiro.tsx` (`finTabs.centrosCusto`) e sub-aba Análise em `src/components/app/contabil/CentrosCustoTab.tsx`.
  - Seletor de centro de custo nos formulários de lançamento e de despesa fixa.
  - Exportação via a mesma lib de Excel já usada nos relatórios.
- Corrigir os `select` em `src/components/cliente/PurchaseEditDialog.tsx` (linhas 272 e 286) para `id, nome, codigo` e `id, nome, tipo, company_id`, filtrando categorias por `company_id is null or company_id = <empresa>`.
