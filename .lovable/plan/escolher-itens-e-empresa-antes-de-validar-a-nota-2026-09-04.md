# Escolher itens e empresa antes de validar a nota

## O problema

Ao clicar em emitir, o sistema já reclama de NCM faltando em produtos que pertencem a outra empresa — antes de você poder escolher quais itens entram na nota.

Motivo confirmado: a tela de pedidos carrega os itens da venda sem trazer a empresa de origem de cada item. Sem essa informação, o sistema entende que o pedido tem uma empresa só, pula a janela de seleção de itens/empresa e valida o pedido inteiro. Nos dois itens do aviso, a origem no banco é uma empresa diferente da empresa do pedido, e esses produtos realmente estão sem NCM, CFOP e CST — mas eles não deveriam entrar nesta nota.

## O que será feito

1. Trazer a empresa de origem de cada item do pedido (vendas do PDV e pedidos do site), com o nome da empresa.
2. Passar a abrir a janela de seleção de itens e empresa emitente sempre que o pedido misturar empresas, já tiver nota parcial, houver mais de uma empresa emitente possível, ou quando algum item estiver com cadastro fiscal incompleto. Itens sem origem definida contam como da própria empresa do pedido.
3. Na janela de seleção: mostrar a empresa de origem de cada item, marcar em destaque os itens com pendência fiscal (NCM/CFOP/CST) e, ao trocar a empresa emitente, deixar marcados apenas os itens daquela empresa.
4. A conferência de NCM/CFOP/CST passa a ser feita somente sobre os itens escolhidos — o que já foi ajustado — e agora sempre depois da escolha.
5. Se, mesmo depois da escolha, algum item selecionado estiver sem NCM, o aviso continua aparecendo, porém apenas para os itens que você escolheu, com o nome da empresa de origem.

## Detalhes técnicos

- `src/components/app/financeiro/PedidosSiteTab.tsx`
  - incluir `source_company_id` no `select` de `sale_items` e usar `source_company_id` de `store_orders`; resolver o nome via a lista de empresas já carregada (`useIssuerCompanies`) com fallback para consulta em `companies`.
  - `sourceCompanyIds`: normalizar `source_company_id ?? companyId` antes do `Set`, para detectar mistura quando parte dos itens está sem origem.
  - `needsScopeSelection`: incluir a condição "existe item com pendência fiscal e existe item sem pendência" (usando `validateEmission` por item), além das condições atuais.
  - manter `itemsForEmission` como base única de validação e de `buildEmissionItems`.
- `src/components/app/financeiro/OrderInvoiceScopeDialog.tsx`
  - nova prop opcional `itemIssues?: Record<string, string[]>` para exibir badge de pendência por item;
  - exibir `source_company_name`; aplicar `filterByIssuer` automaticamente quando a empresa emitente mudar.
- Sem mudanças de banco, de cálculo fiscal ou da edge function de emissão.
