# Corrigir rejeição "Valor do Produto difere de Valor Unitário × Quantidade"

## O que é o erro

A SEFAZ valida, item a item, que:

```text
Valor do Produto (vProd) = Quantidade Comercial (qCom) × Valor Unitário (vUnCom)
```

Hoje a emissão envia `unitAmount = sale_items.unit_price` e `totalAmount = sale_items.total`, e esses dois valores não batem em vários pedidos. Exemplos reais do banco (desconto gravado como 0):

| Produto | Qtd | Unitário | Total gravado | Qtd × Unitário |
|---|---|---|---|---|
| PORCA (M80) | 4 | 13,48 | 30,73 | 53,92 |
| HELICE L-CW (T50/T40) | 8 | 443,80 | 2.023,73 | 3.550,40 |
| Core Placa Módulo T25P | 1 | 13.917,02 | 7.932,70 | 13.917,02 |

Ou seja: o total do item já vem com desconto aplicado, mas o desconto não é informado nem no unitário nem em campo de desconto — por isso a nota é rejeitada.

## Como corrigir

Regra fiscal correta: o item vai pelo valor **bruto** e o abatimento vai no campo de **desconto** do item.

1. Na montagem do item (edge function `emit-spedy-product-invoice`):
   - `quantity = qtd`
   - `unitAmount = unit_price` (permitindo mais casas decimais quando necessário)
   - `totalAmount = arredonda(qtd × unit_price)` — sempre coerente com a fórmula
   - `discountAmount = arredonda(qtd × unit_price − total_liquido)` quando positivo
2. Quando o unitário não reproduz o total nem com desconto (diferença de centavos por arredondamento), recalcular o unitário com mais casas decimais (`total ÷ qtd`, até 6 casas) e usar `totalAmount = total`, garantindo a igualdade exata.
3. Bases de impostos passam a usar o **valor líquido** (bruto − desconto), mantendo o cenário fiscal como fonte da verdade quando `computed` vem da tela.
4. Totais da nota: somar valor bruto dos produtos, desconto total e valor final, para que o total da nota continue igual ao que aparece na tela e ao pagamento enviado.
5. Na tela de emissão (`PedidosSiteTab`), exibir o desconto por item no resumo fiscal, para que o operador veja bruto, desconto e líquido antes de emitir.

## Detalhes técnicos

- Arquivos: `supabase/functions/emit-spedy-product-invoice/index.ts` (montagem de `items`, blocos `_totals`, `productAmount`, `invoiceAmount`, `payments`) e `src/components/app/financeiro/PedidosSiteTab.tsx` (exibição e `computed` enviado nos overrides).
- Sem alteração de schema; `sale_items.discount` continua opcional, o desconto é derivado da diferença entre `quantity × unit_price` e `total`.
- Validação: recalcular os itens do último pedido rejeitado, conferir `qCom × vUnCom = vProd` em todos os itens, rodar typecheck do app e `deno check` da função, e reemitir em homologação conferindo `spedy_integration_logs`.
