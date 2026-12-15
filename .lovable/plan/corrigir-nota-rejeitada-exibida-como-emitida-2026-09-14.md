# Corrigir nota rejeitada exibida como emitida

## Resultado esperado
- Uma tentativa rejeitada continua visível no Financeiro como “NF Rejeitada”, mas não aparece como NF emitida na Cotação nem no Armazém.
- Apenas notas autorizadas ou anexadas manualmente exibem número, PDF e selo verde de NF.
- Uma nova tentativa válida pode ser emitida normalmente após a rejeição.

## Implementação
1. Corrigir a gravação da emissão para só copiar número e arquivos para a venda quando a Spedy autorizar a nota; em rejeição, limpar os campos que representam uma nota emitida e manter apenas status, diagnóstico e identificador técnico.
2. Corrigir Cotações para validar o status antes de usar o número salvo na venda, consultando tentativas autorizadas como fonte confiável.
3. Corrigir Gestão de Armazém para considerar `spedy_invoice_number` somente quando o status for autorizado; notas anexadas manualmente continuam válidas.
4. Revisar outras telas que usam os mesmos campos para evitar o mesmo falso positivo.
5. Reparar os registros rejeitados atuais que ficaram com número falso, sem apagar o histórico técnico da rejeição.

## Validação
- Confirmar que a venda 45 / cotação COT-2026-000062 permanece como rejeitada no Financeiro e aparece “Sem NF” no Armazém e sem selo de NF em Cotações.
- Verificar tipos e consistência do código após as alterações.

## Detalhes técnicos
- Fontes principais: `sales.spedy_invoice_status`, `sales.spedy_invoice_number`, `fiscal_invoices.status` e os campos de nota anexada manualmente.
- Status aceitos como emissão real: autorizado/aprovado/emitido; `manual` vale somente com número ou arquivo anexado.
- Sem mudança de estrutura do banco de dados.
