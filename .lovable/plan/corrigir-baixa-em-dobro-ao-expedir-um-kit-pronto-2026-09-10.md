# Corrigir baixa em dobro ao expedir um kit pronto

## O que está acontecendo (confirmado nos dados)

Na expedição NF 135 foi baixado 1 kit "DJI AGRAS T25P LITE".

O sistema registrou, para a mesma expedição:

- saída de 1 unidade do próprio kit (estoque do kit: 15 → 14)
- saída de 3 baterias DB800 e 1 carregador C8000 do estoque avulso

Como a tela de estoque calcula o total do componente assim:

```text
total da bateria = unidades avulsas + (estoque de kits x 3 por kit)
```

...a baixa do kit já reduz 3 baterias "em composições" (45 → 42). Ao baixar também as 3 avulsas (311 → 308), a bateria some duas vezes: 356 → 350 em vez de 353.

Ou seja: quando o kit é vendido como kit pronto (produto com estoque próprio, unidade "kit"/"conjunto"), os componentes não devem ser baixados de novo do estoque avulso.

## O que será feito

1. **Regra de baixa do kit**
   - Se o item expedido é um kit com estoque próprio (unidade kit/conjunto ou instância de kit montada), baixa apenas o kit. Os componentes deixam de gerar saída duplicada.
   - Se o kit é montado na hora a partir de peças soltas (produto sem estoque próprio de kit), continua baixando os componentes, como hoje.
   - Componentes marcados como "sem baixa" seguem sem movimentar estoque nos dois casos.
   - Vale também para o estorno/cancelamento e para a devolução de mercadoria, para não devolver o que não foi baixado.

2. **Transparência na expedição**
   - No momento da baixa, mostrar de forma clara o que será debitado: "1 kit pronto" ou "peças avulsas: 3 baterias + 1 carregador".

3. **Correção do histórico**
   - Repor as quantidades debitadas a mais na NF 135 (3 baterias DB800 e 1 carregador C8000) com um lançamento de ajuste identificado.
   - Verificar outras expedições de kits com o mesmo padrão e ajustar da mesma forma, deixando o registro do ajuste visível nas movimentações.

## Detalhes técnicos

- Ajustar a função `handle_warehouse_stock_movement_v3()`: antes de percorrer `kit_components_snapshot`, verificar se o `product_id` do item é um produto-kit com controle de estoque próprio (`products.unit` em kit/kt/conjunto/cj, ou `source_kit_instance_id` preenchido). Nesse caso, pular a geração de saídas dos componentes.
- Aplicar a mesma condição no bloco de reconciliação (CTE `targets`) e no estorno, para que o alvo calculado não inclua componentes de kits prontos.
- Refletir a mesma regra em `process_merchandise_return` (devolução de componente de kit).
- Frontend: em `WarehouseExpeditionTab.tsx` / `ExpeditionFormDialog.tsx`, ajustar o resumo de baixa para indicar a origem (kit pronto x peças avulsas); a seleção de SNs de componentes continua funcionando para rastreabilidade, sem gerar saída de estoque.
- Correção histórica via migração: lançar `entrada` de ajuste onde o saldo por expedição/produto exceder o alvo recalculado com a nova regra.
