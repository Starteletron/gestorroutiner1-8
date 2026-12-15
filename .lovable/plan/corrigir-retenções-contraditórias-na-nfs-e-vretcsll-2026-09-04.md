# Corrigir retenções contraditórias na NFS-e (vRetCSLL)

## Por que a nota foi rejeitada

Na emissão, as alíquotas de retenção do cenário (IR, CSLL, PIS, COFINS, INSS) são enviadas **sempre**, mesmo quando a regra do cenário diz "Nunca reter" ou quando o tomador não se enquadra. Só as marcações de "retido" acompanham a regra. Resultado no caso do erro: a nota saiu marcada como "não retido" e, ao mesmo tempo, com valor de CSLL preenchido — combinação proibida pelo padrão nacional.

Além disso, os limites mínimos configurados no cenário (serviço mínimo e imposto mínimo, ex.: R$ 215,05 e R$ 10,00) hoje não são considerados no envio; só aparecem na prévia da tela. Isso pode gerar outras divergências entre o que é mostrado e o que vai para a nota.

## O que muda

1. **Só vai para a nota o que é realmente retido**
   - Para cada tributo (IR, CSLL, PIS, COFINS, INSS, ISS), quando a regra do cenário não retém — por "Nunca reter", por tomador pessoa física, ou por não atingir os valores mínimos — a alíquota e o valor deixam de ser enviados (ficam zerados/omitidos), junto com a marcação de "não retido".
   - Quando retém, o valor enviado é exatamente o mesmo mostrado na prévia da tela.

2. **Mesma regra de cálculo na tela e na emissão**
   - A emissão passa a aplicar os limites mínimos de serviço e de imposto do cenário, como a prévia já faz. Tela e nota deixam de divergir.

3. **A descrição das contribuições sociais deixa de contradizer as linhas**
   - Na aba "Retenções" do cenário, ao escolher "0 - PIS/COFINS/CSLL Não Retidos", "2 - PIS/COFINS Não Retidos" ou "3 - CSLL Não Retida", as linhas correspondentes passam automaticamente para "Nunca reter", com a alíquota zerada e o campo desabilitado, com a explicação do motivo. Nada de valor aparecer preenchido para um tributo declarado como não retido.
   - Ao voltar para "1 - Retido pelo Tomador" ou "4 - Retido pela Administração Pública", as linhas voltam a ser editáveis.

4. **Aviso antes de emitir**
   - Se ainda restar alguma combinação incoerente (declaração de não retido com valor retido), a emissão mostra a pendência em português e não envia, em vez de receber a rejeição da prefeitura.

## Detalhes técnicos

- `supabase/functions/emit-spedy-service-invoice/index.ts`: derivar `rates` a partir das mesmas regras de `withheld` (modo + mínimos), zerar/omitir `irRate/irAmount`, `csllRate/csllAmount`, `pisRate/pisAmount`, `cofinsRate/cofinsAmount`, `inssRate/inssAmount` quando não retidos, e adicionar o bloqueio de coerência com `social_description`.
- `src/lib/fiscal/serviceScenario.ts`: expor a regra de elegibilidade de retenção já usada em `computeScenarioTaxes` de forma reutilizável e alinhar `social_description` aos modos de retenção.
- `src/components/app/empresas/fiscal/ServiceFiscalScenariosTab.tsx`: aplicar o travamento/zeragem das linhas conforme a descrição escolhida.
- Sem alteração de banco de dados. Depois das mudanças: typecheck, `deno check` e republicação da função de emissão.
