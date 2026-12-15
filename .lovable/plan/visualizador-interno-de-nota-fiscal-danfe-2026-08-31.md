# Visualizador interno de Nota Fiscal (DANFE)

## Objetivo
Onde aparece o número da NF em **Pedidos (financeiro)** e na aba **Expedição** (armazém), o número/badge da NF vira clicável e abre a nota fiscal **dentro do próprio sistema**, em um modal centralizado — sem abrir janela lateral nem nova aba — para que quem for separar a mercadoria analise a NF antes.

## Estado atual (verificado)
- `NotasFiscaisTab.tsx` já tem um preview de DANFE em `Dialog` com `<iframe>` do `pdf_url` e botão de impressão (linhas ~39-68, 387, 996, 1101).
- `ExpeditionFlowTab.tsx` exibe badge "NF {número}" (linhas ~713 e ~793) e botão "Ver NF" que abre `meta.nfUrl` em `target="_blank"` (linha ~900).
- `PedidosSiteTab.tsx` exibe "Baixar DANFE" e "Ver Nota Fiscal #N" com `target="_blank"` (linhas ~1940 e ~2265); o grupo já carrega `nota_fiscal_url`, `nota_fiscal_numero` e `spedy_invoice_pdf_url`.

## O que será feito

### 1. Componente compartilhado `DanfeViewerDialog`
- Novo arquivo `src/components/fiscal/DanfeViewerDialog.tsx`, extraindo o preview que já existe em `NotasFiscaisTab.tsx`:
  - `Dialog` centralizado, grande (`max-w-5xl`, altura ~90vh), estilo flat (sem sombra/arredondamento, padrão do projeto).
  - Cabeçalho com número da NF, cliente (quando disponível) e status.
  - Corpo com `iframe` do PDF (DANFE) ocupando a área toda.
  - Rodapé com ações: **Imprimir** (print do iframe, como já existe) e **Abrir em nova aba** (fallback discreto).
  - Fallback quando não houver PDF: mensagem com link para a URL disponível.

### 2. Aba Expedição (`ExpeditionFlowTab.tsx`)
- Badge **"NF {número}"** (tanto nos pedidos aguardando separação quanto nos vinculados a pedidos de armazém) vira botão clicável que abre o `DanfeViewerDialog` com `meta.nfUrl` / `meta.nfNumero`.
- Botão "Ver NF" passa a abrir o modal interno em vez de `target="_blank"`.

### 3. Pedidos no financeiro (`PedidosSiteTab.tsx`)
- "Ver Nota Fiscal #N" e "Baixar DANFE" abrem o `DanfeViewerDialog` interno (mantendo opção secundária de abrir em nova aba dentro do modal).

### 4. Refatoração de `NotasFiscaisTab.tsx`
- Passa a usar o mesmo `DanfeViewerDialog` compartilhado, removendo o preview duplicado local.

## Detalhes técnicos
- Sem mudanças de banco de dados.
- Estado local: `danfePreview: { url, numero, cliente? } | null` em cada aba.
- Impressão via `iframeRef.current?.contentWindow?.print()` (padrão já existente).
- PDFs da Spedy são URLs públicas assinadas; o `iframe` embute direto — se o provedor bloquear embed, o fallback "Abrir em nova aba" permanece disponível no modal.

## Validação
- Typecheck (`bunx tsgo --noEmit -p tsconfig.app.json`).
- Verificação visual no preview: clicar no número da NF em ambas as abas abre o modal com o DANFE renderizado.
