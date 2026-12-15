# Verificação em duas etapas por e-mail usando o Resend

Hoje o código de verificação depende do e-mail nativo do Supabase, que usa o servidor compartilhado de testes e estoura o limite ("email rate limit exceeded"). Como o sistema já envia e-mails pelo Resend (domínio `gestorroutiner.com`), o login em duas etapas passa a usar o mesmo caminho.

## Como vai funcionar

1. Usuário digita e-mail e senha e clica em Entrar.
2. O sistema valida a senha no servidor (sem abrir sessão ainda) e gera um código de 6 dígitos.
3. O código é enviado por e-mail pelo Resend, com um template no visual do Gestor Routiner.
4. A tela mostra "Digite o código enviado para seu e-mail", com campo de 6 dígitos, contagem para reenvio e aviso de validade.
5. Código correto → sessão criada e entrada no sistema. Código errado/expirado → mensagem clara.

Regras de segurança:
- Código válido por 10 minutos, uso único.
- Máximo de 5 tentativas por código; depois é preciso pedir um novo.
- Reenvio liberado a cada 60 segundos.
- Mensagem genérica quando e-mail/senha estiverem errados (não revela se o e-mail existe).
- O código nunca é devolvido para o navegador; fica só no servidor e no e-mail.

O fluxo de "clicar no link mágico" sai de cena — volta a ser apenas código digitado, que é o que você pediu originalmente.

## Detalhes técnicos

**Banco (migração)**
- Tabela `public.login_verification_codes`: `id`, `email`, `code_hash` (SHA-256), `expires_at`, `attempts`, `consumed_at`, `created_at`.
- RLS habilitada sem nenhuma policy para `anon`/`authenticated`; `GRANT ALL` apenas para `service_role`. Só as edge functions acessam.
- Índice por `email` + `created_at` e limpeza dos códigos antigos a cada nova solicitação.

**Edge functions novas** (`verify_jwt = false` em `supabase/config.toml`)
- `login-2fa-request`: recebe `email` + `password`; valida as credenciais com um client anônimo (`signInWithPassword`) e descarta a sessão imediatamente; gera o código, grava o hash e chama o envio pelo Resend (mesmo padrão de `send-email`, remetente `Gestor Routiner <noreply@gestorroutiner.com>`); limita solicitações por e-mail (1 a cada 60s).
- `login-2fa-verify`: recebe `email` + `code`; confere hash, validade, tentativas e uso; marca como consumido; usa `auth.admin.generateLink({ type: 'magiclink' })` para obter o `hashed_token` e devolve esse token ao cliente.

**Frontend — `src/pages/Auth.tsx`**
- `handleLogin` passa a invocar `login-2fa-request` em vez de `signInWithPassword` + `signInWithOtp`.
- A tela "Aguardando confirmação" volta a ser a tela de código (6 dígitos), sem o texto de clicar no link e sem o polling de sessão.
- A verificação chama `login-2fa-verify` e, com o token retornado, executa `supabase.auth.verifyOtp({ type: 'magiclink', token_hash })` para criar a sessão.
- Mensagens de erro em português: código inválido, expirado, tentativas esgotadas, aguarde para reenviar.

**Template do e-mail**
- HTML inline no padrão visual do sistema: logo/nome, código grande e destacado, validade de 10 minutos e aviso de ignorar se não foi o usuário.

Nenhuma configuração de SMTP no Supabase é necessária; o `RESEND_API_KEY` já existe no projeto.
