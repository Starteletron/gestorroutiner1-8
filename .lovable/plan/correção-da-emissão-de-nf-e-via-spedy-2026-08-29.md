# Correção da emissão de NF-e via Spedy

## O que está acontecendo (confirmado nos logs)

Consultei a tabela `spedy_integration_logs` e `fiscal_invoices`. Todas as últimas tentativas de emissão registradas terminaram em **HTTP 400 da Spedy**, com este corpo:

```text
{"errors": [
  {"path": "presenceType", "message": "Error converting value \"others\" to type SefazInvoicePresenceType"},
  {"path": "transport.freightModality", "message": "Error converting value \"noFreight\" to type SefazInvoiceTransportFreightModality"}
]}
```

Ou seja: o sistema envia dois valores de enum que a Spedy **não aceita** — `presenceType: "others"` (indicador de presença 9) e `transport.freightModality: "noFreight"` (frete 9 / sem frete). A nota nem chega à SEFAZ; é recusada na validação do payload.

Por que "antes funcionava": os rascunhos gerados anteriormente usavam presença/frete diferentes (ex.: presencial + frete informado). Quando o pedido cai em "Outros" ou "Sem frete", o payload quebra.

## Por que o erro nunca aparece na tela

Na função `emit-spedy-product-invoice`, o erro é extraído apenas de `processingDetail.message` ou `message`. Esse 400 vem no formato `{ errors: [{ path, message }] }`, então a extração retorna `null` e o usuário recebe o texto genérico **"A Spedy não retornou o detalhe do erro."** — exatamente o sintoma relatado. O detalhe existe, só não é lido nem exibido.

## Plano de correção

### 1. Corrigir os valores de enum enviados à Spedy
- Revisar o `PRESENCE_MAP` e o `FREIGHT_MAP` na função de emissão contra a documentação oficial da Spedy (confirmar os nomes aceitos para "outros" e "sem frete") antes de fixar os valores.
- Comportamento defensivo enquanto isso: quando o indicador de presença for 9 ("Outros") e o valor não for reconhecido, **omitir o campo** em vez de enviar valor inválido; quando a modalidade de frete for 9 e não houver transportadora, **não enviar o bloco `transport`** (é opcional).
- Validar o payload antes do POST: qualquer valor de enum fora da lista aceita é normalizado ou removido, nunca enviado cru.

### 2. Fazer o erro real chegar ao usuário
- Criar um extrator de mensagem que cubra todos os formatos de retorno da Spedy: `processingDetail.message`, `message`, `title`, `errors[]` (concatenando `path: message`), `ModelState` e, em último caso, o JSON bruto resumido.
- Devolver esse texto no campo `error` da resposta, junto com `details`, e gravar em `rejection_reason` / `processing_message` da nota.
- Nunca mais mostrar "A Spedy não retornou o detalhe do erro" quando existir corpo de resposta — apenas quando o corpo for realmente vazio, e nesse caso indicar o HTTP status.

### 3. Exibir o detalhe nas telas
- Em `PedidosSiteTab.tsx` e `NotasFiscaisTab.tsx`, mostrar a mensagem completa (multi-linha, toast com duração maior) e um bloco "Detalhes técnicos" expansível com o payload de erro.
- Em `NotasFiscaisTab.tsx`, o reenvio hoje ignora `data.ok === false`: passa a tratar igual ao fluxo de emissão e mostra a rejeição.

### 4. Revisar a configuração da integração
- Conferir, para a empresa em uso: ambiente (`spedy_environment` x `fiscal_settings.environment`), `spedy_company_id`, chave master x chave da empresa e status do certificado — a resolução hoje está espalhada entre `companies` e `fiscal_settings` e pode divergir.
- Adicionar na tela de integração um botão "Testar emissão / diagnóstico" que mostra qual chave e qual ambiente serão realmente usados e o resultado do teste, para evitar depender de logs do banco.

### 5. Validar
- Reemitir uma nota que hoje falha (presença "Outros" + sem frete) e confirmar retorno autorizado ou, se rejeitada, que a mensagem da SEFAZ apareça literalmente na tela.
- Conferir `spedy_integration_logs` após o teste.

## Detalhes técnicos

Arquivos envolvidos:
- `supabase/functions/emit-spedy-product-invoice/index.ts` (mapas de enum ~linhas 1170-1210; tratamento de erro ~1256-1354)
- `supabase/functions/_shared/spedy-key.ts` (resolução de chave/ambiente)
- `src/components/app/financeiro/PedidosSiteTab.tsx` (~1342)
- `src/components/app/financeiro/NotasFiscaisTab.tsx` (~771)
- `src/components/cliente/IntegrationSpedy.tsx` (diagnóstico)
