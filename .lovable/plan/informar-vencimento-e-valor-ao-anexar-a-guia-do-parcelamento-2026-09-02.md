# Informar vencimento (e valor) ao anexar a guia do parcelamento

O diálogo "Anexar Link da Guia" na área do Fiscal/Contabilidade (parcelamentos) hoje só pede nome do arquivo e URL. Ele passará a exigir a **data de vencimento** da guia — e também o **valor da parcela** — no momento do anexo, igual já foi feito nas guias de impostos.

## O que muda

- No diálogo de anexo da guia do parcelamento:
  - Novo campo **Data de vencimento** (obrigatório), pré-preenchido com uma sugestão: o dia de vencimento do contrato aplicado à competência da parcela; sempre editável.
  - Novo campo **Valor da guia (R$)** (obrigatório), pré-preenchido com o valor da parcela do contrato.
  - Botão "Salvar" só habilita com arquivo/URL, valor e data preenchidos.
  - Ao reabrir uma guia já anexada, os campos vêm com os valores gravados.
- A data e o valor informados passam a ser gravados na guia e usados na área do cliente (Parcelamentos) em vez da data calculada pelo "dia de vencimento" do contrato. Guias antigas sem data gravada continuam usando o cálculo atual como fallback.

## Detalhes técnicos

- `src/components/app/fiscal/FiscalInstallmentsStage.tsx`
  - `linkDialog` ganha `dataVencimento` e `valor`.
  - `handleOpenLinkDialog` inicializa a partir do documento existente ou da sugestão (competência + `dia_vencimento` do contrato; valor da parcela).
  - `handleSaveLink` valida os dois campos antes de disparar a mutation.
  - `saveDocumentMutation` grava `data_vencimento` e `valor` em `installment_documents` (colunas já existentes) tanto no insert quanto no update.
  - JSX do diálogo: input `type="date"` e input de valor, com o botão desabilitado até tudo preenchido.
- Exibição no cliente: `src/components/cliente/InstallmentPaymentsTable.tsx` / `ClientInstallmentsView.tsx` passam a preferir `installment_documents.data_vencimento` quando existir, mantendo o cálculo atual como fallback.

## Fora do escopo
- Não altera o `dia_vencimento` cadastrado no contrato (segue apenas como sugestão).
- Não mexe nos anexos de relatórios/demonstrativos, que não são guias.
