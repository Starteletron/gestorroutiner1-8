# Categorização automática, códigos de lançamento e limpeza dos filtros do Financeiro

## O que foi verificado

Consultando os lançamentos da empresa de teste:

- `Lava-Jato — Ordem LAV-000001` (02:17): categoria "Receita de Serviço" e código `LC-17FACBAF` corretos.
- `Lava-Jato LAV-000002` (02:35): categoria e código **nulos**.

As categorias padrão `receita_servico` e `receita_venda` existem (globais, `is_system`), e não há gatilho no banco que crie o lançamento. Ou seja: a categorização e o código hoje são calculados **no navegador**, no momento da venda. Quando a venda é feita pelo app do Lava-Jato (celular, com bundle em cache ou sessão com leitura restrita das categorias), o lançamento entra sem categoria e sem código. A correção precisa sair do frontend e ir para o banco.

## O que será feito

### 1. Categorização e código automáticos no banco (garantia definitiva)

Um gatilho `BEFORE INSERT/UPDATE` em `company_financial_transactions`:

- Se o **código do lançamento** vier vazio, gera um código aleatório `LC-XXXXXXXX` (alfabeto sem caracteres ambíguos), repetindo até não colidir com nenhum código da mesma empresa. Todo lançamento passa a ter código, venha de onde vier (app, PDV, importação, integrações).
- Se a **categoria** vier vazia e a origem for de venda:
  - origem de serviço → "Receita de Serviço";
  - origem de mercadoria → "Receita de Venda";
  - prioriza a versão da categoria da própria empresa (caso ela tenha editado) e cai para a global do sistema.
- Backfill dos lançamentos já existentes que estão sem código e/ou sem categoria (inclui o LAV-000002 da tela).

As categorias continuam editáveis pelo cliente; o gatilho só preenche quando o campo está vazio.

### 2. Correção das listas suspensas dos filtros

Na barra de filtros de Lançamentos (Todos / Pago / Todas Categorias / Todos Docs / Colunas):

- Largura adequada com texto truncado por reticências reais (hoje "Aplicação Financeir" e "Devolução Recebid" ficam cortados no meio), com o nome completo no tooltip.
- Rolagem correta e altura máxima consistente, sem o indicador de seta sobreposto ao último item.
- Fundo sólido e contraste corrigidos no modo escuro (item ativo, hover e checkmark), alinhados ao restante da tela.
- Mesmo ajuste aplicado nos demais menus da mesma barra para ficarem uniformes.

### 3. Remoção da "Prestação de Contas"

Retirada da interface do Financeiro (área interna e área do cliente):

- card/indicador "Prestação de Contas" no topo;
- opção "Prestação de Contas" no seletor de tipo de lançamento;
- coluna "Prest. Contas" da tabela e sua opção no menu de Colunas;
- aba/filtro "Prest. Contas";
- ação "Realizar Prestação de Contas" e o painel lateral correspondente;
- rótulo na exportação.

Os dados históricos permanecem no banco (nada é apagado); apenas deixam de ser exibidos como fluxo próprio. Uma nova forma de prestação de contas será planejada depois.

## Detalhes técnicos

- Migração: função `public.gen_launch_code(company_id)` + gatilho `set_financial_transaction_defaults` em `company_financial_transactions` (`SECURITY DEFINER`, `search_path = public`), aproveitando o índice único de código por empresa; `UPDATE` de backfill.
- `src/lib/sales-to-financeiro.ts` e `src/lib/financial-codes.ts` continuam funcionando como estão (o gatilho é a rede de segurança).
- Arquivos de UI: `src/components/app/financeiro/TransacoesTab.tsx` (filtros, colunas, cards, sheet), `src/components/cliente/ClientFinancialTransactionsView.tsx` e `src/components/app/financeiro/FinanceiroDashboardComplete.tsx` (indicador).
