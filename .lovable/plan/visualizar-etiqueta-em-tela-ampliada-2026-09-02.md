# Visualizar etiqueta em tela ampliada

Hoje a pré-visualização fica em um painel estreito e as informações da etiqueta ficam pequenas demais para leitura.

## O que será feito

- Adicionar um botão "Ampliar" (ícone de expandir) no cabeçalho da Pré-visualização e também nas miniaturas dos Modelos do sistema.
- Ao clicar, abre um diálogo grande (quase tela cheia) com a etiqueta renderizada em alta ampliação, centralizada sobre fundo quadriculado.
- Dentro do diálogo: controles de zoom (Ajustar, 100%, 150%, 200%, 300%), nome do modelo, dimensões reais em mm e botão de imprimir teste.
- Fechar com Esc ou clique fora.

## Detalhes técnicos

- Novo componente `LabelPreviewDialog.tsx` em `src/components/cliente/armazem/recebimento/`, usando `Dialog` do shadcn e reaproveitando `LabelPreview` (que já suporta `scale` e ajuste automático).
- `LabelTemplateTab.tsx` passa `config`, dados de exemplo e nome do modelo para o diálogo; nas miniaturas dos modelos do sistema o mesmo diálogo é aberto com a config daquele modelo.
- Sem mudanças de schema, de impressão real ou de lógica de salvamento.
