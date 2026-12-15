# Exibir IBS e CBS no quadro de totais da NFS-e

## Diagnóstico confirmado

- A nota nº 4 enviou e a Spedy recebeu os valores corretos: base IBS/CBS de R$ 9,07, CBS de R$ 0,08 e IBS estadual de R$ 0,01.
- A marcação de uso/consumo pessoal já foi enviada como `false`.
- Os campos zerados mostrados na imagem pertencem ao quadro **Total dos tributos** da Spedy, que é preenchido pelo bloco de tributos aproximados; esse bloco não está sendo enviado atualmente.

## Correção

1. Manter o bloco fiscal IBS/CBS atual, com base, alíquotas, reduções e valores, sem alterar as fórmulas já corretas.
2. Preencher também o bloco de totais aproximados da Spedy a partir do cenário fiscal:
   - Federal: CBS;
   - Estadual: IBS Estadual;
   - Municipal: IBS Municipal;
   - considerar as reduções configuradas nas alíquotas efetivas.
3. Enviar esse bloco somente quando o IBS/CBS estiver habilitado, evitando criar totais artificiais em serviços sem cenário da reforma tributária.
4. Registrar no retorno salvo da emissão os dados necessários para conferir, no sistema, o que foi enviado e recebido.
5. Validar a função e publicar a atualização; depois conferir uma nova nota de teste na Spedy e no Portal Nacional.

## Detalhes técnicos

- Ajustar `supabase/functions/emit-spedy-service-invoice/index.ts` para incluir `approximateTaxes` com `federalRate`, `stateRate`, `municipalRate`, `source` e modo detalhado, usando as alíquotas efetivas calculadas.
- Manter `total.ibsCbsBaseTax`, `cbsAmount`, `ibsStateAmount`, `ibsCityAmount`, `ibsAmount` e o objeto `ibsCbs` como estão.
- Não alterar PIS, COFINS, ISS, retenções nem a base líquida do IBS/CBS.

## Observação

A correção preencherá o quadro mostrado na imagem em novas emissões. Notas já autorizadas não podem ter seus tributos alterados.
