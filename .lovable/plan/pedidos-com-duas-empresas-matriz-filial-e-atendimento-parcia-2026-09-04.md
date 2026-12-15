# Pedidos com duas empresas (matriz + filial) e atendimento parcial

Hoje um pedido gerado de uma cotação é tratado como um bloco único: só permite uma separação e uma expedição, e assim que a primeira nota é anexada o pedido some da lista como se estivesse concluído. Quando a cotação mistura produtos da matriz e da filial, isso quebra: ao faturar só a parte da filial, o restante fica sem controle.

## O que muda

**1. O pedido passa a saber de qual empresa é cada item**

Ao gerar o pedido a partir da cotação, cada item leva junto a empresa de origem (matriz ou filial), informação que a cotação já guarda. O pedido passa a mostrar os itens agrupados por empresa.

**2. Atendimento parcial**

Cada item passa a controlar quanto já foi separado, expedido e faturado. O pedido ganha um indicador próprio:

- Pendente — nada atendido
- Atendido parcialmente — parte dos itens/empresas já com nota
- Atendido totalmente — tudo faturado

O pedido continua visível e ativo enquanto não estiver totalmente atendido, e o atendimento parcial nunca bloqueia separação, expedição ou qualquer outro processo dos itens restantes.

**3. Várias separações por pedido**

Na Gestão de Armazém é possível abrir mais de uma separação para o mesmo pedido — por exemplo uma para os itens da matriz e outra para os da filial —, escolhendo quais itens entram em cada uma. O pedido lista todas as separações com seu status e quantidades.

**4. Várias expedições / notas por pedido**

Cada expedição fica vinculada a uma empresa emitente e aos itens que ela cobre, com sua própria nota (número, XML e PDF). Um pedido pode ter duas ou mais notas. A baixa de estoque continua acontecendo só na expedição, como hoje, e agora dá baixa apenas nos itens daquela expedição.

**5. Emissão da nota com escolha da empresa**

No momento de emitir/anexar a nota, aparece a escolha da empresa emitente e a lista de itens ainda não faturados daquela empresa já pré-selecionada. O que não entrar na nota permanece pendente no pedido.

**6. Visão no financeiro e no armazém**

Tanto na tela de Pedidos do financeiro do cliente quanto na Gestão de Armazém (Expedição > Pedidos) o cartão do pedido mostra: empresas envolvidas, quantidade solicitada x separada x expedida x faturada, selo de atendimento parcial e as notas já emitidas por empresa.

## Detalhes técnicos

Migração no banco:
- `warehouse_order_items`: novas colunas `source_company_id`, `source_company_name`, `qty_separated`, `qty_expedited`, `qty_invoiced` (padrão 0).
- `warehouse_orders`: nova coluna `fulfillment_status` (`pendente` | `parcial` | `completo`, padrão `pendente`).
- `warehouse_separation_items` e `warehouse_expedition_items`: nova coluna `order_item_id` para amarrar cada linha ao item do pedido.
- `warehouse_expeditions`: nova coluna `issuer_company_id` (empresa emitente da nota).
- Triggers recalculam as quantidades atendidas do item e o `fulfillment_status` do pedido a cada separação/expedição criada, alterada ou removida. Grants e políticas seguem as das tabelas atuais.

Código:
- `QuotesTab.tsx`: copia `source_company_id`/`source_company_name` da cotação para os itens do pedido.
- `ExpeditionFlowTab.tsx`: passa a tratar separações e expedições como listas por pedido (hoje são mapas de um único registro), mantém o pedido visível enquanto `fulfillment_status !== 'completo'`, e mostra o agrupamento por empresa.
- `SeparacaoMercadoriaTab.tsx` / `KitSeparationPicker`: seleção de itens pendentes ao criar uma nova separação do mesmo pedido.
- `WarehouseExpeditionTab.tsx`, `ExpeditionFormDialog.tsx`, `ExpedirSeparacaoDialog.tsx`: empresa emitente, itens cobertos pela nota e baixa de estoque restrita a esses itens.
- Sem alteração nas regras de cálculo fiscal nem no fluxo de emissão de NFS-e.
