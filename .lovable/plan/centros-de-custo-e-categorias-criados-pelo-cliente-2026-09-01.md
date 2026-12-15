# Centros de custo e categorias criados pelo cliente

Hoje os centros de custo só podem ser criados na área da contabilidade (Contábil > Plano de Contas > Centros de Custo). A tabela já é por empresa e o cliente já tem permissão de leitura/escrita nela — falta apenas a tela no lado do cliente.

## O que será feito

### 1. Nova área "Configurações" dentro do Financeiro do cliente
Na aba **Configurações** do módulo Financeiro do cliente (que hoje só tem contas bancárias), a tela passa a ter sub-abas:

- **Contas bancárias** (o que já existe hoje)
- **Centros de custo** (novo)
- **Categorias financeiras** (novo)

### 2. Centros de custo (área do cliente)
- Listar, criar, renomear, ativar/inativar e excluir centros de custo da empresa selecionada.
- Busca por nome/código e botão para criar os centros padrão de uma vez.
- Excluir só é permitido quando o centro não está em uso; caso contrário o sistema sugere inativar.
- Tudo gravado na mesma tabela usada pela contabilidade, então **aparece imediatamente em Contábil > Plano de Contas > Centros de Custo, exatamente como o cliente criou**.
- O vínculo com a conta contábil continua sendo feito pela contabilidade (o cliente não vê plano de contas), mas a contabilidade passa a ver quem criou e quando.

### 3. Categorias financeiras (área do cliente)
As categorias hoje são globais e só a equipe interna pode criar. Serão passadas a ser por empresa:
- O cliente cria/edita/exclui as categorias da própria empresa (nome, tipo receita/despesa, cor, ícone).
- As categorias globais existentes continuam visíveis para todos; as criadas pelo cliente ficam visíveis apenas para a empresa dele e para a contabilidade que atende essa empresa.
- Onde hoje se escolhe categoria (lançamentos, despesas, regras de categorização, importação de notas), a lista passa a mostrar globais + as da empresa.

## Detalhes técnicos

- **Banco:** adicionar `company_id` (nullable = global) em `financial_categories`; novas políticas permitindo que membros da empresa criem/editem/excluam apenas as linhas com o próprio `company_id`, mantendo o acesso interno atual e a leitura das globais. `cost_centers` não precisa de mudança de schema nem de política (`can_access_company` já cobre).
- **Frontend:**
  - Novo `src/components/cliente/financeiro/CentrosCustoClienteTab.tsx` (reaproveitando a lógica de `CentrosCustoTab.tsx`, sem a coluna de conta contábil).
  - Novo `src/components/cliente/financeiro/CategoriasFinanceirasTab.tsx`.
  - `ConfiguracoesContasTab.tsx` (usado em `ClienteFinanceiro.tsx`) passa a envolver as três sub-abas.
  - Ajustar as consultas de categorias existentes para filtrar `company_id is null or company_id = <empresa>`.
- `CENTROS_CUSTO_PADRAO` de `src/lib/purchase-classification.ts` é reutilizado no botão de centros padrão.
