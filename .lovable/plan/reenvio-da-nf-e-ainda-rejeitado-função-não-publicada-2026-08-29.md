# Reenvio da NF-e ainda rejeitado: função não publicada

## O que os dados mostram

Consultei `spedy_integration_logs`. A tentativa de hoje (29/08, 19:53) ainda enviou à Spedy:

```text
presenceType: "others"
transport.freightModality: "noFreight"
```

E recebeu HTTP 400 com os mesmos dois erros de conversão de enum.

Porém o código atual de `supabase/functions/emit-spedy-product-invoice/index.ts` já está corrigido: mapeia presença 9 para `othersNonPresenceOperation`, frete para `byIssuer/byReceiver/byThirdParties/free`, só monta o bloco `transport` quando há modalidade válida ou transportadora, e extrai o erro real de `errors[]`.

Conclusão: a correção existe no projeto mas **a versão publicada da Edge Function ainda é a antiga**. Por isso o payload continua com os valores inválidos e a mensagem ainda começa com "A Spedy não retornou o detalhe do erro." (texto gerado pela versão antiga) seguido dos detalhes que o frontend novo já consegue ler.

## Correção

1. Republicar as Edge Functions da Spedy para que o código corrigido entre em produção:
   - `emit-spedy-product-invoice` (enums + extração de erro)
   - `spedy-emit-invoice` (mesma normalização)
   - `spedy-cancel-invoice` e `sync-spedy-invoices` (correções de bug já feitas no código)
2. Confirmar o deploy chamando a função com a nota rejeitada e conferindo em `spedy_integration_logs` que o novo registro traz `presenceType: "othersNonPresenceOperation"` e `transport` ausente ou com modalidade válida.
3. Se ainda assim a Spedy rejeitar, a mensagem exibida agora será a rejeição real da SEFAZ (sem o texto genérico) — nesse caso, tratar o motivo específico apontado.
4. Reenviar a nota pela tela de Notas Fiscais e validar o resultado.

## Detalhes técnicos

- Nenhuma alteração de lógica adicional é necessária nos mapas de enum; eles já correspondem ao swagger v1 da Spedy.
- Se a publicação falhar, verificar erros de compilação Deno nas quatro funções antes de repetir.
