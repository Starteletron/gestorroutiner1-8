# Corrigir rejeição NFS-e: cTribMun "0802" inválido (Padrão Nacional)

## Causa confirmada
O Ambiente Nacional rejeitou `cTribMun = "0802"` porque o tipo `TCCodTribMun` exige o **código de tributação municipal da tabela nacional (6 dígitos)**, e não o código municipal antigo de 4 dígitos usado nos layouts ABRASF. No código:

- `supabase/functions/emit-spedy-service-invoice/index.ts` (linha ~548) envia `cityServiceCode` a partir de `default_city_service_code` das configurações, hoje preenchido como `0802` — sem validação de formato para o layout `annfs`.
- Não há tradução desse erro em `explainRejection`, nem aviso na tela de configurações de que o Padrão Nacional exige 6 dígitos.

## Mudanças

### 1. Edge function `emit-spedy-service-invoice`
- `explainRejection`: novo padrão para `cTribMun`/`TCCodTribMun` explicando que o código de tributação municipal deve ser o da tabela nacional (6 dígitos, ex.: `010101`), orientando corrigir nas configurações e sincronizar.
- Pré-validação antes de emitir quando `issueType = annfs`: se `cityServiceCode` não tiver 6 dígitos, retornar erro claro em português **sem chamar a Spedy** (economiza tentativa rejeitada).

### 2. Configurações de NFS-e (`ServiceInvoiceSettingsCard.tsx`)
- Rótulo/ajuda no campo "Código do serviço (municipal)": explicar que no Padrão Nacional vale o código de tributação municipal da tabela nacional (6 dígitos), com placeholder `010101`.
- Validação no formulário: quando tipo de emissão for Ambiente Nacional, avisar se o código não tiver 6 dígitos.
- Mesmo aviso no diálogo de emissão (`EmitServiceInvoiceDialog.tsx`) se o campo for editável lá.

## Validação
- Lint/sintaxe da edge function (o `deno check` local já falha por configuração ausente — baseline pré-existente).
- Deploy da edge function `emit-spedy-service-invoice`.

## Observação para o usuário
Depois do ajuste, informe nas configurações de NFS-e o código de tributação municipal da **tabela nacional** correspondente ao serviço (lista oficial do Ambiente Nacional; lava-jato costuma ser `010101` — confirme com a contabilidade), sincronize com a Spedy e emita novamente.
