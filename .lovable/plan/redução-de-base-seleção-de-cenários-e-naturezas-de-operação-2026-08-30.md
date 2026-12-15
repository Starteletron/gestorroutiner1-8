# Redução de base, seleção de cenários e naturezas de operação

Três correções/entregas no motor de cenários fiscais.

## 1. Redução de base de cálculo não está sendo aplicada

Duas causas identificadas na leitura do código:

- **Coluna vazia vence a coluna preenchida.** Em `applyScenario.ts`, a escolha da coluna do formulário faz `columns[coluna] || columns.venda`. Quando a regra tem a chave da coluna criada mas sem valores (objeto vazio), ela é considerada válida e a coluna "Venda / Revenda" preenchida é ignorada — nesse caso nenhum valor, inclusive `Redução de base (%)`, chega ao item.
- **Campo em branco não sobrescreve o valor antigo.** Hoje `reducao_bc_icms` só é gravado quando a regra traz valor. Como o valor do cadastro do produto permanece, o resultado fica inconsistente com o cenário.

Correções:

- Escolher a coluna que realmente tem valores preenchidos, com fallback para `venda` / `geral`.
- Quando a regra de ICMS é resolvida, normalizar sempre `reducao_bc_icms` (valor da regra ou `0`) e ajustar `tipo_base_icms` (`reduzida` quando > 0, senão `integral`). Mesma normalização para `reducao_bc_icms_st`.
- No cálculo (`computeTaxes.ts`), respeitar o `tipo_base_icms`: `isenta` / `nao_tributada` zeram a base; `reduzida` aplica o percentual; `integral` usa 100%. O FCP passa a usar a mesma base reduzida do ICMS.
- Exibir na linha do ICMS, na tabela de cálculo do painel do item, o percentual de redução aplicado, para conferência.

## 2. Listagem dos cenários na seleção do pedido

O seletor de "Cenário Fiscal" hoje aparece com o texto centralizado, o painel aberto sem largura alinhada ao campo e sem nenhuma informação além do nome.

- Trigger com largura máxima limitada, texto alinhado à esquerda e altura consistente com o restante do bloco.
- Lista aberta com a mesma largura do campo, alinhada à esquerda, respeitando o tema (fundo e texto por tokens, sem branco fixo).
- Cada linha mostra o nome do cenário e, abaixo, uma segunda linha discreta com a natureza da operação e os tipos de atividade.
- Estado vazio explícito quando não há cenário ativo, com orientação de cadastrar em Empresa › Configuração de Impostos.

## 3. Naturezas de operação no cenário

O cenário passa a ter uma natureza de operação (e finalidade da NF-e), com catálogo pronto:

Venda de mercadoria, Venda para consumidor final, Bonificação, Doação / Brinde, Amostra grátis, Remessa em consignação, Retorno de consignação, Venda de mercadoria em consignação, Devolução de venda, Devolução de compra, Remessa para conserto, Retorno de conserto, Remessa para industrialização, Retorno de industrialização, Transferência entre filiais, Simples remessa, Comodato / locação, Demonstração, Retorno de demonstração, Exportação — além de opção livre para digitar outra descrição.

- Campo no editor do cenário (natureza + finalidade: Normal, Complementar, Ajuste, Devolução).
- Nova coluna "Natureza" na listagem de cenários, com busca e filtro por natureza.
- Ao selecionar o cenário na emissão do pedido, os campos "Natureza da Operação" e "Finalidade" da nota são preenchidos automaticamente e continuam editáveis.

## Detalhes técnicos

- Migração: `ALTER TABLE public.fiscal_scenarios ADD COLUMN natureza_operacao text, ADD COLUMN finalidade text NOT NULL DEFAULT 'normal';` (sem novas tabelas, RLS e grants existentes seguem valendo).
- Arquivos: `src/lib/fiscal/applyScenario.ts`, `src/lib/fiscal/computeTaxes.ts`, `src/lib/fiscal/catalogs.ts` (novo catálogo `NATUREZAS_OPERACAO` e `FINALIDADES_NFE`), `src/hooks/useFiscalScenarios.ts`, `FiscalScenarioEditor.tsx`, `FiscalScenarioList.tsx`, `ItemFiscalSheet.tsx` e `PedidosSiteTab.tsx`.
- Payload de emissão continua o mesmo; a natureza só passa a ser pré-preenchida a partir do cenário.
