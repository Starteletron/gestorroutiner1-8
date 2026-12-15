# Base do IBS/CBS "valor líquido": excluir também PIS/COFINS (e ISS) destacados

## O que foi verificado

No cálculo atual (`src/lib/fiscal/serviceScenario.ts`), quando a base do IBS/CBS é "Valor líquido", ela é:

```text
base = valor do serviço − deduções − descontos − reembolso
```

No exemplo da tela: 3.196,57 − 0,00 − 159,83 = **3.036,74** — que é exatamente o valor exibido hoje.

O valor esperado é **2.741,06**, ou seja, 455,51 a menos que o bruto:

```text
159,83 (desconto) + 52,74 (PIS) + 242,94 (COFINS) = 455,51
3.196,57 − 455,51 = 2.741,06
```

Confirmando: CBS 0,90% sobre 2.741,06 = R$ 24,67 e IBS Estadual 0,10% = R$ 2,74 — batem com os valores informados.

Conclusão: a base "valor líquido" deve descontar também os tributos destacados na nota (PIS e COFINS calculados no cenário), não só deduções e descontos.

## O que será feito

1. Na opção "Valor líquido (menos deduções e descontos)", a base do IBS/CBS passa a ser:

```text
serviço − deduções − descontos − reembolso/repasse − PIS destacado − COFINS destacado − ISS destacado
```

   O ISS entra na subtração apenas quando é efetivamente destacado na nota (nos regimes em que a alíquota é informada). No exemplo atual o ISS é apurado pelo município (valor 0), então o resultado fica exatamente 2.741,06.

2. A opção "Valor total do serviço" continua exatamente como está (base = valor bruto).

3. A prévia da aba de cenários passa a mostrar essa base e recalcular CBS, IBS Estadual e IBS Municipal sobre ela. O rótulo da linha da base deixa claro que o líquido é após deduções, descontos e tributos destacados.

4. A emissão da NFS-e usa a mesma fórmula, para que a base enviada à Spedy (`ibsCbsBaseTax` e valores de CBS/IBS) seja idêntica à exibida na tela.

## Fora do escopo

ISS, PIS/COFINS, retenções, numeração DPS, códigos fiscais e cenários de produto permanecem inalterados.

## Detalhes técnicos

- `src/lib/fiscal/serviceScenario.ts`: mover o cálculo do bloco `ibs_cbs` para depois de `pisAmount`/`cofinsAmount`/`issAmount` e derivar `ibsNetBase = max(netBase − pisAmount − cofinsAmount − (issInformed ? issAmount : 0), 0)`, arredondado em 2 casas, antes de subtrair o reembolso.
- `ServiceFiscalScenariosTab.tsx`: ajustar apenas o texto do rótulo da base; os valores já vêm de `computeScenarioTaxes`.
- `supabase/functions/emit-spedy-service-invoice/index.ts`: replicar a mesma fórmula onde hoje é derivada a base IBS/CBS, reutilizando os valores de PIS/COFINS/ISS já calculados no payload, com o mesmo arredondamento; republicar a função.
