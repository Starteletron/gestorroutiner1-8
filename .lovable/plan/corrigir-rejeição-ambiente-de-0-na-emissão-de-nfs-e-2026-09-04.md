# Corrigir rejeição "ambiente de 0" na emissão de NFS-e

## O que os avisos significam

1. **"Não foi possível confirmar uma chave própria... (empresa vinculada retornou 62100089000115)"** — aviso enganoso: o CNPJ retornado é o mesmo do emitente. Ele aparece quando a Spedy devolve a chave da empresa mascarada (ou a consulta com a chave armazenada falha), e o código trata isso como "sem chave própria", mesmo com o CNPJ batendo. Não é a causa da rejeição.

2. **"NFS-e rejeitada: O serviço de autorização não está disponível no ambiente de 0 para município de São Luís"** — essa é a causa real. "Ambiente 0" significa que, no cadastro da empresa na Spedy, o bloco de NFS-e está sem o tipo de ambiente definido (Produção/Homologação). Hoje o sistema envia `environmentType` apenas no bloco de NFC-e (`consumerInvoice`); no bloco de NFS-e (`serviceInvoice`) só são enviados `issueType`, usuário, senha, série e número do RPS — nunca o ambiente. Sem esse campo a Spedy fica com Ambiente = 0 e o Portal Nacional recusa a autorização.

## O que será feito

1. **Enviar o ambiente na sincronização de NFS-e**: incluir `environmentType` (produção/homologação, conforme o ambiente Spedy da empresa) no bloco `serviceInvoice` enviado em `PUT /companies/{id}/settings`, do mesmo jeito que já é feito para NFC-e.
2. **Confirmar o ambiente aplicado**: após sincronizar, ler de volta as configurações da empresa na Spedy e verificar tanto `issueType` (`annfs`) quanto o ambiente; se vier divergente ou vazio, avisar claramente na tela.
3. **Preflight antes de emitir**: no fluxo de emissão, quando o ambiente na Spedy estiver ausente/diferente, sincronizar automaticamente antes de enviar a nota, evitando nova rejeição por Ambiente 0.
4. **Tradução da rejeição**: mapear a mensagem "ambiente de 0" para um texto orientando a sincronizar as configurações de NFS-e, em vez do texto cru do município.
5. **Corrigir o aviso falso de CNPJ**: só alertar sobre chave própria quando o CNPJ realmente divergir. Se o CNPJ conferir e a Spedy apenas mascarar a chave, manter a chave já armazenada e não exibir aviso.

## Detalhes técnicos

- `supabase/functions/emit-spedy-service-invoice/index.ts`: adicionar `environmentType` em `serviceInvoice` na ação `sync-settings`; estender `readSpedyIssueType` para retornar também o ambiente; usar isso no preflight automático da emissão; ampliar `explainRejection` com o caso "ambiente de 0".
- `supabase/functions/_shared/spedy-key.ts`: em `resolveCompanyApiKey`, quando o CNPJ conferir e a chave vier mascarada, retornar a chave armazenada em vez de `apiKey: null`.
- Sem mudanças de banco de dados. Testes Deno existentes continuam válidos; incluir caso para o novo campo de ambiente.
