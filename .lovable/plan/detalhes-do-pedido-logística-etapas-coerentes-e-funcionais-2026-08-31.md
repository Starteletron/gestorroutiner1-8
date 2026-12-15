# Detalhes do Pedido (Logística) — etapas coerentes e funcionais

## Problema atual (verificado)

- Todas as 27 entregas no banco estão com `status = "venda"` — valor que a tela de detalhes não conhece. Por isso todo pedido aparece como "Pendente", independentemente do que já aconteceu.
- A linha do tempo mostra 6 etapas (Pendente → Confirmado → NF Emitida → Processando → Enviado → Entregue) que não existem no fluxo real de entregas, que trabalha com: pendente, a caminho, entregue, cancelada.
- A tela é somente leitura: não há como avançar etapa, e nada indica se a NF já foi emitida.

## O que vai mudar

### 1. Etapas reais e coerentes

Linha do tempo passa a refletir o fluxo verdadeiro:

```text
Entrega:  Pedido criado → NF emitida → A caminho → Entregue
Retirada: Pedido criado → NF emitida → Pronto para retirada → Retirado
```

- "Pedido criado" vem da própria venda/entrega (sempre concluída).
- "NF emitida" acende automaticamente quando a venda ligada já tem número de nota; se ainda não tem, fica pendente (não bloqueia as demais etapas).
- Status legados como `venda` são tratados como "Pedido criado / aguardando saída", sem quebrar a tela.
- Pedido cancelado mostra faixa de cancelamento e congela a linha do tempo.

### 2. Ações para avançar cada etapa

No topo do detalhe, botões de ação conforme o estado atual e a permissão de escrita do módulo:

- **Marcar como a caminho** (ou "Pronto para retirada" quando for retirada) — grava status, registra histórico e faz a baixa de estoque exatamente como a tela de Entregas já faz hoje.
- **Confirmar entrega / retirada** — grava status, data de entrega e histórico.
- **Cancelar pedido** — apenas para quem tem permissão, com motivo obrigatório.
- Campo opcional de observação enviado junto com a mudança de etapa.

Cada ação atualiza a tela na hora e recarrega as listas de logística, entregas e estoque.

### 3. Histórico visível

Bloco "Histórico" abaixo da linha do tempo, com data, etapa e observação de cada mudança registrada, em ordem cronológica.

### 4. Melhorias de leitura da tela

- Cabeçalho com número do pedido, cliente, valor e status atual em destaque.
- Blocos separados e mais respirados: Acompanhamento, Itens, Pagamento/Entrega, Cliente.
- Resumo financeiro com subtotal, desconto e total (hoje só aparece o total).
- Dados da NF (número/link) quando existirem.
- Layout responsivo e coerente com o tema claro/escuro do cliente.

## Detalhes técnicos

- `src/components/cliente/LogisticaOrderDetail.tsx`: novo mapa de status derivado dos valores reais de `pdv_deliveries` (`pendente`, `venda`, `a_caminho`, `entregue`, `retirado`, `cancelada`), etapas calculadas a partir de `forma_entrega` + flag de NF, botões de ação e bloco de histórico.
- Mutations reutilizando a lógica já existente em `src/pages/cliente/pdv/PDVEntregas.tsx` (update em `pdv_deliveries`, insert em `pdv_delivery_history`, `stock_movements` na saída) — extraída para um hook compartilhado para não duplicar regra.
- `src/pages/cliente/ClienteLogistica.tsx`: incluir na query `sales.spedy_invoice_number`/`nota_fiscal_numero`, `discount`, `data_entregue` e `driver_id`; passar `delivery_id` ao detalhe; ajustar os rótulos dos cards da lista para o mesmo mapa de status.
- Permissões via `useModuleWriteAccess` (mesmos módulos usados em Entregas); sem ação de escrita para quem só tem leitura.
- Sem mudanças de banco: as colunas e a tabela de histórico já existem.
