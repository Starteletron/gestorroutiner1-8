# Emissão de NF-e em lote nos Pedidos (Financeiro)

Hoje a emissão só existe dentro do pedido aberto: escolhe-se o cenário fiscal, o sistema aplica as regras por item e chama a Spedy. A proposta é permitir fazer isso para vários pedidos de uma vez, sem sair da listagem.

## Como vai funcionar

```text
Listagem de Pedidos (Financeiro)
  ├─ caixa de seleção em cada pedido apto a emitir
  ├─ barra de ação: "N pedidos selecionados · Emitir NF em lote"
  └─ Diálogo de emissão em lote
        1. Cenário fiscal: usa o cenário já salvo em cada pedido; quando o pedido
           não tem cenário, aplica o cenário escolhido no diálogo
        2. Pré-validação por pedido (cliente, endereço, NCM/CFOP/CST, regras do cenário)
        3. Botão "Emitir" → processa um pedido por vez, com barra de progresso
        4. Resultado final: lista com ✓ emitido / ✗ falhou + motivo, e botão
           "Tentar novamente com os que falharam"
```

Regras de seleção:
- Só entram pedidos em situação de emitir (confirmado ou NF rejeitada, sem nota emitida ativa).
- Pedidos com nota já emitida, cancelados ou sem cenário aplicável ficam desabilitados com o motivo no tooltip.
- Tipo de documento (NF-e / NFC-e) escolhido uma vez para o lote.
- Nada de reaproveitamento de número cancelado no lote (segue o próximo número da sequência); reemissão de nota cancelada continua sendo feita pedido a pedido.

## Etapas

### 1. Extrair a lógica de emissão para reuso
Mover a montagem do payload (aplicação do cenário por item, impostos calculados, informações complementares, pendências) e as validações de cliente/item de dentro de `OrderDetailView` para um módulo utilitário em `src/lib/fiscal/`. A tela de detalhe passa a chamar esse módulo — comportamento atual inalterado.

### 2. Seleção múltipla na listagem
Checkbox por card (sem abrir o pedido ao clicar), "selecionar todos os aptos" no topo e barra fixa com contagem, valor total e o botão de emissão em lote.

### 3. Diálogo de emissão em lote
Componente novo `BatchEmitInvoiceDialog`, em estilo flat centralizado como os demais: escolha de tipo de documento e cenário padrão, prévia com pendências por pedido, execução sequencial com progresso, e relatório final. Ao terminar, invalida as mesmas queries usadas hoje após emitir.

## Detalhes técnicos

- Reuso integral da edge function `emit-spedy-product-invoice`, uma chamada por pedido, em sequência (evita conflito de numeração na Spedy).
- Para cada pedido o lote precisa dos dados que hoje só existem no detalhe: cliente completo, produtos, regras do cenário e indicador de IE. Serão carregados em lote (clientes, produtos e regras dos cenários envolvidos) antes de iniciar a emissão.
- Cenário por pedido lido de `fiscal_scenario_id`; quando o diálogo aplica um cenário a pedidos sem cenário, ele é gravado no pedido como já ocorre na tela de detalhe.
- Falhas não interrompem o lote: cada erro é capturado e exibido no relatório com a mensagem devolvida pela Spedy.
- Sem mudança de banco de dados.
