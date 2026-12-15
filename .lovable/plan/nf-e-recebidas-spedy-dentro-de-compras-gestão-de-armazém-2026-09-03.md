# NF-e Recebidas (Spedy) dentro de Compras — Gestão de Armazém

Nova sub-aba **NF-e Recebidas** em Gestão de Armazém → Compras, trazendo automaticamente as notas que os fornecedores emitiram contra o CNPJ da empresa, com todos os dados da nota e importação direta como compra.

## Como funciona (fluxo do usuário)

```text
SEFAZ -> Spedy -> Lista "NF-e Recebidas" -> Manifestar -> XML completo -> Importar como compra
             (resumo)                        (ciência/confirma)            (itens, custos, estoque)
```

1. **Listagem** das notas recebidas com: fornecedor (nome/CNPJ), número/série, chave de acesso, data de emissão, valor total, situação (autorizada/cancelada), situação de manifestação e se o XML completo já foi liberado.
2. **Buscar agora**: botão de sincronização sob demanda. A SEFAZ limita a frequência; quando o limite for atingido o sistema mostra em quanto tempo será liberado (sem repetir a chamada).
3. **Detalhe da nota**: emitente com endereço completo, destinatário, transporte, pagamento, totais e impostos, informações complementares, todos os itens (produto, código, NCM, CFOP, CEST, unidade, quantidade, valor unitário, total, ICMS/IPI/PIS/COFINS) e os eventos vinculados (cancelamento, carta de correção).
4. **Manifestação**: ciência, confirmação, desconhecimento ou operação não realizada (as duas últimas exigem justificativa de 15 a 255 caracteres). Só após manifestar a SEFAZ libera o XML completo e o DANFE.
5. **XML e DANFE**: download do XML e do PDF; o DANFE só fica disponível com o XML completo.
6. **Importar como compra**: cria a compra em Compras já com fornecedor, número da nota, totais, frete, desconto, impostos, itens e vínculo com produtos do estoque — reaproveitando exatamente o mesmo motor do analisador de XML de NF-e que já existe, inclusive classificação, centro de custo, categoria financeira e geração de etiquetas/recebimento. Notas já importadas ficam marcadas como "Importada" e não duplicam.

Alertas na aba: notas **não manifestadas**, notas **manifestadas mas ainda não importadas** e notas **canceladas pelo emissor** após importação.

## Requisitos

- A empresa precisa do recurso `inbound_invoices` no plano Spedy e do certificado digital válido (o mesmo da emissão). Sem o recurso, a Spedy responde 403 e a aba exibe o aviso.
- Na configuração fiscal da empresa haverá o toggle **Importar notas recebidas** com a data inicial de importação (a SEFAZ guarda ~90 dias).

## Detalhes técnicos

**Edge function** `spedy-inbound-invoices` (usa `resolveSpedyAuth`/`spedyFetch` já existentes) com as ações:
- `list` → `GET /v1/inbound-product-invoices` (paginação por cursor: `nextCursor` → `cursor`; filtros `initialDate`, `endDate`, `status`, `manifestationStatus`, `accessKey`)
- `get` → `GET /v1/inbound-product-invoices/{id}`
- `sync` → `POST /v1/inbound-product-invoices/sync` (trata 429 devolvendo `retryAfterSeconds`/`nextAllowedSyncAt`)
- `sync-status` → `GET /v1/inbound-product-invoices/sync-status`
- `manifest` → `POST /v1/inbound-product-invoices/{id}/manifest`
- `xml` / `pdf` → download dos arquivos, salvos em `company-documents` no mesmo padrão das compras
- toggle de importação → `PUT /v1/companies/{id}/settings` com `productInvoice.inbound`

**Banco** — nova tabela `inbound_invoices` (cache local, com GRANT + RLS por empresa via `can_access_company`): `company_id`, `spedy_id`, `access_key` (única por empresa), `numero`, `serie`, `emitente_nome`, `emitente_cnpj`, `emissao`, `valor_total`, `status`, `manifestation_status`, `is_complete`, `xml_url`, `pdf_url`, `purchase_id` (nulo até importar), `payload` (jsonb com a nota inteira), `eventos` (jsonb), datas de sincronização. Índices por empresa/emissão.

**Webhooks** — `spedy-webhook` passa a tratar `inbound_invoice.detected`, `inbound_invoice.completed` e `inbound_invoice.event`, gravando/atualizando a linha em `inbound_invoices` (evita ficar chamando `sync`).

**Front-end** — `src/components/cliente/compras/NotasRecebidasTab.tsx` (listagem, filtros por período/situação/manifestação/fornecedor, busca por chave), `InboundInvoiceDetailSheet.tsx` (todos os blocos da nota) e `ManifestDialog.tsx`. Nova aba dentro de `PDVCompras.tsx`, respeitando `armazem_compras` e `useModuleWriteAccess`. A importação reutiliza o parser e a gravação de `NFeAnalyzerDialog.tsx`, extraídos para um módulo compartilhado para não duplicar lógica.
