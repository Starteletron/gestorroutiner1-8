-- Desativar substage "Enviar DIEF/EFD/GIA" pois já existe como obrigação separada
UPDATE fiscal_workflow_substages 
SET ativo = false 
WHERE codigo = 'ENVIAR_OBRIGACAO_ESTADUAL';