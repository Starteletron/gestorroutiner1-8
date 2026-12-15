# Correção do salvamento e ajuste da tela de PIS/COFINS

## 1. Erro ao salvar (confirmado)

O índice único da tabela `fiscal_rules` é uma expressão:

```text
uq_fiscal_rules_target (scenario_id, tax_type,
  COALESCE(product_id, '000...0'), COALESCE(ncm, ''), COALESCE(uf, ''), is_general_rule)
```

O código chama `upsert(..., { onConflict: "scenario_id,tax_type,product_id,ncm,uf,is_general_rule" })`.
O PostgREST não consegue casar essa lista de colunas com um índice sobre expressões — daí
"there is no unique or exclusion constraint matching the ON CONFLICT specification".

**Correção:** remover o `upsert` de `src/hooks/useFiscalRules.ts` e usar sempre o caminho
determinístico que já existe como fallback:

1. buscar a regra existente pelo alvo (`scenario_id`, `tax_type`, `is_general_rule`, e
   `eq`/`is null` para `ncm`, `uf`, `product_id`);
2. se existir, `update`; caso contrário, `insert`.

Isso elimina o erro e mantém a garantia de unicidade (o índice continua protegendo o banco).

## 2. Interface de PIS e COFINS igual à imagem

Hoje PIS/COFINS usam o mesmo formulário genérico em grade. Na referência a tela é diferente:

- Cabeçalho: "**Preencha as informações abaixo** para configurar o PIS" com um X para fechar.
- Linha "Informações Complementares para a Nota Fiscal" com o estado
  "*Não informado (clique aqui para configurar)*", que abre um campo de texto livre.
- Campo principal em coluna única e largo: "Situação Tributária do PIS", com a lista completa
  de CSTs de saída/entrada exibida em lista longa e rolável.
- Campos dependentes do CST escolhido (alíquota %, alíquota por unidade, redução de base).
- Rodapé com "Confirmar" e "Cancelar" (além de remover configuração quando já existe).

### Mudanças

- `src/lib/fiscal/catalogs.ts`: completar `CST_PIS_COFINS` com a tabela oficial
  (01–09, 49, 50–56, 60–67, 70–75, 98, 99), com as descrições longas como na imagem.
- `src/lib/fiscal/fieldDefs.ts`: PIS e COFINS passam a ter um layout próprio de coluna única
  com o CST em destaque, e o campo de informações complementares.
- `src/components/app/empresas/fiscal/TaxRuleFormDrawer.tsx`: suportar um modo "coluna única
  larga" (título no formato da imagem, bloco de Informações Complementares no topo e select
  de CST ocupando toda a largura), mantendo o comportamento atual dos demais impostos.

Nenhuma mudança de banco é necessária — as informações complementares são gravadas dentro do
JSONB `params` que já existe.
