# Modelos padrão de etiqueta + pré-visualização corrigida

## O que muda

### 1. Modelos padrão do sistema
Hoje a aba "Personalizar etiqueta" só mostra modelos criados manualmente pelo usuário (quando não há nenhum, aparece "Nenhum modelo — usando o padrão de fábrica").

Passa a existir uma galeria de modelos prontos do sistema, sempre disponível, sem precisar salvar nada. Cada um pode ser aplicado direto ou usado como base para um modelo próprio da empresa ("Usar este modelo").

Modelos de mercadoria:
- Térmica 50x30 compacta — nome do produto, SKU e código de barras.
- Térmica 60x40 completa — cabeçalho com a empresa, produto, SKU, fornecedor, nota, endereço e código de barras.
- Térmica 100x50 logística — fonte maior, produto em destaque, quantidade e código de barras largo para leitura à distância.
- QR Code 50x30 — produto, SKU e QR Code com o código único.

Modelos de posição/endereço:
- Posição térmica 50x30 — código da posição grande e código de barras.
- Posição 100x50 corredor — código gigante centralizado, zona/corredor/prateleira/nível e código de barras alto para leitura de longe.
- Posição QR 40x40 — código da posição com QR Code.

Na lista de modelos a seção fica dividida em "Modelos do sistema" e "Modelos da empresa", com miniatura de pré-visualização em cada modelo do sistema.

### 2. Pré-visualização cortada
A pré-visualização atual desenha a etiqueta em tamanho real dentro de um iframe fixo e aplica zoom 2x, mas o contêiner tem largura fixa e não acompanha a coluna lateral (360px). Em etiquetas maiores (60x40, 100x50) ou em telas menores, o lado direito e a parte de baixo ficam cortados.

Correções:
- A escala passa a ser calculada a partir da largura disponível do painel (ResizeObserver), garantindo que a etiqueta inteira sempre caiba, com limite máximo para não distorcer etiquetas pequenas.
- O contêiner externo passa a ter exatamente as dimensões escaladas, sem `overflow: hidden` que corta conteúdo.
- Controle de zoom manual (50% / 100% / 150% / 200% / ajustar) e indicação do tamanho real em mm.
- Fundo quadriculado atrás da etiqueta para deixar clara a borda física do papel, com tema dark respeitado no painel (a etiqueta em si continua branca, como sai na impressora).
- A coluna de pré-visualização passa a ser mais larga e a rolar horizontalmente apenas quando o zoom manual excede o espaço.

## Detalhes técnicos

- `src/components/cliente/armazem/recebimento/labelTemplate.ts`: exportar `SYSTEM_TEMPLATES: { id, nome, tipo, descricao, config }[]` construídos a partir de `defaultConfig` com overrides; nenhuma alteração de schema no banco.
- `src/components/cliente/armazem/recebimento/LabelPreview.tsx`: escala automática via `ResizeObserver` + prop `scale?: number | "fit"`, wrapper dimensionado corretamente, sem corte.
- `src/components/cliente/armazem/recebimento/LabelTemplateTab.tsx`: seção "Modelos do sistema" com miniaturas (LabelPreview em escala reduzida), botão "Usar este modelo" (aplica a config no editor) e "Salvar como modelo da empresa" (usa o `create` existente), além dos controles de zoom no painel de pré-visualização.
- Sem migrações e sem mudança nas rotinas de impressão existentes.
