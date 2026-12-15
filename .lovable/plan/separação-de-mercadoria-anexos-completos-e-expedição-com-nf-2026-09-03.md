# Separação de Mercadoria: anexos completos e expedição com NF

## 1. Botão "Expedir" deixa de baixar estoque

Hoje, ao clicar em **Expedir** em uma separação separada, o banco baixa o estoque na hora (existe um gatilho que gera saída quando `warehouse_separations` vira `expedido`, e outro quando um item é inserido em separação já expedida).

Correção:
- Remover o trecho do gatilho que gera saída de estoque a partir de `warehouse_separations` e `warehouse_separation_items`.
- A baixa passa a acontecer **só** na aba **Expedição de NF**, no botão de baixa manual (que já existe e já respeita `baixa_estoque`).
- Ajustar a mensagem de sucesso ("Mercadoria expedida e estoque baixado!" → "Separação enviada para Expedição de NF — o estoque será baixado na baixa manual").

## 2. Expedir passa a exigir a nota fiscal (XML + PDF)

Ao clicar em **Expedir** em uma separação separada:
1. Abre um diálogo "Expedir separação" pedindo:
   - **XML da NF** (obrigatório, .xml)
   - **PDF da NF / DANFE** (obrigatório, .pdf)
   - número da nota, valor e data (preenchidos automaticamente pela leitura do XML quando possível)
   - observação da expedição
2. Ao confirmar, o sistema cria o registro em **Expedição de NF** já vinculado à separação e aos itens/SNs separados, com `baixa_estoque = false` (status "expedido, sem baixa").
3. A separação é marcada como `expedido` e sai da lista de pendentes.
4. Na aba **Expedição de NF**, o registro aparece com o aviso "Sem baixa de estoque" e é lá, no botão de baixa, que o estoque é debitado (mantendo o fluxo atual de confirmação de SNs e kits).

Sem XML e PDF anexados, o botão de confirmar fica desabilitado.

## 3. Área de separação com muito mais recursos

Na criação/edição da separação:
- **Fotos por etapa**, em galerias separadas: fotos da mercadoria, fotos da embalagem/volume, foto do lacre/etiqueta e "outros".
- **Captura direta pela câmera** (além de escolher arquivo), com envio de várias fotos de uma vez e barra de progresso.
- **Foto por item**: cada produto da separação pode ter suas próprias fotos (útil para conferir SN, avaria e quantidade).
- **Anexos de documentos** (PDF, XML, planilhas), não só imagens.
- **Legenda opcional** em cada foto, remoção individual e visualizador ampliado (lightbox) com navegação, em vez de abrir em nova aba.
- **Dados de conferência**: conferente responsável, quantidade de volumes, peso total, transportadora/veículo e checklist de conferência (mercadoria conferida, embalada, etiquetada, lacrada).
- Na listagem, o card mostra miniaturas por categoria, contagem de anexos e o status da conferência.

## Detalhes técnicos

- **Migração 1 (gatilho):** editar `public.handle_warehouse_stock_movement_v3()` removendo os ramos `warehouse_separations` e `warehouse_separation_items` (mantendo intactos os ramos de `warehouse_expeditions`). Nada muda no comportamento de expedições.
- **Migração 2 (colunas):** em `warehouse_separations` adicionar `attachments jsonb default '[]'` (lista `{url, kind, caption, uploaded_at}` com `kind` = mercadoria | embalagem | lacre | documento | outros), `conferente text`, `volumes int`, `peso_kg numeric`, `transportadora text`, `checklist jsonb`; em `warehouse_separation_items` adicionar `item_photos text[] default '{}'`. `separation_photos` continua existindo para compatibilidade e é migrada para `attachments` com `kind = 'mercadoria'`.
- **Migração 3 (NF):** em `warehouse_expeditions` adicionar `nota_fiscal_xml_url text` (o PDF continua em `nota_fiscal_url`).
- `SeparacaoMercadoriaTab.tsx`: novo componente de galeria/anexos reutilizável, upload em `company-documents` no caminho `{companyId}/separations/...` (padrão já usado), captura via `<input capture="environment">`, lightbox e os campos de conferência; `expediteMutation` deixa de apenas mudar status e passa a abrir o novo `ExpedirSeparacaoDialog`.
- `ExpedirSeparacaoDialog` novo: uploads obrigatórios de XML/PDF, parse simples do XML (`nNF`, `vNF`, `dhEmi`, chave) para preencher os campos, criação da expedição + `warehouse_expedition_items` a partir dos itens e SNs da separação, com `baixa_estoque: false` e `warehouse_order_id` quando houver.
- `WarehouseExpeditionTab.tsx`: sem mudança de lógica de baixa; apenas exibir o link do XML ao lado do PDF.
