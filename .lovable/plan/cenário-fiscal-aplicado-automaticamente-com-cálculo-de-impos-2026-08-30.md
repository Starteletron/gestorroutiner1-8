# Cenário fiscal aplicado automaticamente com cálculo de impostos por item

Hoje, na emissão da NF-e do pedido (Financeiro > Pedidos do Site), o cenário fiscal só é aplicado quando o usuário clica em "Aplicar cenário", e a tela mostra apenas os códigos (CFOP, CST, alíquotas) — nenhum valor calculado. A UF usada já é a do cliente (`customer.endereco_uf`), mas nada é reaplicado quando o cliente/consumidor final muda.

## O que muda

1. **Aplicação automática**: ao selecionar o cenário, as regras são aplicadas imediatamente a todos os itens. A reaplicação também acontece sozinha quando muda a UF de destino do cliente, o indicador de contribuinte (IE) ou a marcação "Consumidor final" — garantindo que a coluna correta do cenário (Venda/Revenda, Consumidor Final Contribuinte, Consumidor Final Não Contribuinte) e a regra por UF sejam sempre as certas.
   - Edições manuais feitas depois da aplicação são preservadas: itens marcados como alterados manualmente não são sobrescritos sem o usuário clicar em "Reaplicar cenário".
2. **UF visível**: ao lado do seletor de cenário aparece a UF de destino usada e a coluna do cenário escolhida (ex.: "Destino MA · Consumidor final não contribuinte"), com aviso quando o cliente não tem UF cadastrada.
3. **Cálculo dos impostos por item**: para cada item o sistema calcula, a partir do valor do item e dos campos fiscais resultantes do cenário:
   - Base de cálculo do ICMS (com redução de base, quando houver) e valor do ICMS;
   - Base e valor do ICMS-ST (MVA, redução ST, alíquota ST, deduzindo o ICMS próprio);
   - FCP e FCP-ST;
   - Base e valor do PIS e do COFINS;
   - IPI, quando houver alíquota.
   CSTs não tributados (isento, não tributado, substituição, monofásico com alíquota zero) resultam em valor zero.
4. **Onde os cálculos aparecem**:
   - Nova coluna "Impostos" na tabela de itens, com o total de tributos do item e detalhamento resumido (ICMS, PIS, COFINS) em linhas menores;
   - Bloco "Cálculo dos impostos" no painel lateral de edição do item, mostrando base, alíquota e valor de cada tributo, recalculado ao editar qualquer campo;
   - Linha de resumo tributário no bloco de totais do pedido: soma de ICMS, ICMS-ST, IPI, PIS, COFINS, FCP e total de tributos.
5. **Origem da regra**: no painel lateral, cada imposto mostra de onde veio a configuração (Produto+UF, NCM+UF, Produto, NCM, Regra geral+UF, Regra geral ou "Não configurado"), reutilizando os rótulos já existentes do motor de resolução.

Os valores calculados são informativos/conferência na tela — o payload de emissão continua enviando os campos fiscais como hoje; nada é alterado no cadastro do produto nem no banco.

## Detalhes técnicos

- `src/lib/fiscal/applyScenario.ts`: passa a devolver também `levels: Partial<Record<TaxType, RuleLevel>>` (origem por imposto), além de `fields` e `missing`. Mapeamento de IPI (`cst_ipi`, `aliquota_ipi`) incluído quando o item já tiver esses campos.
- Novo `src/lib/fiscal/computeTaxes.ts`: função pura `computeItemTaxes({ valor, quantidade, desconto, frete, fiscal })` retornando `{ icms: { base, aliquota, valor }, icmsSt, fcp, fcpSt, ipi, pis, cofins, totalTributos }`, com as listas de CSTs sem tributação em constante local (sem regra fiscal espalhada nos componentes).
- `src/components/app/financeiro/PedidosSiteTab.tsx` (`OrderDetailView`):
  - `useEffect` que chama `applyScenario` quando `scenarioId`, `customer?.endereco_uf`, `customer?.indicador_ie` ou `nfeExtras.consumidor_final` mudam, respeitando `dirtyFiscal`;
  - `useMemo` com os cálculos por item e os totais tributários;
  - nova coluna "Impostos" na tabela e bloco de resumo tributário nos totais.
- `src/components/app/financeiro/ItemFiscalSheet.tsx`: recebe `taxes` e `levels` e exibe o bloco "Cálculo dos impostos" + a origem da regra por imposto, mantendo o estilo flat atual.
- Sem migração de banco.
