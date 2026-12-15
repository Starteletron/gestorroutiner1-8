# Levar o desconto para o campo de desconto da nota

Hoje o desconto só é deduzido quando o total gravado do item é menor que quantidade × preço unitário. O desconto registrado explicitamente no pedido (campo de desconto do item e desconto geral da venda) ainda não vai para o campo de desconto da NF-e.

## O que muda

1. **Desconto do item**
   - Considerar o desconto gravado no próprio item do pedido, além da diferença entre bruto e líquido.
   - O item passa a enviar sempre: valor bruto (quantidade × unitário) e o desconto correspondente no campo de desconto do item.
   - As bases de impostos continuam sobre o valor líquido (bruto − desconto).

2. **Desconto geral do pedido**
   - Quando o pedido tem desconto no total (não vinculado a um item), esse valor é rateado proporcionalmente entre os itens, para que a soma dos descontos dos itens bata com o desconto total da nota.
   - Evita divergência de centavos ajustando a sobra no último item.

3. **Total da nota**
   - O desconto agregado vai para o campo de desconto do total da nota.
   - O total da nota passa a ser calculado como: produtos (bruto) − desconto + ST + IPI + frete/outras despesas, em vez de simplesmente usar o total gravado da venda.
   - O valor do pagamento acompanha esse total, evitando rejeição de troco.

4. **Tela de emissão**
   - No resumo fiscal do item, exibir bruto, desconto e líquido sempre que houver desconto (item ou rateado).
   - Exibir o desconto total da nota junto ao resumo dos totais.

## Detalhes técnicos

- Arquivo principal: `supabase/functions/emit-spedy-product-invoice/index.ts`
  - Usar `sale_items.discount` e `sales.discount` (já retornados na consulta, hoje ignorados).
  - Item: `totalAmount` = bruto, `discountAmount` = desconto do item + rateio; impostos sobre o líquido.
  - Totais: `discountAmount` agregado, `productAmount` bruto, `invoiceAmount` recalculado, `otherCostsAmount` apenas para diferenças reais de frete/despesas.
- Arquivos de UI: `src/components/app/financeiro/ItemFiscalSheet.tsx` e `PedidosSiteTab.tsx` para exibição.
- Verificação: typecheck do app, `deno check` da função e conferência do payload gerado nos logs da emissão.
