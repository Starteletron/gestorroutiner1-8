# Corrigir rejeição de alíquota de ISS no Ambiente Nacional

## O que está acontecendo

O Ambiente Nacional da NFS-e só aceita alíquota de ISS informada na DPS quando o prestador é optante do Simples Nacional. Nos demais regimes, quem aplica a alíquota é o próprio município — informar o percentual gera a rejeição que você recebeu.

Hoje a empresa SKYLINK LTDA está cadastrada como **Lucro Real** e a configuração de NFS-e tem **Alíquota ISS padrão = 5%**, que é enviada em toda emissão. Por isso a rejeição.

## Como vamos corrigir

1. **Campo explícito na configuração de NFS-e**: novo seletor "Regime do prestador" com as opções Simples Nacional / Não optante (Lucro Presumido, Lucro Real, etc.), pré-preenchido a partir do regime tributário já cadastrado na empresa.
2. **Alíquota condicionada ao regime**: quando o prestador não é optante do Simples, o campo "Alíquota ISS padrão" fica desabilitado, com aviso explicando que no Ambiente Nacional a alíquota é aplicada pelo município.
3. **Emissão**: a função de emissão deixa de enviar alíquota e valor de ISS quando o emitente não é optante do Simples e o tipo de emissão é Ambiente Nacional (`annfs`). O restante do cálculo (base, retenções, descontos) segue igual.
4. **Mensagem de rejeição traduzida**: se ainda vier essa rejeição da Spedy, o sistema explica em português que basta ajustar o regime do prestador na configuração de NFS-e.

## Detalhes técnicos

- Migração: adicionar `simples_nacional_optante boolean` (default derivado de `companies.regime_tributario`) em `service_invoice_settings`.
- `src/components/fiscal/ServiceInvoiceSettingsCard.tsx`: novo seletor, bloqueio/aviso do campo de alíquota, persistência do novo campo.
- `supabase/functions/emit-spedy-service-invoice/index.ts`: omitir `issRate`/`issAmount` (e usar `netAmount` sem ISS) quando não optante + `issueType = annfs`; nova entrada em `explainRejection` para a mensagem `opSimpNac`.
- `src/hooks/useServiceInvoices.ts`: propagar o novo campo nos tipos de configuração.
- Republicar a edge function e validar com uma emissão de teste.
