# Enviar documentos por e-mail ao cliente (Fiscal e DP)

Botão com ícone de avião de papel para enviar ao cliente, por e-mail, os documentos já anexados na competência selecionada.

## Comportamento

- **Fiscal**: envia somente as guias de impostos anexadas na competência (com vencimento e valor quando informados). Itens marcados como "sem imposto" e tarefas sem anexo não entram.
- **DP**: envia tudo o que estiver anexado na competência — guias (INSS, FGTS, IRRF Folha), Folha de Pagamento, Recibos e relatórios (FGTS/INSS), incluindo os arquivos por colaborador.
- Ao clicar, abre uma confirmação mostrando:
  - a lista dos documentos que serão enviados (nome + tipo);
  - os destinatários (e-mail da empresa e dos usuários vinculados), com possibilidade de editar/adicionar endereços;
  - campo opcional de mensagem.
- O e-mail chega com o nome do escritório, empresa, competência e uma lista de links para baixar cada documento. Os links são assinados e válidos por 7 dias (os arquivos ficam em buckets privados; anexar arquivos no e-mail não é suportado).
- Se não houver nenhum documento anexado, o botão avisa e não envia.
- Após o envio, confirmação em tela e registro da data do último envio para aquela empresa/competência.

## Detalhes técnicos

- Nova Edge Function `send-client-documents`:
  - recebe `companyId`, `competenceId`, `scope: 'fiscal' | 'dp'`, `recipients[]`, `message?`;
  - valida o JWT do chamador e o acesso à empresa;
  - com service role, lê `company_tax_documents` (guias da competência) e, no escopo DP, também `competence_tasks` do departamento pessoal (anexos em `dp-documents`);
  - gera signed URLs (7 dias) dos buckets `fiscal-documents`, `company-documents` e `dp-documents`;
  - monta o HTML e envia via Resend (`RESEND_API_KEY`, remetente `noreply@gestorroutiner.com`), no mesmo padrão de `supabase/functions/send-email/index.ts`.
- Novo componente `src/components/app/SendDocumentsButton.tsx` (botão `Send` + diálogo de confirmação/destinatários), reutilizado em:
  - `src/components/app/fiscal/FiscalTaxesStage.tsx` (cabeçalho da etapa, escopo `fiscal`);
  - `src/pages/app/DP.tsx` (cabeçalho da empresa/competência, escopo `dp`).
- Destinatários pré-carregados de `companies.email` e `company_members.email`.
- Nova coluna opcional `ultimo_envio_documentos` não é necessária: o registro do envio fica em uma tabela nova `client_document_emails` (company_id, competence_id, escopo, destinatários, quantidade, enviado_em) com GRANTs e RLS por `can_access_company`.
