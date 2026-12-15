# Redesign moderno da página inicial do Gestor Routiner

## Objetivo
Deixar a landing pública (`/`) mais moderna, tecnológica e menos poluída, chamando mais atenção do visitante — sem remover nenhuma seção existente.

## Direção visual (escolhida pelo usuário)
- **Paleta clara e limpa**: fundo `#FFFFFF`, superfícies `#F1F5F9`, texto `#0F172A`, destaque azul da marca `#0284C7` (acabou o fundo escuro atual).
- **Tipografia**: títulos em **Syne**, corpo em **Plus Jakarta Sans** (carregadas via Google Fonts no `index.css`).
- **Hero centralizado**: badge pill no topo, headline grande centralizada, subtítulo de uma linha, CTAs lado a lado e preview/mockup do sistema abaixo — substituindo a foto genérica de escritório.

## O que muda em cada seção
1. **Hero** (`HeroSection.tsx`): remove a foto de fundo; fundo claro com grid SVG sutil e glow radial azul; badge "Plataforma completa", headline em Syne com palavra destacada em azul, dois CTAs ("Solicitar demonstração" azul + "Conhecer funcionalidades" outline), mockup estilizado do dashboard abaixo.
2. **Problemas** (`ProblemsSection.tsx`): cards maiores e respirosos sobre fundo `#F1F5F9`, um por linha em 3 colunas, ícones coloridos suaves, sem excesso de bordas escuras.
3. **Funcionalidades** (`FeaturesSection.tsx`): grid 2x2 ou 4 colunas com cards claros, ícone azul em bloco suave, listas com check azul — sem visual escuro pesado.
4. **App** (`AppDemoSection.tsx`): mantém o conceito do mockup do celular, mas em versão clara/tecnológica, com menu lateral de telas mais limpo.
5. **Benefícios, Como funciona, Diferenciais** (`BenefitsSection`, `HowItWorksSection`, `DifferentialsSection`): unificados no mesmo sistema visual claro, numerados/ilustrados com azul, uma ideia por bloco.
6. **CTA final** (`CTASection.tsx`): bloco escuro `#0F172A` arredondado com glow azul como único ponto de contraste escuro da página, CTA azul grande.
7. **Container** (`Index.tsx`): remove o gradiente escuro; fundo branco.
8. **Header público**: ajustado para funcionar sobre fundo claro (fundo branco translúcido com blur e borda sutil), mantendo links e botões atuais.

## Detalhes técnicos
- Arquivos editados: `src/pages/Index.tsx`, `src/components/home/*.tsx`, header público e `src/index.css` (fontes Syne + Plus Jakarta Sans + tokens).
- Somente frontend/apresentação — nenhuma lógica, rota ou conteúdo conceitual removido.
- Sem cores hardcoded fora dos tokens da landing; consistência com o azul da marca.
- Validação: typecheck + screenshot da página inteira no preview.
