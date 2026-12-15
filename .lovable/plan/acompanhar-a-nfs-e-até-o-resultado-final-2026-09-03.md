# Acompanhar a NFS-e até o resultado final

## Problema

Ao emitir, a nota volta com status `enqueued` (município ainda processando) e a tela para nesse ponto: nada mais é atualizado, então nunca aparece se a nota foi autorizada ou rejeitada. Na lista de emissões acontece o mesmo — a nota fica “Em processamento” até alguém sair e voltar.

Hoje o backend consulta o status por, no máximo, ~12 segundos após enviar; se o município demorar mais, o resultado final nunca chega à tela.

## O que será feito

### 1. Diálogo de NFS-e acompanha a nota até o fim

- Depois de emitir, se o status não for definitivo (autorizada / rejeitada / cancelada / negada), a tela passa a consultar o status automaticamente a cada poucos segundos, por até ~2 minutos.
- Enquanto isso, mostra “Aguardando retorno do município…”, o status atual e o tempo decorrido.
- Assim que houver retorno, a tela muda sozinha para “NFS-e autorizada” (com número, PDF e XML) ou “NFS-e recusada pelo município” (com o motivo).
- Botão “Atualizar status” sempre disponível para consulta manual.
- Se passar o tempo limite sem resposta, mensagem clara: “O município ainda não respondeu. A nota continua na fila e pode ser consultada na aba de emissões” — sem dar a entender que falhou.
- A consulta é interrompida ao fechar o diálogo (sem chamadas em segundo plano).

### 2. Lista/relatório de emissões atualiza sozinho

- Notas em processamento ganham botão “Atualizar status” na linha e no painel lateral.
- Enquanto existir ao menos uma nota em processamento na lista, ela se atualiza automaticamente em intervalos curtos e para quando todas estiverem finalizadas.

### 3. Espera inicial um pouco maior na emissão

- O acompanhamento imediato feito no envio passa de ~12s para ~25s, aumentando a chance de já devolver o resultado final na primeira resposta, sem travar a interface.

## Detalhes técnicos

- `src/components/cliente/NotaFiscalDialog.tsx`: novo estado de acompanhamento; `useEffect` com `setTimeout` encadeado chamando `checkStatus` (`emit-spedy-service-invoice`, ação `check-status`, usando o `invoice_id` retornado na emissão), com limpeza no unmount/fechamento; renderização por status final vs. pendente; botão manual.
- `src/hooks/useServiceInvoices.ts`: expor uma consulta de status silenciosa (sem toast a cada tentativa) reutilizando a ação `check-status`, e devolver `status`, `number`, `rejection_reason`, `pdf_url`, `xml_url` para a tela.
- `src/components/cliente/EmissoesRelatorioView.tsx`: `refetchInterval` condicional enquanto houver notas não finalizadas + ação de atualizar por nota.
- `supabase/functions/emit-spedy-service-invoice/index.ts`: aumentar o laço de polling pós-envio (de 6×2s para 8×3s). Sem mudança de contrato de resposta e sem migração de banco.
