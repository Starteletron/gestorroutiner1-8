# Rejeição "IE do destinatário não cadastrada" (código 233)

## O que os logs mostram

A última tentativa (nota 23, série 1) foi enviada corretamente:

- Destinatário: AERODRONE LTDA, CNPJ 49.744.898/0001-00, MA
- IE enviada: `stateTaxNumber: 128603313` (dígito verificador confere para o Maranhão)
- Retorno da SEFAZ: código 233 — "Rejeição: IE do destinatário não cadastrada"
- Campo `environmentType` da nota: **development** (ambiente de homologação)

Ou seja, a IE está sendo enviada e é válida. A recusa vem da SEFAZ, que consulta o cadastro de contribuintes: em **homologação** o cadastro é uma base de teste e praticamente nenhuma IE real consta nela, então IEs verdadeiras são recusadas com 233/209. O mesmo pedido em produção normalmente passa, desde que a IE esteja ativa no cadastro do MA.

## O que fazer

1. **Confirmar o ambiente da emissão.** A empresa SKYLINK está emitindo em homologação. Se a intenção era emitir nota válida, o ambiente precisa ser produção na configuração da Spedy/certificado — nenhuma alteração de código resolve a recusa enquanto o ambiente for de teste.
2. **Permitir emitir em homologação sem travar no cadastro.** Na tela de emissão, quando o ambiente for de teste, oferecer a opção de enviar o destinatário como isento/não contribuinte (sem IE), que é o procedimento usual para testes.
3. **Deixar o ambiente visível.** Mostrar na tela de emissão um selo "Homologação" ou "Produção" para que a rejeição não seja confundida com erro de cadastro do cliente.
4. **Mensagem de erro orientada.** Ao receber os códigos 209/233, exibir a explicação: em homologação a IE real não é reconhecida; em produção, verificar a situação da IE no cadastro estadual (SINTEGRA do MA).

## Detalhes técnicos

- `supabase/functions/emit-spedy-product-invoice/index.ts`: ler o ambiente configurado da integração e expor esse dado na resposta da função; tratar os códigos 209/233 de `processingDetail` com mensagem explicativa própria.
- `src/components/app/financeiro/PedidosSiteTab.tsx`: selo de ambiente ao lado do botão de emissão; quando ambiente = homologação, sugerir o indicador de IE 9 (sem IE) por padrão, mantendo a escolha manual já existente (1/2/9) e o campo de IE por nota.
- Nenhuma alteração de banco de dados é necessária.

## Fora do escopo

Não há como registrar a IE real na base de homologação da SEFAZ — isso depende do ambiente da SEFAZ, não do aplicativo.
