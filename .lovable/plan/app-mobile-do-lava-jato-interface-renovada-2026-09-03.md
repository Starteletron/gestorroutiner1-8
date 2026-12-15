# App Mobile do Lava-Jato + interface renovada

## O que muda para você

1. **Painel Lava-Jato mais bonito e organizado** dentro de Meu Site (o que aparece hoje com os KPIs "No pátio / Aguardando / Em lavagem...").
2. **Um link de app para celular**, no mesmo estilo do link da loja (`gestorroutiner.com/loja/startctecnologias`), agora para o lava-jato: `gestorroutiner.com/lj/<slug>`.
3. Esse app é **só para operadores logados** da empresa, **instalável na tela inicial** do celular (ícone de app) e serve para **operar tudo**: ler a placa pela câmera, identificar o cliente, abrir a lavagem, mover a fila e receber o pagamento.

## Painel Lava-Jato (área do cliente)

- Cabeçalho com identidade própria do módulo e status "Operação ativa".
- KPIs reagrupados: bloco de operação (pátio, aguardando, em lavagem, aguardando retirada) + bloco financeiro (faturamento do dia, ticket médio, finalizadas), com cores por status e clique no KPI filtrando a fila.
- Abas mantidas (Fila, Nova lavagem, Histórico, Cadastros) com visual mais denso e responsivo; legenda de status integrada ao topo da fila em vez de card solto no fim.
- Novo bloco **"App do Lava-Jato"**: campo de slug, URL pública gerada, botão copiar, botão abrir e **QR Code** para o operador escanear e instalar no celular.

## App mobile `/lj/<slug>`

Layout mobile-first, tela cheia, botões grandes para uso com uma mão:

- **Login obrigatório** (mesma conta do sistema). Sem vínculo com a empresa do slug, acesso negado.
- **Tela 1 – Leitura da placa:** botão grande de câmera, foto da placa, OCR extrai o texto e normaliza (Mercosul e padrão antigo); campo manual como alternativa/correção.
- **Tela 2 – Identificação:** placa encontrada → mostra veículo, cliente, histórico de lavagens e valor médio. Placa nova → cadastro rápido de veículo + cliente na hora.
- **Tela 3 – Serviços:** seleção de serviços/adicionais, desconto, observação, e criação da ordem (mesma lógica do PDV atual).
- **Tela 4 – Fila:** cards por status com ações iniciar / pausar / retomar / finalizar / entregar, atualização em tempo real.
- **Pagamento:** forma de pagamento e baixa, integrado ao financeiro como já ocorre hoje.

## Detalhes técnicos

- Nova tabela `lavajato_settings` (company_id, slug único, ativo, exigir_login, cores/logo do app) com GRANTs e RLS por membro da empresa; leitura pública apenas do par slug → company_id via função `SECURITY DEFINER` (para resolver o slug antes do login), sem expor dados operacionais.
- Rota `/lj/:slug` fora do layout da área do cliente, com `LavaJatoAppShell` (resolve slug, exige sessão, valida se o usuário é membro da empresa) e telas em `src/pages/lavajato/app/`.
- Edge function `lavajato-ocr-placa`: recebe a imagem, usa o Lovable AI Gateway (mesmo padrão do `ocr-payroll-receipt`) com prompt específico para placa brasileira e retorna a placa normalizada + confiança.
- Reaproveita `useLavaJato` (ordens, veículos, serviços, adicionais) — nenhuma regra de negócio nova; o app chama os mesmos hooks/mutations do PDV.
- Instalação: manifest próprio do app com `start_url` `/lj/<slug>`, ícone e `display: standalone`, apenas metadados (sem service worker/offline).
- QR Code gerado no painel com biblioteca leve (`qrcode.react`).
