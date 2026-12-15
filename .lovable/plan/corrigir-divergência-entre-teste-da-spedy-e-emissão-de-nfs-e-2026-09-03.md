# Corrigir divergência entre teste da Spedy e emissão de NFS-e

## Diagnóstico confirmado

- A empresa selecionada é **SKYLINK LTDA — CNPJ 62.100.089/0001-15** e o teste de configuração confirma esse cadastro e o certificado válido até 11/12/2026.
- Porém, a resposta real da emissão registrada às 19:19:58 identifica o emitente como **STARTC Tecnologia — CNPJ 65.706.260/0001-22**.
- Portanto, a chave usada no `POST /service-invoices` pertence à STARTC. A nota é criada sob outra empresa e, nesse contexto, a Spedy rejeita o certificado da SKYLINK.
- O teste atual produz falso positivo porque chama `GET /companies/{id}` com a chave própria; esse endpoint retorna a empresa solicitada pelo ID e não prova que a chave autentica aquele CNPJ. A emissão, por outro lado, define o emitente pela `X-Api-Key`.

## Implementação

1. **Validar a chave pelo mesmo comportamento da emissão**
   - Criar uma validação compartilhada da identidade da chave própria, usando um recurso autenticado em que a resposta exponha a empresa efetivamente vinculada à `X-Api-Key`.
   - Exigir que o CNPJ retornado seja exatamente o CNPJ da empresa selecionada.
   - Nunca usar a chave da conta como fallback para emitir NFS-e.

2. **Eliminar o falso “Pronta para emitir”**
   - Fazer `test_config` usar a mesma validação compartilhada da emissão.
   - Se a chave resolver para outro CNPJ, marcar a configuração como não pronta e informar os dois CNPJs: o esperado e o encontrado.
   - Conferir o certificado usando o vínculo/chave já validados no mesmo ambiente.

3. **Bloquear emissão cruzada antes de criar a nota**
   - No preflight da NFS-e, validar novamente chave, CNPJ, ambiente e certificado.
   - Se a identidade não puder ser comprovada, interromper antes do `POST /service-invoices`, sem gerar nova nota rejeitada.
   - Registrar nos logs a origem da chave e os CNPJs esperado/encontrado, sem expor o segredo.

4. **Orientar a correção da chave na interface**
   - Mostrar que a “Chave desta empresa (emissão)” salva para a SKYLINK está autenticando a STARTC.
   - Orientar a substituir pela chave própria completa gerada pela Spedy para a SKYLINK no ambiente correto.
   - Manter a chave da conta separada da chave de emissão e evitar mensagens genéricas sobre certificado quando a causa real for a chave.

5. **Validar o resultado**
   - Testar a configuração e confirmar que ela não apresenta sucesso enquanto a chave estiver vinculada ao CNPJ incorreto.
   - Testar o preflight e confirmar que não cria nota em outra empresa.
   - Após vincular a chave correta, confirmar configuração pronta e emissão com o campo `company.federalTaxNumber` igual a `62100089000115`.
   - Executar o typecheck e testes direcionados das Edge Functions alteradas.

## Observação operacional

A correção do código impedirá o falso positivo e a emissão cruzada. Para emitir de fato, será necessário que a configuração contenha a **X-Api-Key própria da SKYLINK**, retornada pela Spedy ao criar essa empresa; a chave atualmente usada na emissão identifica a STARTC.
