# Contribuinte de ICMS automático a partir do cadastro do cliente

## Objetivo
Na emissão de NF-e/NFC-e em Pedidos, a condição **contribuinte / não contribuinte** passa a vir automaticamente do cadastro do cliente (IE / indicador de IE). Quando o cliente não tiver essa informação, o padrão é **Não contribuinte**. Essa condição escolhe automaticamente a coluna correta do cenário fiscal (Venda, Consumidor contribuinte, Consumidor não contribuinte) e reaparece nos cálculos.

## O que será feito

1. **Fonte única e automática da condição**
   - Manter a regra atual: `indicador_ie = "1"` ⇒ contribuinte; qualquer outro valor ou ausência ⇒ **não contribuinte (padrão)**.
   - Corrigir a mesclagem do cliente (fallback por CPF/CNPJ) para que campos vazios do pedido nunca sobrescrevam dados cadastrais preenchidos.
   - Novo fallback: se o cliente PDV não tiver `indicador_ie`/`inscricao_estadual`, buscar o **tomador** com o mesmo CPF/CNPJ e herdar a IE/indicador dele.

2. **Exibição na tela de emissão**
   - Adicionar campo **"Contribuinte de ICMS"** no bloco de dados da nota, ao lado de "Consumidor Final".
   - Preenchido automaticamente a partir do cadastro ("Sim — contribuinte" / "Não — não contribuinte (padrão)"), com selo indicando que veio do cadastro do cliente.
   - Editável como exceção manual na nota; ao mudar, o cenário é reaplicado automaticamente com a coluna correta (como já ocorre com UF e consumidor final).

3. **Envio correto à Spedy**
   - Incluir `indicador_ie` (e IE, quando houver) nos overrides da emissão, garantindo que o `indIEDest` da NF-e bata com a condição usada nos cálculos.

4. **Validação**
   - Typecheck do projeto.
   - Sem alteração de banco de dados (apenas código).

## Detalhes técnicos
- Arquivo principal: `src/components/app/financeiro/PedidosSiteTab.tsx` (mesclagem do cliente, fallback ao tomador via consulta, novo campo auto na aba de emissão, override `indicador_ie` no payload).
- A lógica de seleção da coluna do cenário (`venda` / `consumidor_contribuinte` / `consumidor_nao_contribuinte`) e o efeito de reaplicação automática já existem — serão apenas alimentados pela nova fonte/override.
