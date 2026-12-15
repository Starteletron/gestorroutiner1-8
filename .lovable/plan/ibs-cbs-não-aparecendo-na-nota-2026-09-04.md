# IBS/CBS não aparecendo na nota

PIS/COFINS já estão saindo corretamente (base R$ 10,00, PIS 1,65% / R$ 0,17, COFINS 7,60% / R$ 0,76). Falta o bloco do IBS/CBS.

## O que já foi verificado

- O cenário fiscal "Serviço DJI Academy" está ativo e com IBS/CBS ligado: CBS 0,90%, IBS Estadual 0,10%, IBS Municipal 0,00%, base "valor líquido", NBS 122051900, CST "000", classificação "000001", código de operação "030101".
- O sistema já envia à Spedy os campos de IBS/CBS previstos na API (base, alíquotas, reduções e valores) e o bloco `ibsCbs` com CST, classificação e código da operação.
- Ponto suspeito: CST e classificação são convertidos para número antes do envio, então "000" vira 0 e "000001" vira 1, perdendo os zeros à esquerda que o Ambiente Nacional exige (3 e 6 dígitos). Isso pode fazer a Spedy descartar o bloco. Ainda não confirmado com a resposta real da Spedy.

## Passos

1. **Confirmar o que a Spedy recebeu**: consultar pela API a última nota autorizada (nº 3) e comparar os campos de IBS/CBS retornados com o que foi enviado. Esse resultado define se o problema é o formato dos códigos ou a ausência do bloco.
2. **Corrigir o envio dos códigos**: enviar CST e classificação tributária preservando os zeros à esquerda e sem transformar "000" em zero "vazio"; garantir que o bloco IBS/CBS seja sempre enviado quando o cenário estiver habilitado, mesmo com CST "000".
3. **Completar os campos que faltam**: incluir os complementos previstos pela reforma quando aplicáveis (tipo de operação, uso/consumo pessoal) e manter o NBS junto do bloco.
4. **Bloqueio amigável antes de emitir**: se o cenário estiver com IBS/CBS ligado mas faltar CST, classificação ou alíquotas, avisar na tela em português antes de gastar número de nota.
5. **Validar**: emitir uma nota de teste de R$ 10,00 e conferir no Portal Nacional se aparecem base, CBS e IBS estadual/municipal com os mesmos valores mostrados na prévia do cenário.

## Detalhes técnicos

- Arquivo principal: `supabase/functions/emit-spedy-service-invoice/index.ts`, trecho `ibsCbsCalc` (uso de `num()` em `cst`, `class_trib`).
- Campos da API Spedy confirmados no schema: em `total` → `ibsCbsBaseTax`, `cbsRate`, `cbsRedRate`, `cbsAmount`, `ibsStateRate/RedRate/Amount`, `ibsCityRate/RedRate/Amount`, `ibsAmount`; e o objeto `ibsCbs` → `cst`, `classification`, `operationIndicatorCode`, `isPersonalUse`, `operationType`, `property`.
- A prévia da tela (`src/lib/fiscal/serviceScenario.ts`) já usa a mesma fórmula de base líquida; nenhuma regra de cálculo será alterada.
