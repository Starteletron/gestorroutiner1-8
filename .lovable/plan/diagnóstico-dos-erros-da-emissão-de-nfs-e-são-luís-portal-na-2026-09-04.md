# Diagnóstico dos erros da emissão de NFS-e (São Luís / Portal Nacional)

## O que cada mensagem significa

1. "A chave foi aceita pela Spedy, mas não há emissão anterior que permita comprovar o CNPJ proprietário (último HTTP 200)"
   - Apenas aviso. A chave autenticou; como a empresa não tem nota emitida ainda, não deu para confirmar por resposta da API a qual CNPJ ela pertence.

2. "Não foi possível confirmar uma chave própria da Spedy para o CNPJ 62100089000115... A emissão seguiu com a chave disponível."
   - Aviso. A Spedy mascara a X-Api-Key da empresa; o sistema usou a chave do escritório e prosseguiu.

3. "NFS-e rejeitada: The element 'RPS' has invalid child element 'RazaoSocialPrestador'. List of possible elements expected: 'Assinatura'."
   - Erro real. A nota foi enviada no layout ABRASF de webservice municipal (RPS assinado), e não pelo Padrão Nacional. Como São Luís migrou para o Portal Nacional e a configuração local já está `annfs`, isso indica que o cadastro da empresa **na Spedy** ainda está com o tipo de emissão municipal/RPS — a sincronização das configurações não chegou lá.

4. "undefined: undefined" ao sincronizar a integração
   - A função de sincronização (`sync-settings`) recebeu um erro sem `code`/`message` da Spedy (ou resposta não-JSON / 401-403 mascarado) e o frontend concatenou campos inexistentes. Ou seja: a sincronização falhou de verdade e a mensagem foi perdida — é por isso que o tipo de emissão não foi aplicado na Spedy.

## Plano de correção

1. Corrigir o tratamento de erro da sincronização: nunca exibir `undefined: undefined`. A Edge Function passa a devolver status HTTP, corpo bruto e mensagem legível; o frontend exibe esse texto.
2. Garantir que a sincronização envie o tipo de emissão Padrão Nacional (`annfs`) e os códigos padrão (serviço municipal/federal, CNAE, ISS, tributação) para o cadastro da empresa na Spedy, e confirmar por leitura de volta (`GET`) que o valor foi aplicado.
3. Antes de emitir, checar o tipo de emissão vigente na Spedy: se estiver diferente do configurado no sistema, tentar sincronizar automaticamente uma vez e, se falhar, mostrar mensagem clara em vez de deixar a prefeitura rejeitar.
4. Traduzir rejeições de schema ABRASF (`Assinatura`, `RazaoSocialPrestador`) para: "A Spedy emitiu no layout municipal (RPS), mas esta empresa está configurada para o Padrão Nacional — sincronize as configurações da empresa na Spedy".
5. Separar visualmente avisos (itens 1 e 2) do erro que realmente bloqueou a emissão.

## Detalhes técnicos

- `supabase/functions/emit-spedy-service-invoice/index.ts`: ação `sync-settings` retorna `{ status, spedyBody, message }`; ação de emissão faz preflight do `issueType` da empresa na Spedy; mapeamento das rejeições ABRASF.
- `src/hooks/useServiceInvoices.ts`: normalizar erro (`message ?? error ?? JSON`) para eliminar `undefined: undefined`.
- `src/components/fiscal/ServiceInvoiceSettingsCard.tsx`: no modo Padrão Nacional, não exigir série/número de RPS e mostrar o status de sincronização com a Spedy (aplicado / divergente).
- Sem mudanças de banco; `service_invoice_settings` desta empresa já está com `issue_type = annfs`, código do município 2111300 (São Luís/MA).
