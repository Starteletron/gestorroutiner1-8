
-- Allow company members to upload to office-assets (for QR code images etc.)
CREATE POLICY "Company members can upload office assets"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'office-assets'
  AND (
    public.is_admin(auth.uid())
    OR public.is_internal_user(auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.company_members cm
      WHERE cm.user_id = auth.uid()
      AND cm.status = 'ativo'
      AND cm.role_cliente IN ('cliente_admin')
    )
  )
);

-- Allow company members to update office assets
CREATE POLICY "Company members can update office assets"
ON storage.objects FOR UPDATE TO authenticated
USING (
  bucket_id = 'office-assets'
  AND (
    public.is_admin(auth.uid())
    OR public.is_internal_user(auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.company_members cm
      WHERE cm.user_id = auth.uid()
      AND cm.status = 'ativo'
      AND cm.role_cliente IN ('cliente_admin')
    )
  )
);
