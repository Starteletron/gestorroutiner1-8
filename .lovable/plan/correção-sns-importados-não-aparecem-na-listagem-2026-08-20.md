# Correção: SNs importados não aparecem na listagem

## Diagnóstico (confirmado nos dados)

A importação **está funcionando**. Verifiquei no banco:

- A empresa possui **1.278 SNs** cadastrados.
- **163 registros foram gravados/atualizados hoje**, o último às 17:11 (exatamente durante os testes de importação).

O problema é a **listagem**: a consulta da aba "Controle de SN" busca os registros sem paginação e o Supabase aplica um limite padrão de **1.000 linhas por consulta**. Como a ordenação é por data de criação, os 278 registros excedentes simplesmente nunca chegam à tela — e, no caso de importações que atualizam SNs já existentes (data de criação antiga), eles ficam justamente na faixa cortada.

Resumo: os SNs existem no banco, a tela só não consegue carregá-los.

## O que será feito

1. **Carregar todos os SNs da empresa**: buscar em blocos (páginas de 1.000) até trazer a lista completa, eliminando o corte silencioso.
2. **Indicador de total**: mostrar no cabeçalho o total real de SNs carregados, para ficar evidente se algo não veio.
3. **Ordenação por atualização**: ordenar por "última atualização" (com criação como critério secundário), de forma que SNs recém-importados ou atualizados apareçam no topo.
4. **Destaque de importação recente**: manter/ajustar o selo "Novo" para itens gravados nos últimos minutos, agora considerando também os atualizados.
5. **Aviso de filtros ativos**: como os filtros da aba são persistentes entre navegações, exibir um aviso quando houver filtro/pesquisa ativos escondendo resultados, com botão "Limpar filtros".
6. **Recarga confiável após importar**: invalidar e aguardar o recarregamento da lista antes de fechar o diálogo de importação, e informar no toast quantos SNs a listagem passou a ter.

## Detalhes técnicos

- `src/components/cliente/armazem/StandaloneSerialsTab.tsx`: substituir o `select("*")` único por laço com `.range(offset, offset + 999)` até retornar menos de 1.000 linhas; ajustar `order` para `updated_at desc, created_at desc`; adicionar contador total e banner de filtros ativos.
- `src/components/cliente/armazem/StandaloneSerialsImportDialog.tsx`: no `onImported`, aguardar `refetchQueries` da chave `["standalone-serials", companyId]` antes do fechamento e ajustar a mensagem final.
- Mesma paginação aplicada onde a lista de SNs é reutilizada (seleção de SN na expedição), para evitar o mesmo corte de 1.000 registros.