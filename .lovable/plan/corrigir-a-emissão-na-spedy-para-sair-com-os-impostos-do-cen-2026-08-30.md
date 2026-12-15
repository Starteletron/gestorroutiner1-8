# Corrigir a emissão na Spedy para sair com os impostos do cenário fiscal

## O que foi verificado (dados reais)

Último envio registrado em `spedy_integration_logs` (nota 26, R$ 13.000, homologação) foi para a Spedy assim:

```text
icms:   cst 0,  rate 0, baseTax 13.000, baseTaxReduction 0, amount 0
pis:    cst 7,  rate 0
cofins: cst 7,  rate 0
additionalInformation: (ausente)
```

O cenário da empresa ("Revenda pós-venda redução") está corretamente configurado no banco:

```text
icms:   cst 20, aliquota 23, reducao_bc 82,608696
pis:    cst 01, aliquota 7,5
cofins: cst 01, aliquota 1,65
cfop:   5102
```

Ou seja: **o cenário existe e está certo, mas nada dele chegou na Spedy**. O payload saiu com os dados crus do cadastro do produto (alíquotas vazias = 0). Isso acontece porque hoje aplicar o cenário é uma ação manual e opcional na tela do pedido: se o usuário não seleciona o cenário e não clica em aplicar, a emissão segue com o produto puro — sem aviso e sem bloqueio.

Além disso, mesmo com o cenário aplicado, existem lacunas na função de emissão:

- IPI nunca é enviado à Spedy (o bloco não existe no payload).
- Observações/informações complementares só vão junto se o texto já estiver no campo da tela.
- O nº do pedido de compra do cliente é concatenado nas observações, não em campo próprio.

## O que será feito

1. **Aplicar o cenário no momento da emissão**
   - Antes de chamar a Spedy, resolver o cenário selecionado para todos os itens (UF do cliente, contribuinte, consumidor final) e enviar esses campos, em vez de depender do que ficou na tela.
   - Preencher também natureza da operação, finalidade e observações (texto do cenário + informações complementares das regras) nesse mesmo momento, sem sobrescrever o que o usuário digitou.

2. **Bloquear emissão sem cenário resolvido**
   - Exigir cenário selecionado para emitir.
   - Se algum item ficar sem regra de ICMS/PIS/COFINS/CFOP, mostrar a pendência e impedir a emissão, em vez de mandar zerado.

3. **Garantir que os valores calculados cheguem à nota**
   - Enviar por item, de forma explícita: CST, alíquota, tipo de base, percentual de redução, base reduzida, valores de ICMS/PIS/COFINS/FCP/ST — os mesmos números mostrados no painel fiscal do pedido.
   - Na função de emissão, usar esses valores quando vierem prontos, mantendo o recálculo apenas como fallback, para que o DANFE e a tela nunca divirjam.
   - Confirmar o caso do cenário atual: base R$ 13.000 com redução de 82,608696% → base reduzida R$ 2.261,00 e ICMS a 23% → R$ 520,03 (mesma lógica da calculadora de redução).

4. **Completar o payload fiscal**
   - Incluir o bloco de IPI quando o cenário tiver regra de IPI.
   - Enviar as observações do cenário em `additionalInformation` e manter o nº da cotação como pedido de compra do cliente.

5. **Validar**
   - Typecheck, reemissão de teste em sandbox e conferência do registro em `spedy_integration_logs` para checar que ICMS, PIS, COFINS e a base reduzida saem preenchidos.

## Detalhes técnicos

- `src/components/app/financeiro/PedidosSiteTab.tsx`: aplicar `applyScenarioToItem` + `computeTaxes` dentro de `handleEmitirSpedy`; enviar `overrides.items[].computed`; validar pendências em `validateBeforeEmission`.
- `src/lib/fiscal/computeTaxes.ts`: expor os valores finais por item no formato consumido pela emissão.
- `supabase/functions/emit-spedy-product-invoice/index.ts`: priorizar `computed` sobre o recálculo interno, respeitar `baseTaxReduction`/`baseTax` recebidos, adicionar bloco `ipi` e propagar observações.
- Sem alteração de banco.
