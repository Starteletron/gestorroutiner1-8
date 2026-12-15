# Corrigir nome do cliente no app do Lava-Jato

## Problema confirmado

O veículo DQE-2H66 está vinculado ao cliente Charlis Pereira Dias em `pdv_customers` (via `customer_id`), mas o app lê apenas `vehicle.cliente_nome` / `vehicle.responsavel`. Esses campos estão vazios no registro, então a tela mostra "Cliente não informado".

## O que fazer

1. Carregar o cliente junto do veículo: o hook de veículos passa a trazer também o cliente relacionado (`pdv_customers`: nome, telefone), sem alterar o restante do retorno.
2. Na tela de identificação do app, exibir o nome/telefone vindo do cliente vinculado, usando `responsavel`/`telefone` do veículo apenas como fallback.
3. Ao criar o pedido, gravar `cliente_nome` e `customer_id` corretos em `lavajato_orders`, para a fila e o histórico mostrarem o cliente certo.
4. Onde o veículo não tiver cliente vinculado, manter a mensagem atual de "Cliente não informado".

## Detalhes técnicos

- `src/hooks/useLavaJato.ts` → `useLavaJatoVehicles`: select com embed `customer:pdv_customers(id, nome, telefone)` (fallback para busca separada por `customer_id` caso o embed falhe por falta de FK exposta).
- `src/pages/lavajato/app/LavaJatoApp.tsx`: `clienteNome = vehicle?.customer?.nome || vehicle?.cliente_nome || vehicle?.responsavel`; idem para telefone; propagar `customer_id` e `cliente_nome` no insert do pedido.
- Sem migração de banco e sem mudança de regras de negócio.
