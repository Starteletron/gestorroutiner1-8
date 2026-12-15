# Buscar automaticamente a "Chave desta empresa (emissão)" da Spedy

## Objetivo
Eliminar a digitação manual da X-Api-Key própria da empresa, buscando-a via API da Spedy sempre que possível, com mensagens claras quando a Spedy não a devolver.

## Limitação da API Spedy (verificada no código)
O sistema já consulta `GET /companies/{spedy_company_id}` com a chave da conta (master) para ler `apiCredentials.apiKey` (funções `refreshCompanySpedyApiKey` e `resolveCompanyApiKey` em `supabase/functions/_shared/spedy-key.ts`). Porém a Spedy **só expõe a chave completa no ato da criação da empresa**; depois disso retorna mascarada (ex.: `abc****xyz`). O código já detecta a máscara (`isMaskedApiKey`) e hoje apenas desiste.

Portanto: busca automática **funciona** quando a empresa acabou de ser criada na Spedy ou quando a API devolve a chave aberta; **não funciona** para empresas antigas com chave mascarada — nesse caso a Spedy exige gerar uma nova credencial no painel.

## O que será implementado

### 1. Botão "Buscar chave automaticamente" na configuração fiscal
- Em `ServiceInvoiceSettingsCard.tsx` / área Empresa → Configurações → Finanças, ao lado do campo "Chave desta empresa (emissão)", adicionar botão "Buscar na Spedy".
- Chama a edge function `spedy-company-config` com nova ação `fetch_company_key`.

### 2. Nova ação `fetch_company_key` em `spedy-company-config`
- Usa `resolveCompanyApiKey(supabase, context, { forceRefresh: true })` já existente:
  - Se a chave armazenada já autentica o cadastro certo → retorna sucesso ("chave atual válida").
  - Se a Spedy devolver a chave aberta → salva via `set_company_spedy_company_api_key` e confirma.
  - Se vier mascarada ou ausente → retorna erro orientado: "A Spedy não expõe chaves já criadas. Gere uma nova credencial no painel Spedy (Perfil → Credenciais da API) e cole aqui."
- Nunca exibe a chave completa no frontend; apenas confirma o salvamento e mostra versão mascarada.

### 3. Mensagem de erro 401/403 aprimorada com tentativa automática
- Em `spedyFetch` (já existe retry com `refreshCompanySpedyApiKey`), manter comportamento e incluir na mensagem final de erro a instrução exata: onde gerar a chave no painel Spedy, conforme ambiente (produção/homologação).

### 4. Sincronização automática pós-vínculo
- Quando a empresa for vinculada/criada na Spedy (`sync` em `spedy-company-config`), aproveitar a resposta de criação (momento em que a chave vem aberta) e já salvar automaticamente como "Chave desta empresa", se ainda não houver uma.

## Arquivos
- `supabase/functions/spedy-company-config/index.ts` — nova ação `fetch_company_key`; salvar chave no retorno de criação de empresa.
- `supabase/functions/_shared/spedy-key.ts` — sem mudança estrutural; reaproveitar `resolveCompanyApiKey`.
- `src/components/cliente/fiscal/ServiceInvoiceSettingsCard.tsx` (e/ou card equivalente na área da contabilidade) — botão "Buscar na Spedy" + feedback.

## Resultado esperado
- Empresas recém-vinculadas: chave preenchida sozinha.
- Empresas antigas: sistema tenta, detecta máscara e orienta o usuário a gerar nova credencial no painel Spedy — sem o erro genérico HTTP 401/403.
