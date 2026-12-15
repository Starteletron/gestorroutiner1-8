# CFOP: exibir o número, não a descrição

## Problema
Na configuração de CFOP do cenário fiscal, os campos são textos livres. Foi digitada a descrição "Venda de mercadoria adquirida ou recebida de terceiros" no campo "CFOP de Consumo Final" (regra geral, UF MA). Ao aplicar o cenário no pedido, esse texto vai para o CFOP do item e aparece na tabela de itens e na nota, em vez do número (ex.: 5108).

## O que será feito

1. **Catálogo de CFOPs** (`src/lib/fiscal/catalogs.ts`)
   - Criar `CFOPS` com os códigos mais usados de saída (5.x/6.x/1.x/2.x), ex.: 5102, 5108, 5109, 5110, 5401, 5403, 5405, 5556, 5557, 5915, 5916, 5920, 5922, 5949, 6102, 6108, 6109, 6110, 6403, 6404, 6408, 6949, 1202, 1410, 1411, 2202, 2256, 2915, 2949 — cada opção com `value` = número e `label` = número + descrição oficial.

2. **Formulário de CFOP vira seleção** (`src/lib/fiscal/fieldDefs.ts`)
   - `cfop_venda`, `cfop_consumo_final` e `cfop_devolucao` passam de `text` para `select` com as opções do catálogo (lista com quebra de linha, como os CSTs).
   - No gatilho do select (e em qualquer exibição do CFOP salvo), mostrar apenas o **número**; a descrição fica visível só na lista aberta para escolha.

3. **Sanitizar na aplicação do cenário** (`src/lib/fiscal/applyScenario.ts`)
   - Ao resolver CFOP, aceitar apenas valores numéricos; se o valor salvo não for número, tentar mapear pela descrição no catálogo e, não encontrando, tratar como não informado (sem gravar texto no CFOP do item).

4. **Corrigir dados existentes** (migração SQL no Supabase)
   - Atualizar `fiscal_rules` de CFOP substituindo valores não numéricos em `cfop_venda`, `cfop_consumo_final` e `cfop_devolucao` pelo código correspondente quando a descrição for reconhecida (a regra atual vira 5108) e removendo quando não houver correspondência.

## Validação
- Typecheck (`bunx tsgo --noEmit -p tsconfig.app.json`).
- Conferir no banco que a regra CFOP geral (MA) ficou com números.
- Visual: abrir o cenário → CFOP → UF, e o seletor/aplicação no pedido mostrando o número.
