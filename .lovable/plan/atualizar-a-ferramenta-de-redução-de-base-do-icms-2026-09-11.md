# Atualizar a ferramenta de Redução de Base do ICMS

## Resultado esperado

A calculadora atual será ampliada para considerar a origem fiscal da mercadoria como parte do cálculo, sem trocar a origem automaticamente e sem presumir benefícios fiscais. O cálculo padrão continuará disponível para todas as origens; a origem 6 poderá usar uma composição detalhada de importação.

## Alterações

1. **Motor de cálculo modular**
   - Extrair as fórmulas da página para um módulo próprio, com tipos e funções para base integral, base reduzida, ICMS, carga efetiva, importação e comparação.
   - Manter dois modos: informar diretamente o percentual tributável da base ou calculá-lo pela carga efetiva.
   - Validar percentuais, valores negativos, alíquota zero e resultados fora dos limites, com arredondamento monetário consistente.

2. **Origem da mercadoria**
   - Adicionar o seletor com os códigos oficiais 0 a 8 e suas descrições completas.
   - Usar a origem para escolher a metodologia: padrão por valor da operação ou, para origem 6, composição detalhada da importação.
   - Exibir o aviso de metodologia padrão quando não houver regra específica e alertar ao alternar entre as origens 6 e 7.

3. **Composição de importação configurável**
   - Para origem 6, oferecer “Valor da operação” e “Composição detalhada da importação”.
   - Na composição detalhada, permitir informar produtos, frete, seguro, II, IPI, PIS, COFINS, despesas aduaneiras e outros valores.
   - Cada componente terá controle para definir se integra a base; a tela não decidirá isso automaticamente.
   - Permitir cálculo normal ou “por dentro”, mostrando claramente a fórmula aplicada.

4. **Resultado e memória de cálculo**
   - Exibir origem, metodologia, componentes incluídos, base integral, percentual tributável, percentual e valor da redução, base reduzida, alíquota, ICMS e carga efetiva.
   - Mostrar cada operação matemática com os valores informados.
   - Validar o exemplo de R$ 481.514,46, alíquota de 23% e carga efetiva de 6,160265%.

5. **Comparador e PDF**
   - Permitir guardar o cálculo atual como cenário A ou B e comparar os dois lado a lado.
   - Incluir no comparativo origem, base integral, percentual da base, redução, base reduzida, alíquota, ICMS e carga efetiva.
   - Fazer o botão “Exportar PDF” gerar um relatório real com o resultado e a memória de cálculo.

## Detalhes técnicos

- Arquivos principais: `src/pages/app/CalculoReducaoBase.tsx` e um novo módulo em `src/lib/fiscal/` para as regras.
- Reutilizar os controles e tokens visuais atuais; adaptar a tela para celular e computador.
- Não haverá mudança no Supabase: os cenários serão comparações temporárias da sessão, não cadastros persistentes.
- Conferir os códigos de origem, o grupo ICMS20 e a composição do ICMS-importação nas fontes oficiais antes de finalizar as regras apresentadas.
- Verificar o cálculo com testes automatizados e conferir a tela em tamanhos de celular e computador.
