# Registrar tudo do Controle de SN nas Movimentações do Estoque

Hoje o Controle de SN (cadastro, edição, alteração de status em lote, exclusão individual e em massa, importação, edição em lote e sincronização automática) altera a base de SNs sem deixar nenhum rastro na aba **Movimentações** do estoque. O objetivo é que qualquer ação feita no Controle de SN gere automaticamente um registro visível ali.

## Como vai funcionar

- Cada SN criado, alterado, importado ou excluído gera uma linha na aba Movimentações, com data/hora, produto, número de série, o que aconteceu e quem fez.
- Exemplos de descrição gerada:
  - "SN ABC123 cadastrado (status: disponível)"
  - "SN ABC123: status alterado de disponível para avariado — motivo: queda"
  - "SN ABC123 importado"
  - "SN ABC123 excluído (status: disponível)"
  - "SN ABC123: produto/observações alterados"
- O registro é apenas histórico: não soma nem subtrai quantidade do estoque do produto (a quantidade fica em 0), para não distorcer os saldos atuais.
- A aba Movimentações ganha um filtro/etiqueta "Controle de SN" para isolar esses eventos, e a coluna de descrição passa a mostrar o número de série.

## Detalhes técnicos

**Banco (migração):**
- Criar função `public.log_standalone_serial_movement()` (SECURITY DEFINER, `search_path = public`) e trigger `AFTER INSERT OR UPDATE OR DELETE ON public.standalone_serials FOR EACH ROW`.
- A função insere em `public.stock_movements`:
  - `type`: `criacao` (insert manual), `importacao` (insert com origem de importação), `edicao` (update, inclusive mudança de status) e `exclusao` (delete) — todos já aceitos pelo CHECK atual da tabela.
  - `quantity`: `0` (evita qualquer efeito de saldo caso um gatilho de saldo seja adicionado no futuro; hoje `stock_movements` não tem trigger de saldo).
  - `product_id`: o `product_id` do SN; quando nulo, o evento não é registrado em `stock_movements` (a tabela exige produto). Hoje os 1.292 SNs existentes têm produto vinculado.
  - `notes`: texto padronizado com prefixo `[Controle de SN]`, número de série, status anterior→novo, motivo e observações relevantes.
  - `reference_id`: id do SN; `created_by`: `auth.uid()` quando disponível, senão `created_by` do próprio SN.
- Como o gatilho fica no banco, cobre todos os caminhos: tela do Controle de SN, importação em massa, edição em lote, alteração de status em lote e a RPC `force_sync_company_sns`.
- Update sem mudança relevante (apenas `updated_at`) não gera registro.

**Frontend (`src/pages/cliente/pdv/PDVEstoque.tsx`, aba Movimentações):**
- Garantir que os tipos `criacao`, `edicao`, `exclusao` e `importacao` tenham rótulo e cor próprios na listagem e no filtro de tipo.
- Exibir o texto de `notes` na linha (com destaque do SN) e adicionar atalho de filtro "Controle de SN" que seleciona esses eventos.
- Nenhuma alteração no cálculo de saldo de estoque.
