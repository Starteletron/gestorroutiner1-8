# Plano de Implementação: Retorno de Mercadoria ao Estoque

O objetivo é permitir que produtos expedidos (com baixa de estoque já realizada) possam ser retornados ao estoque, registrando a movimentação e atualizando o saldo e o status de números de série, se houver.

## Alterações Propostas

### 1. Banco de Dados (Supabase)
- **RPC `process_merchandise_return`**: Criar ou reativar a função PostgreSQL para processar o retorno. Esta função deve:
    - Incrementar o saldo do produto na tabela `products`.
    - Atualizar o status dos números de série vinculados para 'disponivel'.
    - Registrar um novo movimento na tabela `stock_movements` com o tipo 'entrada' e observação 'Retorno de mercadoria'.
    - Registrar o retorno na tabela `warehouse_returns` e `warehouse_return_items` para fins de relatório.
    - Marcar a expedição como tendo itens retornados (ou atualizar `baixa_estoque`).

### 2. Componentes UI
- **`ReturnMerchandiseDialog.tsx`**: Criar este componente para selecionar quais itens e quais quantidades serão retornados.
- **`WarehouseExpeditionTab.tsx`**:
    - Adicionar o botão "Retornar Mercadoria" (ícone de retorno/seta) nas ações de expedições concluídas.
    - Integrar o diálogo de retorno.
- **`GiroMovimentacaoTab.tsx`**:
    - Atualizar para buscar dados de `warehouse_returns` e descontar das vendas totais ou mostrar como uma coluna separada.
- **`ExpeditionReportDialog.tsx`**:
    - Adicionar colunas opcionais para quantidade retornada.

### 3. Lógica de Negócio
- Garantir que apenas itens que sofreram baixa possam ser retornados.
- Permitir retornos parciais de quantidades.

## Detalhes Técnicos

### SQL da Função de Retorno
```sql
CREATE OR REPLACE FUNCTION public.process_merchandise_return(
    p_expedition_id UUID,
    p_items JSONB,
    p_user_id UUID
) RETURNS VOID AS $$
DECLARE
    item_record RECORD;
BEGIN
    -- Lógica para iterar itens, atualizar estoque e registrar movimentos
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
```

### Novas Colunas em Relatórios
- Adição de `qtd_retornada` no mapeamento de dados do turnover.
