# Cenário fiscal: observações complementares e pedido de compra

Ao emitir a nota de um pedido, o cenário fiscal selecionado passa a preencher automaticamente os dados complementares da NF-e, e o campo "Número do pedido de compra do cliente" passa a trazer o número da cotação.

## O que muda

### 1. Observações (informações complementares)
- Cada regra do cenário já tem um campo "Informações complementares" (usado, por exemplo, no texto legal de bonificação).
- Ao aplicar o cenário, todos esses textos das regras efetivamente aplicadas aos itens são reunidos (sem repetir texto igual) e preenchem o campo **Observações (informações complementares)** da nota.
- Se o usuário editar manualmente as observações, o texto dele é preservado; reaplicar o cenário pelo botão sobrescreve.

### 2. Natureza de operação e finalidade
- Já vêm do cenário; a aplicação passa a garantir isso também quando o cenário é trocado (ex.: cenário de Bonificação define natureza "Bonificação" e a finalidade correspondente), mantendo os campos editáveis.

### 3. Número do pedido de compra do cliente
- Quando a venda tem cotação vinculada, o campo é preenchido com o **número da cotação**.
- Quando não há cotação (pedidos do site), o campo é preenchido com o **número do pedido**.
- Campo continua editável manualmente.

## Detalhes técnicos

- `src/lib/fiscal/applyScenario.ts`: `ScenarioApplyResult` ganha `infoComplementar: string[]`, coletado de `params.common.info_complementar` de cada regra resolvida (cfop, icms, icms_st, pis, cofins, fcp, ipi), deduplicado.
- `src/components/app/financeiro/PedidosSiteTab.tsx`:
  - `applyScenario()` acumula os textos de todos os itens, deduplica e faz `updateExtras({ observacoes })` — respeitando um novo flag `extrasDirty.observacoes` marcado quando o usuário digita no campo (a aplicação com `force` ignora o flag).
  - Natureza/finalidade continuam aplicadas do cenário (comportamento atual), agora também em reaplicações.
  - Nova consulta: para grupos originados de vendas do PDV, buscar `sales.quote_id` → `quotes.quote_number`; preencher `numero_pedido_compra` com esse número quando existir, senão com `group.order_number`. Só preenche se o campo ainda não foi editado manualmente.
- Nenhuma mudança de banco de dados é necessária (`sales.quote_id` e `quotes.quote_number` já existem).

## Validação
- Typecheck com `bunx tsgo --noEmit -p tsconfig.app.json`.
- Conferência visual na tela de emissão fica com o usuário (Supabase externo/autenticado).
