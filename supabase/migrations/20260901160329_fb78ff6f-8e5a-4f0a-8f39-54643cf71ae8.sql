UPDATE public.profiles p
SET email = u.email, updated_at = now()
FROM auth.users u
WHERE u.id = p.id
  AND lower(coalesce(p.email, '')) <> lower(u.email);