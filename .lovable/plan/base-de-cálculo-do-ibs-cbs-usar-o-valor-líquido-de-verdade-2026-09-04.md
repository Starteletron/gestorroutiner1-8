# Base de cálculo do IBS/CBS: usar o valor líquido de verdade

## O que está acontecendo hoje

Verificado no código:

- O cálculo do cenário (`src/lib/fiscal/serviceScenario.ts`) já tem a regra: quando a base do IBS/CBS é "Valor líquido", ele usa `netBase = valor do serviço − deduções − descontos`.
- Só que a **prévia** só recebe o valor do serviço. Não há nenhum campo de deduções nem de descontos na tela, e a única dedução possível vem do percentual "Deduções padrão" da aba ISS (que está em 0). Resultado: líquido = bruto, e a base aparece como R$ 1.000,00 mesmo com "Valor líquido" selecionado.
- Na emissão (`supabase/functions/emit-spedy-service-invoice/index.ts`) o bloco IBS/CBS **não é calculado nem enviado** — do cenário só sai o `nbsCode`. Ou seja, hoje não existe base de IBS/CBS no payload para conferir com a tela.

## O que será feito

### 1. Prévia do cálculo (aba do cenário)

- Adicionar dois campos ao painel de prévia: **Deduções (R$)** e **Descontos (R$)**, ao lado do valor do serviço.
- Esses valores alimentam o cálculo, de forma que: serviço R$ 1.000,00 − R$ 100,00 = **base líquida R$ 900,00**.
- A prévia passa a exibir a linha "Valor líquido" e a base do IBS/CBS refletindo a opção escolhida:
  - "Valor total do serviço" → base R$ 1.000,00
  - "Valor líquido (menos deduções e descontos)" → base R$ 900,00 (menos o reembolso/repasse informado)
- CBS, IBS Estadual e IBS Municipal passam a ser exibidos calculados sobre essa base.
- Se as deduções forem deixadas em branco, continua valendo o percentual "Deduções padrão" da aba ISS (comportamento atual preservado).

### 2. Emissão da NFS-e

- Passar deduções e descontos informados na emissão para o cálculo do cenário, usando exatamente a mesma fórmula da tela.
- Calcular e enviar o bloco IBS/CBS no payload da Spedy (CST, cClassTrib, NBS, código da operação, base, alíquotas e reduções de CBS / IBS UF / IBS Municipal), com a base derivada da opção do cenário.
- Antes de codificar o bloco, confirmar na referência da API da Spedy os nomes exatos dos campos de IBS/CBS para NFS-e. Se a API ainda não aceitar o bloco, a base continua sendo calculada e registrada da mesma forma, e isso será informado em vez de enviar campos inválidos.
- Persistir a base usada na nota, para que o valor exibido na tela e o enviado sejam sempre o mesmo.

### 3. Fora do escopo

Nenhuma outra regra muda: ISS, PIS/COFINS, retenções, numeração DPS, códigos fiscais e cenários de produto ficam como estão.

## Detalhes técnicos

- `src/lib/fiscal/serviceScenario.ts`: `computeScenarioTaxes` já aceita `deductions` e `discount`; será exposto no resultado o `netBase` e a base do IBS/CBS já com o desconto do reembolso, sem alterar a fórmula.
- `ServiceFiscalScenariosTab.tsx`: novos estados de exemplo (`exampleDeductions`, `exampleDiscount`) usando o mesmo parser pt-BR já corrigido, repassados ao `computeScenarioTaxes`.
- `emit-spedy-service-invoice/index.ts`: derivar `ibsBase` de `sIbs.base_mode` com `amount − deductions_amount − discount_unconditioned − reimbursement_amount`, com arredondamento de 2 casas idêntico ao do front, e incluir o bloco no payload; a função é republicada ao final.
