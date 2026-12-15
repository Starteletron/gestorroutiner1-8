# Layout do pedido adaptado para venda de serviço

Hoje a tela de detalhe do pedido (`src/components/app/financeiro/PedidosSiteTab.tsx`, componente de detalhe do grupo) sempre usa o layout de mercadoria: colunas NCM/CFOP/Impostos, cenário fiscal de mercadoria, Frete/Entrega e Resumo Tributário de ICMS/PIS/COFINS — mesmo quando o pedido é de serviço (Lava-Jato / catálogo de serviços), cuja nota é NFS-e. O pedido #PDV-38 do print é um caso: "Lavagem de Carro" aparece com NCM "—", CFOP 5102 e impostos zerados.

A detecção já existe no componente: `isServiceOrder` (`is_service_sale` ou itens com `service_catalog_id`), `hasProductItems` e `serviceOnlyOrder`.

## O que muda (somente quando o pedido for de serviço)

### 1. Identificação
- Badge "Serviço" ao lado do status do pedido (ex.: chip azul "Prestação de Serviço").
- Título do bloco do cliente: "Endereço de Entrega" vira "Tomador do Serviço" (mantém nome, doc, endereço, contato).
- Cabeçalho do bloco da empresa: "Remetente" vira "Prestador".

### 2. Tabela de itens
- Coluna "Produto" vira "Serviço".
- Pedido exclusivamente de serviço: remove as colunas NCM, CFOP, Impostos e Fiscal (botão Editar fiscal de mercadoria).
- No lugar, mostra um resumo fiscal do serviço lido do `service_catalog` (fetch por `service_catalog_id` dos itens): código de tributação nacional, código do serviço (LC 116 / federal_service_code), NBS e alíquota ISS — em texto informativo, sem edição de item.
- Pedido misto (serviço + mercadoria): mantém layout atual de mercadoria; itens de serviço exibem "—" em NCM/CFOP/Impostos e não abrem a edição fiscal de mercadoria.

### 3. Cenário fiscal e dados complementares
- Pedido exclusivamente de serviço: esconde o seletor de "Cenário fiscal" (regras ICMS/PIS/COFINS não se aplicam à NFS-e) e o aviso "Nenhum cenário fiscal ativo".
- Bloco "Dados complementares da nota fiscal": quando serviço, título vira "Dados complementares da NFS-e", Natureza da Operação pré-preenchida com "Prestação de serviço" e esconde campos exclusivos de NF-e (finalidade/frete de mercadoria), mantendo informações adicionais.

### 4. Totais
- Pedido de serviço: remove linhas Frete e Entrega; Subtotal/Total seguem iguais.
- "Resumo tributário" vira "Tributos do serviço (estimativa)": ISS (alíquota × valor), PIS, COFINS, CSLL, IR e INSS conforme alíquotas do `service_catalog`; se o item não tiver catálogo vinculado, mostra "Tributos calculados na emissão da NFS-e".

### 5. Emissão
- Botão "Emitir Nota Fiscal" em pedido exclusivamente de serviço abre direto o diálogo de NFS-e (pula o seletor de tipo de documento); texto do botão vira "Emitir NFS-e".
- Pedido misto: mantém o seletor atual (NF-e/NFC-e para mercadorias e/ou NFS-e para serviços).

### 6. Rascunho/impressão
- No "Visualizar Rascunho" (PDF), pedido de serviço usa cabeçalho "Rascunho — Ordem de Serviço" e tabela sem colunas NCM/CFOP (colunas: Nº, Serviço, Preço Unit., Qtd, Total).

## Como detectar
Usar as flags já calculadas: `serviceOnlyOrder` controla o layout completo de serviço; `isServiceOrder && !serviceOnlyOrder` (misto) mantém o layout atual com pequenos ajustes por item. Um `useQuery` busca os registros de `service_catalog` dos `service_catalog_id` presentes nos itens para exibir os dados fiscais do serviço.

## Fora do escopo
- Nenhuma mudança de banco, emissão Spedy, financeiro ou nas telas de listagem de pedidos.
- Layout de mercadoria permanece exatamente como está.

## Validação
- `npx tsgo --noEmit`.
- Conferir no preview o pedido de serviço (PDV/Lava-Jato) e um pedido de mercadoria para garantir que o layout antigo não mudou.
