# IBS/CBS na NFS-e + cobertura completa da emissão

## O que os dados mostram hoje

Na última nota autorizada (nº 6, R$ 100,00) o sistema enviou e a Spedy **aceitou e devolveu**:

- Base IBS/CBS: R$ 90,75
- CBS 0,90% → R$ 0,82
- IBS Estadual 0,10% → R$ 0,09
- IBS Municipal 0,00% → R$ 0,00
- Bloco IBS/CBS: CST 0 (000), classificação 1 (000001), código da operação 030101, uso pessoal não
- Quadro "Total dos tributos" já preenchido (Federal 0,90 / Estadual 0,10)

Ou seja: os valores estão indo. O que ainda **não foi confirmado** é como esses grupos saíram no XML/DPS da nota autorizada — e é isso que decide se falta algum campo (por exemplo os zeros à esquerda de CST/classificação, que a API recebe como número).

Também há uma diferença real de tela x nota: o campo **Valores de Reemb./Repasse/Ressarc.** do cenário é descontado da base aqui no sistema, mas não existe campo para ele no envio; então a Spedy nunca recebe esse valor separado.

## Como vamos resolver

### 1. Conferir a nota já autorizada (primeiro passo)

Buscar na Spedy a nota nº 6 com o XML/DPS e o retorno completo, e mostrar isso dentro do sistema (botão "Ver retorno fiscal" na nota). Com o XML em mãos, fica claro se o IBS/CBS foi gravado e em qual formato. Só depois disso mexemos nas fórmulas.

### 2. Acertar o bloco IBS/CBS

- Garantir que CST e classificação cheguem com os códigos corretos e, se o XML mostrar perda dos zeros, enviar no formato aceito pelo Ambiente Nacional.
- Enviar as alíquotas, reduções e alíquotas efetivas de CBS, IBS Estadual e IBS Municipal de forma consistente com a prévia.
- Tratar o reembolso/repasse: ou deixa de reduzir a base (para que base da tela = base da nota), ou passa a ser lançado como dedução, conforme o que o XML indicar como correto.
- Bloquear a emissão com aviso claro quando o cenário estiver com IBS/CBS ligado e faltar CST, classificação ou alíquotas.

### 3. Emissão com todos os recursos da NFS-e

Completar a tela de emissão com o que a API oferece e hoje não é usado, em seções recolhidas para não poluir:

- **Intermediário do serviço**: nome, CPF/CNPJ, inscrições, e-mail, telefone e endereço.
- **Informações nacionais**: benefício municipal, obra/construção (código da obra, ART/CNO) e evento.
- **Imóvel do IBS/CBS**: inscrição imobiliária fiscal, código CIB e endereço do imóvel.
- **Ente governamental** e **tipo de operação** do IBS/CBS.
- **Anexo do Simples Nacional** (para os provedores que exigem).
- **Rascunho antes de emitir**: gerar a nota sem transmitir para conferir o PDF, e só então emitir.
- **Data de emissão e número do lote** quando o usuário precisar informar.
- **Outros tributos** e **valor recebido** no bloco de totais.

Cada campo novo também fica disponível no cenário fiscal quando fizer sentido como padrão do serviço.

### 4. Validação

Emitir uma nota de teste, comparar lado a lado a prévia da tela, o que foi enviado, o que a Spedy devolveu e o XML final, e conferir o Portal Nacional.

## Detalhes técnicos

- `supabase/functions/emit-spedy-service-invoice/index.ts`: nova ação `inspect` (GET da nota + XML), revisão do bloco `ibsCbs` e de `total` (reduções/efetivas/reembolso), e novos grupos `intermediary`, `national`, `ibsCbs.property`, `governmentEntityType`, `operationType`, `simplesNacionalAnnex`, `batchNumber`, `issuedOn`, `issue: false` para rascunho, `othersAmount`/`receivedAmount`.
- `src/components/fiscal/EmitServiceInvoiceDialog.tsx`: novas seções recolhíveis e prévia alinhada ao payload.
- `src/lib/fiscal/serviceScenario.ts` e `ServiceFiscalScenariosTab.tsx`: campos padrão do cenário e prévia coerente com a base efetivamente enviada.
- `src/hooks/useServiceInvoices.ts`: ação de inspeção e rascunho.

## Fora do escopo

- Não altera notas já emitidas nem a emissão de NF-e de produtos.
