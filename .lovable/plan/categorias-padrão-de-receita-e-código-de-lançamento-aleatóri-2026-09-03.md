# Categorias padrão de receita e código de lançamento aleatório

## Objetivo

Quando uma venda gera receita no financeiro, o sistema deve classificar automaticamente:

- Venda de serviço → categoria padrão **Receita de Serviço**
- Venda de mercadoria → categoria padrão **Receita de Venda**

E o código do lançamento passa a ser um **código aleatório único**, gerado pelo sistema, deixando de ser o "código do extrato".

## Situação atual (verificada)

- `financial_categories` já tem categorias globais (sem empresa) do tipo receita: "Serviços", "Vendas", "Investimentos", "Outras Receitas". Não existe marcação de "categoria do sistema" nem identificador estável — só o nome.
- O lançamento criado a partir da venda (`src/lib/sales-to-financeiro.ts`) **não preenche `categoria_id`**.
- O código do lançamento hoje é gravado em `company_financial_transactions.codigo_extrato`, gerado em `src/lib/financial-codes.ts` no formato sequencial `LC-AAAAMM-0001`, único apenas dentro do mês.

## O que será feito

### 1. Categorias padrão do sistema

Migração no banco:

- Novas colunas em `financial_categories`: `slug` (identificador estável) e `is_system` (marca categoria padrão).
- Marcar/renomear as globais existentes de receita e garantir os dois padrões:
  - `receita_servico` — "Receita de Serviço"
  - `receita_venda` — "Receita de Venda"
- As categorias existentes "Serviços" e "Vendas" recebem esses slugs (nada é duplicado).
- Índice único por empresa + slug, para a empresa poder ter a própria versão sem conflito.

Comportamento: o nome, ícone, cor e conta contábil vinculada continuam **editáveis** pelo cliente. `is_system` só impede exclusão (a categoria pode ser desativada).

### 2. Classificação automática da receita

- `createReceitaFromSale` passa a receber o tipo da venda (serviço ou mercadoria) e resolve o `categoria_id`:
  1. procura a categoria da empresa com o slug correspondente;
  2. se não houver, usa a categoria global do sistema.
- `useLavaJato` (venda de serviço) envia serviço; o fluxo de venda de mercadoria envia mercadoria.
- Vendas mistas seguem a natureza predominante da venda (`is_service_sale`).

### 3. Código de lançamento aleatório e único

- Novo gerador: código aleatório no formato `LC-XXXXXXXX` (letras/números, sem caracteres ambíguos), verificado contra os códigos já usados na empresa antes de gravar, com nova tentativa em caso de colisão.
- Passa a ser único **por empresa** (não mais só dentro do mês); índice único no banco garante isso.
- Todo lançamento criado por venda já nasce com código.
- Lançamentos manuais/importados: se o usuário informar um código, ele é respeitado (com desduplicação); se não informar, recebe o código aleatório.
- Rótulos na tela de Transações passam de "Código do extrato" para "Código do Lançamento" (coluna, filtro, formulário, detalhes e modelo de importação).

## Detalhes técnicos

- Migração: `ALTER TABLE public.financial_categories ADD COLUMN slug text, ADD COLUMN is_system boolean default false`; atualização das linhas globais; índice único `(coalesce(company_id,'00000000-...'::uuid), slug)`; índice único `(company_id, codigo_extrato)` em `company_financial_transactions` (após checar/ajustar duplicidades existentes).
- `src/lib/financial-codes.ts`: substituir `nextAutoCode` sequencial por `randomLaunchCode()` + verificação de unicidade por empresa; manter `resolveCodeForMonth`/`resolveCodeAsync` como fachada para não quebrar chamadas atuais.
- `src/lib/sales-to-financeiro.ts`: novo parâmetro `natureza: "servico" | "mercadoria"`, resolução de `categoria_id` por slug e preenchimento de `codigo_extrato`.
- `src/hooks/useLavaJato.ts` e o fluxo de venda de mercadoria: passar a natureza.
- `src/components/app/financeiro/TransacoesTab.tsx`, `TransacoesImportDialog.tsx`, `transacoesImportTemplate.ts`: apenas rótulos e texto de ajuda.
- Backfill: lançamentos de venda já existentes sem categoria recebem a categoria padrão conforme a venda; lançamentos sem código recebem código aleatório.
