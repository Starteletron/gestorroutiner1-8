# Faturamento por mês: por que só ago/26 tem barra

## O que os dados mostram (verificado no banco)

Para a empresa do dashboard (a mesma que exibe R$ 59,1 mil em ago/26):

- Receitas no financeiro: existem **apenas em ago/2026** (R$ 59.075,31, todas pagas — por isso a barra fica toda verde). Março a julho só têm despesas lançadas.
- Notas fiscais: só há registros em ago/2026, e nenhuma autorizada (2 canceladas, 1 na fila, 35 rejeitadas). Ou seja, hoje nenhuma nota entra no cálculo.
- Vendas concluídas: jul/2026 R$ 7.457,00 e ago/2026 R$ 167.402,31.

Conclusão: os meses passados aparecem vazios porque o gráfico só considera receitas do financeiro e notas autorizadas — e essas simplesmente não existem antes de agosto. As vendas de julho nunca viraram receita nem nota.

## O que será feito

1. **Incluir as vendas concluídas como fonte de faturamento**
   - Somar por mês as vendas concluídas (data da venda), além das notas autorizadas e das receitas do financeiro.
   - Evitar contagem dupla: se a venda já gerou nota autorizada ou lançamento de receita, ela conta uma única vez.
   - Com isso, jul/26 passa a exibir barra (R$ 7.457) e ago/26 passa a refletir o faturamento real de vendas.

2. **Parte paga continua destacada**
   - Verde = já recebido; azul = em aberto. Vendas sem pagamento registrado entram como em aberto.

3. **Ajuda visual quando o mês não tem dado**
   - Meses realmente sem movimento mostram um rótulo discreto "sem faturamento" no eixo, em vez de área em branco sem explicação.

4. **Coerência dos cartões**
   - "Faturamento do mês", a comparação com o mês anterior e a média histórica usam a mesma base do gráfico.

## Detalhes técnicos

Arquivo: `src/components/app/financeiro/FinanceiroResumoEnxuto.tsx`

- Nova consulta em `sales` para a janela de 6 meses: `id, total, status, created_at, data_venda (se existir), quote_id, spedy_invoice_number`, filtrando `status = 'concluida'`; mês por `coalesce(data_venda, created_at)`.
- Deduplicação: descartar a venda quando houver nota autorizada vinculada (número de NF da venda presente nas notas do mês) ou lançamento de receita do financeiro cuja `reference_id` aponte para a venda.
- A consulta de `fiscal_invoices` passa a filtrar a janela por `coalesce(issued_on, created_at)` em vez de só `created_at`.
- `historico` passa a somar três fontes (notas autorizadas + receitas não vinculadas + vendas não vinculadas) e a repetir o mesmo critério para a parcela paga.
- Sem alterações no banco de dados.
