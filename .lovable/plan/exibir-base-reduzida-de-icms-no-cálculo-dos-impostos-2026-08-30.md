# Exibir Base Reduzida de ICMS no Cálculo dos Impostos

## Objetivo

Quando a regra fiscal tiver redução de base de ICMS, deixar explícito na tela todo o detalhamento do cálculo — como no exemplo enviado:

```text
Faturamento (valor do item)     R$ 22.000,00
Margem de Dedução (%)           17,391304%
Valor da Redução (R$)           R$ 3.826,43
Base ICMS Reduzida              R$ 805,57   (ex.: base após redução)
Alíquota ICMS                   23%
Valor do ICMS                   R$ 185,28   (= Base Reduzida x Alíquota)
```

O ICMS já é calculado sobre a base reduzida em `computeTaxes.ts` (`baseIcms = valorItem * (1 - reducao/100)`); o que falta é **mostrar** esse detalhamento e garantir que FCP use a mesma base.

## Alterações

### 1. `src/lib/fiscal/computeTaxes.ts`
- Enriquecer o retorno com um bloco `reducaoIcmsDetalhe` (quando `reducaoBaseIcms > 0`):
  - `baseBruta` (valor do item)
  - `percentualReducao` (margem de dedução %)
  - `valorReducao` (R$ deduzido)
  - `baseReduzida` (base efetiva do ICMS)
  - `aliquota` e `valorIcms` (já existentes em `icms`)
- Nenhuma mudança na fórmula — apenas expor os valores intermediários já calculados.

### 2. `src/components/app/financeiro/ItemFiscalSheet.tsx` (aba Resumo)
- Na linha do ICMS da tabela, a coluna **Base** passa a mostrar a base reduzida com indicação visual (ex.: "R$ 805,57 ˅" com tooltip/subtexto "base bruta R$ 22.000,00 — redução 17,39%").
- Quando houver redução, renderizar um card destacado **"Redução de Base ICMS"** abaixo da tabela, no formato do exemplo:
  - Faturamento (R$), Margem de Dedução (%), Valor da Redução (R$), Base ICMS Reduzida (R$), Alíquota (%) e Valor do ICMS (R$).
- Mesmo tratamento para ICMS-ST quando houver `reducao_bc_icms_st` (card "Redução de Base ICMS-ST" com MVA aplicada).

### 3. `src/components/app/financeiro/PedidosSiteTab.tsx`
- Coluna "Impostos" da tabela de itens: quando o item tiver redução de base, acrescentar um selo discreto "BC reduzida X%" junto ao valor do ICMS, para que seja visível sem abrir o painel.
- Nenhuma mudança no payload de emissão nem no banco.

## Observações técnicas

- Apenas frontend/camada de cálculo em memória; sem migração.
- Percentual exibido com 4 casas decimais na margem (como no exemplo) e valores monetários em pt-BR.
- FCP/FCP-ST continuam usando a mesma base reduzida (já é o comportamento atual).
