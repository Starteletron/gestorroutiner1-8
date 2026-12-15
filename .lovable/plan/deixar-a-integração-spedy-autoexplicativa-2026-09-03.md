# Deixar a Integração Spedy autoexplicativa

O card "Integração Spedy" usa nomes técnicos ("API Key master", "API Key própria da empresa", "Company ID") que não deixam claro qual chave colar em cada campo nem se ela é de teste ou de produção. Alteração apenas de textos/apresentação — nenhuma lógica, salvamento ou integração muda.

## O que muda na tela

1. **Ambiente em destaque**: ao lado do seletor, um aviso curto dizendo qual chave usar:
   - Produção → "Use a chave gerada no painel da Spedy em Produção (api.spedy.com.br)."
   - Homologação → "Use a chave gerada no painel da Spedy em Sandbox (sandbox-api.spedy.com.br)."
   O ambiente selecionado também vira um selo ao lado do título de cada campo de chave (ex.: "Produção"), para não haver dúvida de que a chave colada ali é a daquele ambiente.

2. **Renomear os campos**:
   - "API Key master" → **Chave da conta (escritório)** — texto de apoio: "Chave principal da sua conta Spedy. Serve para criar/consultar empresas. Encontre em Configurações › API no painel da Spedy."
   - "API Key própria da empresa" → **Chave desta empresa (emissão)** — texto de apoio: "Chave da empresa dentro da Spedy, usada para emitir NF-e/NFS-e. Cole a chave completa; chave com asteriscos (mascarada) não funciona."
   - "Company ID (Spedy)" → **Identificador da empresa na Spedy** — texto de apoio: "Preenchido automaticamente ao sincronizar."

3. **Status mais claro**: "Desconectado" ganha explicação — "Salve a chave e clique em Validar Conexão".

4. **Botões**: "Validar Conexão" e "Sincronizar" ganham descrição curta abaixo ("Testa se a chave está válida" / "Atualiza os dados da empresa na Spedy").

5. **Trocar de sandbox para produção**: quando o ambiente selecionado for diferente do ambiente já salvo, aparece um aviso: "Você mudou para Produção — cole as chaves de Produção e salve novamente."

6. Os mesmos nomes são ajustados no cartão **Status Fiscal** ("API Key configurada" → "Chave da conta configurada", etc.) para manter a linguagem consistente.

## Detalhes técnicos

Alterações somente em `src/components/app/empresas/FiscalEmissaoTab.tsx` (rótulos, placeholders, textos de ajuda, selo de ambiente e comparação entre `environment` selecionado e `company.spedy_environment` salvo). Rótulo do seletor de ambiente em `src/components/app/config/FiscalSettings.tsx` alinhado ("Sandbox (Teste)" → "Homologação (Teste)").
