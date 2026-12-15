# Correção: SNs expedidos aparecendo como "disponíveis" no Controle de SN

## O que foi verificado no banco

- Existem SNs ligados a expedições já **concluídas (com baixa de estoque)** que continuam com status `disponivel` no Controle de SN.
  - Hoje: 7 SNs corretos como `expedido` e **2 SNs de expedições concluídas ainda como `disponivel`** (ex.: `B28WNJ30010B6E`, `B29WNHR001008B`).
- As movimentações de estoque registram esses SNs no texto da observação (ex.: "Saída automática - Expedição NF 107 | SN: ..."), por isso eles aparecem corretamente lá, mas não no Controle de SN.
- Também há 2 SNs de expedição **cancelada** com status `disponivel` — esse caso está correto (retorno).

## Por que acontece

1. Ao salvar a expedição, o formulário apenas **vincula** o SN (`expedition_id`), sem alterar o status — o correto, pois a baixa é manual.
2. Quando a baixa é feita, o status vira `expedido` apenas para os SNs que já estavam gravados nos itens naquele momento. Se um SN for vinculado/alterado **depois** da baixa (edição da expedição já concluída), ele nunca recebe o status.
3. A alteração de status em massa e a edição individual no Controle de SN podem devolver um SN já expedido para `disponivel`, sem qualquer aviso.

## O que será feito

### 1. Corrigir os registros atuais (migração)
- Marcar como `expedido` todo SN vinculado a itens de expedições com status `concluido`/baixa realizada.
- Manter como `disponivel` os SNs de expedições canceladas.

### 2. Manter sincronizado automaticamente (banco)
- Gatilho na expedição: ao mudar para `concluido`, marcar como `expedido` todos os SNs dos itens (inclusive os adicionados depois); ao `cancelado`, devolver para `disponivel` e limpar o vínculo.
- Gatilho nos itens da expedição: ao inserir/atualizar `serial_number_ids` de uma expedição já concluída, marcar os novos SNs como `expedido` e liberar os removidos.

### 3. Ajustes na interface do Controle de SN
- Nova coluna/etiqueta "Expedição" mostrando a NF vinculada quando o SN estiver expedido.
- Aviso ao tentar mudar (individualmente ou em massa) o status de um SN já expedido, exigindo confirmação.
- Botão "Sincronizar status" no cabeçalho, que reaplica a regra de expedição para a empresa selecionada e informa quantos SNs foram corrigidos.

### 4. Rastreabilidade nas movimentações
- Nos filtros do Controle de SN, permitir buscar pelo número da nota da expedição, para casar com o que aparece em Movimentações de Estoque.

## Detalhes técnicos

- Migração SQL de correção + funções `trigger` em `warehouse_expeditions` (AFTER UPDATE OF status) e `warehouse_expedition_items` (AFTER INSERT/UPDATE), ambas `security definer` com `search_path = public`.
- Frontend: `src/components/cliente/armazem/StandaloneSerialsTab.tsx` (coluna de expedição, aviso de status, botão de sincronizar, busca por NF).
- `src/components/cliente/armazem/WarehouseExpeditionTab.tsx` permanece funcionando; a lógica de status passa a ser garantida também no banco, evitando divergência quando a baixa é feita por outros caminhos.
