# Sincronizar definitivamente os status dos parcelamentos

## Objetivo
Garantir que Fiscal e Cliente mostrem o mesmo status para cada parcela, inclusive quando um pagamento é reaberto como não pago.

## Implementação
- Definir uma única prioridade para o status: o registro específico da parcela prevalece; depois a guia da competência; o contador geral será usado somente quando não existir nenhum registro detalhado.
- Fazer o status “não pago” informado pelo Fiscal prevalecer sobre contadores antigos, evitando que o Cliente volte a exibir “Pago”.
- Tornar a escolha da guia determinística quando houver registros repetidos da mesma parcela, usando o registro atualizado mais recentemente.
- Sincronizar as invalidações de tela após confirmar ou remover pagamento, para Fiscal e Cliente recarregarem os mesmos dados.
- Corrigir as divergências já existentes nos dados sem apagar guias ou comprovantes.

## Validação
- Conferir parcelas pagas, informadas e reabertas nas duas áreas.
- Validar totais, filtros, atrasos e comprovantes.
- Executar verificação de tipos e consistência das alterações.
