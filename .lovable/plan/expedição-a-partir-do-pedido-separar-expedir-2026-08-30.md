# Expedição a partir do Pedido (Separar → Expedir)

Novo caminho de expedição, ao lado dos já existentes (manual e por importação de nota): partindo do pedido de armazém.

## Fluxo proposto

```text
Pedidos (Armazém)
   └─ [Separar]  ──▶ aba "Separar Mercadoria" já preenchida com os itens do pedido
                        └─ separação concluída (status "separado")
   └─ [Expedir mercadoria separada]  (só aparece quando a NF do pedido já foi emitida no Financeiro)
                        └─ Formulário de Expedição pré-preenchido:
                             • dados da NF (número, valor, PDF/XML, chave)
                             • itens vindos da separação
                             • seleção de SN (estoque + base de SN avulsos)
                        └─ salva ▶ aba "Expedição de NF" (mesmo destino dos outros fluxos)
```

## Alterações

### 1. Aba Pedidos (`ExpeditionFlowTab.tsx`)
- Botão **Separar** em cada pedido: cria/abre um rascunho de separação com título referenciando o pedido (nº do pedido/cotação), destino = cliente do pedido e os itens de `warehouse_order_items` (produto + quantidade), e leva o usuário para a subaba **Separar Mercadoria**.
- Botão **Expedir mercadoria separada** (verde), exibido apenas quando:
  - existe separação vinculada ao pedido com status `separado`, **e**
  - a venda ligada ao pedido já tem NF (`spedy_invoice_number` / `nota_fiscal_numero`).
- Indicador de estado no card do pedido: "Sem separação" / "Em separação" / "Separado" / "Expedido".

### 2. Vínculo pedido ↔ separação ↔ expedição
- Guardar o `warehouse_order_id` na separação e na expedição para que os botões e status saibam o que já foi feito e para evitar separar duas vezes o mesmo pedido.
- A separação criada pelo pedido já nasce com a origem do pedido registrada nas observações.

### 3. Aba Separar Mercadoria (`SeparacaoMercadoriaTab.tsx`)
- Aceitar abertura pré-preenchida vinda do pedido (produtos, quantidades, destino, título) sem quebrar a criação manual.
- Selecionar SN por item continua igual (inclui SNs de kits e da base de SN), apenas ganha o contexto do pedido.

### 4. Formulário de Expedição (`ExpeditionFormDialog.tsx`)
- Aceitar abertura em modo "a partir do pedido": importa automaticamente a separação vinculada (reutilizando a importação de separação que já existe) e preenche número/valor da nota, anexos e chave a partir da venda com NF emitida.
- Manter a etapa de confirmação/seleção de SN já existente (`ExpeditionSnConfirmDialog`), permitindo escolher SNs do estoque e da base de SN avulsos para itens que ainda não têm SN.
- Ao salvar, marca a separação como `expedido` e o registro aparece normalmente em **Expedição de NF**, com a baixa de estoque continuando manual como hoje.

## Detalhes técnicos

- Novas colunas: `warehouse_separations.warehouse_order_id` e `warehouse_expeditions.warehouse_order_id` (FK opcional + índice), via migração com GRANTs/RLS já vigentes nas tabelas.
- Navegação entre subabas de Expedição via estado já existente em `ClienteGestaoArmazem.tsx` (`expedicaoTab`), passando o pedido selecionado por contexto/props.
- Reuso: `KitSeparationPicker`, `KitSnDecisionDialog`, `SnImportButton`, `ExpeditionSnConfirmDialog` — nada de lógica duplicada.
- Nenhuma mudança na emissão fiscal; o pedido apenas consome a NF já emitida em Pedidos/Financeiro.
