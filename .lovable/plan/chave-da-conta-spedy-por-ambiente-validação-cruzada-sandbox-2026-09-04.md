# Chave da conta Spedy por ambiente + validação cruzada sandbox/produção

## Causa do erro 401
A Spedy emite **duas chaves de conta (escritório)**: uma para Produção e outra para Homologação. Hoje o cadastro da empresa guarda apenas **uma** "Chave da conta" (`spedy_api_key_encrypted`). Se a chave salva é a de Homologação e a empresa está em Produção (ou o inverso), a Spedy recusa com HTTP 401 — exatamente o erro observado. O mesmo vale para a "Chave desta empresa (emissão)": a chave `3eca8ab8...` mostrada no painel é do sandbox e não funciona em Produção.

## O que será implementado

### 1. Chave da conta separada por ambiente (empresa)
- Migração: criar colunas criptografadas por ambiente no nível da empresa (ex.: `spedy_api_key_sandbox_encrypted`, `spedy_api_key_production_encrypted`) + RPCs `set/get` equivalentes às atuais, mantendo a coluna legada como fallback.
- `resolveSpedyAuth` em `_shared/spedy-key.ts`: escolher a chave da conta conforme o ambiente selecionado (produção → chave de produção; homologação → chave de homologação), com fallback para a chave única legada.
- Tela `FiscalEmissaoTab.tsx`: o campo "Chave da conta (escritório)" passa a ter **dois campos** — "Chave da conta — Produção" e "Chave da conta — Homologação" — cada um com seu botão Salvar, e indicador de qual está configurada.

### 2. Gravar as chaves informadas pelo usuário
- Salvar via RPC as chaves fornecidas: produção `205308eb-...` e homologação `a6e04f30-...` na empresa SKYLINK (62100089000115), já deixando os dois ambientes prontos.

### 3. Validação cruzada de ambiente em `validate_connection`
- Quando uma chave (conta ou empresa) for recusada com HTTP 401/403 no ambiente selecionado, a função testa a **mesma chave no outro ambiente** antes de falhar.
- Se for aceita no outro ambiente: responde com aviso claro ("Esta chave é de Homologação; configure-a no campo de Homologação / ajuste o ambiente") em vez do erro genérico.
- Se recusada nos dois: mensagem orientando a gerar nova credencial em Perfil → Credenciais da API no painel Spedy.

### 4. Mesma lógica em `fetch_company_key` e `test_config`
- `fetch_company_key` tenta o outro ambiente quando a chave da conta é recusada no atual.
- `test_config` mostra no painel qual ambiente cada chave realmente autentica.

### 5. Feedback na tela
- Toasts/mensagens passam a exibir o detalhe retornado (qual ambiente recusou/aceitou), no lugar de apenas "HTTP 401".

## Arquivos
- Migração Supabase: novas colunas + RPCs de chave por ambiente.
- `supabase/functions/_shared/spedy-key.ts` — seleção da chave da conta por ambiente.
- `supabase/functions/spedy-company-config/index.ts` — salvar/validar por ambiente + validação cruzada.
- `src/components/app/empresas/FiscalEmissaoTab.tsx` — dois campos de chave da conta + mensagens detalhadas.

## Resultado esperado
Cada ambiente usa automaticamente a chave correta do escritório; colar chave no campo errado gera orientação clara, não erro genérico; e as duas chaves informadas já ficam configuradas na SKYLINK.
