# Cenário fiscal persistente no pedido

## Problema
A seleção de cenário fiscal na emissão da NF vive apenas em estado local do detalhe do pedido (`OrderDetailView` em `PedidosSiteTab.tsx`). Ao voltar, trocar de pedido ou recarregar a tela, a seleção é perdida e precisa ser refeita toda vez.

## Objetivo
O cenário selecionado fica salvo no pedido: escolheu uma vez, permanece. Ao reabrir a emissão do mesmo pedido, o cenário já vem selecionado. Para pedidos novos, usa como padrão o último cenário utilizado na empresa.

## Mudanças

### 1. Banco (migração única)
- `ALTER TABLE public.sales ADD COLUMN IF NOT EXISTS fiscal_scenario_id uuid REFERENCES public.fiscal_scenarios(id) ON DELETE SET NULL;`
- Mesma coluna em `public.store_orders` e `public.food_orders` (pedidos do site e food usam essas tabelas, não `sales`).
- Índice em `sales.fiscal_scenario_id`.
- Sem novas tabelas; GRANTs existentes das tabelas já cobrem a nova coluna.

### 2. Carregar o cenário salvo
- Incluir `fiscal_scenario_id` nas consultas de vendas PDV (`sales`) e de pedidos do site (`store_orders`) em `PedidosSiteTab.tsx`.
- Propagar o valor para o `OrderGroup` (`fiscal_scenario_id` no grupo, vindo do primeiro item).
- Em `OrderDetailView`, ao montar: se o grupo tem cenário salvo → `setScenarioId(salvo)`. Caso contrário → usar o "último cenário usado" (localStorage por empresa, chave `fiscal:last-scenario:<companyId>`, validando que o cenário ainda existe e está ativo).

### 3. Salvar ao selecionar
- No `onValueChange` do select de cenário: além de `setScenarioId`, persistir silenciosamente:
  - PDV: `update sales set fiscal_scenario_id` pelo id da venda.
  - Site: `update store_orders set fiscal_scenario_id` pelos ids dos itens; food: `food_orders`.
  - Gravar também no localStorage o último cenário usado da empresa.
- Erro de persistência não bloqueia a emissão: mostra toast discreto e segue com o valor em memória.

### 4. Comportamento do seletor
- O select deixa de iniciar sempre vazio: mostra o cenário salvo do pedido (ou o último usado) já marcado, e não é limpo ao reaplicar, emitir ou reabrir o pedido.
- A aplicação automática atual (`useEffect` de `applyScenario`) continua funcionando sobre o cenário restaurado.

## Arquivos
- `supabase/migrations/<nova>.sql`
- `src/components/app/financeiro/PedidosSiteTab.tsx`

## Verificação
- Typecheck (`bunx tsgo --noEmit -p tsconfig.app.json`).
- Selecionar cenário, voltar e reabrir o mesmo pedido: cenário deve permanecer selecionado.
- Pedido novo sem cenário salvo: deve vir com o último cenário usado.
