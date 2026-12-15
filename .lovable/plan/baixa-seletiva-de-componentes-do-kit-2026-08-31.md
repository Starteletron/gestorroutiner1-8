# Baixa seletiva de componentes do kit

Hoje, ao compor um kit no cadastro do produto, todos os componentes listados entram na baixa de estoque quando o item é expedido. A ideia é permitir escolher, componente a componente, quais realmente saem do estoque.

## O que muda

1. **No cadastro do produto (composição do kit)**
   - Cada linha de componente ganha um checkbox "Baixar estoque".
   - Marcado (padrão): o componente é debitado quando o kit tem baixa.
   - Desmarcado: o componente continua aparecendo na composição, na separação e nos documentos, mas não gera movimento de saída.
   - Um contador no topo mostra quantos componentes serão debitados (ex.: "2 de 3 componentes baixam estoque").
   - Itens avulsos (sem produto no estoque) já não baixam; o checkbox fica desabilitado para eles.

2. **Na baixa de estoque (expedição/separação)**
   - O snapshot de componentes gravado na expedição passa a marcar quais debitam.
   - O gatilho do banco que gera as saídas passa a ignorar os componentes não marcados, tanto na baixa quanto no estorno de cancelamento.

3. **Onde os componentes aparecem (separação, detalhe do pedido, kits montados)**
   - A informação continua visível, com uma marcação discreta "sem baixa" nos componentes que não debitam, para evitar confusão na conferência.

## Detalhes técnicos

- Migração: `ALTER TABLE public.product_kit_items ADD COLUMN deduct_stock boolean NOT NULL DEFAULT true;` (registros existentes permanecem baixando, sem mudança de comportamento).
- `src/components/cliente/KitComponentsEditor.tsx`: adicionar `deduct_stock` à interface `KitComponent`, ler no `loadKitComponentsForProduct`, gravar no `persistKitComponentsForProduct` e renderizar o checkbox na linha do componente.
- `src/pages/cliente/pdv/PDVEstoque.tsx`: o editor já é usado no formulário do produto; apenas repassar o novo campo no estado da composição.
- `src/components/cliente/armazem/ExpeditionFormDialog.tsx`: incluir `deduct_stock` em cada entrada de `kit_components_snapshot`.
- Função `public.handle_warehouse_stock_movement_v3()`: no laço que lê `kit_components_snapshot` (saída) e no bloco de estorno, filtrar por `COALESCE((e->>'deduct_stock')::boolean, true) = true`.
- `src/components/cliente/KitManagement.tsx` (kits do PDV, tabela `product_kits`): incluir o mesmo checkbox na edição dos itens, para o dado ficar consistente entre as duas telas.
- Exibição somente leitura com o selo "sem baixa" em `KitSeparationPicker.tsx`, `KitComponentsTab.tsx` e no detalhe do pedido (`PDVPedidosSite.tsx`).
