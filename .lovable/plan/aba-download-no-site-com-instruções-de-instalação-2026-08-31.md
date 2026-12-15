# Aba "Download" no site com instruções de instalação

Hoje o bloco de download do aplicativo desktop fica dentro da página **Produtos** (`/produtos`) e o menu do site tem apenas Início, Produtos, Sobre Nós e Contato. A proposta é dar ao download uma página própria.

## O que será feito

1. **Nova página `/download`**
   - Hero curto: "Baixe o Gestor Routiner PDV para Windows", com o botão de download que já lê a versão ativa publicada em Configurações → App Desktop (versão, data, tamanho; "Disponível em breve" quando não houver versão).
   - Reaproveita o bloco atual de download, sem duplicar código.

2. **Instruções de download e instalação** (passo a passo numerado)
   - 1. Clique em Baixar (.zip).
   - 2. Extraia o arquivo em uma pasta do computador (ex.: `C:\GestorRoutiner`).
   - 3. Execute `GestorRoutiner PDV.exe` (se o Windows exibir aviso do SmartScreen: "Mais informações" → "Executar assim mesmo").
   - 4. Entre com o mesmo login do sistema web — sem login o PDV não abre.
   - 5. Opcional: criar atalho na área de trabalho.

3. **Blocos de apoio na mesma página**
   - Requisitos: Windows 10/11 64 bits, ~500 MB livres, internet na primeira entrada.
   - Como funciona offline: vendas continuam no PDV sem internet e sincronizam ao reconectar; demais módulos seguem no navegador.
   - Perguntas frequentes curtas (SmartScreen, atualização de versão, uso em vários computadores, o que fazer se o download não iniciar).
   - CTA final para Contato/WhatsApp em caso de dúvida.

4. **Navegação**
   - Novo item **Download** no menu (desktop e mobile) entre "Produtos" e "Sobre Nós".
   - Link "Download" também no rodapé.
   - Rota `/download` registrada no App.

5. **Página Produtos**
   - Remove o bloco de download; no lugar entra uma chamada curta com botão "Ver como baixar o PDV" que leva para `/download`.

## Detalhes técnicos

- Nova página `src/pages/Download.tsx`, rota pública `/download` em `src/App.tsx`.
- Reutiliza `src/components/home/DesktopDownloadSection.tsx` (já conectado à tabela `app_releases`); as instruções longas ficam na nova página e o card de instalação curto atual do componente é enxugado para não repetir.
- Ajustes em `src/components/layout/Navbar.tsx` (array `navLinks`) e `src/components/layout/Footer.tsx`.
- `src/pages/Produtos.tsx`: troca `<DesktopDownloadSection />` por um card com link para `/download`.
- SEO: título e meta description próprios da página, H1 único e JSON-LD `SoftwareApplication`.
- Visual mantém o padrão claro do site (azul `#0284C7`, cards arredondados, tipografia display).

## Observação

Você escreveu "Donwloader"; usarei o rótulo **Download** no menu. Se preferir outro nome (ex.: "Baixar App" ou "Downloads"), é só dizer que eu troco.
