# Nova apresentação da home, produtos e Fale Conosco

## 1. Hero da página inicial — conteúdo ao lado do banner
Hoje o texto fica centralizado por cima da imagem. Passa a ser um layout dividido em duas colunas:

```text
+---------------------------+---------------------------+
| badge                     |                           |
| headline grande           |     imagem do banner      |
| subtítulo + selos de      |     (cantos arredondados, |
| segmento                  |      moldura e glow azul) |
| [Demonstração] [Recursos] |                           |
+---------------------------+---------------------------+
|            mockup do dashboard (largura total)        |
+-------------------------------------------------------+
```

- Coluna esquerda: badge, headline, subtítulo, selos (Escritórios contábeis, Comércio, Serviços, Indústria), dois CTAs e a linha "Sem compromisso • Suporte especializado" — tudo alinhado à esquerda.
- Coluna direita: o banner atual como imagem emoldurada (card arredondado com borda sutil, sombra e brilho azul), não mais como fundo da seção.
- Fundo da seção passa a ser claro, no mesmo sistema visual do restante da home (grid tecnológico sutil + glow azul).
- No mobile, empilha: texto primeiro, imagem depois.
- O mockup do dashboard continua abaixo, em largura total.

## 2. Página de Produtos
Alinhar ao visual claro/moderno da home (hoje está em fundo escuro isolado):

- Cabeçalho claro com badge, título e subtítulo focados no posicionamento atual (atende escritórios contábeis, comércio, serviços e indústria).
- Bloco principal do produto em card claro: logo à esquerda, nome/tagline/CTA, descrição e destaques à direita.
- Destaques (Controle Total, Multiusuário, Dashboards, Automação) em cards com ícone azul em bloco suave.
- Funcionalidades em grid de 2 colunas com check azul e melhor espaçamento/legibilidade.
- CTA final consistente com o restante do site (botão azul + WhatsApp).

## 3. Página Fale Conosco
- Mesmo sistema visual claro: formulário em card branco com borda sutil, campos maiores e legíveis; painel de contato ao lado com WhatsApp, e-mail, localização e horário.
- Mensagens de validação e estado de envio mais claros (botão com loading, sucesso/erro em toast).

## 4. Envio da mensagem para o e-mail do admin
- O formulário já usa a função `send-email` (Resend), mas envia para `SITE_CONFIG.email` (`diascharles53@gmail.com`).
- Passa a enviar para o e-mail do admin **gestaodecontabilidad3@gmail.com**, com cópia opcional para o e-mail exibido no site.
- O `replyTo` continua sendo o e-mail de quem preencheu, para responder direto.
- E-mail em HTML organizado (nome, empresa, documento, WhatsApp, e-mail, assunto, mensagem).

## Detalhes técnicos
- Arquivos: `src/components/home/HeroSection.tsx`, `src/pages/Produtos.tsx`, `src/pages/Contato.tsx` e, se necessário, `src/lib/constants.ts` (novo campo `adminEmail`).
- Somente frontend/apresentação; a edge function `send-email` já existente é reutilizada sem alterações.
- Validação: typecheck + screenshot das três páginas no preview.
