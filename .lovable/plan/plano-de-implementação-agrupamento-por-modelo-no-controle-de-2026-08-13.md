# Plano de Implementação - Agrupamento por Modelo no Controle de SN

Este plano visa melhorar a visualização e gestão dos Números de Série (SN) avulsos, agrupando-os por modelo e aprimorando o processo de importação e dashboard.

## Alterações Propostas

### 1. Interface e Estrutura de Dados
- Atualizar a interface `SerialRow` em `StandaloneSerialsTab.tsx` para incluir `product_model_name`.
- Modificar a consulta principal em `StandaloneSerialsTab.tsx` para buscar o nome do modelo a partir da tabela `product_models` (via `product_id`).

### 2. Agrupamento na Listagem
- Implementar a lógica de agrupamento (GroupBy) na listagem de SNs.
- Criar um estado para controlar quais modelos estão "expandidos".
- Exibir linhas de cabeçalho para cada modelo com contadores (Total, Disponível, etc.).
- Permitir clicar no cabeçalho do modelo para expandir/recolher os SNs pertencentes a ele.

### 3. Melhoria na Importação (`StandaloneSerialsImportDialog.tsx`)
- Garantir que a coluna "modelo" na planilha seja corretamente mapeada para o `product_id` do modelo correspondente.
- Validar se o modelo existe antes de processar a linha.

### 4. Dashboard e Filtros
- Adicionar um filtro rápido para selecionar modelos específicos.
- Melhorar os cards de resumo para refletir o total de modelos ativos.

## Detalhes Técnicos
- Utilizar `useMemo` para agrupar os dados e evitar re-renderizações desnecessárias.
- Manter compatibilidade com SNs sem modelo vinculado (agrupá-los sob "Sem Modelo").
- Garantir que a deleção em massa continue funcionando dentro do contexto de agrupamento.

---
**Observação:** O usuário solicitou que ao clicar abra todos os SN desse modelo para "melhor visualização". Utilizaremos um padrão de "Accordion" ou "Collapsible" dentro da tabela.
