# Destravar a emissão de NFS-e (erro "empresa não vinculada")

## O que está acontecendo hoje (verificado no código)

Em `supabase/functions/emit-spedy-service-invoice/index.ts` existem **três bloqueios locais** que rodam antes de qualquer chamada de emissão para a Spedy:

1. Certificado (`CERTIFICATE_NOT_READY`) — exige `certificate_status = 'valido'`, validade e mesmo ambiente do cadastro local.
2. Vínculo da chave própria (`SPEDY_COMPANY_MISMATCH`) — revalida a chave a cada emissão com `forceRefresh` e compara o CNPJ.
3. Identidade da chave (`SPEDY_COMPANY_MISMATCH` / `SPEDY_COMPANY_UNVERIFIABLE`) — deduz o CNPJ da chave a partir do histórico de notas; quando não há histórico, ele **também bloqueia**.

Esses bloqueios foram acrescentados depois da versão que emitia normalmente — foram introduzidos justamente durante a implementação da emissão de NFS-e, e é por isso que a tela de configuração, que antes ficava "OK", passou a acusar empresa não vinculada. É o item 3 que devolve o 409 atual: como o CNPJ é inferido de notas anteriores, uma chave nova, uma empresa recém-vinculada ou uma base sem histórico produzem bloqueio mesmo quando a chave está correta.


## O que será feito

Voltar ao comportamento da versão que funcionava, mantendo o alerta — mas sem impedir a emissão:

1. **Remover o bloqueio por identidade inferida.** A checagem continua rodando, porém apenas registra log e devolve um aviso junto com o resultado. Só a Spedy decide se a chave pode emitir.
2. **Remover o bloqueio de "chave própria não obtida".** Se a chave própria não for resolvida, a emissão segue com a chave disponível (comportamento anterior), registrando o motivo no log.
3. **Transformar o pré-check de certificado em aviso.** O cadastro local não é fonte de verdade; quem recusa o certificado é o município via Spedy, e essa mensagem já é traduzida hoje.
4. **Manter as mensagens claras quando a Spedy realmente recusar.** Se a resposta da Spedy indicar emitente/certificado errado, o diálogo continua explicando qual CNPJ foi recusado e onde corrigir a chave.
5. **Na tela de configuração**, o status deixa de exibir "bloqueado" por inferência: passa a mostrar "não confirmado" com explicação, sem travar o botão de emitir.

## Detalhes técnicos

- `emit-spedy-service-invoice/index.ts`: substituir os `return json({code: "SPEDY_COMPANY_MISMATCH"...}, 409)` e o `CERTIFICATE_NOT_READY` por acúmulo em uma lista `warnings`, devolvida na resposta de sucesso.
- `_shared/spedy-key.ts`: manter `validateSpedyCompanyKeyIdentity` e `validateSpedyCertificate` como funções de diagnóstico (sem mudança de assinatura); ajustar apenas quem consome.
- `spedy-company-config/index.ts`: no `test_config`, rebaixar `mismatch`/`unverifiable` de erro para aviso.
- Frontend do diálogo de emissão: exibir os avisos retornados sem bloquear o botão.
- Testes existentes em `_shared/spedy-key_test.ts` continuam válidos (testam a função de diagnóstico, não o bloqueio).

## Risco assumido

Sem o bloqueio local, é possível enviar uma emissão com a chave de outro CNPJ; nesse caso a Spedy recusa e a nota volta com erro, em vez de ser barrada antes. É exatamente o comportamento da versão que estava funcionando.
