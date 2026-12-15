# Corrigir HTTP 429 ao enviar o certificado digital

## O que está acontecendo

O envio do certificado hoje tenta o arquivo em várias combinações seguidas (2 chaves x 4 nomes de campo = até 8 chamadas seguidas na Spedy, sem pausa). A Spedy limita a quantidade de requisições por minuto, então essas tentativas em rajada disparam o HTTP 429 ("muitas requisições"). Como a resposta 429 vem sem corpo, a tela mostra "sem detalhes".

## O que será feito

1. **Parar imediatamente ao receber 429** — não continuar tentando outras variações, o que só agrava o bloqueio.
2. **Reduzir as tentativas** — usar primeiro apenas o formato correto (`CertificateFile` + `Password`) com a chave da empresa; só variar campo/chave se a Spedy responder explicitamente erro de campo ou de autenticação.
3. **Pequena pausa entre tentativas** (~1,5s) para não estourar o limite quando houver mais de uma.
4. **Repetir automaticamente uma vez** após 429, respeitando o cabeçalho `Retry-After` (limitado a ~20s) antes de desistir.
5. **Mensagem clara na tela**: "A Spedy bloqueou temporariamente por excesso de requisições (HTTP 429). Aguarde X segundos e envie o certificado novamente."

Sem mudanças no banco de dados.

## Detalhes técnicos

- `supabase/functions/spedy-company-config/index.ts`, bloco de upload do certificado: reordenar o loop, adicionar `break outer` em `r.status === 429`, `sleep` entre tentativas, um retry único com `Retry-After`, e mensagem específica para 429 no bloco de erro (mantendo `attempts` no log).
- Frontend (`FiscalEmissaoTab.tsx`) já exibe `error`/`message` da função, então basta a mensagem melhor formatada.
