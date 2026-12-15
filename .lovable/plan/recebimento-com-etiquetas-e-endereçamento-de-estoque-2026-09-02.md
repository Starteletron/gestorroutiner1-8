# Recebimento com Etiquetas e Endereçamento de Estoque

Novo fluxo logístico no Armazém, no padrão de operação de um CD:

```text
GERAR ETIQUETAS  ->  RECEBER (bipar etiqueta)  ->  ARMAZENAR (bipar local + etiqueta)
   pendente              recebida                        armazenada
```

## 1. Aba "Etiquetas" (geração)

Nova aba dentro de Armazém, com duas formas de gerar:

- **A partir da nota de compra**: escolho uma compra importada e o sistema lista os itens já vinculados ao produto do estoque (quantidade, SKU, NCM). Itens ainda sem vínculo aparecem destacados e precisam ser ligados a um produto antes de gerar.
- **Avulsa (sem nota)**: pesquiso o produto no estoque e informo a quantidade.

Regras:
- 1 etiqueta por unidade, cada uma com **código único** próprio (ex.: `ET-000123` + código de barras).
- Se o produto for **novo** (sem endereço definido), o sistema obriga informar o endereço de destino antes de gerar as etiquetas.
- Não é permitido gerar mais etiquetas do que a quantidade da nota; na geração avulsa há alerta de excesso.
- Impressão em **etiqueta térmica 50x30mm**, com nome do produto, SKU, código único em barras, quantidade unitária, fornecedor/nota e endereço sugerido. Impressão em lote de todas as etiquetas selecionadas.

## 2. Painel de controle das etiquetas

Lista com filtros por situação: **Pendente / Recebida / Armazenada / Cancelada**, além de filtros por nota, produto e período.

- Painel de alerta: etiquetas **não recebidas** (geradas há X dias sem bipagem) e etiquetas **em excesso** (geradas acima da quantidade da nota).
- Ação de **remover/cancelar etiqueta**, liberando o código único (a etiqueta cancelada não pode mais ser bipada e o número sai da contagem).
- Reimpressão de etiquetas individuais ou em lote.

## 3. Recebimento (bipagem)

Tela de bipagem contínua com leitor USB (campo focado) **e leitura por câmera**:

- A cada bipagem: valida se a etiqueta existe, se não foi cancelada e se ainda não foi recebida; feedback sonoro/visual de sucesso ou erro.
- Ao receber, a etiqueta muda para **Recebida** e registra data, hora e usuário.
- Contador em tempo real: recebidas x pendentes da nota; ao completar 100% a compra é marcada como recebida e o estoque é creditado pelo fluxo de recebimento já existente.
- Divergências (etiqueta de outra nota, duplicada, cancelada) ficam registradas em um painel de ocorrências.

## 4. Cadastro de endereços (posições)

Nova tela de posições de estoque por depósito: zona, corredor, prateleira, nível e lado, gerando um **código de posição único** com código de barras (ex.: `LOC-A-01-03-B`).

- Criação individual e criação em massa (gerar faixa de corredores/prateleiras/níveis).
- Impressão das etiquetas de posição no mesmo formato térmico 50x30mm.
- Capacidade opcional por posição e indicação de ocupação atual.

## 5. Armazenagem (bipagem de local + mercadoria)

Fluxo em duas bipagens: **bipa o local -> bipa a etiqueta da mercadoria** (repetindo a mercadoria para armazenar várias no mesmo local).

- Ao confirmar, a etiqueta passa para o status **Armazenada**, gravando a posição, data/hora e usuário.
- O endereço do produto é atualizado (zona/corredor/prateleira/nível/lado) para refletir onde a peça está.
- Registro de movimentação de estoque para cada armazenagem, visível nas movimentações.
- Painel de "recebidas mas não armazenadas" para cobrança da equipe.

## Detalhes técnicos

Novas tabelas (com GRANT + RLS por empresa, no padrão do projeto):

- `stock_locations` — `company_id`, `warehouse_id`, zona/corredor/prateleira/nivel/lado, `codigo` único por empresa, `barcode`, `capacidade`, `ativo`.
- `receiving_labels` — `company_id`, `codigo` único, `purchase_id`/`purchase_item_id` (nulo na avulsa), `product_id`, `quantidade` (1), `status` (`pendente|recebida|armazenada|cancelada`), `location_id` sugerido e final, `serial_number` opcional, datas e usuários de geração/recebimento/armazenagem, `cancelled_reason`.
- `receiving_label_events` — trilha de auditoria de cada bipagem (tipo, usuário, resultado, mensagem).

Reaproveitamentos: `purchase_items`/`purchase_receiving` para vínculo com a nota; `warehouses` e os campos de endereço já existentes em `products`; `stock_movements` para registrar a armazenagem; `useMultiStockProducts` para a busca de produtos avulsos.

Front-end: nova aba `Recebimento` em `ClienteGestaoArmazem` com sub-abas **Gerar Etiquetas**, **Painel de Etiquetas**, **Receber**, **Armazenar** e **Endereços**; componentes em `src/components/cliente/armazem/recebimento/`. Código de barras via `jsbarcode`/canvas, leitura por câmera via `@zxing/browser`, impressão térmica com folha CSS `@page { size: 50mm 30mm }`.
