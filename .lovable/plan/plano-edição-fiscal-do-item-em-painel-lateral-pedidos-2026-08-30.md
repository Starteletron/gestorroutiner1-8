# Plano — Edição fiscal do item em painel lateral (Pedidos)

## Objetivo
No detalhe do pedido (Pedidos → "Editar" de um produto), a edição dos dados fiscais hoje abre como um painel suspenso inline abaixo da linha, empurrando a tabela para baixo e deixando a leitura ruim. Será substituído por um **painel lateral (Sheet)** que desliza da direita, sem afetar a tabela.

## O que muda

### 1. Novo componente `ItemFiscalSheet`
Criar `src/components/app/financeiro/ItemFiscalSheet.tsx`:
- Painel lateral à direita (`Sheet`, largura ~720px, `side="right"`), estilo flat (`rounded-none`, sem sombra, borda simples).
- Cabeçalho: nome do produto + SKU/código fiscal e os alertas existentes:
  - "⚠ Complete os dados obrigatórios no cadastro do produto" (quando NCM/CFOP ausentes);
  - "⚠ Sem regra no cenário para: ..." (itens sem regra ao aplicar cenário).
- Conteúdo rolável com as mesmas seções atuais, agora em grid mais largo e legível (2–3 colunas em vez de 6 compactadas):
  - **Dados Fiscais do Item** — código fiscal interno, NCM, CFOP, CEST, origem, CST/CSOSN ICMS, alíquota ICMS, CST PIS, alíquota PIS, CST COFINS, alíquota COFINS;
  - **Bases de Cálculo** — tipo de base ICMS (select com as 5 opções e lógica automática atual), modalidade BC ICMS, redução BC ICMS, FCP %, modalidade BC PIS, modalidade BC COFINS;
  - **ICMS ST** — CST ICMS-ST, modalidade BC ST, MVA %, redução BC ST %, alíquota ICMS-ST %, FCP-ST %;
  - **Dados complementares** — GTIN/EAN, cód. benefício fiscal, peso líquido, peso bruto.
- Rodapé fixo com as mesmas ações atuais:
  - Mensagem de alterações não salvas;
  - Botão **"Salvar nesta nota"** (salva só na nota);
  - Botão **"Salvar no cadastro do produto"** (persiste no produto);
  - Botão **"Fechar"**.

### 2. Ajustes em `PedidosSiteTab.tsx`
- Remover a linha expandida (`isExpanded && <tr colSpan={8}>...`) e o bloco de campos inline (linhas ~1732–1920), movendo-os para o novo componente.
- Trocar o estado `expandedFiscal` por `editingItem` (item aberto no Sheet; `null` = fechado).
- Botão "Editar" na coluna Fiscal passa a abrir o painel lateral.
- Todas as funções existentes continuam iguais: `getFiscal`, `updateFiscal`, `saveFiscalForInvoice`, `saveFiscalToProduct`, `dirtyFiscal`, `scenarioMissing` — apenas passadas como props para o novo componente.

### 3. Nada mais muda
- Seletor de cenário fiscal, tabela de produtos, totais, emissão da NF-e e demais áreas permanecem idênticos.

## Detalhes técnicos
- Arquivo novo: `src/components/app/financeiro/ItemFiscalSheet.tsx` (componente controlado: `open`, `item`, `fiscal`, `prod`, `warnings`, callbacks).
- Arquivo editado: `src/components/app/financeiro/PedidosSiteTab.tsx` (remove bloco inline, liga o Sheet).
- Sem mudanças no banco de dados, hooks fiscais ou lógica de emissão.
- Estilo flat coerente com a configuração de impostos já implementada.
- Validação: `tsgo --noEmit -p tsconfig.app.json`.
