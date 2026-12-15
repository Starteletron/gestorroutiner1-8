# Vínculos do Plano de Contas mais dinâmicos

Hoje, na aba **Vínculos**, cada linha (categoria financeira, conta bancária, centro de custo) e cada bem do imobilizado usam uma lista suspensa simples com todas as contas analíticas. Com um plano de contas grande fica inviável achar a conta certa. A mudança troca isso por um seletor com busca e adiciona ferramentas de produtividade na tela.

## 1. Seletor de conta com busca

Novo componente de seleção (padrão combobox já usado no sistema, tipo o seletor de modelos do armazém):

- Campo clicável que abre uma caixa com **busca por código, descrição ou subgrupo** (aceita vários termos, ignora acentos).
- Resultados mostram `código — descrição` com o grupo em letra menor; contas de imobilizado ganham selo.
- Opção "Sem vínculo" sempre no topo para desfazer o vínculo.
- Rolagem virtualizada simples (limite de resultados exibidos) para não travar com centenas de contas.
- Atalho "Criar nova conta" dentro da busca quando nada é encontrado: abre o diálogo de conta já preenchido com a descrição digitada e, ao salvar, vincula automaticamente ao item.

Esse seletor substitui o `Select` atual nos quatro pontos: categorias, bancos, centros de custo, e nas duas colunas do imobilizado (conta do bem e conta de depreciação).

## 2. Tela de vínculos mais prática

- **Busca única no topo** da aba, filtrando os itens (categoria/banco/centro) pelo nome.
- **Filtro de situação**: Todos / Somente sem vínculo / Somente vinculados.
- **Indicador de progresso** por bloco: "12 de 30 vinculados", com barra simples.
- **Aplicar em lote**: selecionar várias linhas por caixa de seleção e definir a mesma conta contábil de uma vez.
- **Sugestão automática**: botão "Sugerir vínculos" que compara o nome do item com a descrição das contas analíticas (correspondência por palavras) e pré-preenche apenas os itens ainda sem vínculo, mostrando o que foi sugerido antes de gravar.
- Feedback imediato ao vincular (marca de salvo na linha) em vez de só um aviso.

## 3. Comportamento mantido

- Gravação continua direta nas colunas `chart_account_id` (e `chart_account_depreciacao_id` no imobilizado) das tabelas existentes.
- Nenhuma mudança de banco de dados.
- A planilha gerada continua exatamente igual.

## Detalhes técnicos

- Novo `src/components/app/contabil/ChartAccountCombobox.tsx` usando `Popover` + `Command` (cmdk), com normalização de acentos e limite de itens renderizados.
- `PlanoContasTab.tsx`: extrair a aba Vínculos para `ChartLinksPanel.tsx` (busca, filtro, progresso, seleção em lote, sugestão) e reusar o combobox também na aba Imobilizado.
- Vínculo em lote via `update ... in ('id1','id2')` por tabela; invalidação de `["chart-links", companyId]`.
- Sugestão automática puramente no cliente (sem IA): pontuação por palavras em comum entre nome do item e descrição/subgrupo da conta, aplicando só acima de um limiar.
