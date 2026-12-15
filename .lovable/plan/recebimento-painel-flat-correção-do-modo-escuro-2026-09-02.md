# Recebimento: painel flat + correção do modo escuro

## Problema

A área do cliente não usa a classe CSS `dark` — o tema escuro é um sinalizador do contexto (`useClientThemeClasses`), e cada tela aplica as classes manualmente. As telas novas de Recebimento (Gerar etiquetas, Painel, Receber, Armazenar, Endereços) usam os componentes padrão `Card`, `Input`, `Table` sem esse tratamento, por isso aparecem com fundo claro/branco dentro do layout escuro, como na imagem enviada.

## O que será feito

1. Aplicar o tema do cliente (`useClientThemeClasses`) nas cinco abas de Recebimento:
   - cartões, tabelas, cabeçalhos de tabela, hover de linha, inputs, selects e textos passam a usar os tokens `theme.cardClass`, `theme.tableHeaderBg`, `theme.selectClass`, `theme.textPrimary/Secondary/Muted`, etc.
   - `ScannerInput` recebe as mesmas classes de campo e o diálogo da câmera acompanha o tema.

2. Deixar o painel no modelo flat, igual ao restante do módulo (padrão Demandas):
   - cantos retos no escuro (`rounded-none`), bordas `white/10`, sem sombras;
   - cabeçalhos compactos com ícone + título em caixa alta discreta;
   - a tela Armazenar ganha layout em duas etapas lado a lado (Local / Etiqueta) com indicador visual do local ativo, contador de itens armazenados na sessão e histórico enxuto;
   - estados de sucesso/erro usando `successBg/errorBg` do tema, legíveis nos dois modos;
   - tabelas com cabeçalho fixo e linhas mais densas.

3. Revisar rapidamente as demais abas de Recebimento para o mesmo acabamento, evitando telas “claras” isoladas.

## Detalhes técnicos

Arquivos alterados (apenas apresentação, sem mudar regra de negócio nem consultas):
- `src/components/cliente/armazem/recebimento/StoreScanTab.tsx`
- `src/components/cliente/armazem/recebimento/ReceiveScanTab.tsx`
- `src/components/cliente/armazem/recebimento/LabelGenerateTab.tsx`
- `src/components/cliente/armazem/recebimento/LabelsPanelTab.tsx`
- `src/components/cliente/armazem/recebimento/StockLocationsTab.tsx`
- `src/components/cliente/armazem/recebimento/ScannerInput.tsx`
- `src/components/cliente/armazem/recebimento/RecebimentoTab.tsx` (sub-abas no mesmo estilo flat das abas superiores)

Validação: typecheck do projeto e conferência visual das abas nos modos claro e escuro.
