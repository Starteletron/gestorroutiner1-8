# Corrigir acesso do colaborador interno às empresas

## Diagnóstico (verificado no banco)

1. **Causa raiz: os colaboradores internos estão sem escritório (tenant).**
   Os perfis internos `Pablo Rodolfo` e `Gicélia` têm `tenant_id` nulo, enquanto **todas as 19 empresas** pertencem ao tenant `d3974c24…`.
   A política de leitura de `companies` para internos exige
   `tenant_id IS NULL OR tenant_id = get_user_tenant_id(auth.uid())`.
   Como o tenant do usuário é nulo e o da empresa não é, **nenhuma empresa passa pelo RLS** — por isso a tela fica vazia mesmo com o módulo habilitado.

2. **A origem do problema é a criação do usuário.** A função `handle_new_user` insere o perfil apenas com `id`, `email`, `full_name` e `user_type`; nunca preenche `tenant_id`. Todo interno criado depois do administrador master nasce sem escritório.

3. **"Minhas Empresas" depende de responsáveis.** Essa tela lista apenas empresas de `company_responsibles`. Pablo tem 2 vínculos (que hoje somem por causa do RLS) e Gicélia tem 0 — ou seja, mesmo após corrigir o tenant, Gicélia continuaria com a lista vazia até receber vínculos.

## O que será feito

### 1. Corrigir os dados atuais (migração)
- Preencher `profiles.tenant_id` dos usuários internos que estão nulos com o tenant do escritório existente.
- Isso restaura imediatamente a visualização das empresas para Pablo e Gicélia.

### 2. Corrigir a criação de novos usuários
- Atualizar `handle_new_user` para gravar `tenant_id` a partir do metadado do convite e, na ausência dele, herdar o tenant padrão quando o usuário for interno — evitando novos perfis órfãos.

### 3. Tornar a regra de acesso explícita e não silenciosa
- Ajustar a política de SELECT de `companies` para internos de modo que o tenant nulo do usuário não signifique "nada": interno sem tenant não deve ver tudo, mas o app deve avisar. Junto disso, exibir na tela de Empresas/Minhas Empresas um aviso claro quando o perfil estiver sem escritório vinculado, em vez de mostrar lista vazia sem explicação.

### 4. Melhorar "Minhas Empresas"
- Quando o interno não tiver nenhum registro em `company_responsibles`, mostrar mensagem orientando o administrador a atribuir empresas (já existe) **e**, para quem tem o módulo `empresas/clientes`, oferecer link direto para a lista completa de Empresas do escritório.
- Corrigir o card "Seus Módulos Habilitados", que hoje mistura chaves de módulo interno (`base-ncm`, `rescisao`…) com rótulos antigos e mostra ids crus; passará a usar o catálogo `src/lib/internal-modules.ts`.

### 5. Tela de Usuários
- No cadastro/edição do usuário interno, exibir e permitir definir o escritório (tenant) e os responsáveis por empresa, para que esse cenário não volte a acontecer.

## Detalhes técnicos

- Migração: `UPDATE public.profiles SET tenant_id = <tenant do escritório> WHERE user_type='internal' AND tenant_id IS NULL;`
- `CREATE OR REPLACE FUNCTION public.handle_new_user()` incluindo `tenant_id` vindo de `raw_user_meta_data->>'tenant_id'` com fallback para o tenant único existente quando `user_type='internal'`.
- Arquivos alterados: `src/pages/app/MinhasEmpresas.tsx` (avisos, catálogo de módulos, atalho para Empresas), `src/pages/app/Empresas.tsx` (aviso de perfil sem escritório), `src/pages/app/Usuarios.tsx` (campo escritório + vínculo de responsabilidade).
- Sem mudança nas demais políticas de RLS; a segurança continua por tenant e por papel.
