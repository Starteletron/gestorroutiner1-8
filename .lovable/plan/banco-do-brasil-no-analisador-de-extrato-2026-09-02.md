# Banco do Brasil no analisador de extrato

Adicionar o Banco do Brasil à lista de bancos com leitura automática do extrato, seguindo o mesmo padrão dos parsers já existentes (Bradesco, Mercado Pago, PagBank, C6).

## Como o extrato do BB é lido

Cada lançamento segue o formato:

```text
VALOR (sinal) DATA LOTE DOCUMENTO HISTÓRICO
1.621,00 (-) 03/08/2026 13105 80304 Pix - Enviado 02/08 10:51 Erika Rayane Chagas Perei
```

Regras de extração:
- O valor vem **antes** do sinal; `(+)` = entrada, `(-)` = saída (valor negativo).
- `Documento` vira o código do lançamento; quando não houver (ex.: "BB Rende Fácil"), o código fica vazio.
- O histórico é todo o texto até o próximo valor/sinal, incluindo complementos como "Tar. agrupadas - ocorrencia 31/07/2026".
- Cabeçalho: nome do cliente ("Cliente D S PEREIRA EIRELI"), agência ("1807-4"), conta ("40182-0"); período derivado da primeira e última data de lançamento; saldo anterior da linha "Saldo Anterior".

Linhas ignoradas: "Saldo Anterior", "Saldo do dia" (as com data 00/00/0000), "S A L D O", "Total Aplicações Financeiras", e a repetição do cabeçalho de página ("Extrato de Conta Corrente ... Dia Lote Documento Histórico Valor").

Tratamentos especiais:
- Quebra de página corta a data ao meio (`11/08/202` + `6` na página seguinte) e o histórico ("Natan Jorge Guterres" / "Pavã"). O texto das páginas é unido e essas quebras são remendadas antes do parse.
- O extrato do BB não traz saldo por linha; o saldo de cada lançamento é calculado acumulando a partir do Saldo Anterior, para manter a mesma estrutura das outras leituras.
- Movimentos "BB Rende Fácil" (aplicação/resgate automático) são mantidos como lançamentos normais, respeitando o sinal.

## Alterações técnicas

- Novo arquivo `src/lib/bank-parsers/banco-do-brasil.ts` com `BBHeader`, `BBTransaction`, `BBParseResult`, `isBancoDoBrasil(text)` e `parseBancoDoBrasilStatement(text)`.
- `src/components/app/financeiro/ExtratoWorkspace.tsx`:
  - importar o parser;
  - adicionar `{ value: "banco-do-brasil", label: "Banco do Brasil" }` em `BRAZILIAN_BANKS`;
  - adicionar `bbToUnified()` no mesmo molde de `c6ToUnified()`;
  - adicionar o ramo `selectedBank === "banco-do-brasil"` no efeito de parse, com toast de quantidade de lançamentos extraídos.

Nenhuma mudança de banco de dados; o restante do fluxo (categorização, vínculos, regras) continua igual.
