# Cenário Fiscal na emissão da NF-e do pedido

Hoje, na tela de detalhe do pedido (Financeiro > Pedidos do Site), os dados fiscais de cada item são montados manualmente: primeiro os campos do produto, depois os defaults do tenant (`fiscal_settings`). A proposta é permitir escolher um **Cenário Fiscal** (criado em Cadastro da Empresa > Configuração de Impostos) e aplicar automaticamente as regras dele aos itens da nota.

## Como vai funcionar

1. No topo da área de emissão do pedido aparece um seletor **Cenário Fiscal**, listando os cenários ativos da empresa.
2. Ao escolher um cenário, o sistema resolve, para cada item, a regra aplicável segundo a hierarquia já existente: Produto+UF > NCM+UF > Produto > NCM > Regra geral+UF > Regra geral, usando a UF de destino do cliente.
3. Os campos fiscais do item (CFOP, CST/CSOSN e alíquota de ICMS, ICMS-ST, IPI, PIS, COFINS, redução de base, MVA, FCP, cBenef) são preenchidos a partir da regra encontrada.
4. Regras não configuradas para um item deixam o campo com o valor atual (produto/defaults) e o item é sinalizado como "sem regra no cenário", para o usuário conferir.
5. Os campos continuam editáveis: o cenário é ponto de partida, não trava a edição. Um botão "Reaplicar cenário" refaz o preenchimento.
6. A escolha do cenário é apenas para a emissão em tela (não altera o cadastro do produto).

## Escolha da coluna do ICMS

O formulário do cenário tem três colunas (Venda/Revenda, Consumidor Final Contribuinte, Consumidor Final Não Contribuinte). A coluna usada será definida pelos campos já existentes no diálogo de emissão: "Consumidor final" e se o cliente tem inscrição estadual (contribuinte).

## Detalhes técnicos

- Arquivo principal: `src/components/app/financeiro/PedidosSiteTab.tsx` (componente `OrderDetailView`).
- Reuso de `src/hooks/useFiscalScenarios.ts` (lista de cenários) e de `pickRule` em `src/lib/fiscal/resolveFiscalRule.ts`.
- Nova função de mapeamento em `src/lib/fiscal/` que converte `RuleParams` (chaves `cfop_venda`, `cst`, `aliquota`, `reducao_bc`, `mva`, `aliquota_st`, `csosn`, etc., por `tax_type`) para o formato de `getFiscal(item)` (`cfop`, `cst_icms`, `aliquota_icms`, `cst_pis`, ...).
- Carregamento único das regras ativas do cenário (`fiscal_rules` filtrado por `scenario_id`) e resolução em memória por item.
- Sem alterações de banco de dados.
