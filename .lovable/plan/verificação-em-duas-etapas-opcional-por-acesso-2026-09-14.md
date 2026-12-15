# Verificação em duas etapas opcional por acesso

## O que será alterado
- Adicionar, na criação do acesso de cada usuário da empresa, uma opção **Exigir verificação em duas etapas**, ativada por padrão.
- Salvar essa escolha no próprio vínculo do usuário com a empresa, sem alterar os demais acessos.
- No login, validar e-mail e senha e:
  - quando a opção estiver ativa, enviar e solicitar o código de seis dígitos como hoje;
  - quando estiver desativada, concluir o acesso diretamente, sem enviar código.
- Manter a verificação em duas etapas obrigatória para usuários internos e administradores do escritório.
- Aplicar a opção nos diferentes pontos usados para criar acesso de empresa, inclusive pessoa física e cadastro de sócio.

## Regras
- Novos e antigos acessos permanecem com verificação ativa por padrão.
- Se o mesmo usuário tiver acesso a várias empresas e ao menos uma exigir verificação, o código continuará obrigatório no login.
- A dispensa só ocorre quando todos os vínculos empresariais ativos daquele usuário estiverem configurados sem verificação.
- A decisão é feita no servidor, após validar a senha; o navegador não pode ignorar a configuração.

## Detalhes técnicos
- Nova coluna booleana em `company_members`, com padrão `true` e sem alteração das permissões existentes.
- `create-client-user` recebe e grava a escolha no vínculo criado.
- `login-2fa-request` consulta os vínculos ativos; no fluxo sem código, gera um token de sessão de uso único após a senha válida.
- `Auth.tsx` aceita tanto a resposta que pede código quanto a resposta de acesso direto.
- Atualização dos tipos do Supabase e validação dos fluxos de criação e login.
