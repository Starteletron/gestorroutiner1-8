# Download do aplicativo desktop (somente Login + PDV)

O aplicativo desktop passa a ser um "PDV instalável": ao abrir, mostra apenas a tela de login e, depois de autenticado, vai direto para o PDV. Nada de site institucional, dashboards ou demais módulos. O download fica disponível na aba **Produtos** do site.

## O que muda

### 1. App desktop restrito a Login + PDV
- Ao abrir o programa, a primeira tela é o **Login**.
- Sem login não há acesso ao PDV — mesmo offline, é preciso ter feito login ao menos uma vez no computador (a sessão fica guardada localmente e é revalidada quando houver internet).
- Após entrar, o app abre direto o **PDV**, incluindo as telas de apoio já existentes (produtos, clientes, configurações e sincronização do PDV).
- Qualquer tentativa de navegar para outra área do sistema redireciona de volta ao PDV.
- Botão "Sair" volta para a tela de login do próprio app.

### 2. Download na aba Produtos
- Na página **Produtos** entra um bloco "Baixe o PDV para Windows" com:
  - descrição curta (funciona offline, sincroniza quando voltar a internet, exige login),
  - requisitos (Windows 64 bits),
  - versão e data da build,
  - botão "Baixar para Windows (.zip)" e instruções de instalação (extrair e executar o programa).

### 3. Hospedagem do instalador
- Crio um bucket público de storage (`app-downloads`) e gero o pacote Windows atualizado com o modo PDV.
- O botão do site aponta para esse arquivo. Quando houver nova versão, basta substituir o arquivo no bucket.

## Detalhes técnicos

- **Flag de ambiente desktop**: `electron/preload.cjs` expõe `window.__DESKTOP_PDV__ = true`; helper `src/lib/desktop.ts` com `isDesktopPdv()` (também aceita `?desktop=1` para teste no navegador).
- **Roteamento**: em `src/App.tsx`, quando `isDesktopPdv()` for verdadeiro, renderizar um conjunto reduzido de rotas — `/auth`, `/auth/callback`, `/cliente/pdv*` — com `*` redirecionando para `/cliente/pdv` (ou `/auth` se não autenticado). As demais rotas não são montadas.
- **Guarda de sessão**: reaproveitar `AuthContext`; enquanto `loading`, tela de splash; sem sessão, `Navigate` para `/auth`. Nenhuma mudança na lógica de autenticação nem no 2FA já existente.
- **Electron**: `electron/main.cjs` continua carregando `dist/index.html`; hash inicial `#/cliente/pdv`. Sem menu e janela padrão 1400x900 (mantido).
- **Build/pacote**: `npx vite build` (com `base: './'`) + `@electron/packager --platform=win32 --arch=x64`, zipado e enviado ao bucket `app-downloads`.
- **Site**: novo componente `src/components/home/DesktopDownloadSection.tsx` usado em `src/pages/Produtos.tsx`, com a URL pública do arquivo no storage.
