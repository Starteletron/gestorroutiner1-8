# Financeiro do Cliente — aba Produção: correção de bugs e nova planilha de importação

A aba **Produção** (Financeiro do cliente) usa `TransacoesTab` e o diálogo `TransacoesImportDialog`. A análise do código confirmou vários problemas reais na importação. O plano corrige esses bugs e substitui o modelo de planilha por um arquivo com listas suspensas alimentadas pelos dados reais da empresa.

## Bugs confirmados hoje na importação

1. **Categoria é ignorada.** A coluna `categoria` é lida e mostrada na pré-visualização, mas não entra no `insert` — todo lançamento importado fica sem categoria.
2. **Detecção de duplicidade não funciona.** A lista de códigos de extrato já existentes é carregada e nunca usada; em vez de avisar, o import renomeia o código para "CÓDIGO (2)" e cria lançamento duplicado.
3. **Competência errada.** Todo lançamento entra na competência da tela, mesmo com data de vencimento de outro mês (o formulário manual calcula pela data).
4. **Valores em formato americano viram valores errados.** "1500.00" é convertido para 150000.
5. **Campos do sistema não existem na planilha:** centro de custo, conta bancária, categoria (por id), status (pago/pendente), data de pagamento, colaborador/vendedor, número da nota, "sem documento fiscal".
6. **Modelo sem validação.** O modelo é um xlsx simples, digitado à mão, sem listas — permite categorias/centros inexistentes.
7. Outros: linha duplicada morta no parser, "selecionar todos" marcado quando não há linhas, um `insert` + consulta por linha (lento em arquivos grandes), erro de leitura de arquivo não capturado, e o arquivo órfão `TransacoesTab.tsx_FIXED.tsx` no repositório.

## O que será feito

### 1. Novo modelo de planilha com listas suspensas
Gerar o modelo com ExcelJS (já disponível no projeto), com uma aba **Lançamentos** e uma aba **Listas** (oculta) preenchida em tempo real com os dados da empresa selecionada:

- Tipo: Receita / Despesa
- Status: Pago / Pendente
- Categoria: categorias financeiras da empresa + globais
- Centro de custo: centros cadastrados pela empresa
- Conta bancária: contas ativas da empresa
- Colaborador/vendedor: membros ativos da empresa
- Sim/Não para "sem documento fiscal"

Cada coluna correspondente recebe validação de dados (dropdown) nas primeiras 500 linhas, além de cabeçalhos formatados, largura de coluna, formato de data e formato monetário, e uma aba **Instruções** curta. Se a empresa ainda não tiver categorias ou centros cadastrados, o modelo indica isso e a coluna fica livre.

### 2. Importação alinhada ao formulário manual
- Resolver nome → id para categoria, centro de custo, conta bancária e colaborador (comparação sem acento/caixa); nome não encontrado vira erro na linha, não um valor silenciosamente perdido.
- Persistir `categoria_id`, `cost_center_id`, `bank_account_id`, `member_id`, `status`, `data_pagamento`, `numero_nota`, `sem_documento_fiscal`.
- Competência calculada pela data de vencimento de cada linha (igual ao formulário manual).
- Aceitar valores em formato brasileiro e americano; datas dd/mm/aaaa, aaaa-mm-dd e serial do Excel.
- Marcar duplicados: código de extrato já existente no banco ou repetido dentro do próprio arquivo aparece como "duplicado" e vem desmarcado, com opção explícita de importar assim mesmo (sem renomear automaticamente).
- Inserção em lote (blocos), com relatório final de sucessos, ignorados e erros por linha (número da linha da planilha).

### 3. Ajustes de interface e limpeza
- Pré-visualização com colunas de categoria, centro de custo e status, e contagem correta de válidos/duplicados/erros.
- Corrigir o "selecionar todos", tratar falha de leitura do arquivo e remover o código morto do parser.
- Remover o arquivo órfão `TransacoesTab.tsx_FIXED.tsx`.

## Detalhes técnicos

- Arquivos: `src/components/app/financeiro/TransacoesImportDialog.tsx` (reescrita), novo `src/components/app/financeiro/transacoesImportTemplate.ts` (geração ExcelJS + listas), pequenos ajustes em `TransacoesTab.tsx` (passar `companyId` já é feito; nada muda nas regras de negócio existentes).
- Fontes das listas: `financial_categories` (da empresa + globais), `cost_centers`, `company_bank_accounts` (ativas), `company_members` (ativos).
- Inserções continuam em `company_financial_transactions` com `origem: "manual"`; nenhuma migração de banco é necessária.
