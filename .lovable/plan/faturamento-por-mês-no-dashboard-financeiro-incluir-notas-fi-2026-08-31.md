# Faturamento por mês no dashboard financeiro: incluir notas fiscais e mostrar a parte já paga

## O problema encontrado

O gráfico "Faturamento por mês" hoje soma apenas lançamentos de receita do financeiro (`company_financial_transactions`). Conferindo os dados reais da empresa:

- Receitas lançadas: R$ 59.667 em jul/2026 (origem NFS-e) e R$ 13.654 em ago/2026.
- Vendas do período: R$ 167.402 em ago/2026 e R$ 7.457 em jul/2026.
- Notas fiscais de produto (NF-e) emitidas: existem apenas em ago/2026 e a maioria está rejeitada; só 1 autorizada (R$ 13.000).

Ou seja: o faturamento vindo de notas fiscais de produto praticamente não vira lançamento de receita, então o gráfico mostra meses "vazios" ou muito abaixo do real. Também não existe hoje nenhuma indicação visual do quanto de cada mês já foi recebido.

## O que será feito

1. **Faturamento por mês passa a considerar notas fiscais emitidas**
   - Somar, por mês, as notas fiscais autorizadas (ignorando canceladas, rejeitadas e em fila).
   - Somar também as receitas do financeiro que não vieram de nota (venda manual, NFS-e, etc.).
   - Evitar contagem dupla: quando o lançamento de receita já estiver vinculado a uma nota fiscal, ele conta uma vez só.

2. **Cada barra mostra a parte já paga**
   - A barra continua azul representando o faturamento total do mês.
   - Dentro da mesma coluna, a fração já recebida aparece em verde claro empilhado na base.
   - Se tudo foi recebido, a coluna fica inteiramente verde.
   - Rótulo acima da barra continua com o total; o tooltip passa a mostrar Faturado, Recebido, Em aberto e o percentual recebido.
   - Legenda curta abaixo do título ("Faturado" / "Recebido").

3. **Coerência com os cartões**
   - O cartão "Faturamento do mês" e a comparação percentual com o mês anterior passam a usar a mesma base do gráfico.
   - O cartão de "Notas emitidas" passa a contar apenas notas autorizadas do mês.

## Detalhes técnicos

Arquivo: `src/components/app/financeiro/FinanceiroResumoEnxuto.tsx`

- Nova consulta em `fiscal_invoices` para os 6 meses da janela: `status`, `amount`, `payment_status`, `paid_at`, `issued_on`, `created_at`, `financial_record_id`. Mês definido por `coalesce(issued_on, created_at)`; considerar autorizadas (`authorized`/`issued`/`autorizada`) e descartar `canceled`/`rejected`/`enqueued`.
- Consulta existente de `company_financial_transactions` ganha os campos `status`, `data_pagamento` e `reference_id`/`reference_type` para (a) calcular o valor pago e (b) descartar receitas já representadas por uma nota fiscal (`financial_record_id` da nota apontando para o lançamento).
- Recebido do mês = notas com `payment_status = 'paid'`/`paid_at` preenchido + receitas com `status = 'pago'`.
- Gráfico: trocar a `Bar` única por duas séries empilhadas (`stackId` comum) — `pago` (verde suave, ex.: `hsl(150 60% 60%)`) na base e `emAberto` (azul atual) acima, com `radius` apenas no topo da série superior. Mantém `maxBarSize`, `LabelList` com o total e `Cell` destacando o mês corrente.
- Sem mudanças de banco de dados.
