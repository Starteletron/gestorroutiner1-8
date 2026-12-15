# Suavizar o modo claro

## Objetivo
Reduzir o branco intenso do aplicativo no modo claro, mantendo leitura confortável e separação visual entre fundo, cartões e campos.

## Alterações
- Ajustar os tons claros globais para um cinza frio mais fechado.
- Dar contraste suave entre o fundo da página, cartões, menus, campos e bordas.
- Preservar as cores de destaque e não alterar o modo escuro.
- Conferir as telas móveis de Clientes e Serviços para garantir consistência.

## Detalhes técnicos
- Alterar somente os tokens semânticos do tema claro em `src/index.css`.
- Manter os componentes usando `background`, `card`, `muted`, `border` e demais tokens existentes.
- Validar tipagem e integridade das alterações.
