# Plano de Implementação: Módulo de Giro e Movimentação de Estoque

Implementar uma nova subaba "Giro e Movimentação de Estoque" dentro de "Relatórios Gerenciais", oferecendo análises de rotatividade, giro e indicadores comerciais baseados nos dados existentes de expedição e produtos.

## Etapas de Desenvolvimento

### 1. Infraestrutura e Tipos
- Criar tipos para representar as linhas do relatório de giro.
- Definir constantes de classificação de rotatividade (A, B, C ou similar dinâmico).

### 2. Componentes de UI
- **GiroMovimentacaoTab.tsx**: Componente principal com filtros, resumo e tabela.
- **StockTurnoverTable.tsx**: Tabela com colunas dinâmicas de período (ex: jan, fev, mar).
- **StockTurnoverCharts.tsx**: Visualizações gráficas de rotatividade e movimentação.

### 3. Lógica de Dados
- Implementar função de busca e agregação que cruza `products`, `warehouse_expeditions` e `warehouse_expedition_items`.
- Lógica para cálculo de **Estoque Médio** e **Giro** (Saídas / Estoque Médio).
- Lógica de explosão de kits (se houver componentes cadastrados, contar a saída dos itens individuais).
- Integração com `usePersistentFilter` para filtros duradouros.

### 4. Exportação
- Implementar exportação para Excel (XLSX) formatada.
- Implementar exportação para PDF com layout gerencial.

### 5. Integração
- Adicionar a nova subaba em `src/pages/cliente/ClienteRelatorioGerencial.tsx` (usando um componente de abas, já que hoje só tem a Curva ABC).

## Detalhes Técnicos

- **Cálculo de Giro**: `(Total Vendido no Período) / ((Estoque Inicial + Estoque Final) / 2)`.
- **Filtros**: Período, Unidade/Filial, Categoria, SKU, Marca.
- **Kits**: Consulta à tabela `product_kits` (se existir) ou campo `is_kit` para decompor movimentações.
- **Performance**: Usar `useMemo` para processamento pesado e consultas paginadas ao Supabase.

## Próximos Passos
1. Criar o componente base `GiroMovimentacaoTab`.
2. Adicionar as abas em `ClienteRelatorioGerencial`.
3. Implementar a lógica de agregação por meses dinâmicos.