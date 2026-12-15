# Melhorar o formulário de Novo Lançamento (Financeiro do cliente)

O formulário atual (Financeiro → Transações → Novo Lançamento) é uma janela muito alta, com cabeçalho grande, campos soltos em blocos de tamanhos diferentes, botão Salvar fora da área visível em telas menores e sem alguns campos que já existem no resto do sistema.

## O que muda

**Estrutura da janela**
- Cabeçalho compacto (título + tipo do lançamento) fixo no topo.
- Corpo com rolagem própria, altura máxima de ~85% da tela.
- Rodapé fixo com "Cancelar" e "Salvar Lançamento" sempre visíveis, com estado de carregamento durante o salvamento.

**Organização dos campos em seções claras**
1. Dados principais: descrição, valor, data, status.
2. Classificação: categoria contábil, centro de custo, banco/conta, colaborador vinculado.
3. Referências (recolhível, fechada por padrão): código do extrato, nº nota fiscal, proc. inicial, proc. final, status da nota (receita).
4. Documentos e comprovantes: área de arrastar-e-soltar mais enxuta, lista de anexos, marcadores "Aguardando Nota Fiscal" / "Sem documento fiscal".

**Melhorias de uso**
- Seletor de tipo (Receita / Despesa / Prest. Contas) com cores coerentes também no tema escuro.
- Campo de valor com máscara em Real (digitação numérica, formatação automática) e atalhos de data (hoje / ontem / primeiro do mês).
- Validação antes de salvar: descrição e valor obrigatórios, com mensagem no próprio campo em vez de só toast.
- Centro de custo adicionado ao lançamento, usando o mesmo componente já existente na área contábil, salvo em `cost_center_id`.
- Contraste corrigido no tema escuro (rótulos e placeholders hoje aparecem apagados) e layout de 1 coluna no celular.

## Detalhes técnicos

- Arquivo: `src/components/app/financeiro/TransacoesTab.tsx` (o mesmo componente é usado em `ClienteFinanceiro.tsx` e `Financeiro.tsx`, então a melhoria vale para cliente e contabilidade).
- O bloco do diálogo (~linhas 2764–3110) é extraído para um novo componente `src/components/app/financeiro/TransactionFormDialog.tsx`, recebendo `formData`, `setFormData`, listas (categorias, bancos, colaboradores) e `handleSubmit` por props — sem mudar a lógica de mutação, upload de anexos ou edição.
- Centro de custo reutiliza `CostCenterSelect` e a coluna já existente `company_financial_transactions.cost_center_id` (nenhuma migração necessária).
- Sem alterações em regras de negócio, filtros, tabela ou exportações.
