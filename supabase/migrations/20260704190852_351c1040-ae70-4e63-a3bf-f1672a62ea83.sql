-- Permitir leitura autenticada dos comprovantes (bucket privado)
CREATE POLICY "food_comprovantes_authenticated_read"
ON storage.objects FOR SELECT
TO authenticated
USING (bucket_id = 'food-comprovantes');

-- Permitir upload público (cliente final sem login envia comprovante do PIX)
CREATE POLICY "food_comprovantes_public_insert"
ON storage.objects FOR INSERT
TO anon, authenticated
WITH CHECK (bucket_id = 'food-comprovantes');