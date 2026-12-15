# Expedição de kits: baixa da composição no estoque

Hoje, ao dar baixa de uma expedição, o gatilho `handle_warehouse_stock_movement_v3` lança apenas uma saída para o `product_id` do item (a quantidade do kit). Os produtos que compõem o kit não são debitados, então não há controle real de estoque dos componentes.

## O que muda

1. **Composição visível na expedição**
   - No formulário de expedição, cada item que for kit/conjunto passa a exibir a composição sempre (não só quando há SN), com: componente, quantidade por kit, quantidade total a expedir (qtd do item × qtd por kit) e estoque atual do componente na unidade de saída.
   - Componentes "avulsos" (sem produto cadastrado) aparecem marcados como informativos, sem movimentar estoque.
   - A composição também é mostrada no resumo/confirmação antes da baixa.

2. **Baixa debita kit + componentes**
   - Ao realizar a baixa, além da saída do produto-kit (comportamento atual), o sistema lança uma saída para cada componente com produto cadastrado, na quantidade total calculada, na unidade de saída do item.
   - As movimentações dos componentes ficam identificadas em Movimentações de Estoque como saída vinculada à mesma expedição, com nota indicando de qual kit vieram (ex.: "Saída automática - Expedição NF 110 | Componente do kit X").
   - Cancelamento/estorno e retorno de mercadoria devolvem também os componentes, para não deixar estoque inconsistente.

3. **Bloqueio por falta de estoque**
   - Antes de concluir a baixa, o sistema valida o estoque de cada componente na unidade de saída.
   - Se faltar qualquer componente, a baixa é bloqueada e é exibida a lista do que falta (componente, necessário, disponível). O item-kit em si continua com a validação de estoque que já existe.

## Detalhes técnicos

- Persistência da composição no momento da expedição: gravar em `warehouse_expedition_items` um campo JSON `kit_components_snapshot` (nullable) com `{product_id, name, sku, quantity_per_kit, total_quantity, is_loose}`. Snapshot é necessário para que uma alteração futura na composição do kit não altere o histórico de baixa. Migração aditiva (coluna nullable), sem quebrar o schema atual.
- Composição carregada por `loadKitComponentsForProduct` (`src/components/cliente/KitComponentsEditor.tsx`, via `product_kits`/`product_kit_items` pelo SKU) já usada em `ExpeditionFormDialog.tsx`; o snapshot é montado no salvamento do item.
- `handle_warehouse_stock_movement_v3`: após inserir a saída do produto-kit, iterar `kit_components_snapshot` do item e inserir uma linha em `stock_movements` (tipo `saida`) por componente com `product_id` não nulo, usando `COALESCE(item.source_company_id, target_company_id)`. O gatilho `update_product_stock` em `stock_movements` cuida do débito — sem débito manual no frontend (evita a duplicidade já corrigida anteriormente).
- Estorno (`should_reverse`) e `process_merchandise_return`: espelhar as entradas dos componentes a partir do mesmo snapshot.
- Validação de bloqueio: no `ExpeditionFormDialog.tsx`/`WarehouseExpeditionTab.tsx`, antes de acionar `baixa_estoque = true`, consultar `products.stock_quantity` por `product_id` + unidade e agregar a necessidade de todos os itens/kits da expedição (um mesmo componente presente em kits diferentes soma).
- Arquivos: `src/components/cliente/armazem/ExpeditionFormDialog.tsx`, `ExpeditionSnConfirmDialog.tsx`, `WarehouseExpeditionTab.tsx`; banco: coluna nova em `warehouse_expedition_items` e atualização das funções de baixa/estorno.
