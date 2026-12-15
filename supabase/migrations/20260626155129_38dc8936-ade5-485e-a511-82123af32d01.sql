UPDATE public.companies
SET configuracoes = configuracoes
  || jsonb_build_object(
    'pdv_habilitado', true,
    'pdv_habilitado_vendas', true,
    'pdv_habilitado_clientes', true,
    'pdv_habilitado_entregas', true,
    'pdv_habilitado_vendedores', true,
    'pdv_habilitado_analytics', true,
    'pdv_habilitado_historico', true,
    'pdv_habilitado_pedidos_site', true,
    'pdv_habilitado_filiais', true
  )
WHERE id = '491d9191-c95b-47e0-97e9-437c60a9f728';