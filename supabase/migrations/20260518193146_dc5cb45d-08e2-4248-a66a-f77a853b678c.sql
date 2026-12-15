-- Add 'dashboard' to tenants modulos_habilitados if it doesn't exist
UPDATE tenants
SET modulos_habilitados = array_append(modulos_habilitados, 'dashboard')
WHERE modulos_habilitados IS NOT NULL AND NOT ('dashboard' = ANY(modulos_habilitados));

-- Add 'dashboard' to profiles modulos_habilitados if it doesn't exist
UPDATE profiles
SET modulos_habilitados = array_append(modulos_habilitados, 'dashboard')
WHERE modulos_habilitados IS NOT NULL AND NOT ('dashboard' = ANY(modulos_habilitados));