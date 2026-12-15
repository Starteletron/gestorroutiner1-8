# Fazer PIS, COFINS, IRRF e IBS/CBS aparecerem na NFS-e

## O que foi verificado

- O cenário "Serviço DJI Academy" (Lucro Real) tem PIS 1,65% e COFINS 7,60% **destacados** (débito de apuração própria), IRRF 1,5% retido só para tomador PJ acima de R$ 10 de imposto, e IBS/CBS ligado (CBS 0,90%, IBS UF 0,10%).
- Na emissão, o sistema envia à Spedy apenas as alíquotas de **retenção**. Como no cenário PIS/COFINS estão como "não retidos", vão zerados — e as alíquotas destacadas de 1,65%/7,60% nunca são enviadas.
- O campo "Base de cálculo PIS/COFINS" (`pisCofinsBaseTax`), que existe na API da Spedy, nunca é enviado — por isso aparece 0,00 no portal.
- A última nota autorizada (R$ 3.115,30) foi gravada com PIS 0,00 e COFINS 0,00, confirmando o problema.
- O bloco IBS/CBS é montado, mas o CST vai como número (`000` vira `0`) e a classificação `000001` vira `1`, o que faz o Portal Nacional não reconhecer os códigos.

## O que será corrigido

1. **PIS/COFINS destacados**
   - Enviar a base de cálculo de PIS/COFINS conforme o modo do cenário (total, líquido ou percentual).
   - Enviar alíquota e valor de PIS e de COFINS do destaque (1,65% e 7,60% no cenário atual), e não mais zero.
   - Quando o cenário marcar o tributo como retido, o valor enviado passa a ser o da retenção e a marcação "retido" segue como hoje. Quando não é retido, continua sem preencher os campos de retenção que o Portal Nacional proíbe (a correção anterior do `vRetCSLL` é mantida).

2. **IRRF**
   - Mantém a regra do cenário (retido apenas para tomador pessoa jurídica, acima do valor mínimo). Passa a ser exibido na tela de emissão o motivo quando não é retido ("tomador pessoa física" ou "abaixo do mínimo"), para não parecer erro.

3. **IBS/CBS**
   - Enviar CST e código de classificação preservando os zeros à esquerda (`000` e `000001`), junto com NBS e código da operação, além das alíquotas, reduções, base e valores que já são calculados.

4. **Coerência tela x nota**
   - A prévia da aba Tributos (emissão e cenário) e o que é gravado na nota passam a usar exatamente os mesmos valores enviados.

## Detalhes técnicos

- `supabase/functions/emit-spedy-service-invoice/index.ts`: separar destaque de retenção; incluir `pisCofinsBaseTax`, `pisRate`/`pisAmount`, `cofinsRate`/`cofinsAmount` a partir de `pis_cofins` do cenário; manter os locks de `social_description`; enviar `ibsCbs.cst` / `classification` como os códigos originais (string) e ajustar o preflight; persistir `pis_amount`/`cofins_amount` com os valores efetivamente enviados.
- `src/lib/fiscal/serviceScenario.ts`: expor base e valores destacados de PIS/COFINS e o motivo de não retenção, sem alterar as fórmulas atuais.
- `src/components/fiscal/EmitServiceInvoiceDialog.tsx`: mostrar base PIS/COFINS, valores destacados e o motivo de IRRF não retido.
- Validação: typecheck do front, `deno check` da função, publicação e conferência de uma emissão em homologação (portal deve mostrar base, PIS, COFINS e o bloco IBS/CBS preenchidos).

## Fora do escopo

- Não altera notas já emitidas nem a emissão de NF-e de produtos.
