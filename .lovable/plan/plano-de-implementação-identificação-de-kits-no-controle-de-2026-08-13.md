# Plano de Implementação - Identificação de Kits no Controle de SN

O objetivo é adicionar a informação se o produto vinculado a um número de série avulso (SN avulso) é um **Kit** ou uma **Unidade** na tela de controle de SN, seguindo a lógica utilizada nos relatórios de estoque.

## Alterações Técnicas

### 1. Backend / Supabase
- Não são necessárias alterações no esquema do banco de dados, pois a informação de kit é derivada da tabela `product_kits` ou de metadados do produto.

### 2. Frontend (React)

#### `src/components/cliente/armazem/StandaloneSerialsTab.tsx`
- **Busca de Dados**: Atualizar a `queryFn` do `useQuery` para buscar informações adicionais dos produtos vinculados.
- **Lógica de Identificação**: Implementar uma função ou `useMemo` que identifique se o `product_id` (ou `product_name`) refere-se a um kit, consultando a lista de produtos/kits da empresa.
- **Interface (UI)**:
    - Adicionar uma nova coluna "Tipo" (Kit/Unidade) na tabela de listagem de SNs.
    - Exibir um `Badge` visual indicando se é Kit ou Unidade.
    - Adicionar um filtro por Tipo (Kit/Unidade/Todos) na barra de ferramentas.

### 3. Integração com Relatórios
- Garantir que a lógica de "Tipo" seja consistente com o que é exibido no `KitComponentsTab` e `AbcStockTab`.

## Detalhes de Implementação
- Utilizaremos um `JOIN` ou uma busca paralela na tabela `products` para verificar a flag `is_kit` (ou similar) ou verificar a existência na tabela `product_kits` via SKU/ID.
- No componente `StandaloneSerialsTab`, a listagem agora exibirá:
  - `SN | Produto | Tipo (Kit/Unidade) | Status | Armazém | ...`
