# Corrigir erro ao cadastrar/importar SN (violação de chave estrangeira)

## Diagnóstico (confirmado no banco)

O erro `stock_movements_product_id_fkey` vem do gatilho de auditoria do Controle de SN.

- O campo `product_id` de `standalone_serials` guarda o **modelo** do equipamento (tabela `product_models`), não um produto do estoque.
- Verifiquei: os **1.292 SNs** cadastrados têm `product_id` apontando para `product_models`; **nenhum** deles existe em `products`.
- O gatilho `log_standalone_serial_movement` grava esse mesmo id em `stock_movements.product_id`, que exige um produto real. Como o id é de modelo, o banco rejeita a operação — por isso falha tanto o cadastro manual quanto a importação.

Ou seja: nada de errado com o C7000 em si; qualquer SN novo (manual ou por planilha) falha desde que o gatilho de movimentações foi criado.

## O que será feito

1. Ajustar o gatilho para só registrar movimentação quando o SN estiver realmente ligado a um produto do estoque:
   - se `product_id` existir em `products`, registra normalmente;
   - se for um id de modelo (ou não existir em `products`), tenta localizar um produto da mesma empresa pelo nome do modelo/produto;
   - se não encontrar produto correspondente, o SN é salvo normalmente e a movimentação simplesmente não é gerada (nunca mais bloqueia o cadastro).
2. Manter todo o restante do histórico como está: descrição `[Controle de SN]`, quantidade 0, SN, status anterior→novo, motivo e responsável.
3. Validar cadastrando um SN de teste do C7000 e conferindo que a importação em planilha volta a concluir.

## Detalhes técnicos

- Migração: `CREATE OR REPLACE FUNCTION public.log_standalone_serial_movement()` (mesma assinatura, SECURITY DEFINER, `search_path = public`).
- Antes do `INSERT INTO public.stock_movements`, resolver `v_pid`:
  - `IF NOT EXISTS (SELECT 1 FROM products WHERE id = v_pid)` → buscar `SELECT id FROM products WHERE company_id = v_company AND (name ILIKE product_name OR sku ILIKE product_name) LIMIT 1`;
  - se ainda nulo, `RETURN` sem inserir.
- Envolver o `INSERT` em bloco `EXCEPTION WHEN OTHERS THEN RETURN ...` para que falha de auditoria nunca derrube a operação principal do usuário.
- Nenhuma alteração de frontend é necessária.
