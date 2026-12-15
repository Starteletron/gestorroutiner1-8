# Corrigir rejeição NFS-e: número do DPS (nDPS) = 0

## Causa confirmada
A rejeição do Ambiente Nacional diz que `nDPS` recebeu valor `0`. No código:

1. Em `supabase/functions/emit-spedy-service-invoice/index.ts`:
   - Na sincronização de configurações (linha ~213): `rpsNumber: settings.rps_next_number ?? 1` — se o valor gravado for `0`, o `??` não o substitui e `0` é enviado.
   - Na emissão (linha ~548): `nonEmpty(input.rps_number ?? settings?.rps_next_number ?? undefined)` — `nonEmpty` só descarta `null/undefined/""`, então `0` passa.
   - No incremento após autorizar (linha ~713): `if (settings?.rps_next_number)` — `0` é falsy, então o contador nunca sai do `0`, travando todas as emissões seguintes.

Ou seja: o "Próximo RPS" da empresa está `0` (ou vazio virando `0`), e o sistema propaga o `0` em vez de forçar `1`.

## Mudanças (apenas edge function `emit-spedy-service-invoice`)

1. Helper `positiveInt(v, fallback)`: converte para inteiro, descarta `NaN` e valores `< 1`, retorna `fallback` (padrão `1`).
2. Sincronização de configurações: `rpsNumber: positiveInt(settings.rps_next_number, 1)` e `rpsSeries` mantida com padrão `"1"`.
3. Payload de emissão: `rpsNumber: positiveInt(input.rps_number ?? settings?.rps_next_number, 1)`.
4. Incremento pós-autorização: trocar a condição para `settings?.rps_next_number != null` e gravar `positiveInt(settings.rps_next_number, 1) + 1`, destravando o contador quando está `0`.
5. `explainRejection`: novo padrão para `nDPS ... TSNumDPS ... Pattern constraint` orientando a preencher "Próximo RPS" (mínimo 1) nas configurações de NFS-e, sincronizar e reemitir.

## Validação
- `deno check` na função.
- Testes Deno do helper existente (`spedy-settings-auth_test.ts`) continuam passando.
- `git diff --check`.

## Observação para o usuário
Após o deploy, em Empresa → Configurações → NFS-e, confirme que "Próximo RPS" está ≥ 1 (sugestão: 1), clique em "Sincronizar com a Spedy" e emita novamente.
