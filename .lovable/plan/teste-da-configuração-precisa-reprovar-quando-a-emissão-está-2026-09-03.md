# Teste da Configuração precisa reprovar quando a emissão está bloqueada

## Problema confirmado

- O botão "Testar Configuração" chama a ação `test_config`, que sempre responde `ok: true` (com um campo `ready` interno). A tela só olha para `ok` e mostra "Operação concluída" — mesmo quando `ready = false`. Por isso o teste "passa" enquanto a emissão é bloqueada.
- O teste considera a "chave desta empresa" válida apenas por existir gravada no banco. Ele não pergunta à Spedy se aquela chave abre o cadastro do CNPJ certo — exatamente a verificação que a emissão faz e que reprovou a SKYLINK (`62100089000115`).
- O certificado também é avaliado só pelas colunas locais da empresa, sem conferência ao vivo na Spedy.
- O histórico já registrou o aviso correto ("API Key própria da empresa pendente ou mascarada"), mas ele fica escondido numa linha pequena, sem explicar o que é essa chave nem como resolvê-la.

## O que será feito

### 1. O teste passa a usar a mesma checagem da emissão

`test_config` executará o mesmo preflight da emissão de NFS-e:
- conexão com a chave da conta;
- chave desta empresa validada de verdade contra o cadastro na Spedy, comparando o CNPJ retornado com o CNPJ da empresa no sistema;
- certificado conferido na Spedy (presença, CNPJ e validade), além do status local;
- ambiente da empresa x ambiente do certificado.

Se o preflight bloqueia a emissão, o teste reprova. Nunca mais "OK" com emissão bloqueada.

### 2. Resultado visível e explicado na tela

Abaixo do botão aparece um painel com o resultado de cada item (aprovado / reprovado), e para cada item reprovado um texto curto dizendo o que é e como resolver. Em especial:

- **Chave da conta (escritório)**: chave principal da conta Spedy, usada para criar/consultar empresas. Onde encontrar: painel da Spedy › Configurações › API, no mesmo ambiente selecionado.
- **Chave desta empresa (emissão)**: chave gerada pela Spedy para este CNPJ; é ela que emite a nota. Aparece uma única vez ao criar a empresa na Spedy — chave com asteriscos (mascarada) não funciona. Se estiver ausente, mascarada ou pertencer a outro CNPJ, o painel diz qual CNPJ a chave abriu e qual era o esperado, com o atalho para colar a chave correta.
- **Certificado A1**: se falta na Spedy, está vencido ou é de outro CNPJ/ambiente, o texto diz qual dos casos é.
- **Ambiente**: avisa quando a chave/certificado são de Homologação e a empresa está em Produção (ou o inverso).

O selo geral vira "Pronta para emitir" (verde) ou "Emissão bloqueada" (vermelho) com o motivo principal em destaque, e o toast passa a ser de erro quando reprovar.

### 3. Mesmo status no cartão Status Fiscal

Os itens do "Status Fiscal" passam a refletir o resultado real do último teste (inclusive a validação de CNPJ da chave da empresa), em vez de apenas "existe algo salvo no banco".

## Detalhes técnicos

- `supabase/functions/spedy-company-config/index.ts`: em `test_config`, chamar `resolveCompanyApiKey` com `forceRefresh` e `validateSpedyCompanyCnpj` (o mesmo caminho usado em `emit-spedy-service-invoice`), mais a consulta de certificado na Spedy; `buildStatusChecks` ganha os motivos detalhados por item e códigos (`COMPANY_KEY_MASKED`, `COMPANY_KEY_CNPJ_MISMATCH`, `CERTIFICATE_MISSING`, `CERTIFICATE_EXPIRED`, `CERTIFICATE_CNPJ_MISMATCH`, `ENVIRONMENT_MISMATCH`). A resposta continua HTTP 200, mas com `ready`, `checks`, `reason` e `details[]` (sem expor chaves).
- `src/components/app/empresas/FiscalEmissaoTab.tsx`: guardar o retorno do `test_config` em estado, renderizar o painel de resultado, usar `toast.error` quando `ready === false` e alimentar o cartão Status Fiscal com esse resultado.
- Sem migração de banco. Nenhuma mudança no fluxo de emissão em si.
