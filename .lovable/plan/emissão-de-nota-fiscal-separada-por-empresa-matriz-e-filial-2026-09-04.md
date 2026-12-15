# Emissão de nota fiscal separada por empresa (matriz e filial) nos Pedidos

## O problema hoje

Na tela **Financeiro → Pedidos**, ao abrir um pedido e clicar em "Emitir Nota Fiscal", o sistema envia **sempre o pedido inteiro**, com todos os itens e uma única empresa emitente. Não há como escolher quais itens entram na nota nem qual empresa emite.

O controle de atendimento parcial já existe no **Gestão de Armazém** (os itens do pedido de armazém guardam a empresa de origem e as quantidades separada, expedida e faturada; o pedido tem situação de atendimento). O que falta é o lado do faturamento: os pedidos do financeiro não guardam empresa de origem por item nem quanto de cada item já foi faturado.

## O que será construído

1. **Empresa de origem e quantidade faturada por item do pedido**
   Cada item do pedido passa a guardar de qual empresa ele é (matriz ou filial) e quanto dele já foi faturado. Quando o pedido vem de uma cotação, a empresa vem automaticamente do item da cotação; quando não vier, o usuário pode escolher.

2. **Escolha dos itens e da empresa na emissão**
   Ao clicar em "Emitir Nota Fiscal" (ou "Registrar Manualmente"), aparece um passo antes: escolher a empresa emitente e marcar quais itens entram nessa nota. Por padrão, o sistema já sugere agrupar os itens por empresa — se o pedido tem itens da matriz e da filial, ele oferece as duas notas separadas, uma de cada vez.

3. **Situação "Faturado parcialmente"**
   Enquanto sobrar item sem nota, o pedido fica marcado como faturado parcialmente, continua aparecendo na lista "A emitir/corrigir" e mostra o que falta (itens e valor). Só vira "NF emitida" quando todos os itens tiverem nota. Cada nota emitida ou anexada fica registrada com sua empresa, seus itens e seu valor, e todas ficam visíveis no pedido.

4. **Não travar separação e expedição**
   Separação e expedição continuam independentes do faturamento: é possível separar e expedir mesmo com nota pendente, e é possível ter várias separações e várias expedições no mesmo pedido, uma por empresa. As quantidades faturadas do pedido do armazém passam a ser atualizadas a partir das notas emitidas no financeiro.

5. **Lote respeitando as empresas**
   Na emissão em lote, os pedidos com mais de uma empresa são agrupados por empresa emitente, gerando uma nota por empresa em vez de falhar ou misturar.

## Detalhes técnicos

- Migração:
  - `store_orders` e `sale_items`: novas colunas `source_company_id`, `source_company_name`, `qty_invoiced` (default 0).
  - Nova tabela `order_invoice_allocations` (empresa emitente, pedido/venda de origem, item, quantidade, valor, `fiscal_invoice_id` ou dados da nota anexada manualmente), com GRANTs, RLS por empresa e trigger de `updated_at`.
  - Função/trigger que recalcula `qty_invoiced` do item e a situação de faturamento do pedido a partir das alocações, e propaga para `warehouse_order_items.qty_invoiced` / `warehouse_orders.fulfillment_status` quando o pedido de armazém estiver vinculado.
- `src/components/app/financeiro/PedidosSiteTab.tsx`:
  - `OrderDetailView`: novo diálogo de seleção (empresa emitente + itens/quantidades) antes de `handleEmitirSpedy`, `handleEmitirNF` e da NFS-e; resumo "faturado x de y" e lista das notas do pedido.
  - `canEmitInvoice`, `stats` e o filtro de status passam a considerar faturamento parcial em vez de apenas `nota_fiscal_numero`/`status`.
  - Emissão em lote agrupada por empresa emitente.
- `supabase/functions/emit-spedy-product-invoice/index.ts`: aceitar `issuer_company_id` e um subconjunto de itens com quantidades (`overrides.items` já suporta ajuste item a item; será estendido para filtrar itens e usar a empresa emitente na resolução de chave Spedy/certificado), gravando as alocações após autorização.
- Preenchimento inicial de `source_company_id` a partir de `quote_items.source_company_id` quando houver `quote_id`.

## Fora do escopo

- Alterar cálculos fiscais, cenários fiscais ou o layout da NFS-e.
- Baixa de estoque: continua acontecendo somente na expedição.
