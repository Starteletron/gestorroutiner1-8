-- Adicionar prazo padrão às etapas da rotina fiscal
ALTER TABLE fiscal_routine_steps 
ADD COLUMN prazo_dias INTEGER DEFAULT 5;

-- Atualizar prazos padrão para cada etapa (dias do mês seguinte ao da competência)
UPDATE fiscal_routine_steps SET prazo_dias = 5 WHERE codigo = 'BAIXAR_XML_NFE';
UPDATE fiscal_routine_steps SET prazo_dias = 5 WHERE codigo = 'BAIXAR_XML_NFCE';
UPDATE fiscal_routine_steps SET prazo_dias = 7 WHERE codigo = 'VERIFICAR_COMPRAS_FORA';
UPDATE fiscal_routine_steps SET prazo_dias = 10 WHERE codigo = 'IMPORTAR_DOMINIO';
UPDATE fiscal_routine_steps SET prazo_dias = 12 WHERE codigo = 'APURACAO_DOMINIO';
UPDATE fiscal_routine_steps SET prazo_dias = 15 WHERE codigo = 'ENVIO_INTEGRA';
UPDATE fiscal_routine_steps SET prazo_dias = 15 WHERE codigo = 'SALVAR_PASTA';
UPDATE fiscal_routine_steps SET prazo_dias = 20 WHERE codigo = 'OBRIGACOES_EMPRESA';

-- Adicionar prazo específico por empresa (opcional)
ALTER TABLE company_fiscal_config
ADD COLUMN prazo_dias_custom INTEGER;