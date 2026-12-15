# Central de Ajuda (Suporte) + Primeiro Tutorial: Anexos de Impostos e Relatórios no DP

Transformar a página "Manual do Sistema" (hoje só cartões estáticos sem conteúdo) numa Central de Ajuda de verdade: busca, categorias e tutoriais passo a passo com as capturas de tela reais do sistema. O primeiro tutorial é o do Departamento Pessoal.

## O que o usuário vai ver

**Central de Ajuda (`/app/manual`)**
- Cabeçalho com campo de busca grande ("Buscar tutorial, ex: anexar imposto DP"), que filtra por título, descrição, categoria, palavras-chave e até pelo texto dos passos.
- Filtro por categoria (DP, Fiscal, Contábil, Financeiro, Estoque/PDV, Configurações) em chips.
- Grade de cartões de tutorial: ícone, categoria, título, resumo, tempo estimado de leitura e nº de passos.
- Estado vazio amigável ("Nenhum tutorial encontrado") e um bloco "Não encontrou? Fale com o suporte".
- Categorias sem tutorial ainda aparecem com o selo "Em breve", já que os tutoriais serão adicionados aos poucos.

**Página do tutorial (`/app/manual/:slug`)**
- Botão voltar, título, categoria, tempo de leitura.
- Índice lateral (sticky) com os passos, clicável.
- Passos numerados: título, texto explicativo, dicas/avisos em destaque e a imagem do passo (clicável para ampliar em tela cheia).
- Navegação "Passo anterior / próximo" e bloco final "Isso resolveu sua dúvida?".

**Primeiro tutorial — "Anexar impostos e relatórios no DP"** (5 passos, com as imagens enviadas):
1. Acessar o módulo DP (pelo menu lateral ou pelo cartão DP no início).
2. Abrir a aba Rotinas.
3. Selecionar a empresa.
4. Escolher a competência e abrir a aba Tarefas.
5. Anexar o arquivo em cada tarefa (Folha, Recibos, FGTS, INSS, IRRF, Relatório FGTS, Relatório INSS), visualizar, baixar, remover e usar "Baixar tudo (ZIP)".
6. Quando não houver imposto na competência: usar o botão "Sem imposto" para concluir a tarefa (e como desfazer).
   Inclui aviso de que INSS, FGTS e IRRF anexados aparecem automaticamente em Impostos na área do cliente.

## Detalhes técnicos

- Imagens dos passos: registradas via `lovable-assets create` a partir de `/mnt/user-uploads/` (ponteiros `.asset.json` em `src/assets/tutoriais/`), sem copiar binários para o repositório.
- Conteúdo dos tutoriais em `src/data/tutorials.ts` — tipos `Tutorial`/`TutorialStep` (slug, categoria, título, resumo, keywords, ícone, passos com `title`, `body`, `tip`, `warning`, `image`). Adicionar um tutorial novo passa a ser só acrescentar um objeto nesse arquivo.
- `src/pages/ManualSistema.tsx` reescrita como Central de Ajuda (busca + filtro por categoria, `useMemo` sobre o catálogo).
- Nova página `src/pages/app/TutorialDetalhe.tsx` e rota `manual/:slug` dentro das áreas já existentes que registram `manual` em `src/App.tsx` (interna, cliente e rota pública `/manual`), mantendo o mesmo padrão de rota atual.
- Componentes novos em `src/components/manual/`: `TutorialCard`, `TutorialStepBlock`, `TutorialSearch`, com tokens semânticos do design system (nada de cores fixas).
- Item de menu lateral: renomear "Manual" para "Ajuda / Suporte" mantendo o mesmo caminho.
- Sem mudanças de banco de dados: o catálogo fica em código (mais rápido e versionado). Se depois quiser que a equipe edite tutoriais pela interface, dá para migrar para uma tabela no Supabase num segundo momento.
