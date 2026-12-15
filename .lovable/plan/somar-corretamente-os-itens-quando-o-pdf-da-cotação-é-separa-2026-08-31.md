# Somar corretamente os itens quando o PDF da cotação é separado por filial

## Problema (confirmado no código)

No gerador do PDF (`src/lib/quote-pdf.ts`), quando a opção de separar por unidade/filial está ligada, os itens são agrupados por filial e cada grupo ganha sua própria tabela — mas o bloco de totais no final usa sempre `quote.subtotal` e `quote.total`, ou seja, os valores da cotação inteira. Por isso a filial mostrada aparece com "Subtotal / TOTAL GERAL" de R$ 11.168,29 mesmo que os itens listados somem bem menos.

## O que será feito

1. Quando o PDF for separado por filial:
   - cada bloco de filial passa a exibir logo abaixo da sua tabela um **Subtotal da filial**, somando apenas os itens daquele grupo (quantidade x preço - desconto, usando o campo total de cada item).
   - ao final do documento continua o resumo geral da cotação (Subtotal, Desconto, Frete, Outras despesas, TOTAL GERAL), agora identificado como total da cotação, para não se confundir com o da filial.
2. Se o rateio de desconto/frete não existir por filial, o subtotal da filial é apenas a soma dos itens (sem descontos globais), com o rótulo deixando isso claro ("Subtotal da filial").
3. Quando o PDF não está separado, nada muda.
4. O mesmo ajuste de soma por grupo será aplicado na exportação em Excel (`src/lib/quote-xlsx.ts`), que compartilha a mesma estrutura.

## Detalhes técnicos

- `src/lib/quote-pdf.ts`: no ramo `groupByUnit`, após `renderTable(groupItems, ...)`, inserir uma tabela `theme: "plain"` com a linha "Subtotal — {filial}" calculada por `groupItems.reduce((s, it) => s + Number(it.total || 0), 0)`.
- Rótulo do bloco final passa a "Subtotal da cotação" / "TOTAL GERAL DA COTAÇÃO" apenas quando `groupByUnit` é verdadeiro.
- `src/lib/quote-xlsx.ts`: mesma soma por grupo antes da linha de total geral.
- Sem alteração de banco de dados.
