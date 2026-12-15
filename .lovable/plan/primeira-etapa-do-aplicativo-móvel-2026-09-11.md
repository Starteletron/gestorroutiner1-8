# Primeira etapa do aplicativo móvel

## Objetivo
Transformar **Serviços** e **Clientes** em experiências móveis compactas, rápidas e próximas de um aplicativo nativo, sem alterar o funcionamento no computador.

## Direção aprovada
- Visual escuro translúcido, com superfícies discretas e profundidade leve.
- Azul-petróleo como cor principal, preservando contraste e compatibilidade com tema claro/escuro.
- Títulos em **Sora** e textos em **Manrope**.
- Listas nativas e densas, sem cartões altos nem grandes botões empilhados.
- Toques com resposta visual curta e movimentos reduzidos quando configurado no aparelho.

## Serviços
- Criar uma apresentação móvel própria para o catálogo, mantendo a tabela atual no computador.
- Usar cabeçalho compacto, pesquisa sempre acessível e filtros/ordenação em um painel inferior.
- Exibir cada serviço em uma linha enxuta com nome, categoria, preço e informações relevantes.
- Manter cadastro, edição, exclusão, importação e regras fiscais existentes.
- Levar ações secundárias para ícones ou menu contextual, com nomes ao manter pressionado ou passar o cursor.
- Adaptar o formulário de serviço para ocupar a tela no celular, com rodapé de ação fixo e navegação confortável entre os grupos de dados.

## Clientes
- Substituir os cartões móveis altos por linhas compactas com identificação, contato e situação principal.
- Concentrar importar, exportar e cadastrar em um cabeçalho de ações discreto.
- Manter seleção múltipla e disponibilizar edição, contato e exclusão em menu contextual.
- Adaptar o formulário de cliente para tela cheia no celular, preservando dados cadastrais, veículos e informações fiscais.

## Base compartilhada desta etapa
- Criar padrões reutilizáveis para cabeçalho móvel, linha de lista, busca, filtros, menu de ações e painel inferior.
- Respeitar áreas seguras do aparelho, teclado virtual e barra inferior já existente.
- Evitar conflitos entre os controles fixos das páginas e a navegação inferior do aplicativo.
- Manter os dados, permissões e integrações atuais sem mudanças.

## Validação
- Conferir Serviços e Clientes em 392 × 852 e em uma largura móvel menor.
- Testar pesquisa, filtros, cadastro, edição, importação, seleção e menus de ação.
- Conferir temas claro e escuro, textos longos, listas vazias, carregamento e erros.
- Verificar que as versões para computador permanecem funcionando como antes.

## Próximas etapas
Depois de validar esse padrão em Serviços e Clientes, ele poderá ser aplicado gradualmente às demais áreas do aplicativo.

## Detalhes técnicos
- Telas principais: `ClienteServicos`, `ServiceCatalogManager` e `PDVClientes`.
- Formulários envolvidos: cadastro de serviço e `TomadorFormDialog`.
- A estrutura móvel existente em `ClientLayout` será preservada; esta etapa ajustará somente os padrões necessários às duas áreas escolhidas.
- Cores, transparências e sombras serão registradas como tokens semânticos, sem valores visuais soltos nas telas.
