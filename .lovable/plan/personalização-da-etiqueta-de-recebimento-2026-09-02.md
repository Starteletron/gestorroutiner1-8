# Personalização da etiqueta de recebimento

Nova sub-aba **Personalizar etiqueta** dentro de Recebimento, com pré-visualização ao vivo e configuração salva por empresa. Todas as impressões (gerar etiquetas, reimpressão no painel, etiquetas de endereço) passam a usar o modelo salvo.

## O que dá para configurar

- **Tamanho do papel**: 50x30mm (padrão), 60x40mm, 100x50mm ou medida livre em mm.
- **Margens internas** e **orientação** (retrato/paisagem).
- **Campos exibidos** (ligar/desligar e reordenar): nome do produto, SKU, código único, fornecedor, nota fiscal, endereço sugerido, depósito, quantidade, data de geração, texto livre.
- **Código de barras**: exibir ou não, altura, largura das barras, mostrar o número abaixo, e alternativa em **QR Code**.
- **Tipografia**: tamanho do título, tamanho dos textos secundários, negrito no título, alinhamento.
- **Cabeçalho opcional** com nome da empresa e/ou texto fixo (ex.: "Conferido por ___").
- **Rodapé** com até dois campos lado a lado.

## Pré-visualização

Painel à direita mostra a etiqueta renderizada em escala real (mm convertidos para px), com dados de exemplo ou de uma etiqueta real já gerada. Botão **Imprimir teste** usa o mesmo motor de impressão.

## Modelos

- Vários modelos por empresa, com nome; um marcado como **padrão**.
- Modelo separado para **etiqueta de posição/endereço** (mesma engine, campos próprios: código da posição, zona/corredor/prateleira/nível/lado, depósito).
- Ações: duplicar, renomear, excluir, restaurar padrão de fábrica.

## Detalhes técnicos

Nova tabela `receiving_label_templates` (`company_id`, `nome`, `tipo` = `mercadoria|posicao`, `is_default`, `config` jsonb, timestamps), com GRANT + RLS por empresa no padrão do projeto.

`labels.ts` ganha um renderizador guiado por config: `renderLabelHtml(config, data)` gera o HTML/CSS de uma etiqueta e `printThermalLabels` passa a receber o template (com fallback para o layout atual quando não houver modelo salvo). `barcodeSvg` ganha modo QR (via `qrcode` — dependência nova) e parâmetros vindos da config.

Novos arquivos em `src/components/cliente/armazem/recebimento/`:
- `LabelTemplateTab.tsx` — lista de modelos + editor + preview.
- `LabelTemplateEditor.tsx` — formulário de campos, tipografia, código de barras.
- `LabelPreview.tsx` — render em escala real reaproveitando `renderLabelHtml`.
- `useLabelTemplates.ts` — carregar/salvar modelos e resolver o padrão.

`LabelGenerateTab.tsx`, `LabelsPanelTab.tsx` e `StockLocationsTab.tsx` passam a resolver o template padrão antes de imprimir. `RecebimentoTab.tsx` recebe a nova sub-aba, no mesmo estilo flat/dark já aplicado.
