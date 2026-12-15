-- Create notifications for existing tax guides that don't have notifications yet
INSERT INTO client_notifications (company_id, tipo, titulo, mensagem, link_destino, created_by)
SELECT 
  ctd.company_id,
  'guia_imposto',
  'Nova guia de imposto disponível',
  'A guia do imposto ' || COALESCE(tc.nome, 'N/A') || ' referente a ' || COALESCE(c.ano_mes, 'N/A') || ' está disponível para pagamento.',
  '/cliente/impostos',
  NULL
FROM company_tax_documents ctd
LEFT JOIN tax_catalog tc ON tc.id = ctd.tax_id
LEFT JOIN competences c ON c.id = ctd.competence_id
WHERE ctd.guia_url IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM client_notifications cn 
    WHERE cn.company_id = ctd.company_id 
      AND cn.tipo = 'guia_imposto'
      AND cn.mensagem LIKE '%' || COALESCE(tc.nome, '') || '%' 
      AND cn.mensagem LIKE '%' || COALESCE(c.ano_mes, '') || '%'
  );