# Plano de Implementação - Identificação de Filial nos SNs e Retorno de Mercadorias

Este plano descreve as alterações necessárias para permitir a identificação da unidade (Matriz/Filial) no controle de Números de Série (SN) e implementar a funcionalidade de Retorno de Mercadorias na expedição.

## Alterações de Interface e Lógica

### 1. Identificação de Filial nos SNs
- **Formulário de SN**: Adicionar um seletor de "Unidade" (Matriz/Filial) para indicar a qual unidade o SN pertence.
- **Listagem de SN**: Exibir a unidade na tabela e adicionar um filtro por unidade.
- **Importação de Planilha**: 
  - Adicionar a coluna "unidade" no template de importação.
  - Mapear a unidade durante o processamento do arquivo (Excel/CSV).
  - Suportar a atualização da unidade em SNs existentes (upsert).

### 2. Retorno de Mercadorias (Expedição)
- **Botão de Ação**: Adicionar um botão "Retornar Mercadoria" em cada expedição na aba de Armazém.
- **Diálogo de Retorno**: Criar um novo componente `ReturnMerchandiseDialog` que permite:
  - Selecionar quais itens da expedição estão sendo retornados.
  - Informar a quantidade retornada (não podendo exceder a quantidade expedida).
  - Registrar o motivo do retorno.
- **Impacto no Estoque**: Ao confirmar o retorno, o sistema deve:
  - Incrementar o estoque da unidade de origem.
  - Marcar os SNs vinculados (se houver) como "disponível" novamente.
  - Registrar a movimentação na nova tabela `warehouse_returns`.

### 3. Ajuste na Emissão de Nota Fiscal
- **Desbloqueio de Emissão**: Investigar e remover qualquer bloqueio na interface de emissão de NFe que exija a baixa de estoque prévia, permitindo que a nota seja emitida antes da movimentação física.

## Detalhes Técnicos

### Banco de Dados
- As tabelas `warehouse_returns` e `warehouse_return_items` já foram criadas em migração anterior.
- A coluna `source_branch_id` já foi adicionada à tabela `standalone_serials`.

### Componentes Afetados
- `src/components/cliente/armazem/StandaloneSerialsTab.tsx`: Atualização do formulário, listagem e filtros.
- `src/components/cliente/armazem/StandaloneSerialsImportDialog.tsx`: Atualização do template e lógica de importação.
- `src/components/cliente/armazem/WarehouseExpeditionTab.tsx`: Inclusão do botão de retorno e integração com o novo diálogo.
- `src/components/cliente/armazem/ReturnMerchandiseDialog.tsx`: **Novo componente** para gerenciar o processo de devolução.
- `src/components/app/financeiro/SolicitacoesNfeTab.tsx`: Revisão da lógica de emissão.

### Lógica de Retorno
1. O usuário clica em "Retornar Mercadoria".
2. Seleciona os itens e quantidades.
3. O sistema cria um registro em `warehouse_returns`.
4. Dispara o estorno no estoque (`product_stock`).
5. Se o item tinha SN vinculado, atualiza `standalone_serials` para `status = 'disponivel'`.
