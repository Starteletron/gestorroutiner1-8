# Controle de Módulos para Usuários Internos

## Problema

Hoje o acesso do usuário interno é decidido em `AppLayout` (apenas o menu lateral) e falha em três pontos confirmados no código:

1. **Lista vazia = acesso total.** Em `AppLayout.tsx` o filtro só aplica a lista do usuário quando `userModules.length > 0`. Como o formulário em `Usuários` diz "Deixe vazio para acesso a todos", qualquer usuário sem módulos marcados enxerga tudo do seu departamento.
2. **Itens sem módulo nunca são filtrados.** Demandas, Ferramentas, Ferramentas Tributárias, Usuários, Configurações e Manual não têm `module` definido, então aparecem para todos.
3. **Não existe proteção de rota.** Em `App.tsx` todas as rotas `/app/*` estão abertas dentro do layout: mesmo com o item escondido no menu, digitar `/app/fiscal` ou `/app/usuarios` na URL abre a página.

Além disso a lista de módulos do formulário (`MODULE_LABELS`) não cobre módulos que existem como rota (viabilidade, ferramentas, rescisão, NCM, armazém, pedidos, demandas, usuários, configurações).

## O que será feito

### 1. Catálogo único de módulos internos
Criar `src/lib/internal-modules.ts` com a lista oficial de módulos internos, agrupada por área, contendo: chave, rótulo, ícone, rota(s) associada(s) e se é sensível (Usuários, Configurações, Escritórios). Esse catálogo passa a ser a fonte única usada pelo formulário, pelo menu e pelos guards de rota — hoje essa informação está duplicada em três lugares.

Grupos previstos:
- Geral: Início, Agenda, Conversas, Demandas, Minhas Empresas, Manual
- Departamentos: Processual, Fiscal, Contábil, DP, Financeiro
- Gestão: Empresas/Clientes, Certificados, Gestão Financeira Interna, Gestão de Armazém, Gestão de Pedidos
- Ferramentas: Ferramentas, Consulta NCM, Base NCM, Alíquotas Interestaduais, Redução de Base, Proposta de Serviço, Viabilidade, Cálculo de Rescisão
- Administração (sensível): Usuários, Configurações, Escritórios

### 2. Formulário de habilitação (aba Usuários Internos)
Reescrever o bloco "Módulos Habilitados" do dialog em `src/pages/app/Usuarios.tsx`:
- Painel com seções por grupo, busca, "marcar/desmarcar tudo" por grupo e contador de módulos ativos.
- Botão "aplicar sugestão do cargo/departamento" (pré-seleção baseada no papel e nos departamentos marcados), mantendo tudo editável.
- Texto novo e explícito: **nenhum módulo marcado = nenhum acesso** (o usuário só vê Início e Manual).
- Módulos administrativos só selecionáveis por sócio/super admin, com aviso visual.
- Na listagem de usuários internos, mostrar badges com a quantidade e os módulos concedidos, para auditoria rápida.

### 3. Regra de acesso passa a ser restritiva
Criar `src/hooks/useInternalModules.ts` retornando `{ modules, hasModule(key), loading }`:
- Sócio (`socio_admin`) e super admin continuam com acesso total.
- Demais internos: acesso somente ao que estiver em `profiles.modulos_habilitados`, sempre cruzado com os módulos do tenant.
- A lista vazia deixa de significar "tudo".

### 4. Menu e rotas usando a mesma regra
- `AppLayout.tsx`: montar o menu a partir do catálogo + `hasModule`, sem itens "sempre visíveis" além de Início e Manual.
- Criar `src/components/app/ModuleRoute.tsx` e envolver as rotas `/app/*` e `/admin/*` em `App.tsx`. Sem permissão, a rota exibe uma tela de "Acesso não autorizado" com link para o Início, em vez de renderizar a página.

### 5. Migração dos usuários existentes
Como a regra passa a ser restritiva, os internos que hoje têm `modulos_habilitados` vazio ficariam sem acesso. Uma migração de dados preencherá a lista desses usuários com os módulos correspondentes ao papel e aos departamentos atuais, preservando o acesso atual até que você ajuste manualmente. Sócios/super admins não são afetados.

## Detalhes técnicos

- Fonte de permissão: coluna `profiles.modulos_habilitados` (text[]), já existente e já gravada por `Usuarios.tsx`.
- Arquivos novos: `src/lib/internal-modules.ts`, `src/hooks/useInternalModules.ts`, `src/components/app/ModuleRoute.tsx`, `src/components/app/usuarios/ModulosInternosSelector.tsx`.
- Arquivos alterados: `src/pages/app/Usuarios.tsx`, `src/components/app/AppLayout.tsx`, `src/App.tsx`.
- `MODULE_LABELS` local em `Usuarios.tsx` e a duplicação em `MinhasEmpresas.tsx` passam a importar o catálogo.
- Migração de dados (UPDATE em `profiles`) para o backfill descrito acima.
- Observação: esta camada é de interface. As tabelas continuam protegidas por RLS por papel/departamento; o controle de módulos não substitui RLS, apenas limita navegação e telas.