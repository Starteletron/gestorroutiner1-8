# Melhoria da interface de Logística (Vendas)

## Problemas confirmados no código

1. **"Vendedor" fixo no card** — em `ClienteLogistica.tsx` o campo é montado como `vendedor: null` (linha 122) e o card exibe `order.vendedor || "Vendedor"` como título. O dado real existe em `sales.sold_by` (id do usuário) e `sales.salesperson_id` (vendedor cadastrado), mas não é buscado.
2. **"Cliente não informado"** — o card só usa `pdv_customers.nome` (join). Quando a venda não tem cliente vinculado, ignora os fallbacks `sales.customer_name` e `sales.customer_document` que já são selecionados na query mas nunca usados.
3. **Card pobre de informação** — não mostra número do pedido, data, quantidade de itens nem NF; busca não encontra por documento nem vendedor.

## O que será feito

### 1. Dados corretos (`ClienteLogistica.tsx`)
- Buscar `sales.salesperson_id` junto com `sold_by` na query.
- Resolver nomes em lote:
  - `company_salespeople` (por `salesperson_id`) → nome do vendedor cadastrado;
  - `profiles` (por `sold_by`) → nome do usuário que registrou a venda.
- Cliente: prioridade `pdv_customers.nome` → `sales.customer_name` → "Cliente não informado" (só quando realmente não houver nada). Documento com fallback `pdv_customers.cpf_cnpj` → `sales.customer_document`.
- Montar `vendedor` e `customerDisplay` reais no objeto do pedido.

### 2. Card do pedido redesenhado
Hierarquia clara, mantendo o tema dark/light atual:
- **Título:** nome do cliente (negrito), não mais "Vendedor".
- **Subtítulo:** número do pedido `#28` + data/hora.
- **Linha de meta:** vendedor (quando houver), qtd. de itens, NF emitida (badge discreto com número).
- **Rodapé:** badge de status à esquerda, total em destaque à direita (como hoje).
- Busca passa a cobrir também documento do cliente e nome do vendedor.

### 3. Detalhe do pedido (`LogisticaOrderDetail.tsx`)
- Exibir **vendedor** no cabeçalho/seção de informações quando existir.
- Seção "Dados do Cliente": usar os fallbacks de nome/documento; exibir documento mesmo sem cliente cadastrado.
- Manter todo o restante (etapas, ações, histórico, itens, totais) como está — já está funcional.

## Arquivos alterados
- `src/pages/cliente/ClienteLogistica.tsx` — query + resolução de vendedor/cliente + layout do card + filtro de busca.
- `src/components/cliente/LogisticaOrderDetail.tsx` — exibição de vendedor e fallbacks de cliente.

Sem mudanças de banco de dados. Verificação com typecheck ao final.
