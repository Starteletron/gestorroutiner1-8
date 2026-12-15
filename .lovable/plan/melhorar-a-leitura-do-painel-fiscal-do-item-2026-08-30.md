# Melhorar a leitura do painel fiscal do item

O painel lateral de "Dados Fiscais do Item" hoje é uma pilha longa de blocos com dezenas de campos e uma tabela de cálculo com contraste fraco. Vou reorganizá-lo em abas e melhorar a legibilidade da tabela de impostos.

## Estrutura em abas

O painel passa a ter 4 abas no topo (abaixo do cabeçalho), mantendo todos os campos atuais:

1. **Resumo** — cálculo dos impostos (tabela) + destaques de total de tributos, UF de destino e avisos.
2. **Item** — Dados Fiscais do Item (NCM, CFOP, CEST, origem, CSTs e alíquotas de ICMS/PIS/COFINS).
3. **Bases** — Bases de cálculo (tipo/modalidade/redução de BC, FCP, modalidades PIS/COFINS).
4. **ST e Extras** — ICMS-ST e dados complementares (GTIN, benefício fiscal, pesos).

Cada aba rola de forma independente; o rodapé com "Fechar / Salvar nesta nota / Salvar no cadastro do produto" continua fixo e visível em todas as abas.

## Legibilidade do cálculo dos impostos

- Cartões de topo com os números principais: Valor do item, Total de tributos e % efetivo sobre o item.
- Tabela com linhas mais altas, cabeçalho com fundo sutil, zebra nas linhas e valores numéricos alinhados à direita em fonte tabular.
- Linhas sem valor (R$ 0,00 / não configurado) ficam atenuadas, e as linhas com imposto apurado ganham destaque de peso — a diferença entre "tem imposto" e "não tem" fica óbvia.
- "Origem da regra" vira um selo legível (texto escuro sobre fundo neutro) em vez do texto cinza claro atual, que praticamente some no fundo.
- Linha de total separada, com fonte maior.
- Aviso de "sem regra no cenário" exibido como faixa destacada dentro da aba Resumo, além do cabeçalho.

## Indicação de campos preenchidos pelo cenário

Nas abas de campos, cada grupo ganha um subtítulo com contagem de campos preenchidos, e os campos obrigatórios vazios (NCM, CFOP) ficam marcados visualmente para achar rápido o que falta.

## Detalhes técnicos

- Alteração restrita a `src/components/app/financeiro/ItemFiscalSheet.tsx`, usando `Tabs` do shadcn já presente no projeto.
- Largura do painel aumenta de `sm:max-w-2xl` para `sm:max-w-3xl` para acomodar 3 colunas com folga.
- Mantido o estilo flat do projeto (`rounded-none`, `shadow-none`) e os tokens semânticos de tema — sem cores hardcoded.
- Nenhuma mudança em cálculo de impostos, aplicação de cenário, payload de emissão ou banco de dados.
