# Corrigir erro ao buscar NF-e recebidas na SEFAZ

## O que está acontecendo

Testei o botão "Buscar na SEFAZ" direto no servidor. A Spedy respondeu:

> "O certificado digital é obrigatório para as notas fiscais recebidas."

Ou seja: a busca não falha por bug de código — a empresa não tem certificado digital A1 cadastrado na Spedy, e a SEFAZ só libera as notas recebidas com certificado.

O segundo problema é de comunicação: a tela mostra apenas "Edge Function returned a non-2xx status code", escondendo a explicação real. Isso acontece porque, quando a função retorna status de erro, o app lê a mensagem genérica do cliente Supabase em vez do corpo da resposta.

## O que será feito

1. **Mostrar o erro real na tela**
   Ajustar a chamada em NotasRecebidasTab para ler o corpo da resposta mesmo em erro (via `error.context.json()`), exibindo mensagens como "O certificado digital é obrigatório..." no toast, em vez do texto genérico.

2. **Aviso claro de certificado**
   Quando a Spedy responder que falta certificado, exibir um alerta fixo na aba NF-e Recebidas explicando que é preciso enviar o certificado digital A1 da empresa na aba Fiscal antes de buscar notas — com link para essa aba.

3. **Tratar também o limite da SEFAZ (429)**
   Mostrar em quanto tempo será possível sincronizar novamente, usando `retryAfterSeconds`/`nextAllowedSyncAt` que a função já devolve.

4. **Sem mudanças no banco de dados.** Só front-end e mensagens.

## Detalhes técnicos

- `src/components/cliente/compras/NotasRecebidasTab.tsx`: helper `invokeInbound` passa a tentar `await (error as FunctionsHttpError).context.json()` para extrair `{ error, status, retryAfterSeconds }`; estado local `blockingNotice` para o alerta de certificado; toast com a mensagem da Spedy.
- Nenhuma alteração em `supabase/functions/spedy-inbound-invoices/index.ts` é necessária — ele já devolve a mensagem correta em JSON.
