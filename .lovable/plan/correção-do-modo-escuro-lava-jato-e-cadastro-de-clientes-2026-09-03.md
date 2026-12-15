# Correção do modo escuro — Lava-Jato e cadastro de clientes

## Problema

A área do cliente aplica um tema escuro próprio (fundo `#050505`, bordas `white/10`) através do hook `useClientThemeClasses`, e não pelos tokens `dark` do Tailwind. Os componentes novos do Lava-Jato usam `Card`, `Tabs` e `Input` padrão, que renderizam com fundo claro dentro da área escura — por isso os KPIs, o card "App do Lava-Jato", as abas e a aba "Carros" do cadastro de cliente aparecem brancos no modo escuro (prints enviados).

## O que será feito

1. **Painel Lava-Jato (área do cliente)** — tornar os componentes conscientes do tema via `useClientThemeClasses` (fundo, borda, texto, inputs e abas alternando entre claro/escuro):
   - `src/pages/lavajato/LavaJatoConfig.tsx` (cards de KPI e legenda de status)
   - `src/components/lavajato/LavaJatoAppLinkCard.tsx` (card do app: inputs de slug/nome, botões e área do QR Code — mantendo o QR com fundo branco, que é necessário para leitura)
   - `src/pages/lavajato/LavaJatoCadastros.tsx` (abas Serviços/Adicionais/Veículos/Clientes, cards e formulários internos)
   - `src/pages/lavajato/LavaJatoFila.tsx`, `LavaJatoPDV.tsx`, `LavaJatoHistorico.tsx` (mesma padronização, se renderizarem claro no escuro)

2. **Cadastro de cliente — aba Carros** (`src/components/cliente/CustomerVehiclesTab.tsx`):
   - Os cartões internos ("Adicionar carro" e itens da lista) passam a aceitar o modo escuro do diálogo (fundo `#161b22`, borda `white/10`, texto branco), combinando com o `TomadorFormDialog`, que já força o tema escuro nos inputs.
   - O formulário completo já funciona no claro e no escuro; apenas os blocos novos serão ajustados.

3. **Verificação**: typecheck (`tsgo`) e conferência visual no preview da tela "Meu Site > Lava-Jato" e do diálogo "Editar Cliente > Carros" nos dois temas.

## Detalhes técnicos

- Sem mudanças de banco, rotas ou lógica de negócio — apenas classes de apresentação condicionadas a `isDark`.
- O app mobile `/lj/:slug` já é escuro por padrão e não será alterado.
