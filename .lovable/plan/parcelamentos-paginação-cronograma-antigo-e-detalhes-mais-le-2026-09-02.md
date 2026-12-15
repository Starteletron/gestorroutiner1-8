# Parcelamentos: paginação, cronograma antigo e detalhes mais legíveis

## 1. Paginação da lista de contratos

- A lista de parcelamentos passa a mostrar **5 contratos por página**.
- Abaixo da lista aparece uma paginação numerada (1, 2, 3...) com setas de anterior/próxima, no padrão do sistema.
- A paginação só aparece quando houver mais contratos do que cabem em uma página.
- Ao trocar de página, a lista volta ao topo e os contratos expandidos são recolhidos.
- Os filtros de ano e situação continuam valendo para todas as páginas.

## 2. Barra de progresso volta para o cartão principal

- O bloco "Progresso do parcelamento" sai de dentro do conteúdo expandido.
- No cartão do contrato (ainda fechado) passa a aparecer uma barra fina de progresso logo abaixo da descrição, com o texto "X de Y parcelas pagas" ao lado do valor mensal.
- A barra fica verde quando quitado, âmbar/vermelha quando o contrato está atrasado e na cor de destaque quando em dia.

## 3. Cronograma de parcelas como era antes

- Dentro do contrato expandido volta o **cronograma em pontos/segmentos**: um traço por parcela, verde para paga, destaque para a próxima (vermelho se atrasada) e cinza para as futuras, com a legenda Paga / Próxima / Futura.
- Continua com o contador "N pagas · M pendentes" no cabeçalho do bloco.

## 4. Detalhes do contrato mais legíveis

O bloco atual (Órgão / Dia de vencimento / Início colados no texto) passa a ser uma faixa de informações com rótulo pequeno em cima e valor destacado embaixo:

```text
ÓRGÃO                DIA DE VENCIMENTO     INÍCIO            PROCESSO
Receita Federal      Todo dia 30           16/02/2026        1234.5678/2026
```

- Grade de 2 colunas no celular e 4 no desktop, com separadores sutis.
- "Parcelas, guias e comprovantes" vira um título de seção com espaçamento próprio e um subtítulo curto ("Baixe a guia e informe o pagamento com o comprovante"), separado visualmente do bloco de detalhes acima.

## Detalhes técnicos

- Arquivo único: `src/components/cliente/ClientInstallmentsView.tsx`.
- Novo estado `page` (reset ao mudar filtros); fatiamento com `slice` sobre `installments` e uso do componente `Pagination` do shadcn já presente em `src/components/ui/pagination.tsx`.
- Restauração do trecho de pontos do cronograma removido na versão anterior; `Progress` movido para o `AccordionTrigger`.
- `InstallmentPaymentsTable` permanece inalterado; nenhuma mudança de schema, consulta ou regra de gravação.
