# Anexos do DP: corrigir erro ao anexar e adicionar Visualizar / Baixar / ZIP

## Problema encontrado

Ao anexar um arquivo em **Rotinas do DP → Tarefas**, o sistema faz duas coisas: envia o arquivo para o armazenamento e cria (ou atualiza) o registro da tarefa da competência.

A verificação das permissões no banco mostra que a tabela `competence_tasks` tem políticas de leitura para usuários internos e de atualização para usuários internos, mas **não tem política de inserção** para eles — só o administrador pode inserir. Como a maioria das tarefas da competência ainda não existe como registro (a tela mostra 0/6 concluídas), o anexo tenta criar o registro e é bloqueado, resultando no erro.

O envio ao armazenamento em si está liberado para usuários internos do departamento DP, então o arquivo chega a subir e depois o registro falha.

## Correções

1. **Permissão de inserção** (migração): criar política de INSERT em `competence_tasks` para usuários internos com acesso à empresa (mesmo critério já usado na leitura), mantendo admin com acesso total. Ajustar também a política de UPDATE/DELETE para o mesmo critério, evitando bloqueio ao remover anexo.
2. **Mensagem de erro útil**: exibir o motivo real retornado pelo banco no toast, e remover o arquivo já enviado ao armazenamento caso o registro falhe (evita arquivos órfãos).

## Novos botões

3. **Por tarefa (quando há anexo)**: além do olho (Visualizar) e do X (Remover), incluir um botão **Baixar**, que gera URL assinada e faz o download real do arquivo com o nome original (não abre só em nova aba). Para anexos que são links externos, o botão abre o link.
4. **Baixar tudo em ZIP**: botão no cabeçalho do card "Tarefas da Competência" que reúne todos os arquivos anexados daquela empresa/competência, baixa cada um via URL assinada e gera um único arquivo `EMPRESA_COMPETENCIA.zip`, com os arquivos nomeados pela tarefa correspondente. Links externos entram em um `links.txt` dentro do ZIP. O botão fica desabilitado quando não há anexos e mostra progresso durante a geração.

## Detalhes técnicos

- Migração SQL nas políticas de `competence_tasks` (INSERT/UPDATE/DELETE para `is_internal_user` + empresa acessível, admin mantido).
- `src/pages/app/DP.tsx`: tratamento de erro do upload com rollback no bucket `dp-documents`, handler de download individual e handler de ZIP.
- `src/components/app/dp/FileAttachmentButton.tsx`: novo botão de download ao lado de visualizar/remover.
- ZIP gerado no navegador com JSZip (adicionar dependência) a partir das URLs assinadas do bucket `dp-documents`.
- Nenhuma alteração na estrutura de tarefas ou no fluxo de conclusão.
