# NF-e Recebidas: mais dados, correção da visualização e dark mode

## 1. Listagem com mais dados da nota

Hoje a lista mostra "—" em Nota e Emissão. Verifiquei os dados salvos: o retorno da Spedy traz `issuedOn`, `amount`, `issuer`, `manifestation.status`, `nsu`, `operationType`, `environmentType`, `status` — mas **não** traz `number`/`series`, e o mapeamento procura por `issueDate`/`number`, por isso os campos ficam vazios.

Correções e melhorias:
- Ler a emissão de `issuedOn` (e `creationTime` como reserva).
- Derivar número e série da chave de acesso (posições padrão da NF-e: série = dígitos 23-25, número = 26-34), quando a Spedy não enviar.
- Guardar também NSU, tipo de operação e ambiente (homologação/produção).
- Backfill dos 11 registros já sincronizados, para não precisar buscar tudo de novo.

Novas informações na tabela:
- Nota: número/série + NSU.
- Fornecedor: nome, CNPJ formatado e UF (quando disponível).
- Emissão: data e hora.
- Valor com destaque.
- Chave completa copiável (botão de copiar).
- Colunas de manifestação com rótulos em português (Pendente, Ciência, Confirmada, Desconhecida, Não realizada) em vez do valor cru.
- Situação: Autorizada / Cancelada / Denegada + Importada.
- Linha de rodapé com totais dos itens filtrados.

## 2. "Maximum call stack size exceeded" ao visualizar a nota

Causa confirmada no código: em `spedy-inbound-invoices`, o XML/DANFE é convertido com `btoa(String.fromCharCode(...buffer))`. O spread de um arquivo grande estoura a pilha de argumentos — é exatamente esse o erro.

Correção:
- Converter para base64 em blocos (chunks de 8 KB) na Edge Function.
- Fazer o mesmo cuidado na decodificação no frontend (XML/DANFE e importação como compra).
- Adicionar visualização da DANFE em nova aba (além do download) e mensagem clara quando a nota for apenas resumo (sem XML liberado).

## 3. Dark mode das notas recebidas

- Revisar contraste dos cards de estatística, painel de filtros, cabeçalho e linhas da tabela usando tokens semânticos.
- Badges de manifestação/situação com paleta consistente no claro e no escuro.
- Painel de detalhe da nota (sheet) com mesmo tratamento: seções, separadores e tabela de itens legíveis no escuro.

## Detalhes técnicos

- `supabase/functions/spedy-inbound-invoices/index.ts`: `mapInvoice` (issuedOn, número/série via chave, nsu, operationType, environmentType) e base64 em chunks.
- Migração: colunas `nsu`, `operation_type`, `environment_type` em `inbound_invoices` + UPDATE de backfill derivando número/série/emissão do `payload` existente.
- `src/components/cliente/compras/NotasRecebidasTab.tsx`: colunas extras, rótulos traduzidos, copiar chave, totais, estilos dark.
- `src/components/cliente/compras/InboundInvoiceDetailSheet.tsx`: contraste e leitura dos campos reais do payload.

Sem mudança em regras fiscais, importação de compras ou permissões.
