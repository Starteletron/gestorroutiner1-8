-- Backfill tenant_id for legacy internal users in the office.
-- They were created without a tenant link, which made all tenant-scoped
-- finance records (paid honorários, expenses) invisible to them.
UPDATE public.profiles
SET tenant_id = '17a8a9ad-9c1e-4a03-8be3-9e7c9dd54693'
WHERE user_type = 'internal'
  AND tenant_id IS NULL
  AND email IN ('pablo@meuporfora.com','edson@meuporfora.com','gicelia@meuporfora.com');