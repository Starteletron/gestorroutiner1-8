# Corrigir envio do código tributário desatualizado na NFS-e

## Diagnóstico confirmado

- O fallback de NFS-e está salvo no banco como `080201`.
- O serviço selecionado no Catálogo de Serviços também está salvo como `080201`.
- Mesmo assim, as últimas notas registraram e enviaram `080200`.
- A função prioriza o código recebido pelo diálogo sobre o fallback salvo. O diálogo carrega o código quando é aberto/selecionado e pode manter o valor anterior em memória; por isso a configuração correta foi sobrescrita por um valor antigo.
- A normalização automática que converte códigos curtos adicionando `00` também é insegura: um código de quatro dígitos não determina sozinho o desdobramento nacional correto.

## Mudanças

1. **Resolver os dados fiscais no servidor no momento da emissão**
   - Quando houver `service_catalog_id`, buscar o serviço pertencente à mesma empresa e usar sua configuração fiscal atual como fonte principal.
   - Usar os padrões da empresa apenas quando o serviço não tiver o campo preenchido.
   - Não confiar em código fiscal antigo mantido no estado do diálogo para sobrescrever um serviço identificado.

2. **Remover a conversão inventada de código curto**
   - Eliminar a regra `0802 → 080200`.
   - Aceitar somente o código explicitamente cadastrado e validá-lo conforme o padrão do Ambiente Nacional.
   - Se o código estiver ausente ou inválido, interromper antes da chamada à Spedy e informar qual fonte precisa ser corrigida: o serviço do catálogo ou o fallback da empresa.

3. **Atualizar o diálogo de emissão**
   - Ao abrir e ao selecionar um serviço, refletir os dados fiscais atuais do catálogo/configuração.
   - Para serviço selecionado, deixar clara a origem do código efetivamente utilizado e impedir que estado antigo permaneça silenciosamente.

4. **Melhorar o diagnóstico e a auditoria**
   - Retornar no erro o código efetivamente resolvido e sua origem, sem expor credenciais.
   - Manter no registro da nota exatamente o valor enviado à Spedy.

## Validação

- Testar emissão com o serviço configurado como `080201` e confirmar no payload/registro que `080201` foi enviado, nunca `080200`.
- Testar fallback sem serviço selecionado.
- Testar código curto e confirmar bloqueio local sem transformação automática nem chamada à Spedy.
- Publicar e testar a edge function `emit-spedy-service-invoice`.
