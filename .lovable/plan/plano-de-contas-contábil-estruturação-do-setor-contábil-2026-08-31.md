# Plano de Contas Contábil — estruturação do setor contábil

Criar, dentro do módulo **Contábil**, uma nova aba **Plano de Contas** onde o escritório monta o plano de contas de cada empresa, vincula o financeiro (categorias, bancos, centros de custo) e o imobilizado vindo das compras, e gera uma planilha completa.

## 1. Base de dados

Três novas tabelas:

- **chart_account_templates** — modelos mestres do escritório (nome, descrição, padrão sim/não).
- **chart_account_template_items** — as contas do modelo (código, descrição, natureza, tipo, conta pai, grupo).
- **chart_accounts** — o plano de contas de cada empresa, com:
  - `codigo` (ex.: 1.2.3.01.001), `descricao`, `nivel`, `conta_pai_id`
  - `tipo`: sintética (agrupa) ou analítica (recebe lançamento)
  - `natureza`: devedora / credora
  - `grupo`: ativo, passivo, patrimônio líquido, receita, despesa, custo, resultado
  - `subgrupo` livre (ex.: imobilizado, circulante)
  - `aceita_imobilizado` (marca as contas usadas por bens do imobilizado)
  - `ativo`, observações, auditoria (quem criou/alterou)
  - código único por empresa

Vínculos (colunas novas `chart_account_id`, opcionais, sem quebrar nada existente):
- `financial_categories` → conta de receita/despesa
- `company_bank_accounts` → conta do banco no ativo
- `cost_centers` → conta de agrupamento
- `fixed_assets` → conta do bem no imobilizado, mais `chart_account_depreciacao_id` para a conta de depreciação

Regras de acesso: usuários internos do escritório e administradores do cliente enxergam e editam o plano da empresa; os modelos mestres ficam restritos aos usuários internos. Nenhum dado antigo é alterado.

O modelo padrão brasileiro (Ativo, Passivo, Patrimônio Líquido, Receitas, Custos, Despesas, com as subcontas mais usadas, incluindo o bloco de Imobilizado) é criado já preenchido como modelo do escritório.

## 2. Nova aba "Plano de Contas" no Contábil

Estrutura da tela:

- Seletor de empresa (mesmo padrão das outras abas do Contábil).
- **Árvore de contas** hierárquica, com expandir/recolher, busca por código ou descrição, filtro por grupo e por ativas/inativas.
- Botões: **Nova conta**, **Aplicar modelo do escritório**, **Importar planilha**, **Exportar planilha**.
- Criar/editar conta em diálogo central (padrão flat já usado no sistema): código, descrição, conta pai, tipo, natureza, grupo, aceita imobilizado, ativo, observações. Sugestão automática do próximo código dentro da conta pai.
- Bloqueios de segurança: conta sintética com filhos não pode virar analítica; conta com vínculo ou movimento não é excluída, só inativada.

Sub-aba **Modelos do escritório**: lista de modelos mestres, edição das contas do modelo e ação "Aplicar nesta empresa" (copia o modelo para a empresa, sem duplicar códigos já existentes).

Sub-aba **Vínculos**: três listas lado a lado — Categorias financeiras, Contas bancárias e Centros de custo — cada linha com um seletor da conta contábil (apenas analíticas). Indicador de quantos itens ainda estão sem conta vinculada.

Importação de planilha: modelo .xlsx para download, upload com pré-visualização, validação de códigos/pais duplicados e relatório de erros por linha antes de gravar.

## 3. Imobilizado das compras

- No cadastro de conta, a marcação **aceita imobilizado** define quais contas aparecem para bens.
- Em **Configuração** do plano, definir a conta padrão de imobilizado e a de depreciação da empresa.
- Quando um item de compra é classificado como *Ativo imobilizado* e gera o registro em bens, o sistema grava automaticamente a conta contábil: primeiro a conta vinculada à categoria financeira do item, senão a conta padrão de imobilizado da empresa.
- Na aba do plano, uma seção **Imobilizado** lista os bens agrupados por conta contábil, com valor total por conta e possibilidade de reclassificar um bem para outra conta.
- Bens já existentes sem conta ficam em "Sem conta contábil", com ação em lote para classificá-los.

## 4. Planilha gerada (.xlsx)

Um único arquivo com três abas, usando o mesmo gerador de planilhas já existente no sistema:

1. **Plano de Contas** — código, descrição, nível, grupo, subgrupo, tipo, natureza, conta pai, situação, vínculos (categorias, bancos, centros de custo).
2. **Saldos do período** — filtro de competência inicial/final; por conta analítica: débitos, créditos, movimento e saldo, calculados a partir dos lançamentos financeiros da empresa pelas categorias/bancos vinculados. Contas sintéticas totalizam os filhos.
3. **Imobilizado** — bens por conta contábil: descrição, data de aquisição, fornecedor, nota, quantidade, valor unitário, valor total, centro de custo, conta contábil e conta de depreciação.

Cabeçalho com nome da empresa, CNPJ, período e data de emissão.

## Detalhes técnicos

- Migração Supabase com as três tabelas, GRANTs, RLS (`is_internal_user`, `can_access_company`, `is_client_admin_of_company`), trigger de `updated_at` e seed do modelo padrão.
- Novos arquivos: `src/components/app/contabil/PlanoContasTab.tsx`, `ChartAccountDialog.tsx`, `ChartAccountTree.tsx`, `ChartTemplatesPanel.tsx`, `ChartLinksPanel.tsx`, `ChartImobilizadoPanel.tsx`, `ChartImportDialog.tsx`, hook `useChartAccounts.ts` e `src/lib/chart-accounts-xlsx.ts` (exceljs, igual ao `quote-xlsx.ts`).
- Nova aba registrada em `src/pages/app/Contabil.tsx` (`ReorderableTabsList`).
- Ajuste no fluxo de criação de bens (analisador de NF-e / compras) para preencher `chart_account_id`.

## Fora deste primeiro passo

Lançamentos contábeis em partidas dobradas (razão/diário), balancete oficial e SPED Contábil — a estrutura já fica preparada, mas serão etapas seguintes.
