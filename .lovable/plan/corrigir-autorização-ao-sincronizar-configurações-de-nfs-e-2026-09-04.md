# Corrigir autorização ao sincronizar configurações de NFS-e

## Diagnóstico confirmado
- A empresa SKYLINK está em **Produção**, vinculada ao cadastro Spedy `cd208780-d944-4673-9173-b4bb00279d9c`.
- As três credenciais estão armazenadas no cadastro: chave própria da empresa, chave da conta de Produção e chave da conta de Homologação.
- A falha ocorre especificamente no `PUT /companies/{id}/settings`, usado pelo botão de sincronização da configuração de NFS-e.
- O fluxo atual força uma revalidação da chave própria. Quando a Spedy recusa essa validação, o código tenta atualizar com a chave da conta e depois mostra incorretamente “nenhuma chave própria foi encontrada”, embora ela exista e tenha sido recusada.

## Correção

### 1. Preservar o diagnóstico real da chave
- Ajustar o resolvedor de credenciais para diferenciar claramente:
  - chave não cadastrada;
  - chave cadastrada, mas recusada no ambiente atual;
  - chave cadastrada para outro CNPJ;
  - chave retornada mascarada pela Spedy.
- Não converter uma chave existente e recusada no diagnóstico enganoso de “não encontrada”.

### 2. Corrigir somente a sincronização de NFS-e
- No `sync-settings`, testar explicitamente as credenciais disponíveis para o endpoint de configurações, sem alterar os demais fluxos fiscais.
- Priorizar a chave própria da empresa em Produção e usar a chave da conta apenas como alternativa compatível.
- Registrar qual tipo de chave foi tentado, ambiente, status HTTP e resposta, sem registrar o conteúdo secreto.
- Manter o envio do `issueType: annfs` para o Portal Nacional.

### 3. Retorno claro na tela
- Substituir a mensagem atual por um resultado fiel, por exemplo: “A chave própria está cadastrada, mas a Spedy a recusou no ambiente Produção”.
- Exibir separadamente o resultado da chave própria e da chave da conta, evitando instruir o usuário a cadastrar novamente algo que já existe.
- Se uma credencial funcionar, confirmar a sincronização e o tipo de emissão efetivamente aplicado.

### 4. Validação
- Cobrir os cenários de chave ausente, recusada, aceita e alternativa aceita.
- Testar a edge function para a sincronização das configurações de NFS-e.
- Confirmar nos logs que o envio usa Produção, o cadastro Spedy correto e `annfs`, sem exposição das chaves.

## Escopo
A alteração ficará restrita à área de **Configuração de NFS-e** e ao fluxo de sincronização correspondente; emissão de NF-e, integrações gerais e outras telas não serão modificadas.
