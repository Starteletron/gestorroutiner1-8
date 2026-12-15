# Restringir a lista de Clientes às empresas do responsável

## Situação atual (verificada)

A tela **Clientes/Empresas** (`src/pages/app/Empresas.tsx`) busca todas as empresas do escritório e só filtra por escritório (tenant). Não há nenhum filtro por responsabilidade. Por isso um colaborador interno responsável por 2 empresas vê as 19 do escritório, enquanto "Minhas Empresas" mostra corretamente apenas 2 (essa tela usa os vínculos de responsabilidade).

## O que será feito

1. **Filtrar por responsabilidade na tela de Clientes**
   - Se o usuário for administrador (sócio-admin / super admin), continua vendo todas as empresas do escritório.
   - Caso contrário, a lista passa a exibir apenas as empresas em que ele consta como responsável (mesma origem usada em "Minhas Empresas").
   - Sem vínculos, a tela mostra estado vazio com orientação para pedir atribuição ao administrador (em vez de listar tudo).

2. **Ajustar contadores e cabeçalho**
   - Os cartões "Total de Clientes / Pessoa Jurídica / Pessoa Física" passam a refletir apenas as empresas visíveis ao usuário.
   - Subtítulo indica que a lista é restrita às empresas sob sua responsabilidade quando for o caso.

3. **Reforçar no banco (segurança real)**
   - Hoje a regra de leitura de `companies` libera qualquer usuário interno do mesmo escritório, então o filtro só no front seria cosmético.
   - A política de leitura passará a exigir: administrador do escritório **ou** responsável pela empresa. Assim o colaborador não consegue acessar dados de empresas fora da sua responsabilidade nem por chamada direta.

## Detalhes técnicos

- `src/pages/app/Empresas.tsx`: buscar `company_responsibles` do usuário atual quando não for admin e aplicar `.in("id", companyIds)`; retornar lista vazia se não houver vínculos; ajustar KPIs e mensagens de estado vazio.
- Migração: substituir a policy `Internal users can view tenant companies` por versão com `is_admin(auth.uid()) OR is_super_admin(auth.uid()) OR is_responsible_for_company(auth.uid(), id)` mantendo a checagem de tenant.
- Nenhuma alteração em "Minhas Empresas", que já usa esse critério.

## Ponto de atenção

Após a mudança, telas internas que dependem de leitura de empresas (agenda, demandas, tarefas) só mostrarão dados das empresas em que o colaborador é responsável. Se algum setor (ex.: fiscal/contábil) precisar ver todas, a exceção pode ser adicionada por departamento.
