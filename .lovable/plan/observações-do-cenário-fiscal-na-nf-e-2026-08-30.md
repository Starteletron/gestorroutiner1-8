# Observações do cenário fiscal na NF-e

## O que está acontecendo

A ligação entre as regras e o campo **Observações (informações complementares)** da nota já existe e funciona, mas não há texto nenhum para trazer:

- O campo "Informações Complementares para a Nota Fiscal" só aparece no formulário de **PIS** e **COFINS**. Nas regras de ICMS, ICMS-ST, CFOP, FCP e IPI ele nem é exibido.
- Nas regras cadastradas hoje (MA: ICMS, CFOP, PIS, COFINS) esse texto está vazio em todas.
- O cenário fiscal em si não tem nenhum campo de observação/informação complementar — só nome, descrição, natureza da operação e finalidade.

Ou seja: o texto que você espera ver na nota não tem hoje onde ser cadastrado.

## O que será feito

1. **Observação no próprio cenário fiscal**
   - Novo campo "Informações complementares (NF-e)" no editor do cenário, texto livre.
   - Esse texto passa a ser a base das Observações da nota sempre que o cenário for aplicado.

2. **Informações complementares em todas as regras de imposto**
   - O bloco "Informações Complementares para a Nota Fiscal" passa a aparecer também nas regras de ICMS, ICMS-ST, CFOP, FCP, IPI e DIFAL (hoje só PIS/COFINS).

3. **Montagem das Observações da nota**
   - Ao aplicar o cenário, o texto do cenário vem primeiro, seguido dos textos das regras aplicadas aos itens, sem repetições.
   - Continua respeitando edição manual: se você digitar nas Observações, a aplicação automática não sobrescreve; o botão de aplicar o cenário sobrescreve.

## Detalhes técnicos

- Migração: `ALTER TABLE public.fiscal_scenarios ADD COLUMN info_complementar text;`
- `src/lib/fiscal/fieldDefs.ts`: `infoComplementar: true` para `icms`, `icms_st`, `cfop`, `fcp`, `ipi`, `difal`.
- `src/hooks/useFiscalScenarios` + `FiscalScenarioEditor`: novo campo persistido.
- `src/components/app/financeiro/PedidosSiteTab.tsx`: junta `scenario.info_complementar` com os `infoComplementar` retornados por `applyScenarioToItem`, na ordem cenário → regras, preservando `extrasDirty.observacoes`.
- Validação: `bunx tsgo --noEmit -p tsconfig.app.json` e conferência dos dados no Supabase. Validação visual autenticada não é possível (Supabase externo).
