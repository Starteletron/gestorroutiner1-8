# Menu interno: separar módulos do cliente e agrupar ferramentas

Hoje o menu lateral da área interna (contabilidade) é uma lista plana: cada módulo habilitado vira um item, inclusive os que são do cliente e cada ferramenta individualmente.

## O que muda

### 1. Módulos que são do cliente saem do menu interno
- **Gestão de Armazém** e **Gestão de Pedidos** deixam de aparecer no menu da área interna. Continuam existindo normalmente na área do cliente.

### 2. Ferramentas viram um módulo único
No menu lateral fica apenas **Ferramentas**. Dentro da página Ferramentas ficam os atalhos:
- Consulta NCM
- Base de dados NCM
- Alíquotas Interestaduais
- Cálculo de Redução de Base
- Proposta de Serviço
- Viabilidade
- Cálculo de Rescisão

Os cards da página passam a respeitar a permissão do usuário: quem não tem a ferramenta habilitada não vê o card. Ferramentas ainda em desenvolvimento (DIFAL, Impostos, Simples Nacional) continuam como estão.

### 3. Permissões continuam por ferramenta
Na tela de Usuários, as ferramentas seguem sendo habilitadas uma a uma, agora agrupadas sob Ferramentas — só deixam de ocupar uma linha própria no menu lateral.

## Detalhes técnicos

- `src/lib/internal-modules.ts`:
  - remover os itens `armazem` e `pedidos` do catálogo interno;
  - marcar os itens de ferramenta (`consulta-ncm`, `base-ncm`, `aliquotas`, `reducao-base`, `proposta-servico`, `viabilidade`, `rescisao`) com `parent: "ferramentas"`;
  - corrigir os caminhos divergentes: `rescisao` → `/app/ferramentas/rescisao`, `base-ncm` → `/app/ferramentas/consulta-ncm/base` (são as rotas registradas em `App.tsx`).
- `src/components/app/AppLayout.tsx`: o menu lateral filtra itens com `parent`, exibindo só os módulos de topo.
- `src/pages/app/Ferramentas.tsx`: os cards passam a ser montados a partir dos submódulos de Ferramentas retornados por `useInternalModules`, mantendo título/descrição/ícone atuais e acrescentando o card de Base de dados NCM.
- `src/App.tsx`: remover as rotas internas `/app/armazem` e `/app/pedidos` (as versões `/cliente/...` permanecem).
- `src/components/app/ModulosInternosSelector.tsx`: continua listando as ferramentas para habilitar, apenas sem `armazem`/`pedidos`.
- Sem alterações de banco de dados.
