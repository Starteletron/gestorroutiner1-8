# Central de Ajuda editável (criar tutoriais pelo sistema)

Hoje os tutoriais são fixos no código (`src/data/tutorials.ts`) e só mudam com desenvolvimento. A ideia é permitir que a equipe interna da contabilidade, autorizada pelo admin, crie e publique tutoriais direto pelo sistema, com imagens.

## O que será construído

1. **Banco de dados**
   - Tabela `help_articles`: título, resumo, categoria, palavras-chave, tempo de leitura, status (rascunho/publicado), visibilidade (interno / cliente / ambos), slug automático, autor e datas.
   - Tabela `help_article_steps`: passos do tutorial (ordem, título, texto, tópicos, dica, aviso, imagem e legenda da imagem).
   - Tabela `help_editors`: quem, além dos sócios/admins, pode criar e editar tutoriais — o admin libera pelo próprio sistema.
   - Regras de acesso: qualquer usuário logado lê tutoriais publicados conforme a visibilidade; apenas admins e editores autorizados criam, editam, despublicam ou excluem.

2. **Armazenamento das imagens**
   - Bucket público `help-tutorials` para as imagens dos passos, com upload direto pelo editor (envio de arquivo ou colar imagem).

3. **Editor de tutoriais (nova tela)**
   - Botão "Criar tutorial" visível apenas para quem tem permissão, dentro da Central de Ajuda.
   - Formulário com: título, resumo, categoria, palavras-chave, visibilidade e status.
   - Passos dinâmicos: adicionar, remover e reordenar; cada passo com texto, tópicos, dica, aviso e imagem com legenda.
   - Pré-visualização usando exatamente o mesmo layout da página de tutorial já existente.
   - Salvar como rascunho ou publicar; edição e exclusão dos tutoriais já criados.

4. **Central de Ajuda (integração)**
   - A listagem passa a combinar os tutoriais fixos do código com os criados no banco, mantendo busca, filtros por categoria e contadores.
   - A página de detalhe abre tanto tutoriais do código quanto do banco (busca pelo slug).
   - Tutoriais em rascunho aparecem só para editores, com selo "Rascunho".

5. **Administração de permissões**
   - Tela simples (dentro da Central de Ajuda, para admin) para conceder ou remover a permissão de "editor de ajuda" para colaboradores internos.

## Detalhes técnicos

- Migração Supabase com `GRANT` + RLS nas três tabelas; função `can_edit_help()` (security definer) verificando `socio_admin`/`super_admin` via `has_role` ou presença em `help_editors`.
- Bucket `help-tutorials` público, com políticas de escrita restritas a editores.
- Novo hook `src/hooks/useHelpArticles.ts` (React Query) para listar/criar/atualizar/excluir.
- `src/data/tutorials.ts` ganha um tipo compartilhado; um adaptador converte a linha do banco no mesmo formato `Tutorial`, reaproveitando `TutorialCard` e `TutorialStepBlock`.
- Novos arquivos: `src/pages/app/TutorialEditor.tsx` e `src/components/manual/HelpEditorsDialog.tsx`; rotas internas `/app/manual/novo` e `/app/manual/:slug/editar`.
- `src/pages/ManualSistema.tsx` e `src/pages/app/TutorialDetalhe.tsx` passam a mesclar as duas fontes.
