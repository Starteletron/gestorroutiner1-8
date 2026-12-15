# Gerar o sistema desktop (Electron) para download — Windows 64-bit

## Objetivo
Empacotar o sistema atual (já com `electron/main.cjs`, `preload.cjs` e script `build:desktop`) como um aplicativo Windows 64-bit e disponibilizá-lo para download como anexo no chat.

## Passos

1. **Instalar dependências do Electron** (~150 MB de download)
   - `electron` e `@electron/packager` como devDependencies.

2. **Build do frontend**
   - `bun run build:desktop` (gera `dist/` com base relativa `./`, obrigatória para o Electron carregar via `file://`).

3. **Empacotar para Windows x64**
   - `npx @electron/packager . "GestorRoutiner" --platform=win32 --arch=x64 --out=electron-release --overwrite`
   - Excluindo `node_modules`, `src/`, `public/` e saídas antigas do pacote.

4. **Compactar e disponibilizar**
   - `GestorRoutiner-win32-x64.zip` salvo em `/mnt/documents` e apresentado como anexo para download.

5. **Validação**
   - Confirmar que o `.zip` contém `GestorRoutiner.exe` e a pasta `resources/app` com `dist/` e `electron/main.cjs`.
   - Checagem de tamanho e integridade do arquivo gerado.

## Como o usuário usa
- Baixar o `.zip` pelo chat, extrair em qualquer pasta do Windows e executar `GestorRoutiner.exe` (não precisa instalar nada).
- Observação: Windows pode exibir aviso do SmartScreen por não ser assinado digitalmente — basta "Mais informações → Executar assim mesmo".

## Limitações conhecidas
- Sem certificado de assinatura digital (aviso do SmartScreen é esperado).
- Não é gerado instalador `.exe` de instalação (electron-builder não funciona neste ambiente); é a versão "portable/extraível".
- Não dá para testar o executável Windows dentro do sandbox — apenas Linux; a validação final do clique é feita no computador do usuário.
