# Atualização da página "Sobre Nós" (apresentação pessoal)

## Objetivo
Atualizar o conteúdo da apresentação para refletir a formação atual (Bacharel em Ciências Contábeis) e a sólida experiência em processos logísticos, e corrigir botões cujo texto fica ilegível por ter a mesma cor do fundo.

## Conteúdo — o que muda
1. **Hero (parágrafo de apresentação)**: passa a descrever "Bacharel em Ciências Contábeis, especialista em rotinas fiscais e com sólida experiência em processos logísticos (estoque, expedição, entregas)", mantendo a formação Técnico em Informática — IFMA como base tecnológica.
2. **Seção "Minha História"**: reescrita dos três parágrafos para incluir a graduação em Ciências Contábeis e a vivência em logística — mostrando que o sistema nasceu de quem viveu tanto o fiscal/contábil quanto a operação de estoque e expedição.
3. **Cards de perfil**: os 3 cards passam a ser 4:
   - Bacharel em Ciências Contábeis
   - Especialista Fiscal e Tributário
   - Processos Logísticos (estoque, separação, expedição, entregas)
   - Técnico em Informática — IFMA
   (o card "Paixão por Organização" vira texto na narrativa, evitando repetição)
4. **Visão**: ajuste de uma frase para falar de gestão contábil **e** operacional, não só de escritórios contábeis.

## Botões — correção de legibilidade
- O botão secundário do hero (`variant="outline"`) e o "Visitar StarC Tecnologias" usam texto branco sobre fundo translúcido; em fundos claros/imagem o texto some. Serão trocados por um estilo sólido de alto contraste: fundo branco com texto escuro (ou fundo escuro sólido com texto branco), com estados de hover explícitos.
- Padronizar todos os botões da página para um par consistente: primário azul da marca com texto branco; secundário branco/sólido com texto `#0F172A`.
- Verificar os mesmos pares de botões nas outras seções para não repetir texto na mesma cor do fundo.

## Detalhes técnicos
- Arquivos editados: `src/pages/SobreNos.tsx` (conteúdo e classes dos botões). Se necessário, pequeno ajuste no utilitário de botão em `src/index.css`.
- Apenas frontend/apresentação — sem mudanças de rota, dados ou lógica.
- Validação: typecheck e screenshot da página `/sobre-nos` no preview.
