# SNs dos componentes do kit na expedição

Três ajustes na tela de expedição (bloco "Componentes do Kit / Conjunto"):

## 1. Legibilidade

Hoje o nome do componente, a quantidade necessária e o estoque aparecem em cinza muito escuro sobre o fundo escuro. Vou clarear esses textos (nome, "X UN necessárias (1 por kit)", "estoque: N" e os selos) usando as cores do tema, mantendo o mesmo layout.

## 2. Buscar SN do Controle de SN também nos componentes

Confirmado no código: a lista de SNs disponíveis só é carregada para os produtos principais da expedição. Os componentes do kit ficam de fora, por isso o seletor "0/3 SNs" abre vazio.

O que muda:

- A busca de SNs passa a incluir também os produtos que são componentes dos kits selecionados.
- Para cada componente, entram tanto os SNs do estoque (`product_serial_numbers`) quanto os da base **Controle de SN** (`standalone_serials`), pelas mesmas regras já usadas no item principal: vínculo por produto, por nome igual do produto e SNs avulsos.
- Cada SN da lista mostra o selo de origem ("Controle" ou "Estoque"), igual ao item principal.
- Quando não houver nenhum SN, o botão mostra o motivo em vez de abrir uma lista vazia.

## 3. Aparecer nas Movimentações

Hoje a movimentação de saída do componente sai só como "Componente do kit X", sem os SNs. Os SNs escolhidos para componentes também não são marcados como expedidos.

O que muda na baixa de estoque:

- Os SNs escolhidos por componente passam a ser marcados como vendidos/expedidos e vinculados à expedição.
- A descrição da movimentação do componente passa a trazer os números de série, ex.: `Saída automática - Expedição NF 123 | Componente do kit T40 | SN: AW4..., AW5...`.
- No cancelamento/devolução, esses SNs voltam a "disponível" e a movimentação de entrada também lista os SNs.

## Detalhes técnicos

- `src/components/cliente/armazem/ExpeditionFormDialog.tsx`
  - `productIdsInItems`: incluir `item.components[].product_id`.
  - `serialNumbers`: aplicar o mapeamento de `standalone_serials` (por `product_id`, por `product_name` e genéricos) também aos ids de componentes, não só aos itens.
  - Bloco de componentes: trocar `text-muted-foreground opacity-70` por classes com contraste (`theme`/`isDark`), inclusive no selo "Informativo".
- Migração: `CREATE OR REPLACE FUNCTION public.handle_warehouse_stock_movement_v3()` — no laço de `kit_components_snapshot`, ler `warehouse_expedition_items.component_selections->>product_id`, atualizar `product_serial_numbers`/`standalone_serials` desses ids e concatenar `| SN: ...` na nota; mesmo tratamento no bloco de reversão.
