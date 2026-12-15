# Competência no DP (e Contábil) funcionando como no Fiscal

## O que foi verificado

Consultei as tarefas do DP no banco. A troca de competência até dispara nova busca, mas nada aparece na tela por dois motivos concretos:

1. **Títulos antigos não batem com os nomes novos.** Em 08/2026 as tarefas gravadas são `Funcionários`, `INSS Patronal`, `FGTS`, `Recibos`, `Relatório FGTS`, `Relatório INSS` — todas concluídas e com anexo. A tela hoje procura por `Folha de Pagamento` e `INSS` (nomes renomeados). Como a associação é feita pelo texto do título, voltar para agosto mostra tudo pendente e sem anexo.
2. **Tarefas geradas automaticamente usam outro padrão de título.** Em 09, 10 e 11/2026 existem tarefas criadas pelo gerador de competências com título `Nome da tarefa - Razão Social`. Esse formato nunca casa com o rótulo da tela, então essas competências aparecem vazias mesmo tendo registro.

Ou seja: o problema não é o seletor, é o vínculo frágil por texto. Só o mês em que você trabalhou "na mão" funciona, porque as linhas foram criadas com o título exato.

## O que muda

### DP
- O casamento de tarefa deixa de ser só por texto exato: passa a reconhecer também
  - os nomes antigos (Funcionários → Folha de Pagamento, INSS Patronal → INSS, Encargos Sociais (INSS/FGTS) → Relatório FGTS, eSocial - Eventos Periódicos → Relatório INSS);
  - o formato `Título - Razão Social` gerado automaticamente.
  Assim qualquer competência passada abre com seus anexos e status corretos.
- Quando a tarefa for atualizada (marcar/anexar), o sistema grava/atualiza a linha já existente (mesmo com título antigo) em vez de criar uma duplicada.
- Barra superior de competência no padrão do Fiscal: setas de mês anterior/próximo além do seletor, e a competência escolhida fica memorizada ao sair e voltar da empresa.
- Se o mês escolhido ainda não existir na lista de competências, ele é criado na hora (mesma lógica da criação automática mensal), para não haver mês "inacessível".
- A competência selecionada passa a valer também para o dashboard do DP, a aba Análise de Recibos, o download em ZIP e o caminho do Drive (hoje parte já usa, fica uniformizado).

### Contábil
- Mesmo padrão de barra de competência (setas + seletor + memória da escolha) e mesma criação sob demanda do mês, para as rotinas contábeis seguirem a competência escolhida em todas as abas.

## Detalhes técnicos

- `src/lib/competenceTasks.ts` (novo): `normalizeTaskTitle()`, mapa de títulos legados e `findTaskByLabel(tasks, label, razaoSocial)` — usados por leitura e escrita.
- `src/pages/app/DP.tsx`: `isTaskCompleted`, `getTaskFileInfo`, `getAllAttachments`, `toggleTaskMutation`, `uploadFile`/remoção e `handleSemImposto` passam a localizar a linha via `findTaskByLabel`; o insert só ocorre quando nada é encontrado.
- `src/hooks/useCompetenceSelector.ts` (novo): lista de competências, navegação mês a mês, criação sob demanda (`competences.insert` com fallback em conflito) e persistência via `usePersistentFilter`.
- `src/components/app/CompetenceNavigator.tsx` (novo): setas + `Select`, reutilizado em `DP.tsx` e `Contabil.tsx`.
- `Contabil.tsx`: substitui o `Select` atual pelo componente compartilhado, mantendo `selectedCompetenceId`/`competencia` já propagados para as abas.
- Sem mudança de estrutura no banco.
