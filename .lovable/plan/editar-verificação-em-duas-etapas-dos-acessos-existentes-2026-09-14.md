# Editar verificação em duas etapas dos acessos existentes

## O que será alterado
- Exibir, na lista de usuários do portal, o estado da verificação em duas etapas de cada acesso.
- Permitir habilitar ou desabilitar a opção ao editar um usuário já cadastrado.
- Disponibilizar a mesma edição para o acesso do titular quando a empresa for pessoa física.
- Salvar a alteração diretamente no vínculo daquele usuário com a empresa e atualizar a lista após o salvamento.

## Regras
- A alteração afeta somente o acesso selecionado, sem modificar os demais usuários ou empresas.
- Usuários internos e administradores do escritório continuam com a verificação obrigatória.
- Se uma pessoa possuir vínculos com várias empresas, o código continuará obrigatório enquanto qualquer vínculo ativo exigir a verificação.
- Em caso de falha ao salvar, manter o valor anterior e mostrar uma mensagem de erro.

## Detalhes técnicos
- Ajustar o formulário de edição de sócio/colaborador para sempre mostrar e carregar corretamente `login_2fa_required`, inclusive ao reabrir o formulário.
- Adicionar uma ação de edição no acesso de pessoa física, reutilizando o mesmo controle e persistência em `company_members`.
- Mostrar um indicador claro de “2 etapas ativa” ou “2 etapas desativada” na relação de acessos.
- Validar os fluxos de pessoa jurídica e pessoa física, além da regra de login já existente.
